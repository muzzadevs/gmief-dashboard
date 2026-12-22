import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { decrypt } from "@/lib/encryption";
import { requireCredencialesPermission } from "@/lib/credencialesPermissions";
import { compararCargos } from "@/lib/cargos";
import { etiquetaSolicitanteCredencial } from "@/lib/solicitanteCredencial";

// GET: Obtener solicitud con detalle completo de ministerios
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await requireCredencialesPermission(req, "crear");
  if (denied) return denied;

  const { id } = await params;
  try {
    const solicitud = await prisma.solicitudCredencial.findUnique({
      where: { id: Number(id) },
      include: {
        adjuntos: { select: { id: true }, orderBy: { id: "asc" } },
        items: {
          include: {
            ministerio: {
              select: {
                id: true,
                nombre: true,
                apellidos: true,
                alias: true,
                codigo: true,
                dni_encrypted: true,
                nie_encrypted: true,
                iglesia: {
                  include: {
                    zona: { select: { nombre: true, codigo: true } },
                  },
                },
                cargos: {
                  include: {
                    cargo: { select: { cargo: true } },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!solicitud) {
      return NextResponse.json(
        { ok: false, error: "Solicitud no encontrada" },
        { status: 404 }
      );
    }

    // Obtener IDs de ministerios que tienen imagen (sin traer el blob)
    const ministerioIds = solicitud.items.map((item) => item.ministerio_id);
    const ministeriosConImagen = await prisma.ministerio.findMany({
      where: { id: { in: ministerioIds }, imagen: { not: null } },
      select: { id: true },
    });
    const imagenIds = new Set(ministeriosConImagen.map((m) => m.id));

    const result = {
      id: solicitud.id,
      fecha: solicitud.fecha,
      estado: solicitud.estado,
      motivo_denegacion: solicitud.motivo_denegacion,
      solicitante: etiquetaSolicitanteCredencial(solicitud),
      notas: solicitud.notas,
      adjuntos: solicitud.adjuntos,
      items: solicitud.items.map((item) => {
        const m = item.ministerio;

        // Decrypt DNI/NIE
        let dni: string | null = null;
        let nie: string | null = null;
        if (m.dni_encrypted) {
          try { dni = decrypt(m.dni_encrypted); } catch { dni = null; }
        }
        if (m.nie_encrypted) {
          try { nie = decrypt(m.nie_encrypted); } catch { nie = null; }
        }

        return {
          id: item.id,
          numero_credencial: item.numero_credencial,
          token_verificacion: item.eliminada_en || (solicitud.estado === "DENEGADA" && !item.expedida) ? null : item.token_verificacion,
          eliminada_en: item.eliminada_en,
          expedida: item.expedida,
          fecha_expedicion: item.fecha_expedicion,
          ministerio: {
            id: m.id,
            nombre: m.nombre,
            apellidos: m.apellidos,
            alias: m.alias,
            codigo: m.codigo,
            dni,
            nie,
            has_imagen: imagenIds.has(m.id),
            iglesia_nombre: m.iglesia.nombre,
            zona_nombre: m.iglesia.zona.nombre,
            zona_codigo: m.iglesia.zona.codigo.toUpperCase(),
            cargos: m.cargos.map((c) => c.cargo.cargo).sort(compararCargos),
          },
        };
      }),
    };

    return NextResponse.json({ ok: true, data: result });
  } catch (error) {
    console.error(`[GET /api/solicitudes-credencial/${id}] Error:`, error);
    return NextResponse.json(
      { ok: false, error: "Error al obtener solicitud" },
      { status: 500 }
    );
  }
}
