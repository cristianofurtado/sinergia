import "server-only";
import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { eq, and, gt, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { sessions, users, auditLogs } from "@/db/schema";
import { logSecurityEvent } from "@/lib/logger";

export type UserRole = "pendente" | "colaborador" | "admin" | "bloqueado";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  role: UserRole;
  sessionId: string;
  sessionCreatedAt: string;
}

export const SESSION_COOKIE_NAME = "ep_session";
export const HOST_SESSION_COOKIE_NAME = "__Host-ep_session";
export const OAUTH_COOKIE_NAME = "ep_oauth_state";
export const HOST_OAUTH_COOKIE_NAME = "__Host-ep_oauth_state";
export const IDLE_COOKIE_NAME = "ep_idle";
export const HOST_IDLE_COOKIE_NAME = "__Host-ep_idle";

export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 dias (expiração absoluta)
export const IDLE_TTL_MS = 1000 * 60 * 60 * 12; // 12 horas (expiração por inatividade)
export const REAUTH_WINDOW_MS = 1000 * 60 * 30; // 30 minutos para ações críticas

export function getAuthCookieNames(https: boolean) {
  return https
    ? {
        session: HOST_SESSION_COOKIE_NAME,
        oauth: HOST_OAUTH_COOKIE_NAME,
        idle: HOST_IDLE_COOKIE_NAME,
      }
    : {
        session: SESSION_COOKIE_NAME,
        oauth: OAUTH_COOKIE_NAME,
        idle: IDLE_COOKIE_NAME,
      };
}

function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET?.trim();
  if (!secret || secret.length < 16) {
    throw new Error("AUTH_SECRET ausente ou muito curto.");
  }
  return secret;
}

export function hashToken(token: string): string {
  return crypto.createHmac("sha256", getAuthSecret()).update(token).digest("hex");
}

function legacySha256(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function signPayload(payloadJson: string): string {
  const sig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(payloadJson)
    .digest("base64url");
  const data = Buffer.from(payloadJson, "utf8").toString("base64url");
  return `${data}.${sig}`;
}

export function verifySignedPayload<T>(signedValue: string): T | null {
  const parts = signedValue.split(".");
  if (parts.length !== 2) return null;
  const [dataB64, sigB64] = parts;
  try {
    const payloadJson = Buffer.from(dataB64, "base64url").toString("utf8");
    const expectedSig = crypto
      .createHmac("sha256", getAuthSecret())
      .update(payloadJson)
      .digest("base64url");
    const a = Buffer.from(sigB64);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }
    return JSON.parse(payloadJson) as T;
  } catch {
    return null;
  }
}

export function isAdminEmail(email: string): boolean {
  const raw = process.env.ADMIN_EMAILS ?? "";
  const admins = raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return admins.includes(email.trim().toLowerCase());
}

export async function getSessionUser(): Promise<SessionUser | null> {
  if (!process.env.TURSO_DATABASE_URL?.trim()) return null;

  const cookieStore = await cookies();
  const headerStore = await headers();
  const isHttps = headerStore.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase() === "https";

  const token = isHttps
    ? cookieStore.get(HOST_SESSION_COOKIE_NAME)?.value
    : cookieStore.get(HOST_SESSION_COOKIE_NAME)?.value ?? cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!token) return null;

  const db = getDb();
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const hashes = process.env.AUTH_SECRET?.trim()
    ? [hashToken(token), legacySha256(token)]
    : [legacySha256(token)];

  const rows = await db
    .select({
      sessionId: sessions.id,
      sessionCreatedAt: sessions.createdAt,
      id: users.id,
      email: users.email,
      name: users.name,
      avatarUrl: users.avatarUrl,
      role: users.role,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(inArray(sessions.tokenHash, hashes), gt(sessions.expiresAt, nowIso)))
    .limit(1);

  const row = rows[0];
  if (!row || row.role === "bloqueado") return null;

  // Verificação de expiração por inatividade (AUTH-04)
  const idleRaw = isHttps
    ? cookieStore.get(HOST_IDLE_COOKIE_NAME)?.value
    : cookieStore.get(HOST_IDLE_COOKIE_NAME)?.value ?? cookieStore.get(IDLE_COOKIE_NAME)?.value;

  if (idleRaw) {
    const idlePayload = verifySignedPayload<{ sid: string; lastSeen: number }>(idleRaw);
    if (
      !idlePayload ||
      idlePayload.sid !== row.sessionId ||
      typeof idlePayload.lastSeen !== "number" ||
      nowMs - idlePayload.lastSeen > IDLE_TTL_MS
    ) {
      return null;
    }
  } else {
    const createdMs = Date.parse(row.sessionCreatedAt);
    if (!Number.isFinite(createdMs) || nowMs - createdMs > IDLE_TTL_MS) {
      return null;
    }
  }

  return row;
}

export async function createUserSession(
  userId: string
): Promise<{ sessionId: string; token: string; expiresAt: Date; idleCookieValue: string }> {
  const db = getDb();
  const sessionId = crypto.randomUUID();
  const token = crypto.randomBytes(32).toString("base64url");
  const nowMs = Date.now();
  const expiresAt = new Date(nowMs + SESSION_TTL_MS);
  await db.insert(sessions).values({
    id: sessionId,
    userId,
    tokenHash: hashToken(token),
    expiresAt: expiresAt.toISOString(),
    createdAt: new Date(nowMs).toISOString(),
  });
  const idleCookieValue = signPayload(JSON.stringify({ sid: sessionId, lastSeen: nowMs }));
  return { sessionId, token, expiresAt, idleCookieValue };
}

export async function revokeSessionByToken(token: string): Promise<void> {
  if (!process.env.TURSO_DATABASE_URL?.trim() || !token) return;
  const db = getDb();
  const hashes = process.env.AUTH_SECRET?.trim()
    ? [hashToken(token), legacySha256(token)]
    : [legacySha256(token)];
  await db.delete(sessions).where(inArray(sessions.tokenHash, hashes));
}

export async function revokeAllUserSessions(userId: string): Promise<void> {
  if (!process.env.TURSO_DATABASE_URL?.trim() || !userId) return;
  const db = getDb();
  await db.delete(sessions).where(eq(sessions.userId, userId));
}

export function isRecentAuth(sessionCreatedAt: string): boolean {
  const createdMs = Date.parse(sessionCreatedAt);
  if (!Number.isFinite(createdMs)) return false;
  return Date.now() - createdMs <= REAUTH_WINDOW_MS;
}

export async function logAudit(params: {
  actorId: string;
  action: "login" | "logout" | "login_failed" | "upload" | "download" | "rename" | "delete" | "role_change";
  targetType: "file" | "user" | "session";
  targetId: string;
  metadata?: Record<string, unknown>;
}) {
  logSecurityEvent({
    level: params.action === "login_failed" ? "warn" : "info",
    event: `audit.${params.action}`,
    actorId: params.actorId,
    metadata: {
      targetType: params.targetType,
      targetId: params.targetId,
      ...(params.metadata ?? {}),
    },
  });

  if (!process.env.TURSO_DATABASE_URL?.trim()) return;
  const db = getDb();
  await db.insert(auditLogs).values({
    id: crypto.randomUUID(),
    actorId: params.actorId,
    action: params.action,
    targetType: params.targetType,
    targetId: params.targetId,
    metadataJson: params.metadata ? JSON.stringify(params.metadata) : null,
    createdAt: new Date().toISOString(),
  });
}

export function canAccessPainel(role: UserRole): boolean {
  return role === "colaborador" || role === "admin";
}
