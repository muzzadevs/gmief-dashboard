import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSuperAdmin } from "@/lib/adminPermissions";
import { registrarAuditoria } from "@/lib/auditoria";

export async function GET(request: Request) {
  const denied = requireSuperAdmin(request);
  if (denied) return denied;

  const [usuarios, modulos, permisos, asignaciones] = await Promise.all([
    prisma.ministerio.findMany({
      where: { activo: true },
      select: { id: true, nombre: true, apellidos: true, username: true },
      orderBy: [{ nombre: "asc" }, { apellidos: "asc" }],
    }),
    prisma.modulo.findMany({
      where: { activo: true },
      select: { id: true, nombre: true },
      orderBy: [{ orden: "asc" }, { nombre: "asc" }],
    }),
    prisma.permiso.findMany({
      select: { id: true, clave: true, nombre: true },
      orderBy: [{ orden: "asc" }, { nombre: "asc" }],
    }),
    prisma.permisoEspecial.findMany({
      where: { ministerio: { activo: true } },
      select: {
        id: true,
        ministerio: { select: { id: true, nombre: true, apellidos: true, username: true } },
        modulo: { select: { id: true, nombre: true } },
        permiso: { select: { id: true, clave: true, nombre: true } },
      },
      orderBy: [{ ministerio: { nombre: "asc" } }, { modulo: { orden: "asc" } }],
    }),
  ]);

  return NextResponse.json({
    ok: true,
    data: { usuarios, modulos, permisos, asignaciones },
  });
}

export async function POST(request: Request) {
  const denied = requireSuperAdmin(request);
  if (denied) return denied;

  const body = await request.json();
  const ministerioId = Number(body?.ministerioId);
  const moduloId = Number(body?.moduloId);
  const permisoId = Number(body?.permisoId);
  if (
    !Number.isSafeInteger(ministerioId) ||
    ministerioId < 1 ||
    !Number.isSafeInteger(moduloId) ||
    moduloId < 1 ||
    !Number.isSafeInteger(permisoId) ||
    permisoId < 1
  ) {
    return NextResponse.json({ ok: false, error: "Selecciona un usuario, módulo y permiso válidos" }, { status: 400 });
  }

  const [usuario, modulo, permiso] = await Promise.all([
    prisma.ministerio.findFirst({
      where: { id: ministerioId, activo: true },
      select: { id: true, nombre: true, apellidos: true },
    }),
    prisma.modulo.findFirst({
      where: { id: moduloId, activo: true },
      select: { id: true, nombre: true },
    }),
    prisma.permiso.findUnique({
      where: { id: permisoId },
      select: { id: true, clave: true, nombre: true },
    }),
  ]);
  if (!usuario || !modulo || !permiso) {
    return NextResponse.json({ ok: false, error: "El usuario, módulo o permiso no existe o no está disponible" }, { status: 404 });
  }

  const existing = await prisma.permisoEspecial.findUnique({
    where: {
      ministerio_id_modulo_id_permiso_id: { ministerio_id: ministerioId, modulo_id: moduloId, permiso_id: permisoId },
    },
    select: { id: true },
  });
  if (existing) {
    return NextResponse.json({ ok: true, data: existing });
  }

  const asignacion = await prisma.permisoEspecial.create({
    data: { ministerio_id: ministerioId, modulo_id: moduloId, permiso_id: permisoId },
    select: { id: true },
  });
  const nombreUsuario = [usuario.nombre, usuario.apellidos].filter(Boolean).join(" ");

  await registrarAuditoria(request, {
    accion: "ASIGNAR",
    entidad: "Permisos especiales",
    entidadId: asignacion.id,
    identificacion: nombreUsuario,
    resumen: `Añadió el permiso ${permiso.nombre} al módulo ${modulo.nombre} para ${nombreUsuario}`,
    campos: ["permiso", "módulo", "usuario"],
  });

  return NextResponse.json({ ok: true, data: asignacion }, { status: 201 });
}
