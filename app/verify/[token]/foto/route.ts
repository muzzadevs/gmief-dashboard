import { prisma } from "@/lib/prisma";
import { publicCredentialWhere } from "@/lib/credentialVerification";

const cacheControl = "private, no-store";
const placeholder = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 150"><rect width="120" height="150" fill="#f1f5f9"/><circle cx="60" cy="59" r="23" fill="#94a3b8"/><path d="M22 124a38 33 0 0 1 76 0Z" fill="#94a3b8"/></svg>`;

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const where = publicCredentialWhere(token);
  const item = where && await prisma.solicitudCredencialItem.findFirst({
    where: { ...where, ministerio: { tipo: "MINISTERIO" } },
    select: { ministerio: { select: { imagen: true } } },
  });

  if (!item) return new Response(null, { status: 404, headers: { "Cache-Control": cacheControl } });

  const image = item.ministerio.imagen;
  const signature = image ? Buffer.from(image.subarray(0, 12)) : null;
  let mime: string | null = null;
  if (signature?.subarray(0, 3).toString("hex") === "ffd8ff") mime = "image/jpeg";
  else if (signature?.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") mime = "image/png";
  else if (/^GIF8[79]a$/.test(signature?.toString("ascii", 0, 6) ?? "")) mime = "image/gif";
  else if (signature?.toString("ascii", 0, 4) === "RIFF" && signature.toString("ascii", 8, 12) === "WEBP") mime = "image/webp";

  return new Response(image && mime ? Buffer.from(image) : placeholder, {
    headers: {
      "Content-Type": mime ?? "image/svg+xml",
      "Cache-Control": cacheControl,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
