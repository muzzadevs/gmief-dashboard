import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { COOKIE_NAME, resolverPermisos, verifyToken } from "@/lib/auth";
import {
  AsistenteIaError,
  parseAssistantConversation,
  responderPreguntaAsistente,
} from "@/lib/asistenteIa";

export const runtime = "nodejs";

function logRequest(
  level: "info" | "warn" | "error",
  event: string,
  requestId: string,
  details: Record<string, string | number | boolean | null | undefined> = {}
): void {
  const entry = JSON.stringify({
    component: "asistente-ia-api",
    event,
    requestId,
    timestamp: new Date().toISOString(),
    ...details,
  });
  if (level === "error") console.error(entry);
  else if (level === "warn") console.warn(entry);
  else console.info(entry);
}

function getToken(request: Request): string | null {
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
  return cookieToken || bearerToken || null;
}

export async function POST(request: Request) {
  const requestId = randomUUID();
  const requestStartedAt = Date.now();
  logRequest("info", "request.received", requestId, {
    method: request.method,
    contentLength: Number(request.headers.get("content-length") || 0),
  });

  const token = getToken(request);
  const payload = token ? verifyToken(token) : null;
  if (!payload) {
    logRequest("warn", "authorization.failed", requestId, { reason: "invalid_session" });
    return NextResponse.json(
      { ok: false, error: "NO_AUTH", requestId },
      { status: 401 }
    );
  }
  logRequest("info", "authorization.session_valid", requestId, {
    isSuperAdmin: payload.isSuperAdmin,
  });

  try {
    const modulo = await prisma.modulo.findFirst({
      where: { href: "/modulos/asistente-ia", activo: true },
      select: { id: true },
    });
    if (!modulo) {
      logRequest("error", "authorization.module_missing", requestId);
      return NextResponse.json(
        { ok: false, error: "MÓDULO_NO_CONFIGURADO", requestId },
        { status: 503 }
      );
    }

    if (!payload.isSuperAdmin) {
      if (!payload.ministerioId) {
        logRequest("warn", "authorization.denied", requestId, { reason: "missing_user_id" });
        return NextResponse.json(
          { ok: false, error: "SIN_PERMISOS", requestId },
          { status: 403 }
        );
      }
      const ministerio = await prisma.ministerio.findUnique({
        where: { id: payload.ministerioId },
        select: { activo: true },
      });
      if (!ministerio?.activo) {
        logRequest("warn", "authorization.denied", requestId, { reason: "inactive_user" });
        return NextResponse.json(
          { ok: false, error: "SIN_PERMISOS", requestId },
          { status: 403 }
        );
      }
      const permisos = await resolverPermisos(payload.ministerioId);
      if (!permisos[modulo.id]?.includes("ver")) {
        logRequest("warn", "authorization.denied", requestId, { reason: "missing_module_permission" });
        return NextResponse.json(
          { ok: false, error: "SIN_PERMISOS", requestId },
          { status: 403 }
        );
      }
    }
    logRequest("info", "authorization.succeeded", requestId, {
      isSuperAdmin: payload.isSuperAdmin,
    });

    const contentLength = Number(request.headers.get("content-length") || "0");
    if (contentLength > 8_000) {
      logRequest("warn", "request.rejected", requestId, {
        reason: "body_too_large",
        contentLength,
      });
      return NextResponse.json(
        { ok: false, error: "PREGUNTA_DEMASIADO_LARGA", requestId },
        { status: 413 }
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      logRequest("warn", "request.rejected", requestId, { reason: "invalid_json" });
      return NextResponse.json(
        { ok: false, error: "JSON_INVALIDO", requestId },
        { status: 400 }
      );
    }
    if (
      typeof body !== "object" ||
      body === null ||
      !("question" in body) ||
      typeof body.question !== "string"
    ) {
      logRequest("warn", "request.rejected", requestId, { reason: "invalid_question_shape" });
      return NextResponse.json(
        { ok: false, error: "PREGUNTA_INVALIDA", requestId },
        { status: 400 }
      );
    }

    const question = body.question.trim();
    if (!question || question.length > 1_500) {
      logRequest("warn", "request.rejected", requestId, {
        reason: question ? "question_too_long" : "empty_question",
        questionLength: question.length,
      });
      return NextResponse.json(
        { ok: false, error: "PREGUNTA_INVALIDA", requestId },
        { status: 400 }
      );
    }

    const history =
      "history" in body
        ? parseAssistantConversation(body.history)
        : [];
    if (history === null) {
      logRequest("warn", "request.rejected", requestId, {
        reason: "invalid_conversation_history",
      });
      return NextResponse.json(
        { ok: false, error: "HISTORIAL_INVALIDO", requestId },
        { status: 400 }
      );
    }

    logRequest("info", "request.question_accepted", requestId, {
      questionLength: question.length,
      historyMessageCount: history.length,
    });
    const result = await responderPreguntaAsistente(question, requestId, history);
    logRequest("info", "request.completed", requestId, {
      durationMs: Date.now() - requestStartedAt,
      resultCount: result.resultCount,
    });
    return NextResponse.json({ ok: true, ...result, requestId });
  } catch (error) {
    if (error instanceof AsistenteIaError) {
      logRequest("error", "request.failed", requestId, {
        durationMs: Date.now() - requestStartedAt,
        status: error.status,
        errorName: error.name,
        errorCode: error.code,
        errorMessage: error.message,
      });
      return NextResponse.json(
        { ok: false, error: error.message, code: error.code, requestId },
        { status: error.status }
      );
    }
    logRequest("error", "request.unexpected_error", requestId, {
      durationMs: Date.now() - requestStartedAt,
      errorName: error instanceof Error ? error.name : "UnknownError",
      errorCode:
        typeof error === "object" && error !== null && "code" in error &&
        typeof error.code === "string"
          ? error.code
          : undefined,
      stack: error instanceof Error ? error.stack?.slice(0, 2_000) : undefined,
    });
    return NextResponse.json(
      { ok: false, error: "No se pudo completar la consulta.", requestId },
      { status: 500 }
    );
  }
}
