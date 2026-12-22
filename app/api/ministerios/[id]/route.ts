import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { encrypt, decrypt } from "@/lib/encryption";
import { validarDNI, validarNIE } from "@/lib/dniUtils";
import {
  calcularFechasCandidatoAlcanzadas,
  calcularFechasCandidato,
  FASES_CANDIDATO,
  obtenerFechaHoy,
  type FaseFechaCandidato,
} from "@/lib/candidatoUtils";
import { buscarDniDuplicado } from "@/lib/ministerioDni";
import { generarCodigoCandidato, resolverAlcanceZona } from "@/lib/auth";
import { requireGestionMinisteriosPermission } from "@/lib/gestionMinisteriosPermissions";
import { registrarAuditoria } from "@/lib/auditoria";
import { validCredentialWhere } from "@/lib/credentialVerification";

function esConflictoUnico(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

// Obtener un ministerio por id (con cargos y candidato_detalle)
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!id) return NextResponse.json({ error: "id requerido" }, { status: 400 });
  const [ministerio, imagenCheck] = await Promise.all([
    prisma.ministerio.findUnique({
      where: { id: Number(id) },
      omit: { imagen: true },
      include: {
        _count: { select: { solicitud_items: { where: validCredentialWhere() } } },
        iglesia: { select: { zona_id: true, subzona_id: true } },
        cargos: { select: { cargo_id: true } },
        candidato_detalle: {
          select: {
            fecha_inicio: true,
            fecha_candidato_local: true,
            fecha_candidato_nacional: true,
            notas: true,
          },
        },
      },
    }),
    // Consulta ligera: solo verifica existencia de imagen sin traer el blob completo
    prisma.ministerio.count({
      where: { id: Number(id), imagen: { not: null } },
    }).then((count) => count > 0),
  ]);

  if (!ministerio) {
    return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  }
  if (ministerio.tipo === "CANDIDATO" && ministerio.candidato_detalle?.fecha_inicio) {
    const fechas = calcularFechasCandidatoAlcanzadas(ministerio.candidato_detalle.fecha_inicio);
    const data: {
      fecha_candidato_local?: Date;
      fecha_candidato_nacional?: Date;
    } = {};
    if (fechas.fecha_candidato_local && !ministerio.candidato_detalle.fecha_candidato_local) {
      data.fecha_candidato_local = new Date(`${fechas.fecha_candidato_local}T00:00:00.000Z`);
    }
    if (fechas.fecha_candidato_nacional && !ministerio.candidato_detalle.fecha_candidato_nacional) {
      data.fecha_candidato_nacional = new Date(`${fechas.fecha_candidato_nacional}T00:00:00.000Z`);
    }
    if (Object.keys(data).length) {
      await prisma.candidatoDetalle.updateMany({
        where: {
          ministerio_id: ministerio.id,
          fecha_inicio: ministerio.candidato_detalle.fecha_inicio,
        },
        data,
      });
      ministerio.candidato_detalle.fecha_candidato_local =
        ministerio.candidato_detalle.fecha_candidato_local ?? data.fecha_candidato_local ?? null;
      ministerio.candidato_detalle.fecha_candidato_nacional =
        ministerio.candidato_detalle.fecha_candidato_nacional ?? data.fecha_candidato_nacional ?? null;
    }
  }

  // Desencriptar DNI si existe
  let dni: string | null = null;
  if (ministerio.dni_encrypted) {
    try {
      dni = decrypt(ministerio.dni_encrypted);
    } catch {
      dni = null;
    }
  }

  // Desencriptar NIE si existe
  let nie: string | null = null;
  if (ministerio.nie_encrypted) {
    try {
      nie = decrypt(ministerio.nie_encrypted);
    } catch {
      nie = null;
    }
  }

  return NextResponse.json({
    ...ministerio,
    _count: undefined,
    acreditado: ministerio.activo && ministerio.tipo === "MINISTERIO" && ministerio._count.solicitud_items > 0,
    has_imagen: imagenCheck,
    fecha_nacimiento: ministerio.fecha_nacimiento
      ? new Date(ministerio.fecha_nacimiento).toISOString().split("T")[0]
      : null,
    dni,
    nie,
    dni_encrypted: undefined, // No enviar el dato encriptado al frontend
    nie_encrypted: undefined, // No enviar el dato encriptado al frontend
    cargos: ministerio.cargos.map((c: { cargo_id: number }) => c.cargo_id).join(",") || null,
    fecha_inicio: ministerio.candidato_detalle?.fecha_inicio
      ? new Date(ministerio.candidato_detalle.fecha_inicio).toISOString().split("T")[0]
      : null,
    fecha_candidato_local: ministerio.candidato_detalle?.fecha_candidato_local
      ? new Date(ministerio.candidato_detalle.fecha_candidato_local).toISOString().split("T")[0]
      : null,
    fecha_candidato_nacional: ministerio.candidato_detalle?.fecha_candidato_nacional
      ? new Date(ministerio.candidato_detalle.fecha_candidato_nacional).toISOString().split("T")[0]
      : null,
    notas: ministerio.candidato_detalle?.notas || null,
  });
}

// Actualizar ministerio
export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await requireGestionMinisteriosPermission(req, "editar", {
    allowZoneScopedEdit: true,
  });
  if (denied) return denied;

  const { id } = await params;
  const scope = await resolverAlcanceZona(req);
  const data = await req.json();
  const {
    nombre,
    apellidos,
    alias,
    dni,
    nie,
    iglesia_id,
    codigo,
    estado_id,
    aprob,
    telefono,
    email,
    fecha_nacimiento,
    direccion_particular,
    tipo,
    // Campos de candidato
    fecha_inicio,
    fase_referencia,
    fecha_referencia,
    notas,
  } = data;

  if (!nombre || !iglesia_id || !estado_id) {
    const faltantes: string[] = [];
    if (!nombre) faltantes.push("Nombre");
    if (!iglesia_id) faltantes.push("Iglesia");
    if (!estado_id) faltantes.push("Estado");
    return NextResponse.json(
      { error: `Faltan campos obligatorios: ${faltantes.join(", ")}` },
      { status: 400 }
    );
  }
  if (scope) {
    const [actual, destino] = await Promise.all([
      prisma.ministerio.findUnique({
        where: { id: Number(id) },
        select: { iglesia: { select: { zona_id: true, subzona_id: true } } },
      }),
      prisma.iglesia.findUnique({
        where: { id: Number(iglesia_id) },
        select: { zona_id: true, subzona_id: true },
      }),
    ]);
    const actualEnAmbito =
      actual &&
      actual.iglesia.zona_id === scope.zonaId;
    const destinoEnAmbito =
      destino && destino.zona_id === scope.zonaId;
    if (!actualEnAmbito || !destinoEnAmbito) {
      return NextResponse.json(
        { error: "Ministerio fuera de tu zona" },
        { status: 403 }
      );
    }
  }

  // Validar y encriptar DNI si se proporciona
  let dniEncrypted: string | null = null;
  let dniNormalizado: string | null = null;
  if (dni) {
    const dniResult = validarDNI(dni);
    if (!dniResult.valid) {
      return NextResponse.json({ error: dniResult.error }, { status: 400 });
    }
    dniNormalizado = dniResult.normalized;
    dniEncrypted = encrypt(dniNormalizado);
  }

  if (dniNormalizado) {
    try {
      const ministerioExistente = await buscarDniDuplicado(
        dniNormalizado,
        Number(id)
      );
      if (ministerioExistente !== null) {
        return NextResponse.json(
          { error: "Ya existe otra persona registrada con ese DNI" },
          { status: 409 }
        );
      }
    } catch (error) {
      console.error(
        `[PUT /api/ministerios/${id}] Error al comprobar DNI duplicado:`,
        error
      );
      return NextResponse.json(
        { error: "No se pudo comprobar si el DNI ya está registrado" },
        { status: 500 }
      );
    }
  }

  // Validar y encriptar NIE si se proporciona
  let nieEncrypted: string | null = null;
  if (nie) {
    const nieResult = validarNIE(nie);
    if (!nieResult.valid) {
      return NextResponse.json({ error: nieResult.error }, { status: 400 });
    }
    nieEncrypted = encrypt(nieResult.normalized);
  }

  // Para ministerios, código es obligatorio
  if (tipo === "MINISTERIO" && !codigo) {
    return NextResponse.json(
      { error: "El código es obligatorio para ministerios" },
      { status: 400 }
    );
  }

  const ministerioAntes = await prisma.ministerio.findUnique({
    where: { id: Number(id) },
    select: {
      nombre: true,
      apellidos: true,
      alias: true,
      codigo: true,
      tipo: true,
      aprob: true,
      estado: { select: { id: true, nombre: true } },
      iglesia: {
        select: {
          id: true,
          nombre: true,
          zona: { select: { codigo: true } },
        },
      },
    },
  });
  if (!ministerioAntes) {
    return NextResponse.json({ error: "Ministerio no encontrado" }, { status: 404 });
  }

  let fechasCandidato: ReturnType<typeof calcularFechasCandidato> | null = null;
  if (tipo === "CANDIDATO") {
    const fase = fase_referencia ?? "ENSAYISTA";
    const fecha = fecha_referencia ?? fecha_inicio;
    if (
      typeof fecha !== "string" ||
      typeof fase !== "string" ||
      !(FASES_CANDIDATO as readonly string[]).includes(fase)
    ) {
      return NextResponse.json(
        { error: "Debe indicar una fecha válida y la etapa a la que corresponde" },
        { status: 400 }
      );
    }
    try {
      fechasCandidato = calcularFechasCandidato(fecha, fase as FaseFechaCandidato);
    } catch {
      return NextResponse.json({ error: "La fecha de inicio no es válida" }, { status: 400 });
    }
    const hoy = obtenerFechaHoy();
    if (fecha > hoy) {
      return NextResponse.json(
        { error: "La fecha de referencia de la etapa no puede estar en el futuro" },
        { status: 400 }
      );
    }
    if (fechasCandidato.fecha_inicio > hoy) {
      return NextResponse.json(
        { error: "La fecha calculada de inicio como Ensayista no puede estar en el futuro" },
        { status: 400 }
      );
    }
  }

  const fechaNacimiento = fecha_nacimiento ? new Date(fecha_nacimiento) : null;
  if (fechaNacimiento && Number.isNaN(fechaNacimiento.getTime())) {
    return NextResponse.json(
      { error: "La fecha de nacimiento no es válida" },
      { status: 400 }
    );
  }
  if (direccion_particular && direccion_particular.length > 255) {
    return NextResponse.json(
      { error: "La dirección particular no puede superar los 255 caracteres" },
      { status: 400 }
    );
  }

  const codigoSolicitado = tipo === "MINISTERIO" ? codigo : null;
  const transaccion = prisma.$transaction(async (tx) => {
    const ministerioActual = await tx.ministerio.findUnique({
      where: { id: Number(id) },
      select: {
        codigo: true,
        iglesia_id: true,
        iglesia: {
          select: {
            nombre: true,
            zona: { select: { codigo: true } },
          },
        },
      },
    });
    if (!ministerioActual) {
      throw new Error(`No se encontró el ministerio con id ${id}`);
    }

    const iglesiaDestino = await tx.iglesia.findUnique({
      where: { id: Number(iglesia_id) },
      select: {
        nombre: true,
        zona: { select: { codigo: true } },
      },
    });
    if (!iglesiaDestino) {
      throw new Error(`No se encontró la iglesia con id ${iglesia_id}`);
    }

    const iglesiaNueva = ministerioActual.iglesia_id !== Number(iglesia_id)
      ? iglesiaDestino
      : null;

    const codigoFinal = tipo === "CANDIDATO"
      ? generarCodigoCandidato(iglesiaDestino.zona.codigo, Number(id))
      : codigoSolicitado;
    if (codigoSolicitado) {
      if (
        codigoSolicitado !== ministerioActual.codigo &&
        codigoSolicitado.endsWith("0000")
      ) {
        return {
          error: "El número incremental del código debe empezar en 0001",
          codigo: null,
        };
      }

      const codigoExistente = await tx.ministerio.findFirst({
        where: {
          codigo: codigoSolicitado,
          NOT: { id: Number(id) },
        },
        select: { id: true },
      });

      if (codigoExistente) {
        return {
          error: `El código ${codigoSolicitado} ya está asignado a otra persona`,
          codigo: null,
        };
      }
    }

    if (tipo === "CANDIDATO" && codigoFinal) {
      const codigoExistente = await tx.ministerio.findFirst({
        where: {
          OR: [{ codigo: codigoFinal }, { username: codigoFinal }],
          NOT: { id: Number(id) },
        },
        select: { id: true },
      });
      if (codigoExistente) {
        return {
          error: `El código ${codigoFinal} ya está asignado a otra persona`,
          codigo: null,
        };
      }
    }

    await tx.ministerio.update({
      where: { id: Number(id) },
      data: {
        nombre,
        apellidos: apellidos || null,
        alias: alias || null,
        dni_encrypted: dniEncrypted,
        nie_encrypted: nieEncrypted,
        iglesia_id,
        codigo: codigoFinal,
        username: tipo === "CANDIDATO" ? codigoFinal : undefined,
        estado_id,
        tipo: tipo || "MINISTERIO",
        aprob: aprob || null,
        telefono: telefono || null,
        email: email || null,
        fecha_nacimiento: fechaNacimiento,
        direccion_particular: direccion_particular || null,
      },
    });

    if (ministerioActual.codigo !== codigoFinal) {
      await tx.ministerioHistorico.create({
        data: {
          ministerio_id: Number(id),
          campo: "Código",
          valor_anterior: ministerioActual.codigo,
          valor_nuevo: codigoFinal,
        },
      });
    }

    if (iglesiaNueva) {
      await tx.ministerioHistorico.create({
        data: {
          ministerio_id: Number(id),
          campo: "Cambio de iglesia",
          valor_anterior: `[${ministerioActual.iglesia.zona.codigo.toUpperCase()}] ${ministerioActual.iglesia.nombre}`,
          valor_nuevo: `[${iglesiaNueva.zona.codigo.toUpperCase()}] ${iglesiaNueva.nombre}`,
        },
      });
    }

    if (tipo === "CANDIDATO" && fechasCandidato) {
      const fechasAlcanzadas = calcularFechasCandidatoAlcanzadas(
        fechasCandidato.fecha_inicio
      );
      await tx.candidatoDetalle.upsert({
        where: { ministerio_id: Number(id) },
        create: {
          ministerio_id: Number(id),
          fecha_inicio: new Date(`${fechasCandidato.fecha_inicio}T00:00:00.000Z`),
          fecha_candidato_local: fechasAlcanzadas.fecha_candidato_local
            ? new Date(`${fechasAlcanzadas.fecha_candidato_local}T00:00:00.000Z`)
            : null,
          fecha_candidato_nacional: fechasAlcanzadas.fecha_candidato_nacional
            ? new Date(`${fechasAlcanzadas.fecha_candidato_nacional}T00:00:00.000Z`)
            : null,
          notas: notas || null,
        },
        update: {
          fecha_inicio: new Date(`${fechasCandidato.fecha_inicio}T00:00:00.000Z`),
          fecha_candidato_local: fechasAlcanzadas.fecha_candidato_local
            ? new Date(`${fechasAlcanzadas.fecha_candidato_local}T00:00:00.000Z`)
            : null,
          fecha_candidato_nacional: fechasAlcanzadas.fecha_candidato_nacional
            ? new Date(`${fechasAlcanzadas.fecha_candidato_nacional}T00:00:00.000Z`)
            : null,
          notas: notas || null,
        },
      });
    }

    return { error: null, codigo: codigoFinal };
  });
  let resultado;
  try {
    resultado = await transaccion;
  } catch (error) {
    if (!esConflictoUnico(error)) throw error;
    return NextResponse.json(
      { error: `El código ${codigoSolicitado} ya está asignado a otra persona` },
      { status: 409 }
    );
  }

  if (resultado.error) {
    return NextResponse.json({ error: resultado.error }, { status: 409 });
  }

  const ministerioDespues = await prisma.ministerio.findUnique({
    where: { id: Number(id) },
    select: {
      nombre: true,
      apellidos: true,
      alias: true,
      codigo: true,
      tipo: true,
      aprob: true,
      estado: { select: { id: true, nombre: true } },
      iglesia: {
        select: {
          id: true,
          nombre: true,
          zona: { select: { codigo: true } },
        },
      },
    },
  });
  if (!ministerioDespues) {
    throw new Error(`No se encontró el ministerio actualizado con id ${id}`);
  }

  const etiquetaIglesia = (iglesia: typeof ministerioAntes.iglesia) =>
    `[${iglesia.zona.codigo.toUpperCase()}] ${iglesia.nombre}`;
  const cambios = {
    ...(ministerioAntes.nombre !== ministerioDespues.nombre
      ? {
          nombre: {
            anterior: ministerioAntes.nombre,
            nuevo: ministerioDespues.nombre,
          },
        }
      : {}),
    ...(ministerioAntes.apellidos !== ministerioDespues.apellidos
      ? {
          apellidos: {
            anterior: ministerioAntes.apellidos,
            nuevo: ministerioDespues.apellidos,
          },
        }
      : {}),
    ...(ministerioAntes.alias !== ministerioDespues.alias
      ? {
          alias: {
            anterior: ministerioAntes.alias,
            nuevo: ministerioDespues.alias,
          },
        }
      : {}),
    ...(ministerioAntes.codigo !== ministerioDespues.codigo
      ? {
          codigo: {
            anterior: ministerioAntes.codigo,
            nuevo: ministerioDespues.codigo,
          },
        }
      : {}),
    ...(ministerioAntes.tipo !== ministerioDespues.tipo
      ? {
          tipo: {
            anterior: ministerioAntes.tipo === "CANDIDATO" ? "Candidato" : "Ministerio",
            nuevo: ministerioDespues.tipo === "CANDIDATO" ? "Candidato" : "Ministerio",
          },
        }
      : {}),
    ...(ministerioAntes.estado.id !== ministerioDespues.estado.id
      ? {
          estado: {
            anterior: ministerioAntes.estado.nombre,
            nuevo: ministerioDespues.estado.nombre,
          },
        }
      : {}),
    ...(ministerioAntes.iglesia.id !== ministerioDespues.iglesia.id ||
    ministerioAntes.iglesia.nombre !== ministerioDespues.iglesia.nombre ||
    ministerioAntes.iglesia.zona.codigo !== ministerioDespues.iglesia.zona.codigo
      ? {
          iglesia: {
            anterior: etiquetaIglesia(ministerioAntes.iglesia),
            nuevo: etiquetaIglesia(ministerioDespues.iglesia),
          },
        }
      : {}),
    ...(ministerioAntes.aprob !== ministerioDespues.aprob
      ? {
          aprob: {
            anterior:
              ministerioAntes.aprob === null ? null : String(ministerioAntes.aprob),
            nuevo:
              ministerioDespues.aprob === null ? null : String(ministerioDespues.aprob),
          },
        }
      : {}),
  };

  await registrarAuditoria(req, {
    accion: "EDITAR",
    entidad: tipo === "CANDIDATO" ? "Candidato" : "Ministerio",
    entidadId: id,
    resumen: `Actualizó ${tipo === "CANDIDATO" ? "el candidato" : "el ministerio"} ${nombre}${apellidos ? ` ${apellidos}` : ""}`,
    campos: Object.keys(data),
    identificacion: [
      [ministerioDespues.nombre, ministerioDespues.apellidos].filter(Boolean).join(" "),
      ministerioDespues.codigo ? `Código ${ministerioDespues.codigo}` : null,
    ].filter(Boolean).join(" · "),
    cambios,
  });

  return NextResponse.json({
    ok: true,
    codigo: resultado.codigo,
    codigo_reasignado: false,
  });
}

// Soft delete ministerio por id
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await requireGestionMinisteriosPermission(req, "borrar");
  if (denied) return denied;

  const { id } = await params;
  if (!id) {
    return NextResponse.json({ error: "ID requerido" }, { status: 400 });
  }

  const numId = Number(id);
  const scope = await resolverAlcanceZona(req);
  if (scope) {
    const ministerio = await prisma.ministerio.findFirst({
      where: {
        id: numId,
        iglesia: {
          zona_id: scope.zonaId,
        },
      },
      select: { id: true },
    });
    if (!ministerio) {
      return NextResponse.json(
        { error: "Ministerio fuera de tu zona o subzona" },
        { status: 403 }
      );
    }
  }

  // Soft delete: poner activo en false
  await prisma.ministerio.update({
    where: { id: numId },
    data: { activo: false },
  });

  await registrarAuditoria(req, {
    accion: "BAJA",
    entidad: "Ministerio",
    entidadId: numId,
    resumen: `Desactivó el ministerio con ID ${numId}`,
    campos: ["activo"],
    detalles: { activo: false },
  });

  return NextResponse.json({ success: true });
}
