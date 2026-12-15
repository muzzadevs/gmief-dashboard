import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import {
  PERMISOS_EDITAR_POR_ZONA,
  type JwtPayload,
  type PermisosResueltos,
} from "@/types/auth";
import { prisma } from "@/lib/prisma";

// ── Constantes ──

export const DEFAULT_PASSWORD = "filadelfiaconecta";
export const JWT_EXPIRATION = "2d";
export const COOKIE_NAME = "fc_auth_token";
export const COOKIE_MAX_AGE = 60 * 60 * 24 * 7; // 7 días en segundos
const BCRYPT_ROUNDS = 10;

export interface ZonaScope {
  zonaId: number;
}

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET no está configurada en las variables de entorno.");
  }
  return secret;
}

// ── Password hashing ──

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

// ── JWT ──

export function generateToken(payload: Omit<JwtPayload, "iat" | "exp">): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: JWT_EXPIRATION });
}

export function verifyToken(token: string): JwtPayload | null {
  try {
    return jwt.verify(token, getJwtSecret()) as JwtPayload;
  } catch {
    return null;
  }
}

// ── Super admin check ──

export function isSuperAdminCredentials(username: string, password: string): boolean {
  const configuredUsername = process.env.SUPERADMIN_USERNAME?.trim();
  const configuredPassword = process.env.SUPERADMIN_PASSWORD;
  return Boolean(
    configuredUsername &&
    configuredPassword &&
    username.toUpperCase() === configuredUsername.toUpperCase() &&
    password === configuredPassword
  );
}

// ── Resolver permisos de un ministerio ──

export async function resolverPermisos(ministerioId: number): Promise<PermisosResueltos> {
  const merged: PermisosResueltos = {};

  const [cargos, permisosEspeciales] = await Promise.all([
    prisma.ministerioCargo.findMany({
      where: { ministerio_id: ministerioId },
      select: { cargo_id: true },
    }),
    prisma.permisoEspecial.findMany({
      where: { ministerio_id: ministerioId },
      select: {
        modulo_id: true,
        permiso: { select: { clave: true } },
      },
    }),
  ]);
  const cargoIds = cargos.map((cargo) => cargo.cargo_id);

  if (cargoIds.length > 0) {
    const rolCargos = await prisma.rolCargo.findMany({
      where: { cargo_id: { in: cargoIds } },
      select: { rol_id: true },
    });
    const rolIds = [...new Set(rolCargos.map((rolCargo) => rolCargo.rol_id))];

    if (rolIds.length > 0) {
      const asignaciones = await prisma.rolModuloPermiso.findMany({
        where: { rol_id: { in: rolIds } },
        include: {
          permiso: { select: { clave: true } },
        },
      });

      for (const asignacion of asignaciones) {
        if (!merged[asignacion.modulo_id]) {
          merged[asignacion.modulo_id] = [];
        }
        if (!merged[asignacion.modulo_id].includes(asignacion.permiso.clave)) {
          merged[asignacion.modulo_id].push(asignacion.permiso.clave);
        }
      }
    }
  }

  for (const permiso of permisosEspeciales) {
    if (!merged[permiso.modulo_id]) {
      merged[permiso.modulo_id] = [];
    }
    if (!merged[permiso.modulo_id].includes(permiso.permiso.clave)) {
      merged[permiso.modulo_id].push(permiso.permiso.clave);
    }
  }

  return merged;
}

export async function resolverAlcanceZona(request: Request): Promise<ZonaScope | null> {
  const cookieToken = request.headers
    .get("cookie")
    ?.split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(`${COOKIE_NAME}=`))
    ?.slice(COOKIE_NAME.length + 1);
  const authHeader = request.headers.get("authorization");
  const bearerToken = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7)
    : null;
  const payload = verifyToken(cookieToken || bearerToken || "");

  if (!payload || payload.isSuperAdmin || payload.ministerioId === null) {
    return null;
  }

  const modulo = await prisma.modulo.findFirst({
    where: { href: "/modulos/gestion-ministerios" },
    select: { id: true },
  });
  if (!modulo) {
    throw new Error("No se encontró el módulo de Gestión de Ministerios.");
  }

  const permisos = await resolverPermisos(payload.ministerioId);
  if (!permisos[modulo.id]?.some((clave) => PERMISOS_EDITAR_POR_ZONA.includes(clave))) {
    return null;
  }

  const ministerio = await prisma.ministerio.findUnique({
    where: { id: payload.ministerioId },
    select: { iglesia: { select: { zona_id: true } } },
  });

  if (!ministerio) {
    throw new Error("No se encontró el ministerio del usuario autenticado.");
  }

  return { zonaId: ministerio.iglesia.zona_id };
}

export async function ministerioDentroDeAlcance(
  scope: ZonaScope | null,
  ministerioId: number
): Promise<boolean> {
  if (!scope) return true;

  const ministerio = await prisma.ministerio.findFirst({
    where: {
      id: ministerioId,
      iglesia: { zona_id: scope.zonaId },
    },
    select: { id: true },
  });
  return ministerio !== null;
}

// ── Generar username para candidatos ──

/**
 * Genera el código/username temporal para un candidato.
 * Formato: CODIGOZONA + C + ID_EN_BD
 */
export function generarCodigoCandidato(codigoZona: string, idBdd: number): string {
  return `${codigoZona.toUpperCase()}C${idBdd}`;
}

// ── Cookie helpers ──

export function buildAuthCookie(token: string): string {
  const isProduction = process.env.NODE_ENV === "production";
  const parts = [
    `${COOKIE_NAME}=${token}`,
    `Path=/`,
    `Max-Age=${COOKIE_MAX_AGE}`,
    `SameSite=Lax`,
    `HttpOnly`,
  ];
  if (isProduction) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export function buildClearAuthCookie(): string {
  const isProduction = process.env.NODE_ENV === "production";
  const parts = [`${COOKIE_NAME}=`, "Path=/", "Max-Age=0", "SameSite=Lax", "HttpOnly"];
  if (isProduction) parts.push("Secure");
  return parts.join("; ");
}
