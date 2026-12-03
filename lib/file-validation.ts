export type FileCategory = "video" | "chat" | "document" | "image" | "text";

const ALLOWED_MIME_BY_CATEGORY: Record<Exclude<FileCategory, "text">, Set<string>> = {
  video: new Set([
    "video/mp4",
    "video/webm",
    "video/quicktime",
    "video/x-msvideo",
    "video/x-matroska",
  ]),
  chat: new Set([
    "text/plain",
    "text/csv",
    "text/markdown",
    "application/json",
    "application/zip",
    "application/x-zip-compressed",
  ]),
  document: new Set([
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "text/plain",
    "text/csv",
    "application/zip",
    "application/x-zip-compressed",
  ]),
  image: new Set([
    "image/png",
    "image/jpeg",
    "image/webp",
    "image/gif",
    "image/svg+xml",
  ]),
};

const EXT_TO_MIME: Record<string, string> = {
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".avi": "video/x-msvideo",
  ".mkv": "video/x-matroska",
  ".txt": "text/plain",
  ".log": "text/plain",
  ".md": "text/markdown",
  ".csv": "text/csv",
  ".json": "application/json",
  ".zip": "application/zip",
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
};

const MAX_BYTES_BY_CATEGORY: Record<Exclude<FileCategory, "text">, number> = {
  video: 500 * 1024 * 1024, // 500 MB
  chat: 50 * 1024 * 1024, // 50 MB
  document: 50 * 1024 * 1024, // 50 MB
  image: 20 * 1024 * 1024, // 20 MB
};

export function resolveMimeType(fileName: string, rawMimeType?: string): string {
  const clean = rawMimeType?.split(";")[0].trim().toLowerCase() ?? "";
  if (clean && clean !== "application/octet-stream") {
    return clean;
  }
  const dot = fileName.lastIndexOf(".");
  const ext = dot >= 0 ? fileName.slice(dot).toLowerCase() : "";
  return EXT_TO_MIME[ext] ?? "application/octet-stream";
}

export function inferCategoryFromMime(mimeType: string): Exclude<FileCategory, "text"> {
  if (mimeType.startsWith("video/")) return "video";
  if (mimeType.startsWith("image/")) return "image";
  return "document";
}

export function validateFileUpload(
  category: Exclude<FileCategory, "text">,
  mimeType: string,
  sizeBytes: number
): { ok: true } | { ok: false; error: string } {
  const normalized = mimeType.split(";")[0].trim().toLowerCase();
  if (!ALLOWED_MIME_BY_CATEGORY[category]?.has(normalized)) {
    return { ok: false, error: `Tipo de arquivo não permitido para ${category}: ${normalized}` };
  }
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_BYTES_BY_CATEGORY[category]) {
    return { ok: false, error: `Tamanho inválido para ${category}` };
  }
  return { ok: true };
}

export function sanitizeFileName(name: string): string {
  const baseName = name.split(/[/\\]/).pop() ?? "arquivo";
  const cleaned = baseName
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\.{2,}/g, ".")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^\.+/, "")
    .slice(0, 120);
  return cleaned || "arquivo";
}

export function mustForceAttachment(mimeType: string): boolean {
  const normalized = mimeType.split(";")[0].trim().toLowerCase();
  return (
    normalized === "image/svg+xml" ||
    normalized === "text/html" ||
    normalized === "application/xhtml+xml" ||
    normalized === "application/xml" ||
    normalized === "text/xml" ||
    normalized === "application/javascript" ||
    normalized === "text/javascript"
  );
}

function startsWithBytes(buf: Uint8Array, sig: number[], offset = 0): boolean {
  if (buf.length < offset + sig.length) return false;
  for (let i = 0; i < sig.length; i++) {
    if (buf[offset + i] !== sig[i]) return false;
  }
  return true;
}

function hasExecutableMagic(buf: Uint8Array): boolean {
  // MZ (PE/EXE/DLL), ELF, Mach-O, shebang, PHP
  if (startsWithBytes(buf, [0x4d, 0x5a])) return true; // MZ
  if (startsWithBytes(buf, [0x7f, 0x45, 0x4c, 0x46])) return true; // ELF
  if (startsWithBytes(buf, [0xfe, 0xed, 0xfa, 0xce]) || startsWithBytes(buf, [0xcf, 0xfa, 0xed, 0xfe])) return true;
  if (startsWithBytes(buf, [0x23, 0x21])) return true; // #!
  return false;
}

const DANGEROUS_SVG_PATTERN =
  /(<\s*script\b|on[a-z]+\s*=|javascript:|vbscript:|data\s*:\s*text\/html|<\s*foreignObject\b|<!ENTITY\b)/i;

/**
 * Verifica os magic bytes reais e rejeita conteúdo executável/ativo (UPLOAD-01).
 */
export function verifyFileMagicBytes(
  mimeType: string,
  bytes: Uint8Array
): { ok: true } | { ok: false; error: string } {
  if (bytes.length === 0) {
    return { ok: false, error: "Arquivo vazio." };
  }
  if (hasExecutableMagic(bytes)) {
    return { ok: false, error: "Arquivo executável ou script proibido detectado." };
  }

  const normalized = mimeType.split(";")[0].trim().toLowerCase();

  switch (normalized) {
    case "image/png":
      return startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
        ? { ok: true }
        : { ok: false, error: "Assinatura binária PNG inválida." };

    case "image/jpeg":
      return startsWithBytes(bytes, [0xff, 0xd8, 0xff])
        ? { ok: true }
        : { ok: false, error: "Assinatura binária JPEG inválida." };

    case "image/gif":
      return startsWithBytes(bytes, [0x47, 0x49, 0x46, 0x38, 0x37, 0x61]) ||
        startsWithBytes(bytes, [0x47, 0x49, 0x46, 0x38, 0x39, 0x61])
        ? { ok: true }
        : { ok: false, error: "Assinatura binária GIF inválida." };

    case "image/webp":
      return startsWithBytes(bytes, [0x52, 0x49, 0x46, 0x46]) &&
        startsWithBytes(bytes, [0x57, 0x45, 0x42, 0x50], 8)
        ? { ok: true }
        : { ok: false, error: "Assinatura binária WEBP inválida." };

    case "image/svg+xml": {
      const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
      if (!/<svg\b/i.test(text) || DANGEROUS_SVG_PATTERN.test(text)) {
        return { ok: false, error: "SVG inválido ou com conteúdo ativo proibido." };
      }
      return { ok: true };
    }

    case "application/pdf":
      return startsWithBytes(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])
        ? { ok: true }
        : { ok: false, error: "Assinatura binária PDF inválida." };

    case "application/zip":
    case "application/x-zip-compressed":
    case "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    case "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":
    case "application/vnd.openxmlformats-officedocument.presentationml.presentation":
      return startsWithBytes(bytes, [0x50, 0x4b, 0x03, 0x04]) ||
        startsWithBytes(bytes, [0x50, 0x4b, 0x05, 0x06]) ||
        startsWithBytes(bytes, [0x50, 0x4b, 0x07, 0x08])
        ? { ok: true }
        : { ok: false, error: "Assinatura binária ZIP/OOXML inválida." };

    case "application/msword":
    case "application/vnd.ms-excel":
    case "application/vnd.ms-powerpoint":
      return startsWithBytes(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])
        ? { ok: true }
        : { ok: false, error: "Assinatura binária de documento Office inválida." };

    case "video/mp4":
    case "video/quicktime": {
      const isFtyp = startsWithBytes(bytes, [0x66, 0x74, 0x79, 0x70], 4);
      const isMoov = startsWithBytes(bytes, [0x6d, 0x6f, 0x6f, 0x76], 4);
      const isWide = startsWithBytes(bytes, [0x77, 0x69, 0x64, 0x65], 4);
      const isMdat = startsWithBytes(bytes, [0x6d, 0x64, 0x61, 0x74], 4);
      return isFtyp || isMoov || isWide || isMdat
        ? { ok: true }
        : { ok: false, error: "Assinatura binária MP4/MOV inválida." };
    }

    case "video/webm":
    case "video/x-matroska":
      return startsWithBytes(bytes, [0x1a, 0x45, 0xdf, 0xa3])
        ? { ok: true }
        : { ok: false, error: "Assinatura binária WebM/MKV inválida." };

    case "video/x-msvideo":
      return startsWithBytes(bytes, [0x52, 0x49, 0x46, 0x46]) &&
        startsWithBytes(bytes, [0x41, 0x56, 0x49, 0x20], 8)
        ? { ok: true }
        : { ok: false, error: "Assinatura binária AVI inválida." };

    case "text/plain":
    case "text/csv":
    case "text/markdown":
    case "application/json": {
      if (bytes.includes(0x00)) {
        return { ok: false, error: "Arquivo de texto contém bytes nulos binários." };
      }
      const sample = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
      if (/<\s*\?php\b/i.test(sample)) {
        return { ok: false, error: "Conteúdo de script proibido." };
      }
      return { ok: true };
    }

    default:
      return { ok: false, error: "Tipo MIME não suportado para validação." };
  }
}
