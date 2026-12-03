import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { getRequiredEnv } from "@/lib/env";
import {
  HOST_OAUTH_COOKIE_NAME,
  IDLE_TTL_MS,
  OAUTH_COOKIE_NAME,
  SESSION_TTL_MS,
  createUserSession,
  getAuthCookieNames,
  isAdminEmail,
  logAudit,
  verifySignedPayload,
  type UserRole,
} from "@/lib/auth";
import { logSecurityEvent } from "@/lib/logger";
import { getCanonicalOrigin, getRequestIp, isHttpsRequest } from "@/lib/security";

interface GoogleTokenResponse {
  access_token?: string;
}

interface GoogleUserInfo {
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}

function redirectWithClearedOauth(url: URL, https: boolean) {
  const res = NextResponse.redirect(url);
  res.cookies.delete(OAUTH_COOKIE_NAME);
  if (https) {
    res.cookies.set(HOST_OAUTH_COOKIE_NAME, "", {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
  }
  return res;
}

export async function GET(request: NextRequest) {
  const origin = getCanonicalOrigin(request);
  const https = isHttpsRequest(request);
  const cookieNames = getAuthCookieNames(https);
  const ip = getRequestIp(request);
  const userAgent = request.headers.get("user-agent");

  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const oauthCookie = https
    ? request.cookies.get(HOST_OAUTH_COOKIE_NAME)?.value
    : request.cookies.get(HOST_OAUTH_COOKIE_NAME)?.value ?? request.cookies.get(OAUTH_COOKIE_NAME)?.value;

  if (!code || !state || !oauthCookie) {
    logSecurityEvent({
      level: "warn",
      event: "auth.login.failure",
      ip,
      userAgent,
      metadata: { reason: "missing_oauth_state" },
    });
    return redirectWithClearedOauth(new URL("/login?error=oauth_state", origin), https);
  }

  const parsedCookie = verifySignedPayload<{
    state: string;
    codeVerifier: string;
    reauth?: boolean;
    iat?: number;
  }>(oauthCookie);

  if (
    !parsedCookie ||
    parsedCookie.state !== state ||
    (typeof parsedCookie.iat === "number" && Date.now() - parsedCookie.iat > 10 * 60 * 1000)
  ) {
    logSecurityEvent({
      level: "warn",
      event: "auth.login.failure",
      ip,
      userAgent,
      metadata: { reason: "oauth_state_mismatch_or_expired" },
    });
    return redirectWithClearedOauth(new URL("/login?error=oauth_mismatch", origin), https);
  }

  try {
    const clientId = getRequiredEnv("GOOGLE_CLIENT_ID");
    const clientSecret = getRequiredEnv("GOOGLE_CLIENT_SECRET");
    const redirectUri = `${origin}/api/auth/callback/google`;

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
        code_verifier: parsedCookie.codeVerifier,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!tokenRes.ok) {
      logSecurityEvent({
        level: "warn",
        event: "auth.login.failure",
        ip,
        userAgent,
        metadata: { reason: "token_exchange_failed", status: tokenRes.status },
      });
      return redirectWithClearedOauth(new URL("/login?error=token_exchange", origin), https);
    }

    const tokenData = (await tokenRes.json()) as GoogleTokenResponse;
    if (!tokenData.access_token) {
      return redirectWithClearedOauth(new URL("/login?error=no_access_token", origin), https);
    }

    const userRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!userRes.ok) {
      logSecurityEvent({
        level: "warn",
        event: "auth.login.failure",
        ip,
        userAgent,
        metadata: { reason: "userinfo_failed", status: userRes.status },
      });
      return redirectWithClearedOauth(new URL("/login?error=userinfo", origin), https);
    }

    const profile = (await userRes.json()) as GoogleUserInfo;
    if (!profile.email || profile.email_verified !== true) {
      logSecurityEvent({
        level: "warn",
        event: "auth.login.failure",
        ip,
        userAgent,
        metadata: { reason: "email_unverified" },
      });
      return redirectWithClearedOauth(new URL("/login?error=email_unverified", origin), https);
    }

    const email = profile.email.trim().toLowerCase();
    const db = getDb();
    const nowIso = new Date().toISOString();
    const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);

    let userId: string;
    let role: UserRole;

    if (existing[0]) {
      userId = existing[0].id;
      role = existing[0].role;
      await db
        .update(users)
        .set({
          name: profile.name?.trim().slice(0, 120) || existing[0].name,
          avatarUrl: profile.picture ?? existing[0].avatarUrl,
          updatedAt: nowIso,
        })
        .where(eq(users.id, userId));
    } else {
      userId = crypto.randomUUID();
      role = isAdminEmail(email) ? "admin" : "pendente";
      await db.insert(users).values({
        id: userId,
        email,
        name: profile.name?.trim().slice(0, 120) || email.split("@")[0],
        avatarUrl: profile.picture ?? null,
        role,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }

    if (role === "bloqueado") {
      await logAudit({
        actorId: userId,
        action: "login_failed",
        targetType: "user",
        targetId: userId,
        metadata: { reason: "blocked", ip },
      });
      return redirectWithClearedOauth(new URL("/login?error=blocked", origin), https);
    }

    const { token, expiresAt, idleCookieValue } = await createUserSession(userId);
    await logAudit({
      actorId: userId,
      action: "login",
      targetType: "session",
      targetId: userId,
      metadata: { ip, reauth: Boolean(parsedCookie.reauth) },
    });

    const destination =
      role === "admin"
        ? "/painel/admin"
        : role === "colaborador"
          ? "/painel"
          : "/aguardando-aprovacao";

    const response = redirectWithClearedOauth(new URL(destination, origin), https);
    response.cookies.set(cookieNames.session, token, {
      httpOnly: true,
      secure: https,
      sameSite: "lax",
      path: "/",
      expires: expiresAt,
      maxAge: Math.floor(SESSION_TTL_MS / 1000),
    });
    response.cookies.set(cookieNames.idle, idleCookieValue, {
      httpOnly: true,
      secure: https,
      sameSite: "lax",
      path: "/",
      maxAge: Math.floor(IDLE_TTL_MS / 1000),
    });
    return response;
  } catch (err) {
    logSecurityEvent({
      level: "error",
      event: "auth.login.error",
      ip,
      userAgent,
      metadata: { message: err instanceof Error ? err.message : "unknown" },
    });
    return redirectWithClearedOauth(new URL("/login?error=internal", origin), https);
  }
}
