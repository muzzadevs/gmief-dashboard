import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireCredencialesPermission } from "@/lib/credencialesPermissions";
import { registrarAuditoria } from "@/lib/auditoria";
import { credentialExpiresAt } from "@/lib/credentialVerification";

// POST: Marcar un item de solicitud como expedido
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await requireCredencialesPermission(req, "crear");
  if (denied) return denied;

  const { id } = await params;
  try {
    const body = await req.json();
    const { item_id } = body;

    if (!item_id) {
      return NextResponse.json(
        { ok: false, error: "item_id es requerido" },
        { status: 400 }
      );
    }

    const solicitudId = Number(id);
    const itemId = Number(item_id);
    if (!Number.isSafeInteger(solicitudId) || solicitudId < 1 || !Number.isSafeInteger(itemId) || itemId < 1) {
      return NextResponse.json({ ok: false, error: "Identificador no válido" }, { status: 400 });
    }

    const result = await prisma.$transaction(async (tx) => {
      // Serializar la expedición de los items de una misma solicitud.
      const [solicitud] = await tx.$queryRaw<{ estado: string }[]>`
        SELECT estado FROM solicitudes_credencial WHERE id = ${solicitudId} FOR UPDATE
      `;
      if (!solicitud) return { error: "Solicitud no encontrada", status: 404 } as const;
      const item = await tx.solicitudCredencialItem.findFirst({
        where: { id: itemId, solicitud_id: solicitudId },
        select: {
          id: true,
          numero_credencial: true,
          token_verificacion: true,
          expedida: true,
          fecha_expedicion: true,
          eliminada_en: true,
          ministerio: { select: { activo: true, tipo: true } },
        },
      });
      if (!item) return { error: "Item no encontrado en esta solicitud", status: 404 } as const;
      if (item.eliminada_en) return { error: "La credencial fue eliminada", status: 409 } as const;
      if (solicitud.estado === "DENEGADA") return { error: "La solicitud está denegada", status: 409 } as const;
      if (!item.ministerio.activo || item.ministerio.tipo !== "MINISTERIO") {
        return { error: "El ministerio no está disponible para expedir una credencial", status: 409 } as const;
      }
      if (item.expedida && item.fecha_expedicion) {
        return { item, fechaExpedicion: item.fecha_expedicion, estado: null };
      }

      const fechaExpedicion = new Date();
      await tx.solicitudCredencialItem.update({
        where: { id: item.id },
        data: { expedida: true, fecha_expedicion: fechaExpedicion, caduca_en: credentialExpiresAt(fechaExpedicion) },
      });
      const pendientes = await tx.solicitudCredencialItem.count({ where: { solicitud_id: solicitudId, expedida: false } });
      const estado = pendientes === 0 ? "COMPLETADA" : "EN_PROCESO";
      await tx.solicitudCredencial.update({ where: { id: solicitudId }, data: { estado } });
      return { item, fechaExpedicion, estado };
    });

    if ("error" in result) {
      return NextResponse.json({ ok: false, error: result.error }, { status: result.status });
    }

    const { item, fechaExpedicion, estado } = result;
    if (estado) {
      await registrarAuditoria(req, {
        accion: "EXPEDIR",
        entidad: "Credencial",
        entidadId: item.id,
        resumen: "Expidió la credencial",
        campos: ["expedida", "fecha_expedicion", "estado"],
        detalles: { solicitud_id: solicitudId, estado_solicitud: estado },
        cambios: {
          expedida: { anterior: item.expedida ? "Sí" : "No", nuevo: "Sí" },
          fecha_expedicion: {
            anterior: item.fecha_expedicion?.toISOString().slice(0, 10) ?? null,
            nuevo: fechaExpedicion.toISOString().slice(0, 10),
          },
        },
      });
    }

    return NextResponse.json({
      ok: true,
      data: {
        numero_credencial: item.numero_credencial,
        token_verificacion: item.token_verificacion,
        fecha_expedicion: fechaExpedicion,
      },
    });
  } catch (error) {
    console.error(`[POST /api/solicitudes-credencial/${id}/expedir] Error:`, error);
    return NextResponse.json(
      { ok: false, error: "Error al expedir credencial" },
      { status: 500 }
    );
  }
}
