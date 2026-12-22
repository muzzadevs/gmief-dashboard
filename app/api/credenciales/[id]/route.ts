import { prisma } from "@/lib/prisma";
import { decrypt } from "@/lib/encryption";
import { requireCredencialesPermission } from "@/lib/credencialesPermissions";
import { registrarAuditoria } from "@/lib/auditoria";

type Params = { params: Promise<{ id: string }> };

function decryptOrNull(value: string | null) {
  try { return value ? decrypt(value) : null; } catch { return null; }
}

export async function GET(req: Request, { params }: Params) {
  const denied = await requireCredencialesPermission(req, "crear");
  if (denied) return denied;

  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id < 1) return Response.json({ ok: false, error: "Credencial no válida" }, { status: 400 });
  const item = await prisma.solicitudCredencialItem.findUnique({
    where: { id, expedida: true, eliminada_en: null },
    select: {
      numero_credencial: true, token_verificacion: true, fecha_expedicion: true,
      ministerio: { select: { id: true, nombre: true, apellidos: true, codigo: true, dni_encrypted: true, nie_encrypted: true } },
    },
  });
  if (!item) return Response.json({ ok: false, error: "Credencial no encontrada" }, { status: 404 });
  if (!item.fecha_expedicion) return Response.json({ ok: false, error: "La credencial no tiene fecha de expedición registrada" }, { status: 409 });

  const { ministerio, ...credencial } = item;
  const hasImage = await prisma.ministerio.count({ where: { id: ministerio.id, imagen: { not: null } } });
  return Response.json({ ok: true, data: {
    ...credencial,
    nombre: ministerio.nombre,
    apellidos: ministerio.apellidos,
    dni: decryptOrNull(ministerio.dni_encrypted),
    nie: decryptOrNull(ministerio.nie_encrypted),
    has_imagen: hasImage > 0,
    ministerio_id: ministerio.id,
    codigo_ministerio: ministerio.codigo,
  } }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function DELETE(req: Request, { params }: Params) {
  const denied = await requireCredencialesPermission(req, "crear");
  if (denied) return denied;

  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id < 1) return Response.json({ ok: false, error: "Credencial no válida" }, { status: 400 });
  const { count } = await prisma.solicitudCredencialItem.updateMany({
    where: { id, expedida: true, eliminada_en: null },
    data: { eliminada_en: new Date() },
  });
  if (!count) {
    const item = await prisma.solicitudCredencialItem.findUnique({ where: { id, expedida: true }, select: { eliminada_en: true } });
    if (!item?.eliminada_en) return Response.json({ ok: false, error: "Credencial no encontrada" }, { status: 404 });
  } else {
    await registrarAuditoria(req, {
      accion: "ELIMINAR", entidad: "Credencial", entidadId: id,
      resumen: "Eliminó una credencial expedida", campos: ["eliminada_en"],
    });
  }
  return Response.json({ ok: true });
}
