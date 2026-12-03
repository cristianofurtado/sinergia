import "server-only";

export type SecurityEventLevel = "info" | "warn" | "error";

const SECRET_KEY_PATTERN = /(token|secret|password|authorization|cookie|credential|api[-_]?key|access[-_]?key)/i;
const JWT_OR_BEARER_PATTERN = /(Bearer\s+[A-Za-z0-9\-._~+/]+=*|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})/g;

/**
 * Neutraliza caracteres de controle e quebras de linha contra Log Injection (CWE-117).
 */
export function sanitizeLogText(value: unknown, maxLen = 300): string {
  const raw = typeof value === "string" ? value : String(value ?? "");
  const cleaned = raw
    .replace(/[\r\n\t\x00-\x1f\x7f]/g, " ")
    .replace(JWT_OR_BEARER_PATTERN, "[REDACTED]")
    .trim();
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen)}…` : cleaned;
}

/**
 * Mascara chaves sensíveis e valores secretos antes de emitir logs (CWE-532).
 */
function redactObject(input: Record<string, unknown>, depth = 0): Record<string, unknown> {
  if (depth > 3) return { truncated: true };
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(input)) {
    if (SECRET_KEY_PATTERN.test(key)) {
      out[key] = "[REDACTED]";
      continue;
    }
    if (val === null || val === undefined) {
      out[key] = val;
    } else if (typeof val === "string") {
      out[key] = sanitizeLogText(val);
    } else if (typeof val === "number" || typeof val === "boolean") {
      out[key] = val;
    } else if (Array.isArray(val)) {
      out[key] = val.slice(0, 20).map((item) =>
        typeof item === "string" ? sanitizeLogText(item, 120) : typeof item === "number" || typeof item === "boolean" ? item : "[OBJECT]"
      );
    } else if (typeof val === "object") {
      out[key] = redactObject(val as Record<string, unknown>, depth + 1);
    }
  }
  return out;
}

export function logSecurityEvent(params: {
  level?: SecurityEventLevel;
  event: string;
  correlationId?: string;
  actorId?: string;
  ip?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown>;
}) {
  const entry = {
    timestamp: new Date().toISOString(),
    level: params.level ?? "info",
    event: sanitizeLogText(params.event, 80),
    ...(params.correlationId ? { correlationId: sanitizeLogText(params.correlationId, 64) } : {}),
    ...(params.actorId ? { actorId: sanitizeLogText(params.actorId, 64) } : {}),
    ...(params.ip ? { ip: sanitizeLogText(params.ip, 64) } : {}),
    ...(params.userAgent ? { userAgent: sanitizeLogText(params.userAgent, 180) } : {}),
    ...(params.metadata ? { metadata: redactObject(params.metadata) } : {}),
  };

  const line = JSON.stringify(entry);
  if (entry.level === "error") {
    console.error(line);
  } else if (entry.level === "warn") {
    console.warn(line);
  } else {
    console.info(line);
  }
}
