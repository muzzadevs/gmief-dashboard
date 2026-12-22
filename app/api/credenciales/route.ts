import { prisma } from "@/lib/prisma";
import { requireCredencialesPermission } from "@/lib/credencialesPermissions";

export async function GET(req: Request) {
  const denied = await requireCredencialesPermission(req, "crear");
  if (denied) return denied;

  const params = new URL(req.url).searchParams;
  const despues = Number(params.get("despues") ?? 0);
  if (!Number.isSafeInteger(despues) || despues < 0) {
    return Response.json({ ok: false, error: "Página no válida" }, { status: 400 });
  }

  const q = params.get("q")?.trim().slice(0, 100);
  const limite = 30;
  const credenciales = await prisma.solicitudCredencialItem.findMany({
    where: {
      expedida: true,
      eliminada_en: null,
      ...(despues ? { id: { lt: despues } } : {}),
      ...(q ? { OR: [
        { numero_credencial: { contains: q } },
        { ministerio: { codigo: { contains: q } } },
        { ministerio: { AND: q.split(/\s+/).map((palabra) => ({ OR: [
          { nombre: { contains: palabra } },
          { apellidos: { contains: palabra } },
          { alias: { contains: palabra } },
        ] })) } },
      ] } : {}),
    },
    orderBy: { id: "desc" },
    take: limite + 1,
    select: {
      id: true, numero_credencial: true, fecha_expedicion: true, caduca_en: true,
      ministerio: { select: { nombre: true, apellidos: true, codigo: true, activo: true, tipo: true } },
    },
  });
  const now = new Date();
  const data = credenciales.slice(0, limite).map(({ ministerio, ...credencial }) => ({
    ...credencial,
    nombre: [ministerio.nombre, ministerio.apellidos].filter(Boolean).join(" "),
    codigo_ministerio: ministerio.codigo,
    estado: !credencial.caduca_en ? "Sin fecha de caducidad" : credencial.caduca_en <= now ? "Caducada"
      : !ministerio.activo || ministerio.tipo !== "MINISTERIO" ? "Titular inactivo" : "Vigente",
  }));
  return Response.json({ ok: true, data, siguiente: credenciales.length > limite ? data.at(-1)?.id : null }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
