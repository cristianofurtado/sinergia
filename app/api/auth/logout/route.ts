import { NextRequest, NextResponse } from "next/server";
import {
  HOST_IDLE_COOKIE_NAME,
  HOST_SESSION_COOKIE_NAME,
  IDLE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  getSessionUser,
  logAudit,
  revokeSessionByToken,
} from "@/lib/auth";
import { logSecurityEvent } from "@/lib/logger";
import {
  getCanonicalOrigin,
  getRequestIp,
  isHttpsRequest,
  verifyCsrfToken,
  verifySameOrigin,
} from "@/lib/security";

export async function POST(request: NextRequest) {
  const origin = getCanonicalOrigin(request);
  const https = isHttpsRequest(request);
  const ip = getRequestIp(request);

  if (!verifySameOrigin(request)) {
    logSecurityEvent({
      level: "warn",
      event: "security.csrf_rejected",
      ip,
      metadata: { endpoint: "/api/auth/logout", reason: "origin_mismatch" },
    });
    return NextResponse.json({ error: "Origem não autorizada" }, { status: 403 });
  }

  const token = https
    ? request.cookies.get(HOST_SESSION_COOKIE_NAME)?.value
    : request.cookies.get(HOST_SESSION_COOKIE_NAME)?.value ??
      request.cookies.get(SESSION_COOKIE_NAME)?.value;

  const user = await getSessionUser();

  if (user) {
    let providedCsrf = request.headers.get("x-csrf-token");
    if (!providedCsrf) {
      const ct = request.headers.get("content-type")?.toLowerCase() ?? "";
      if (ct.includes("application/x-www-form-urlencoded") || ct.includes("multipart/form-data")) {
        const formData = await request.formData().catch(() => null);
        const field = formData?.get("_csrf");
        if (typeof field === "string") providedCsrf = field;
      }
    }

    if (!verifyCsrfToken(user.sessionId, providedCsrf)) {
      logSecurityEvent({
        level: "warn",
        event: "security.csrf_rejected",
        actorId: user.id,
        ip,
        metadata: { endpoint: "/api/auth/logout", reason: "invalid_csrf_token" },
      });
      return NextResponse.json({ error: "Token anti-CSRF inválido" }, { status: 403 });
    }
  }

  if (token) {
    await revokeSessionByToken(token);
  }
  if (user) {
    await logAudit({
      actorId: user.id,
      action: "logout",
      targetType: "session",
      targetId: user.sessionId,
      metadata: { ip },
    });
  }

  const response = NextResponse.redirect(new URL("/login", origin), { status: 303 });
  for (const name of [
    SESSION_COOKIE_NAME,
    HOST_SESSION_COOKIE_NAME,
    IDLE_COOKIE_NAME,
    HOST_IDLE_COOKIE_NAME,
  ]) {
    response.cookies.set(name, "", {
      httpOnly: true,
      secure: name.startsWith("__Host-") ? true : https,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
  }
  return response;
}
