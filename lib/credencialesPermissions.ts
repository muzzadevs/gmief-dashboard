import { NextResponse } from "next/server";
import { COOKIE_NAME, resolverPermisos, verifyToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export type CredencialesPermission = "crear" | "solicitar";

type CredencialesAccess = {
  zonaId: number | null;
  solicitante: {
    solicitante_clave: string;
    solicitante_nombre: string;
    solicitante_codigo: string | null;
  };
};

export async function requireCredencialesPermission(
  request: Request,
  permission: CredencialesPermission
): Promise<NextResponse | null> {
  const access = await getCredencialesAccess(request, permission);
  return "denied" in access ? access.denied : null;
}

export async function getCredencialesAccess(
  request: Request,
  permission: CredencialesPermission
): Promise<{ denied: NextResponse } | CredencialesAccess> {
  const cookieToken = request.headers
    .get("cookie")
    ?.split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(`${COOKIE_NAME}=`))
    ?.slice(COOKIE_NAME.length + 1);
  const authorization = request.headers.get("authorization");
  const bearerToken = authorization?.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length)
    : null;
  const token = cookieToken || bearerToken;
  const payload = token ? verifyToken(token) : null;

  if (!payload) {
    return { denied: NextResponse.json({ ok: false, error: "NO_AUTH" }, { status: 401 }) };
  }

  if (payload.isSuperAdmin) {
    return {
      zonaId: null,
      solicitante: {
        solicitante_clave: "admin",
        solicitante_nombre: "Administrador Sistema",
        solicitante_codigo: null,
      },
    };
  }

  if (!payload.ministerioId) {
    return { denied: NextResponse.json({ ok: false, error: "Sin permisos" }, { status: 403 }) };
  }

  const [ministerio, modulo] = await Promise.all([
    prisma.ministerio.findUnique({
      where: { id: payload.ministerioId },
      select: {
        activo: true,
        nombre: true,
        apellidos: true,
        codigo: true,
        iglesia: { select: { zona_id: true } },
      },
    }),
    prisma.modulo.findFirst({
      where: { href: "/modulos/gestor-credenciales", activo: true },
      select: { id: true },
    }),
  ]);

  if (!ministerio?.activo || !modulo) {
    return { denied: NextResponse.json({ ok: false, error: "Sin permisos" }, { status: 403 }) };
  }

  const permisos = await resolverPermisos(payload.ministerioId);
  if (!permisos[modulo.id]?.includes(permission)) {
    return { denied: NextResponse.json({ ok: false, error: "Sin permisos" }, { status: 403 }) };
  }

  return {
    zonaId: ministerio.iglesia.zona_id,
    solicitante: {
      solicitante_clave: `ministerio:${payload.ministerioId}`,
      solicitante_nombre: [ministerio.nombre, ministerio.apellidos].filter(Boolean).join(" ").trim(),
      solicitante_codigo: ministerio.codigo,
    },
  };
}

export function ministeriosSolicitablesWhere(zonaId: number | null) {
  return {
    activo: true,
    tipo: "MINISTERIO",
    ...(zonaId === null ? {} : { iglesia: { zona_id: zonaId } }),
  };
}
