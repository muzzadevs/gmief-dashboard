import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSuperAdmin } from "@/lib/adminPermissions";
import { registrarAuditoria } from "@/lib/auditoria";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = requireSuperAdmin(request);
  if (denied) return denied;

  const { id } = await params;
  const asignacionId = Number(id);
  if (!Number.isSafeInteger(asignacionId) || asignacionId < 1) {
    return NextResponse.json({ ok: false, error: "Asignación no válida" }, { status: 400 });
  }

  const asignacion = await prisma.permisoEspecial.findUnique({
    where: { id: asignacionId },
    select: {
      id: true,
      ministerio: { select: { nombre: true, apellidos: true } },
      modulo: { select: { nombre: true } },
      permiso: { select: { nombre: true } },
    },
  });
  if (!asignacion) {
    return NextResponse.json({ ok: false, error: "Asignación no encontrada" }, { status: 404 });
  }

  await prisma.permisoEspecial.delete({ where: { id: asignacionId } });
  const nombreUsuario = [asignacion.ministerio.nombre, asignacion.ministerio.apellidos]
    .filter(Boolean)
    .join(" ");

  await registrarAuditoria(request, {
    accion: "ELIMINAR",
    entidad: "Permisos especiales",
    entidadId: asignacion.id,
    identificacion: nombreUsuario,
    resumen: `Quitó el permiso ${asignacion.permiso.nombre} del módulo ${asignacion.modulo.nombre} a ${nombreUsuario}`,
    campos: ["permiso", "módulo", "usuario"],
  });

  return NextResponse.json({ ok: true });
}
