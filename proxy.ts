import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import jwt from "jsonwebtoken";

const COOKIE_NAME = "fc_auth_token";

/** Rutas que NO requieren autenticación */
const PUBLIC_PATHS = [
  "/",
  "/privacidad",
  "/api/auth/login",
  "/api/auth/logout",
  "/api/login-fotos",
];

/** Prefijos que siempre son públicos */
const PUBLIC_PREFIXES = [
  "/_next",
  "/loginFotos",
  "/faviconFC",
  "/FCLogoTemporal",
];

/** Extensiones de archivo estático que siempre son públicas */
const PUBLIC_EXTENSIONS = [".ico", ".png", ".jpg", ".jpeg", ".svg", ".webp", ".css", ".js", ".map"];

function isPublicRoute(pathname: string): boolean {
  // Rutas exactas públicas
  if (PUBLIC_PATHS.includes(pathname)) return true;
  if (/^\/verify\/[^/]+(?:\/foto)?$/.test(pathname)) return true;

  // Prefijos públicos
  if (PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return true;

  // Extensiones de archivos estáticos
  if (PUBLIC_EXTENSIONS.some((ext) => pathname.endsWith(ext))) return true;

  return false;
}

function isTokenNotExpired(token: string): boolean {
  try {
    const secret = process.env.JWT_SECRET;
    if (!secret) return false;
    jwt.verify(token, secret);
    return true;
  } catch {
    return false;
  }
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Rutas públicas → dejar pasar
  if (isPublicRoute(pathname)) {
    return NextResponse.next();
  }

  // Comprobar cookie de autenticación
  const token = request.cookies.get(COOKIE_NAME)?.value;

  if (!token || !isTokenNotExpired(token)) {
    // Si es una API → responder 401
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { ok: false, error: "NO_AUTH" },
        { status: 401 }
      );
    }

    // Si es una página → redirigir al login
    const loginUrl = new URL("/", request.url);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * The upload endpoint enforces its own authentication and bounded body size.
     * Excluding it avoids Proxy truncating multipart bodies at 10 MB.
     * Match all other paths except static files inside _next.
     * https://nextjs.org/docs/app/building-your-application/routing/middleware#matcher
     */
    "/((?!api/solicitudes-credencial/?$|_next/static|_next/image|favicon.ico).*)",
  ],
};
