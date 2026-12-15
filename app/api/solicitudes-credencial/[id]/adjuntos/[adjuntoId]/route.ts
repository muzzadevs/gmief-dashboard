import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireCredencialesPermission } from "@/lib/credencialesPermissions";

export async function GET(req: Request, { params }: { params: Promise<{ id: string; adjuntoId: string }> }) {
  const denied = await requireCredencialesPermission(req, "crear");
  if (denied) return denied;

  const { id, adjuntoId } = await params;
  const solicitudId = Number(id);
  const attachmentId = Number(adjuntoId);
  if (!Number.isSafeInteger(solicitudId) || solicitudId < 1 || !Number.isSafeInteger(attachmentId) || attachmentId < 1) {
    return NextResponse.json({ ok: false, error: "Identificador no válido" }, { status: 400 });
  }

  const adjunto = await prisma.solicitudCredencialAdjunto.findFirst({
    where: { id: attachmentId, solicitud_id: solicitudId },
    select: { contenido: true, tipo: true },
  });
  if (!adjunto) return NextResponse.json({ ok: false, error: "Adjunto no encontrado" }, { status: 404 });

  return new Response(Buffer.from(adjunto.contenido), {
    headers: {
      "Content-Type": adjunto.tipo,
      "Content-Disposition": "inline",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}
