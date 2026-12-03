import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { files } from "@/db/schema";
import { getSessionUser, logAudit } from "@/lib/auth";
import { extractUrlFromText, parseSafeExternalUrl } from "@/lib/external-links";
import { detectExternalUrlMetadata } from "@/lib/external-links-server";
import type { FileCategory } from "@/lib/file-validation";
import { logSecurityEvent } from "@/lib/logger";
import { deleteR2Object } from "@/lib/r2";
import {
  applyPrivateApiHeaders,
  getRequestIp,
  isUuid,
  readValidatedJson,
  verifyCsrfToken,
  verifySameOrigin,
} from "@/lib/security";

const POST_CATEGORIES = new Set(["auto", "video", "document", "image"]);
const ALL_CATEGORIES = new Set<FileCategory>(["video", "chat", "document", "image", "text"]);

export async function POST(request: NextRequest) {
  const correlationId = crypto.randomUUID();
  const ip = getRequestIp(request);

  try {
    const user = await getSessionUser();
    if (!user) {
      return applyPrivateApiHeaders(NextResponse.json({ error: "Não autenticado" }, { status: 401 }));
    }
    if (user.role !== "admin") {
      return applyPrivateApiHeaders(NextResponse.json({ error: "Acesso negado" }, { status: 403 }));
    }
    if (!verifySameOrigin(request) || !verifyCsrfToken(user.sessionId, request.headers.get("x-csrf-token"))) {
      logSecurityEvent({
        level: "warn",
        event: "security.csrf_rejected",
        correlationId,
        actorId: user.id,
        ip,
        metadata: { endpoint: "/api/admin/files", method: "POST" },
      });
      return applyPrivateApiHeaders(NextResponse.json({ error: "Requisição CSRF inválida" }, { status: 403 }));
    }

    const parsed = await readValidatedJson<{
      title?: unknown;
      textBody?: unknown;
      linkUrl?: unknown;
      category?: unknown;
    }>(request, {
      maxBytes: 64 * 1024,
      allowedKeys: ["title", "textBody", "linkUrl", "category"],
    });
    if (!parsed.ok) {
      return applyPrivateApiHeaders(NextResponse.json({ error: parsed.error }, { status: parsed.status }));
    }

    const body = parsed.data;
    if (body.title !== undefined && typeof body.title !== "string") {
      return applyPrivateApiHeaders(NextResponse.json({ error: "Título inválido" }, { status: 400 }));
    }
    if (body.textBody !== undefined && typeof body.textBody !== "string") {
      return applyPrivateApiHeaders(NextResponse.json({ error: "Texto inválido" }, { status: 400 }));
    }
    if (body.linkUrl !== undefined && typeof body.linkUrl !== "string") {
      return applyPrivateApiHeaders(NextResponse.json({ error: "Link inválido" }, { status: 400 }));
    }
    if (body.category !== undefined && (typeof body.category !== "string" || !POST_CATEGORIES.has(body.category))) {
      return applyPrivateApiHeaders(NextResponse.json({ error: "Categoria inválida" }, { status: 400 }));
    }

    let rawLink = typeof body.linkUrl === "string" ? body.linkUrl.trim() : undefined;
    const title = typeof body.title === "string" ? body.title.trim().slice(0, 200) : undefined;
    let textBody = typeof body.textBody === "string" ? body.textBody.trim().slice(0, 20000) : undefined;
    const requestedCategory = body.category as "auto" | "video" | "document" | "image" | undefined;

    if (!rawLink && textBody) {
      const extracted = extractUrlFromText(textBody);
      if (extracted) {
        rawLink = extracted.url;
        textBody = extracted.cleanText || undefined;
      }
    }

    if (rawLink) {
      const safeUrl = parseSafeExternalUrl(rawLink);
      if (!safeUrl) {
        return applyPrivateApiHeaders(
          NextResponse.json({ error: "Link inválido. Use uma URL pública https://." }, { status: 400 })
        );
      }

      let category: "video" | "document" | "image";
      let mimeType: string;
      let autoTitle: string | undefined;

      if (requestedCategory && requestedCategory !== "auto") {
        category = requestedCategory;
        mimeType = `${category}/external-url`;
      } else {
        const meta = await detectExternalUrlMetadata(safeUrl.toString());
        category = meta.category;
        mimeType = meta.mimeType;
        autoTitle = meta.suggestedTitle;
      }

      const fallbackCategoryName =
        category === "video"
          ? "Vídeo compartilhado"
          : category === "image"
            ? "Imagem compartilhada"
            : "Documento compartilhado";
      const finalTitle = title || autoTitle || fallbackCategoryName;

      const db = getDb();
      const id = crypto.randomUUID();
      const nowIso = new Date().toISOString();
      await db.insert(files).values({
        id,
        category,
        title: finalTitle,
        originalName: safeUrl.toString(),
        r2Key: null,
        mimeType,
        sizeBytes: 0,
        textBody: textBody || null,
        uploadedBy: user.id,
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      await logAudit({
        actorId: user.id,
        action: "upload",
        targetType: "file",
        targetId: id,
        metadata: { category, title: finalTitle, host: safeUrl.hostname },
      });
      return applyPrivateApiHeaders(NextResponse.json({ id, category }, { status: 201 }));
    }

    if (!title || !textBody) {
      return applyPrivateApiHeaders(
        NextResponse.json({ error: "Título e conteúdo são obrigatórios" }, { status: 400 })
      );
    }

    const db = getDb();
    const id = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    await db.insert(files).values({
      id,
      category: "text",
      title,
      originalName: `${title.slice(0, 60)}.md`,
      r2Key: null,
      mimeType: "text/markdown",
      sizeBytes: Buffer.byteLength(textBody, "utf8"),
      textBody,
      uploadedBy: user.id,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    await logAudit({
      actorId: user.id,
      action: "upload",
      targetType: "file",
      targetId: id,
      metadata: { category: "text", title },
    });
    return applyPrivateApiHeaders(NextResponse.json({ id }, { status: 201 }));
  } catch (err) {
    logSecurityEvent({
      level: "error",
      event: "api.error",
      correlationId,
      ip,
      metadata: { endpoint: "/api/admin/files", method: "POST", message: err instanceof Error ? err.message : "unknown" },
    });
    return applyPrivateApiHeaders(
      NextResponse.json({ error: "Erro interno ao publicar item.", correlationId }, { status: 500 })
    );
  }
}

export async function PATCH(request: NextRequest) {
  const correlationId = crypto.randomUUID();
  const ip = getRequestIp(request);

  try {
    const user = await getSessionUser();
    if (!user) {
      return applyPrivateApiHeaders(NextResponse.json({ error: "Não autenticado" }, { status: 401 }));
    }
    if (user.role !== "admin") {
      return applyPrivateApiHeaders(NextResponse.json({ error: "Acesso negado" }, { status: 403 }));
    }
    if (!verifySameOrigin(request) || !verifyCsrfToken(user.sessionId, request.headers.get("x-csrf-token"))) {
      logSecurityEvent({
        level: "warn",
        event: "security.csrf_rejected",
        correlationId,
        actorId: user.id,
        ip,
        metadata: { endpoint: "/api/admin/files", method: "PATCH" },
      });
      return applyPrivateApiHeaders(NextResponse.json({ error: "Requisição CSRF inválida" }, { status: 403 }));
    }

    const parsed = await readValidatedJson<{
      id?: unknown;
      title?: unknown;
      category?: unknown;
      textBody?: unknown;
    }>(request, {
      maxBytes: 64 * 1024,
      allowedKeys: ["id", "title", "category", "textBody"],
    });
    if (!parsed.ok) {
      return applyPrivateApiHeaders(NextResponse.json({ error: parsed.error }, { status: parsed.status }));
    }

    const body = parsed.data;
    if (typeof body.id !== "string" || !isUuid(body.id)) {
      return applyPrivateApiHeaders(NextResponse.json({ error: "id inválido" }, { status: 400 }));
    }
    if (body.title !== undefined && typeof body.title !== "string") {
      return applyPrivateApiHeaders(NextResponse.json({ error: "Título inválido" }, { status: 400 }));
    }
    if (body.textBody !== undefined && typeof body.textBody !== "string") {
      return applyPrivateApiHeaders(NextResponse.json({ error: "Texto inválido" }, { status: 400 }));
    }
    if (body.category !== undefined && (typeof body.category !== "string" || !ALL_CATEGORIES.has(body.category as FileCategory))) {
      return applyPrivateApiHeaders(NextResponse.json({ error: "Categoria inválida" }, { status: 400 }));
    }

    const db = getDb();
    const rows = await db.select().from(files).where(eq(files.id, body.id)).limit(1);
    const existing = rows[0];
    if (!existing) {
      return applyPrivateApiHeaders(NextResponse.json({ error: "Item não encontrado" }, { status: 404 }));
    }

    const nextCategory = (body.category as FileCategory | undefined) ?? existing.category;
    const nextMimeType =
      !existing.r2Key && existing.mimeType.endsWith("/external-url") && nextCategory !== "text"
        ? `${nextCategory}/external-url`
        : existing.mimeType;

    const nextTitle = typeof body.title === "string" ? body.title.trim().slice(0, 200) || existing.title : existing.title;
    const nextTextBody =
      typeof body.textBody === "string" ? body.textBody.trim().slice(0, 20000) || null : existing.textBody;

    await db
      .update(files)
      .set({
        title: nextTitle,
        category: nextCategory,
        mimeType: nextMimeType,
        textBody: nextTextBody,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(files.id, existing.id));

    await logAudit({
      actorId: user.id,
      action: "rename",
      targetType: "file",
      targetId: existing.id,
      metadata: { title: nextTitle, category: nextCategory },
    });
    return applyPrivateApiHeaders(NextResponse.json({ ok: true }));
  } catch (err) {
    logSecurityEvent({
      level: "error",
      event: "api.error",
      correlationId,
      ip,
      metadata: { endpoint: "/api/admin/files", method: "PATCH", message: err instanceof Error ? err.message : "unknown" },
    });
    return applyPrivateApiHeaders(
      NextResponse.json({ error: "Erro interno ao atualizar item.", correlationId }, { status: 500 })
    );
  }
}

export async function DELETE(request: NextRequest) {
  const correlationId = crypto.randomUUID();
  const ip = getRequestIp(request);

  try {
    const user = await getSessionUser();
    if (!user) {
      return applyPrivateApiHeaders(NextResponse.json({ error: "Não autenticado" }, { status: 401 }));
    }
    if (user.role !== "admin") {
      return applyPrivateApiHeaders(NextResponse.json({ error: "Acesso negado" }, { status: 403 }));
    }
    if (!verifySameOrigin(request) || !verifyCsrfToken(user.sessionId, request.headers.get("x-csrf-token"))) {
      logSecurityEvent({
        level: "warn",
        event: "security.csrf_rejected",
        correlationId,
        actorId: user.id,
        ip,
        metadata: { endpoint: "/api/admin/files", method: "DELETE" },
      });
      return applyPrivateApiHeaders(NextResponse.json({ error: "Requisição CSRF inválida" }, { status: 403 }));
    }

    const id = request.nextUrl.searchParams.get("id");
    if (!isUuid(id)) {
      return applyPrivateApiHeaders(NextResponse.json({ error: "id inválido" }, { status: 400 }));
    }

    const db = getDb();
    const rows = await db.select().from(files).where(eq(files.id, id)).limit(1);
    const existing = rows[0];
    if (!existing) {
      return applyPrivateApiHeaders(NextResponse.json({ error: "Item não encontrado" }, { status: 404 }));
    }

    if (existing.r2Key) {
      await deleteR2Object(existing.r2Key);
    }
    await db.delete(files).where(eq(files.id, existing.id));
    await logAudit({
      actorId: user.id,
      action: "delete",
      targetType: "file",
      targetId: existing.id,
      metadata: { title: existing.title, category: existing.category },
    });

    return applyPrivateApiHeaders(NextResponse.json({ ok: true }));
  } catch (err) {
    logSecurityEvent({
      level: "error",
      event: "api.error",
      correlationId,
      ip,
      metadata: { endpoint: "/api/admin/files", method: "DELETE", message: err instanceof Error ? err.message : "unknown" },
    });
    return applyPrivateApiHeaders(
      NextResponse.json({ error: "Erro interno ao excluir item.", correlationId }, { status: 500 })
    );
  }
}
