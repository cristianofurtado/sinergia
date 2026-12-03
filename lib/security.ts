import "server-only";
import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

const ALLOWED_LOCAL_ORIGINS = new Set([
  "http://localhost:3000",
  "http://127.0.0.1:3000",
]);

const ALLOWED_PRODUCTION_HOSTS = new Set([
  "energiaprospectar.com.br",
  "www.energiaprospectar.com.br",
]);

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: string | null | undefined): value is string {
  return typeof value === "string" && UUID_REGEX.test(value.trim());
}

export function isHttpsRequest(request: NextRequest): boolean {
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (proto === "https") return true;
  if (proto === "http") return false;
  return request.nextUrl.protocol === "https:";
}

export function getRequestIp(request: NextRequest): string | null {
  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;
  const xff = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (xff) return xff;
  return request.headers.get("x-real-ip")?.trim() ?? null;
}

/**
 * Resolve a origem canônica da aplicação sem confiar cegamente em cabeçalhos Host arbitrários.
 */
export function getCanonicalOrigin(request: NextRequest): string {
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim().toLowerCase();
  const host = (forwardedHost || request.headers.get("host") || request.nextUrl.host).toLowerCase();
  const hostname = host.split(":")[0];

  if (ALLOWED_PRODUCTION_HOSTS.has(hostname)) {
    return `https://${hostname}`;
  }

  const vercelUrl = process.env.VERCEL_URL?.trim().toLowerCase();
  if (vercelUrl && host === vercelUrl) {
    return `https://${vercelUrl}`;
  }

  const origin = request.nextUrl.origin;
  if (ALLOWED_LOCAL_ORIGINS.has(origin)) {
    return origin;
  }

  if (process.env.NODE_ENV !== "production" && (hostname === "localhost" || hostname === "127.0.0.1")) {
    return `http://${host}`;
  }

  return "https://energiaprospectar.com.br";
}

function getAllowedRequestOrigins(request: NextRequest): Set<string> {
  const allowed = new Set<string>([
    "https://energiaprospectar.com.br",
    "https://www.energiaprospectar.com.br",
    getCanonicalOrigin(request),
  ]);
  const vercelUrl = process.env.VERCEL_URL?.trim().toLowerCase();
  if (vercelUrl) {
    allowed.add(`https://${vercelUrl}`);
  }
  if (process.env.NODE_ENV !== "production" || ALLOWED_LOCAL_ORIGINS.has(request.nextUrl.origin)) {
    allowed.add("http://localhost:3000");
    allowed.add("http://127.0.0.1:3000");
    allowed.add(request.nextUrl.origin);
  }
  return allowed;
}

/**
 * Valida Origin/Referer em mutações autenticadas por cookie (AUTH-06 / API-08).
 */
export function verifySameOrigin(request: NextRequest): boolean {
  const allowedOrigins = getAllowedRequestOrigins(request);
  const originHeader = request.headers.get("origin")?.trim();
  if (originHeader) {
    return allowedOrigins.has(originHeader);
  }
  const refererHeader = request.headers.get("referer")?.trim();
  if (refererHeader) {
    try {
      const refOrigin = new URL(refererHeader).origin;
      return allowedOrigins.has(refOrigin);
    } catch {
      return false;
    }
  }
  return false;
}

function getCsrfSecret(): string {
  const secret = process.env.AUTH_SECRET?.trim();
  if (!secret || secret.length < 16) {
    throw new Error("AUTH_SECRET ausente ou muito curto.");
  }
  return secret;
}

export function deriveCsrfToken(sessionId: string): string {
  return crypto
    .createHmac("sha256", getCsrfSecret())
    .update(`csrf:${sessionId}`)
    .digest("base64url");
}

export function verifyCsrfToken(sessionId: string, providedToken: string | null | undefined): boolean {
  if (!providedToken || !sessionId) return false;
  try {
    const expected = deriveCsrfToken(sessionId);
    const a = Buffer.from(providedToken.trim(), "utf8");
    const b = Buffer.from(expected, "utf8");
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export type JsonParseResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: 400 | 413 | 415; error: string };

/**
 * Lê e valida JSON com verificação de Content-Type (415), teto de tamanho (413)
 * e rejeição estrita de campos desconhecidos (anti-mass assignment / A10:2025).
 */
export async function readValidatedJson<T extends Record<string, unknown>>(
  request: NextRequest,
  options: { maxBytes?: number; allowedKeys: readonly string[] }
): Promise<JsonParseResult<T>> {
  const maxBytes = options.maxBytes ?? 64 * 1024;
  const contentType = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "";
  if (contentType !== "application/json") {
    return { ok: false, status: 415, error: "Content-Type deve ser application/json." };
  }

  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const declaredLen = Number(contentLengthHeader);
    if (!Number.isFinite(declaredLen) || declaredLen > maxBytes) {
      return { ok: false, status: 413, error: "Tamanho da requisição excede o limite permitido." };
    }
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return { ok: false, status: 400, error: "Corpo da requisição ilegível." };
  }

  if (Buffer.byteLength(rawText, "utf8") > maxBytes) {
    return { ok: false, status: 413, error: "Tamanho da requisição excede o limite permitido." };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, status: 400, error: "JSON inválido." };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, status: 400, error: "Payload JSON deve ser um objeto." };
  }

  const allowed = new Set(options.allowedKeys);
  const record = parsed as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (!allowed.has(key)) {
      return { ok: false, status: 400, error: `Campo não permitido: ${key}` };
    }
  }

  return { ok: true, data: record as T };
}

export function applyPrivateApiHeaders<T extends NextResponse>(response: T): T {
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Cache-Control", "no-store, private, max-age=0");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}
