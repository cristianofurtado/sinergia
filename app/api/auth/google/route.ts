import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getAuthCookieNames, signPayload } from "@/lib/auth";
import { getRequiredEnv } from "@/lib/env";
import { getCanonicalOrigin, isHttpsRequest } from "@/lib/security";

export async function GET(request: NextRequest) {
  const origin = getCanonicalOrigin(request);
  try {
    const clientId = getRequiredEnv("GOOGLE_CLIENT_ID");
    getRequiredEnv("AUTH_SECRET");
    const redirectUri = `${origin}/api/auth/callback/google`;
    const isReauth = request.nextUrl.searchParams.get("reauth") === "1";

    const state = crypto.randomBytes(24).toString("base64url");
    const codeVerifier = crypto.randomBytes(32).toString("base64url");
    const codeChallenge = crypto
      .createHash("sha256")
      .update(codeVerifier)
      .digest("base64url");

    const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    authUrl.searchParams.set("client_id", clientId);
    authUrl.searchParams.set("redirect_uri", redirectUri);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("scope", "openid email profile");
    authUrl.searchParams.set("state", state);
    authUrl.searchParams.set("code_challenge", codeChallenge);
    authUrl.searchParams.set("code_challenge_method", "S256");
    authUrl.searchParams.set("prompt", isReauth ? "login" : "select_account");
    if (isReauth) {
      authUrl.searchParams.set("max_age", "0");
    }

    const signedCookie = signPayload(
      JSON.stringify({ state, codeVerifier, reauth: isReauth, iat: Date.now() })
    );

    const https = isHttpsRequest(request);
    const cookieNames = getAuthCookieNames(https);
    const response = NextResponse.redirect(authUrl);
    response.cookies.set(cookieNames.oauth, signedCookie, {
      httpOnly: true,
      secure: https,
      sameSite: "lax",
      path: "/",
      maxAge: 600,
    });
    return response;
  } catch (err) {
    console.error("[auth/google] erro de configuracao:", err instanceof Error ? err.message : "unknown");
    return NextResponse.redirect(new URL("/login?error=config", origin));
  }
}
