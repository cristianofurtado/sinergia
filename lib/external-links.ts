export type ExternalLinkCategory = "video" | "image" | "document";

function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.$/, "");
  if (!host || !host.includes(".")) return true;
  if (
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".localhost") ||
    host.endsWith(".localdomain") ||
    host === "metadata.google.internal" ||
    host === "metadata.goog"
  ) {
    return true;
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    const [a, b] = host.split(".").map(Number);
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) ||
      a >= 224
    ) {
      return true;
    }
  }
  if (/^(0x[0-9a-f]+|0[0-7]+|\d+)$/i.test(host)) return true;
  if (host.startsWith("[") || host.includes(":")) return true;
  return false;
}

export function parseSafeExternalUrl(raw: string): URL | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  if (/^http:\/\//i.test(trimmed)) return null;
  const withProtocol = /^https:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== "https:") {
      return null;
    }
    if (parsed.username || parsed.password) {
      return null;
    }
    if (parsed.port && parsed.port !== "443") {
      return null;
    }
    if (isPrivateOrLocalHostname(parsed.hostname)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function extractGoogleDriveFileId(url: URL): string | null {
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  if (host !== "drive.google.com" && host !== "docs.google.com") return null;

  const fileMatch = url.pathname.match(/\/(?:file|document|spreadsheets|presentation)\/d\/([a-zA-Z0-9_-]+)/);
  if (fileMatch?.[1]) return fileMatch[1];

  const idParam = url.searchParams.get("id");
  if (idParam && /^[a-zA-Z0-9_-]+$/.test(idParam)) return idParam;

  return null;
}

/**
 * Encontra a primeira URL válida dentro de uma string de texto.
 */
export function extractUrlFromText(text: string): { url: string; cleanText: string } | null {
  const match = text.match(/(https:\/\/[^\s]+)/i);
  if (!match) return null;
  const rawUrl = match[1];
  const safe = parseSafeExternalUrl(rawUrl);
  if (!safe) return null;

  const cleanText = text.replace(rawUrl, "").trim();
  return {
    url: safe.toString(),
    cleanText,
  };
}

export function inferCategoryFromUrl(rawUrl: string): ExternalLinkCategory {
  const lower = rawUrl.trim().toLowerCase();
  if (
    lower.includes("youtube.com/") ||
    lower.includes("youtu.be/") ||
    lower.includes("vimeo.com/") ||
    lower.includes("drive.google.com/file/d/") ||
    lower.includes("dropbox.com/") ||
    lower.includes("loom.com/share/") ||
    lower.includes("dailymotion.com/") ||
    lower.includes("midia.") ||
    /\.(mp4|webm|mov|avi|mkv|m4v)(\?|#|$)/.test(lower)
  ) {
    return "video";
  }
  if (
    /\.(png|jpe?g|webp|gif|svg|bmp|avif)(\?|#|$)/.test(lower) ||
    lower.includes("imgur.com/") ||
    lower.includes("giphy.com/")
  ) {
    return "image";
  }
  return "document";
}

export function getExternalVideoEmbed(rawUrl: string): {
  type: "iframe" | "video" | "link";
  src: string;
} {
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith("/")) {
    return { type: "video", src: trimmed };
  }

  const url = parseSafeExternalUrl(trimmed);
  if (!url) return { type: "link", src: rawUrl };

  const host = url.hostname.replace(/^www\./, "").toLowerCase();

  if (host === "youtu.be") {
    const id = url.pathname.replace(/^\/+/, "").split("/")[0];
    if (id) return { type: "iframe", src: `https://www.youtube.com/embed/${id}` };
  }

  if (host === "youtube.com" || host === "m.youtube.com") {
    const v = url.searchParams.get("v");
    if (v) return { type: "iframe", src: `https://www.youtube.com/embed/${v}` };
    const shortsMatch = url.pathname.match(/^\/(?:shorts|embed|live)\/([^/?#]+)/);
    if (shortsMatch?.[1]) {
      return { type: "iframe", src: `https://www.youtube.com/embed/${shortsMatch[1]}` };
    }
  }

  if (host === "vimeo.com") {
    const id = url.pathname.replace(/^\/+/, "").split("/")[0];
    if (id && /^\d+$/.test(id)) {
      return { type: "iframe", src: `https://player.vimeo.com/video/${id}` };
    }
  }

  if (host === "drive.google.com") {
    const fileMatch = url.pathname.match(/\/file\/d\/([^/?#]+)/);
    if (fileMatch?.[1]) {
      return { type: "iframe", src: `https://drive.google.com/file/d/${fileMatch[1]}/preview` };
    }
  }

  if (host === "loom.com") {
    const loomMatch = url.pathname.match(/\/share\/([^/?#]+)/);
    if (loomMatch?.[1]) {
      return { type: "iframe", src: `https://www.loom.com/embed/${loomMatch[1]}` };
    }
  }

  return { type: "video", src: url.toString() };
}

export function getExternalDocumentEmbed(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith("/")) return null;

  const url = parseSafeExternalUrl(trimmed);
  if (!url) return null;

  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  if (host === "docs.google.com") {
    const match = url.pathname.match(/^\/(document|spreadsheets|presentation)\/d\/([a-zA-Z0-9_-]+)/);
    if (match?.[1] && match?.[2]) {
      return `https://docs.google.com/${match[1]}/d/${match[2]}/preview`;
    }
  }

  const driveId = extractGoogleDriveFileId(url);
  if (driveId) {
    return `https://drive.google.com/file/d/${driveId}/preview`;
  }

  if (/\.pdf(\?|#|$)/i.test(url.pathname)) {
    return url.toString();
  }

  return null;
}

export function getExternalImageSrc(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith("/")) return trimmed;

  const url = parseSafeExternalUrl(trimmed);
  if (!url) return rawUrl;
  const driveId = extractGoogleDriveFileId(url);
  if (driveId) {
    return `https://lh3.googleusercontent.com/d/${driveId}`;
  }
  return url.toString();
}
