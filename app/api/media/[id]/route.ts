import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { files } from "@/db/schema";
import { canAccessPainel, getSessionUser } from "@/lib/auth";
import { parseSafeExternalUrl } from "@/lib/external-links";
import { mustForceAttachment, sanitizeFileName } from "@/lib/file-validation";
import { logSecurityEvent } from "@/lib/logger";
import { getRequestIp, isUuid } from "@/lib/security";
import { safeServerFetch } from "@/lib/ssrf";

export const dynamic = "force-dynamic";

function isAllowedProxyContentType(mimeType: string): boolean {
  const ct = mimeType.split(";")[0].trim().toLowerCase();
  if (ct === "text/html" || ct === "application/xhtml+xml" || ct === "application/javascript" || ct === "text/javascript") {
    return false;
  }
  return (
    ct.startsWith("video/") ||
    ct.startsWith("audio/") ||
    ct.startsWith("image/") ||
    ct === "application/pdf" ||
    ct === "application/octet-stream"
  );
}

/**
 * Endpoint de streaming / proxy seguro para links externos.
 * Oculta a URL de origem e aplica proteção estrita contra SSRF (API-06) e XSS (UPLOAD-04).
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const correlationId = crypto.randomUUID();
  const ip = getRequestIp(request);

  const user = await getSessionUser();
  if (!user) {
    return new NextResponse("Não autenticado", { status: 401 });
  }
  if (!canAccessPainel(user.role)) {
    return new NextResponse("Acesso não autorizado", { status: 403 });
  }

  const { id } = await params;
  if (!isUuid(id)) {
    return new NextResponse("Identificador inválido", { status: 400 });
  }

  const db = getDb();
  const [record] = await db.select().from(files).where(eq(files.id, id)).limit(1);

  if (!record || !record.originalName) {
    return new NextResponse("Conteúdo não encontrado", { status: 404 });
  }

  const targetUrl = parseSafeExternalUrl(record.originalName);
  if (!targetUrl) {
    return new NextResponse("URL de destino inválida", { status: 400 });
  }

  const range = request.headers.get("range");
  const forwardHeaders: Record<string, string> = {
    "User-Agent": "Mozilla/5.0 (compatible; SinergiaSecureProxy/1.0)",
  };
  if (range && /^bytes=\d*-\d*$/i.test(range.trim())) {
    forwardHeaders["Range"] = range.trim();
  }

  try {
    const upstream = await safeServerFetch(targetUrl.toString(), {
      headers: forwardHeaders,
      timeoutMs: 12000,
      maxRedirects: 2,
    });

    const rawCt = upstream.headers.get("content-type") || "application/octet-stream";
    const safeCt = isAllowedProxyContentType(rawCt) ? rawCt : "application/octet-stream";

    const responseHeaders = new Headers();
    responseHeaders.set("Content-Type", safeCt);
    responseHeaders.set("Accept-Ranges", "bytes");
    responseHeaders.set("Cache-Control", "no-store, private, max-age=0");
    responseHeaders.set("X-Content-Type-Options", "nosniff");
    responseHeaders.set("X-Robots-Tag", "noindex, nofollow");

    if (mustForceAttachment(safeCt) || safeCt === "application/octet-stream") {
      const safeTitle = sanitizeFileName(record.title || "arquivo");
      responseHeaders.set("Content-Disposition", `attachment; filename="${safeTitle}"`);
    }

    const contentRange = upstream.headers.get("content-range");
    if (contentRange) {
      responseHeaders.set("Content-Range", contentRange);
    }
    const contentLength = upstream.headers.get("content-length");
    if (contentLength) {
      responseHeaders.set("Content-Length", contentLength);
    }

    const status = upstream.status === 206 || upstream.status === 200 ? upstream.status : 502;
    if (status === 502) {
      await upstream.body?.cancel().catch(() => {});
      return new NextResponse("Conteúdo remoto indisponível", { status: 502 });
    }

    return new NextResponse(upstream.body, {
      status,
      headers: responseHeaders,
    });
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("SSRF_")) {
      logSecurityEvent({
        level: "warn",
        event: "security.ssrf_blocked",
        correlationId,
        actorId: user.id,
        ip,
        metadata: { fileId: id, reason: err.message },
      });
      return new NextResponse("Destino remoto bloqueado por política de segurança", { status: 403 });
    }
    logSecurityEvent({
      level: "error",
      event: "api.error",
      correlationId,
      actorId: user.id,
      ip,
      metadata: { endpoint: "/api/media/[id]", message: err instanceof Error ? err.message : "unknown" },
    });
    return new NextResponse("Erro ao carregar mídia remota", { status: 502 });
  }
}
