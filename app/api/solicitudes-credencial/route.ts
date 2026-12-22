import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import {
  getCredencialesAccess,
  ministeriosSolicitablesWhere,
  requireCredencialesPermission,
} from "@/lib/credencialesPermissions";
import { registrarAuditoria } from "@/lib/auditoria";
import { attachmentImageType, MAX_ATTACHMENT_BYTES, MAX_ATTACHMENTS, MAX_ATTACHMENTS_TOTAL_BYTES, MAX_CREDENTIAL_REQUEST_BYTES, MAX_MINISTERIOS_PER_SOLICITUD } from "@/lib/credentialAttachments";
import { etiquetaSolicitanteCredencial, solicitanteCredencialSelect } from "@/lib/solicitanteCredencial";

class SolicitudInputError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

async function readLimitedBody(req: Request) {
  const length = Number(req.headers.get("content-length"));
  if (length > MAX_CREDENTIAL_REQUEST_BYTES) throw new SolicitudInputError("Los adjuntos superan el límite de la solicitud", 413);
  const reader = req.body?.getReader();
  if (!reader) throw new SolicitudInputError("Faltan los datos de la solicitud");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_CREDENTIAL_REQUEST_BYTES) {
        await reader.cancel();
        throw new SolicitudInputError("Los adjuntos superan el límite de la solicitud", 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, size);
}

async function parseSolicitud(req: Request) {
  const contentType = req.headers.get("content-type") || "";
  const body = await readLimitedBody(req);
  let ministerio_ids: unknown;
  let notas: unknown;
  let files: File[] = [];
  try {
    if (contentType.startsWith("multipart/form-data;")) {
      const form = await new Request(req.url, { method: "POST", headers: { "content-type": contentType }, body }).formData();
      const ids = form.get("ministerio_ids");
      ministerio_ids = typeof ids === "string" ? JSON.parse(ids) : null;
      notas = form.get("notas");
      const entries = form.getAll("adjuntos");
      if (entries.some((entry) => typeof entry === "string")) throw new Error("Invalid attachment");
      files = entries as File[];
    } else if (contentType.startsWith("application/json")) {
      const json = JSON.parse(body.toString("utf8"));
      ministerio_ids = json?.ministerio_ids;
      notas = json?.notas;
    } else {
      throw new SolicitudInputError("Formato de solicitud no admitido", 415);
    }
  } catch (error) {
    if (error instanceof SolicitudInputError) throw error;
    throw new SolicitudInputError("Los datos de la solicitud no son válidos");
  }

  if (!Array.isArray(ministerio_ids) || ministerio_ids.length === 0 ||
      ministerio_ids.some((id) => !Number.isSafeInteger(id) || id < 1) ||
      new Set(ministerio_ids).size !== ministerio_ids.length) {
    throw new SolicitudInputError("Debe seleccionar ministerios válidos, sin duplicados");
  }
  if (ministerio_ids.length > MAX_MINISTERIOS_PER_SOLICITUD) throw new SolicitudInputError(`Se permiten hasta ${MAX_MINISTERIOS_PER_SOLICITUD} ministerios por solicitud`);
  if (notas != null && (typeof notas !== "string" || notas.length > 500)) throw new SolicitudInputError("Las notas no son válidas");
  if (files.length > MAX_ATTACHMENTS) throw new SolicitudInputError(`Se permiten hasta ${MAX_ATTACHMENTS} adjuntos`);
  if (files.some((file) => !file.size || file.size > MAX_ATTACHMENT_BYTES)) throw new SolicitudInputError("Cada imagen debe tener contenido y no superar 8 MB");
  if (files.reduce((total, file) => total + file.size, 0) > MAX_ATTACHMENTS_TOTAL_BYTES) throw new SolicitudInputError("Los adjuntos no pueden superar 12 MB en total");

  const adjuntos = await Promise.all(files.map(async (file) => {
    const contenido = Buffer.from(await file.arrayBuffer());
    const tipo = attachmentImageType(contenido);
    if (!tipo) throw new SolicitudInputError("Solo se admiten imágenes JPG, PNG o WebP válidas");
    return { tipo, contenido };
  }));
  return { ministerio_ids: ministerio_ids as number[], notas: notas as string | null | undefined, adjuntos };
}

// GET: Cola de expedición o historial del usuario autenticado.
export async function GET(req: Request) {
  try {
    if (new URL(req.url).searchParams.get("vista") === "propias") {
      const access = await getCredencialesAccess(req, "solicitar");
      if ("denied" in access) return access.denied;

      const solicitudes = await prisma.solicitudCredencial.findMany({
        where: { solicitante_clave: access.solicitante.solicitante_clave },
        select: {
          id: true,
          fecha: true,
          estado: true,
          motivo_denegacion: true,
          items: { select: { expedida: true } },
        },
        orderBy: [{ fecha: "desc" }, { id: "desc" }],
      });

      return NextResponse.json({
        ok: true,
        data: solicitudes.map(({ items, ...solicitud }) => ({
          ...solicitud,
          total_items: items.length,
          items_expedidos: items.filter((item) => item.expedida).length,
        })),
      }, { headers: { "Cache-Control": "private, no-store" } });
    }

    const denied = await requireCredencialesPermission(req, "crear");
    if (denied) return denied;

    const solicitudes = await prisma.solicitudCredencial.findMany({
      where: { estado: { in: ["PENDIENTE", "EN_PROCESO"] }, items: { some: { expedida: false } } },
      select: {
        id: true,
        fecha: true,
        estado: true,
        notas: true,
        ...solicitanteCredencialSelect,
        items: {
          include: {
            ministerio: {
              select: {
                id: true,
                nombre: true,
                apellidos: true,
                alias: true,
                codigo: true,
              },
            },
          },
        },
      },
      orderBy: [
        { estado: "asc" }, // PENDIENTE first, then EN_PROCESO, then COMPLETADA
        { fecha: "desc" },
      ],
    });

    const result = solicitudes.map((s) => ({
      id: s.id,
      fecha: s.fecha,
      estado: s.estado,
      notas: s.notas,
      solicitante: etiquetaSolicitanteCredencial(s),
      total_items: s.items.length,
      items_expedidos: s.items.filter((i) => i.expedida).length,
      items: s.items.map((i) => ({
        id: i.id,
        ministerio_id: i.ministerio_id,
        expedida: i.expedida,
        fecha_expedicion: i.fecha_expedicion,
        ministerio_nombre: i.ministerio.nombre,
        ministerio_apellidos: i.ministerio.apellidos,
        ministerio_alias: i.ministerio.alias,
        ministerio_codigo: i.ministerio.codigo,
      })),
    }));

    return NextResponse.json({ ok: true, data: result }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("[GET /api/solicitudes-credencial] Error:", error);
    return NextResponse.json(
      { ok: false, error: "Error al obtener solicitudes" },
      { status: 500 }
    );
  }
}

// POST: Crear nueva solicitud con ministerios seleccionados
export async function POST(req: Request) {
  try {
    const access = await getCredencialesAccess(req, "solicitar");
    if ("denied" in access) return access.denied;

    const { ministerio_ids, notas, adjuntos } = await parseSolicitud(req);

    // Aplicar los mismos criterios que en el listado de solicitud.
    const ministerios = await prisma.ministerio.findMany({
      where: {
        id: { in: ministerio_ids.map(Number) },
        ...ministeriosSolicitablesWhere(access.zonaId),
      },
      select: { id: true },
    });

    if (ministerios.length !== ministerio_ids.length) {
      return NextResponse.json(
        { ok: false, error: "Algunos ministerios seleccionados no están disponibles para esta solicitud" },
        { status: 400 }
      );
    }

    const solicitud = await prisma.$transaction(async (tx) => {
      const creada = await tx.solicitudCredencial.create({
        data: {
          ...access.solicitante,
          notas: notas || null,
          adjuntos: { create: adjuntos },
          items: {
            create: ministerio_ids.map((id) => ({
              ministerio_id: id,
              numero_credencial: `IEF-${randomBytes(8).toString("hex").toUpperCase()}`,
              token_verificacion: randomBytes(16).toString("hex").toUpperCase(),
            })),
          },
        },
        select: { id: true },
      });

      await registrarAuditoria(req, {
        accion: "CREAR",
        entidad: "Solicitud de credenciales",
        entidadId: creada.id,
        resumen: `Creó una solicitud de credenciales con ${ministerio_ids.length} persona(s)`,
        campos: ["ministerio_ids", "notas", "adjuntos"],
        detalles: { cantidad_personas: ministerio_ids.length, cantidad_adjuntos: adjuntos.length },
      }, tx);

      return creada;
    });

    return NextResponse.json({ ok: true, data: solicitud }, { status: 201 });
  } catch (error) {
    if (error instanceof SolicitudInputError) return NextResponse.json({ ok: false, error: error.message }, { status: error.status });
    console.error("[POST /api/solicitudes-credencial] Error:", error);
    return NextResponse.json(
      { ok: false, error: "Error al crear solicitud" },
      { status: 500 }
    );
  }
}
