import { prisma } from "@/lib/prisma";
import { requireCredencialesPermission } from "@/lib/credencialesPermissions";
import { registrarAuditoria } from "@/lib/auditoria";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireCredencialesPermission(req, "crear");
  if (denied) return denied;

  const id = Number((await params).id);
  const body = await req.json().catch(() => null);
  const motivo = typeof body?.motivo === "string" ? body.motivo.trim() : "";
  if (!Number.isSafeInteger(id) || id < 1 || !motivo || motivo.length > 500) {
    return Response.json({ ok: false, error: "Introduce un motivo de entre 1 y 500 caracteres" }, { status: 400 });
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      // El mismo bloqueo que usa la expedición impide cerrar la solicitud a mitad de una emisión.
      const [solicitud] = await tx.$queryRaw<{ estado: string; motivo_denegacion: string | null }[]>`
        SELECT estado, motivo_denegacion FROM solicitudes_credencial WHERE id = ${id} FOR UPDATE
      `;
      if (!solicitud) return { error: "Solicitud no encontrada", status: 404 } as const;
      if (solicitud.estado === "DENEGADA" && solicitud.motivo_denegacion === motivo) return { anterior: null };
      if (solicitud.estado !== "PENDIENTE" && solicitud.estado !== "EN_PROCESO") {
        return { error: "La solicitud ya está cerrada", status: 409 } as const;
      }
      await tx.solicitudCredencial.update({ where: { id }, data: { estado: "DENEGADA", motivo_denegacion: motivo } });
      return { anterior: solicitud.estado };
    });

    if ("error" in result) return Response.json({ ok: false, error: result.error }, { status: result.status });
    if (result.anterior) {
      await registrarAuditoria(req, {
        accion: "DENEGAR",
        entidad: "SolicitudCredencial",
        entidadId: id,
        resumen: "Denegó la solicitud de credenciales",
        campos: ["estado", "motivo_denegacion"],
        cambios: { estado: { anterior: result.anterior, nuevo: "DENEGADA" } },
      });
    }
    return Response.json({ ok: true, data: { estado: "DENEGADA", motivo_denegacion: motivo } });
  } catch (error) {
    console.error("Error al denegar la solicitud de credenciales:", error);
    return Response.json({ ok: false, error: "No se pudo denegar la solicitud" }, { status: 500 });
  }
}
