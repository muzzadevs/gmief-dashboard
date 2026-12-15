import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import {
  getCredencialesAccess,
  ministeriosSolicitablesWhere,
  requireCredencialesPermission,
} from "@/lib/credencialesPermissions";
import { registrarAuditoria } from "@/lib/auditoria";

// GET: Obtener todas las solicitudes con conteo de items
export async function GET(req: Request) {
  const denied = await requireCredencialesPermission(req, "crear");
  if (denied) return denied;

  try {
    const solicitudes = await prisma.solicitudCredencial.findMany({
      include: {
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

    return NextResponse.json({ ok: true, data: result });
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

    const body = await req.json();
    const { ministerio_ids, notas } = body;

    if (!ministerio_ids || !Array.isArray(ministerio_ids) || ministerio_ids.length === 0) {
      return NextResponse.json(
        { ok: false, error: "Debe seleccionar al menos un ministerio" },
        { status: 400 }
      );
    }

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

    const solicitud = await prisma.solicitudCredencial.create({
      data: {
        notas: notas || null,
        items: {
          create: ministerio_ids.map((id: number) => ({
            ministerio_id: Number(id),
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
      entidadId: solicitud.id,
      resumen: `Creó una solicitud de credenciales con ${ministerio_ids.length} persona(s)`,
      campos: ["ministerio_ids", "notas"],
      detalles: { cantidad_personas: ministerio_ids.length },
    });

    return NextResponse.json({ ok: true, data: solicitud }, { status: 201 });
  } catch (error) {
    console.error("[POST /api/solicitudes-credencial] Error:", error);
    return NextResponse.json(
      { ok: false, error: "Error al crear solicitud" },
      { status: 500 }
    );
  }
}
