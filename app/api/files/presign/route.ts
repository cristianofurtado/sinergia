import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { files } from "@/db/schema";
import {
  canAccessPainel,
  getSessionUser,
  logAudit,
  signPayload,
  verifySignedPayload,
} from "@/lib/auth";
import {
  mustForceAttachment,
  resolveMimeType,
  sanitizeFileName,
  validateFileUpload,
  verifyFileMagicBytes,
  type FileCategory,
} from "@/lib/file-validation";
import { logSecurityEvent } from "@/lib/logger";
import {
  copyR2Object,
  createPresignedDownloadUrl,
  createPresignedUploadUrl,
  deleteR2Object,
  getR2ObjectBytes,
  headR2Object,
} from "@/lib/r2";
import {
  applyPrivateApiHeaders,
  getRequestIp,
  isUuid,
  readValidatedJson,
  verifyCsrfToken,
  verifySameOrigin,
} from "@/lib/security";

type UploadCategory = Exclude<FileCategory, "text">;
const VALID_UPLOAD_CATEGORIES = new Set<UploadCategory>(["video", "chat", "document", "image"]);

interface SignedUploadToken {
  quarantineKey: string;
  category: UploadCategory;
  expectedMime: string;
  expectedSize: number;
  userId: string;
  exp: number;
}

export async function POST(request: NextRequest) {
  const correlationId = crypto.randomUUID();
  const ip = getRequestIp(request);

  try {
    const user = await getSessionUser();
    if (!user) {
      return applyPrivateApiHeaders(NextResponse.json({ error: "Não autenticado" }, { status: 401 }));
    }
    if (!canAccessPainel(user.role)) {
      return applyPrivateApiHeaders(
        NextResponse.json({ error: "Acesso pendente ou bloqueado" }, { status: 403 })
      );
    }
    if (!verifySameOrigin(request) || !verifyCsrfToken(user.sessionId, request.headers.get("x-csrf-token"))) {
      logSecurityEvent({
        level: "warn",
        event: "security.csrf_rejected",
        correlationId,
        actorId: user.id,
        ip,
        metadata: { endpoint: "/api/files/presign", method: "POST" },
      });
      return applyPrivateApiHeaders(NextResponse.json({ error: "Requisição CSRF inválida" }, { status: 403 }));
    }

    const parsed = await readValidatedJson<{
      action?: unknown;
      category?: unknown;
      title?: unknown;
      textBody?: unknown;
      mimeType?: unknown;
      sizeBytes?: unknown;
      fileName?: unknown;
      uploadToken?: unknown;
      fileId?: unknown;
    }>(request, {
      maxBytes: 32 * 1024,
      allowedKeys: [
        "action",
        "category",
        "title",
        "textBody",
        "mimeType",
        "sizeBytes",
        "fileName",
        "uploadToken",
        "fileId",
      ],
    });
    if (!parsed.ok) {
      return applyPrivateApiHeaders(NextResponse.json({ error: parsed.error }, { status: parsed.status }));
    }

    const body = parsed.data;

    if (body.action === "put") {
      if (user.role !== "admin") {
        return applyPrivateApiHeaders(
          NextResponse.json({ error: "Apenas administradores podem enviar arquivos" }, { status: 403 })
        );
      }
      if (
        typeof body.category !== "string" ||
        !VALID_UPLOAD_CATEGORIES.has(body.category as UploadCategory) ||
        typeof body.sizeBytes !== "number" ||
        !Number.isFinite(body.sizeBytes) ||
        typeof body.fileName !== "string" ||
        body.fileName.length > 200
      ) {
        return applyPrivateApiHeaders(NextResponse.json({ error: "Parâmetros inválidos" }, { status: 400 }));
      }
      if (body.mimeType !== undefined && typeof body.mimeType !== "string") {
        return applyPrivateApiHeaders(NextResponse.json({ error: "mimeType inválido" }, { status: 400 }));
      }

      const category = body.category as UploadCategory;
      const safeName = sanitizeFileName(body.fileName);
      const resolvedMime = resolveMimeType(safeName, body.mimeType);
      const validation = validateFileUpload(category, resolvedMime, body.sizeBytes);
      if (!validation.ok) {
        return applyPrivateApiHeaders(NextResponse.json({ error: validation.error }, { status: 400 }));
      }

      const ext = safeName.includes(".") ? safeName.slice(safeName.lastIndexOf(".")).toLowerCase() : "";
      const quarantineKey = `quarantine/${user.id}/${crypto.randomUUID()}${ext}`;
      const uploadUrl = await createPresignedUploadUrl({
        key: quarantineKey,
        contentType: resolvedMime,
        expiresInSeconds: 300,
      });

      const uploadToken = signPayload(
        JSON.stringify({
          quarantineKey,
          category,
          expectedMime: resolvedMime,
          expectedSize: body.sizeBytes,
          userId: user.id,
          exp: Date.now() + 10 * 60 * 1000,
        } satisfies SignedUploadToken)
      );

      return applyPrivateApiHeaders(
        NextResponse.json({
          uploadUrl,
          uploadToken,
          safeName,
          contentType: resolvedMime,
        })
      );
    }

    if (body.action === "confirm") {
      if (user.role !== "admin") {
        return applyPrivateApiHeaders(
          NextResponse.json({ error: "Apenas administradores podem confirmar uploads" }, { status: 403 })
        );
      }
      if (
        typeof body.uploadToken !== "string" ||
        typeof body.category !== "string" ||
        !VALID_UPLOAD_CATEGORIES.has(body.category as UploadCategory) ||
        typeof body.sizeBytes !== "number" ||
        !Number.isFinite(body.sizeBytes) ||
        typeof body.fileName !== "string" ||
        body.fileName.length > 200
      ) {
        return applyPrivateApiHeaders(NextResponse.json({ error: "Parâmetros inválidos" }, { status: 400 }));
      }

      const tokenData = verifySignedPayload<SignedUploadToken>(body.uploadToken);
      if (
        !tokenData ||
        tokenData.userId !== user.id ||
        tokenData.category !== body.category ||
        tokenData.expectedSize !== body.sizeBytes ||
        Date.now() > tokenData.exp ||
        !tokenData.quarantineKey.startsWith(`quarantine/${user.id}/`)
      ) {
        logSecurityEvent({
          level: "warn",
          event: "security.upload_rejected",
          correlationId,
          actorId: user.id,
          ip,
          metadata: { reason: "invalid_or_expired_upload_token" },
        });
        return applyPrivateApiHeaders(
          NextResponse.json({ error: "Token de upload inválido ou expirado." }, { status: 403 })
        );
      }

      const head = await headR2Object(tokenData.quarantineKey);
      const actualSize = head.ContentLength ?? 0;
      const safeName = sanitizeFileName(body.fileName);
      const actualType = resolveMimeType(safeName, tokenData.expectedMime);
      const validation = validateFileUpload(tokenData.category, actualType, actualSize);
      if (!validation.ok || actualSize !== tokenData.expectedSize) {
        await deleteR2Object(tokenData.quarantineKey).catch(() => {});
        logSecurityEvent({
          level: "warn",
          event: "security.upload_rejected",
          correlationId,
          actorId: user.id,
          ip,
          metadata: { reason: "size_or_type_mismatch", actualSize, expectedSize: tokenData.expectedSize },
        });
        return applyPrivateApiHeaders(
          NextResponse.json({ error: "Objeto divergente na quarentena; removido." }, { status: 400 })
        );
      }

      // UPLOAD-01: Inspeção real dos magic bytes e conteúdo ativo antes de promover da quarentena
      const maxInspectBytes = actualType === "image/svg+xml" ? Math.min(actualSize, 512 * 1024) : 65536;
      const sampleBytes = await getR2ObjectBytes(tokenData.quarantineKey, maxInspectBytes);
      const magicCheck = verifyFileMagicBytes(actualType, sampleBytes);
      if (!magicCheck.ok) {
        await deleteR2Object(tokenData.quarantineKey).catch(() => {});
        logSecurityEvent({
          level: "warn",
          event: "security.upload_rejected",
          correlationId,
          actorId: user.id,
          ip,
          metadata: { reason: "magic_bytes_failed", mimeType: actualType, detail: magicCheck.error },
        });
        return applyPrivateApiHeaders(NextResponse.json({ error: magicCheck.error }, { status: 415 }));
      }

      const ext = safeName.includes(".") ? safeName.slice(safeName.lastIndexOf(".")).toLowerCase() : "";
      const finalKey = `${tokenData.category}/${crypto.randomUUID()}${ext}`;

      await copyR2Object({
        sourceKey: tokenData.quarantineKey,
        destinationKey: finalKey,
        contentType: actualType,
      });
      await deleteR2Object(tokenData.quarantineKey).catch(() => {});

      const id = crypto.randomUUID();
      const nowIso = new Date().toISOString();
      const cleanTitle =
        typeof body.title === "string" ? body.title.trim().slice(0, 200) || safeName : safeName;
      const cleanTextBody =
        typeof body.textBody === "string" ? body.textBody.trim().slice(0, 20000) || null : null;

      try {
        const db = getDb();
        await db.insert(files).values({
          id,
          category: tokenData.category,
          title: cleanTitle,
          originalName: safeName,
          r2Key: finalKey,
          mimeType: actualType,
          sizeBytes: actualSize,
          textBody: cleanTextBody,
          uploadedBy: user.id,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      } catch (dbErr) {
        await deleteR2Object(finalKey).catch(() => {});
        throw dbErr;
      }

      await logAudit({
        actorId: user.id,
        action: "upload",
        targetType: "file",
        targetId: id,
        metadata: { category: tokenData.category, title: cleanTitle, sizeBytes: actualSize },
      });

      return applyPrivateApiHeaders(
        NextResponse.json({ id, status: "saved", category: tokenData.category }, { status: 201 })
      );
    }

    if (body.action === "get") {
      if (typeof body.fileId !== "string" || !isUuid(body.fileId)) {
        return applyPrivateApiHeaders(NextResponse.json({ error: "fileId inválido" }, { status: 400 }));
      }
      const db = getDb();
      const rows = await db.select().from(files).where(eq(files.id, body.fileId)).limit(1);
      const file = rows[0];
      if (!file || !file.r2Key) {
        return applyPrivateApiHeaders(NextResponse.json({ error: "Arquivo não encontrado" }, { status: 404 }));
      }

      const downloadUrl = await createPresignedDownloadUrl({
        key: file.r2Key,
        fileName: file.originalName,
        forceAttachment: mustForceAttachment(file.mimeType),
        expiresInSeconds: 120,
      });

      await logAudit({
        actorId: user.id,
        action: "download",
        targetType: "file",
        targetId: file.id,
        metadata: { title: file.title },
      });

      return applyPrivateApiHeaders(NextResponse.json({ downloadUrl }));
    }

    return applyPrivateApiHeaders(NextResponse.json({ error: "Ação não suportada" }, { status: 400 }));
  } catch (err) {
    logSecurityEvent({
      level: "error",
      event: "api.error",
      correlationId,
      ip,
      metadata: {
        endpoint: "/api/files/presign",
        method: "POST",
        message: err instanceof Error ? err.message : "unknown",
      },
    });
    return applyPrivateApiHeaders(
      NextResponse.json({ error: "Erro interno ao processar operação de arquivo.", correlationId }, { status: 500 })
    );
  }
}
