import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCredencialesAccess, ministeriosSolicitablesWhere } from "@/lib/credencialesPermissions";
import { compararCargos } from "@/lib/cargos";
import { ministerioMatchesSearch } from "@/lib/search";

// GET: Buscar ministerios solicitables y obtener las iglesias del alcance del usuario
export async function GET(req: Request) {
  try {
    const access = await getCredencialesAccess(req, "solicitar");
    if ("denied" in access) return access.denied;

    const { zonaId } = access;
    const query = new URL(req.url).searchParams.get("q") ?? "";
    const buscarWhere = ministeriosSolicitablesWhere(zonaId);

    const [ministerios, ministeriosConImagen, iglesias] = await Promise.all([
      prisma.ministerio.findMany({
        where: buscarWhere,
        select: {
          id: true,
          nombre: true,
          apellidos: true,
          alias: true,
          codigo: true,
          iglesia_id: true,
          iglesia: {
            select: {
              nombre: true,
              zona: { select: { nombre: true, codigo: true } },
            },
          },
          cargos: {
            select: {
              cargo: { select: { cargo: true } },
            },
          },
        },
        orderBy: [{ nombre: "asc" }, { apellidos: "asc" }, { id: "asc" }],
      }),
      // Sub-consulta ligera: solo IDs con imagen
      prisma.ministerio.findMany({
        where: { ...buscarWhere, imagen: { not: null } },
        select: { id: true },
      }),
      prisma.iglesia.findMany({
        where: zonaId === null ? {} : { zona_id: zonaId },
        select: { id: true, nombre: true, zona: { select: { codigo: true } } },
        orderBy: [{ nombre: "asc" }, { id: "asc" }],
      }),
    ]);

    const imagenIds = new Set(ministeriosConImagen.map((m) => m.id));

    const result = ministerios
      .filter((m) => ministerioMatchesSearch(m, query))
      .map((m) => ({
        id: m.id,
        nombre: m.nombre,
        apellidos: m.apellidos,
        alias: m.alias,
        codigo: m.codigo,
        has_imagen: imagenIds.has(m.id),
        iglesia_id: m.iglesia_id,
        iglesia_nombre: m.iglesia.nombre,
        zona_nombre: m.iglesia.zona.nombre,
        zona_codigo: m.iglesia.zona.codigo.toUpperCase(),
        cargos: m.cargos.map((c) => c.cargo.cargo).sort(compararCargos),
      }));

    return NextResponse.json({
      ok: true,
      data: result,
      iglesias: iglesias.map((iglesia) => ({
        id: iglesia.id,
        nombre: zonaId === null
          ? `[${iglesia.zona.codigo.toUpperCase()}] ${iglesia.nombre}`
          : iglesia.nombre,
      })),
    });
  } catch (error) {
    console.error("[GET /api/ministerios/buscar] Error:", error);
    return NextResponse.json(
      { ok: false, error: "Error al buscar ministerios" },
      { status: 500 }
    );
  }
}
