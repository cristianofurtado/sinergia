import "server-only";
import {
  inferCategoryFromUrl,
  parseSafeExternalUrl,
  type ExternalLinkCategory,
} from "@/lib/external-links";
import { safeServerFetch } from "@/lib/ssrf";
import { logSecurityEvent } from "@/lib/logger";

export async function detectExternalUrlMetadata(rawUrl: string): Promise<{
  category: ExternalLinkCategory;
  mimeType: string;
  suggestedTitle?: string;
}> {
  const safe = parseSafeExternalUrl(rawUrl);
  if (!safe) return { category: "document", mimeType: "document/external-url" };

  const inferred = inferCategoryFromUrl(safe.toString());
  if (inferred === "video") {
    return { category: "video", mimeType: "video/external-url" };
  }
  if (inferred === "image") {
    return { category: "image", mimeType: "image/external-url" };
  }

  try {
    const res = await safeServerFetch(safe.toString(), {
      headers: {
        Range: "bytes=0-1024",
        "User-Agent": "Mozilla/5.0 (compatible; SinergiaLinkInspector/1.0)",
      },
      timeoutMs: 3000,
      maxRedirects: 2,
    });

    // Cancela o corpo imediatamente após ler os cabeçalhos
    await res.body?.cancel().catch(() => {});

    const ct = (res.headers.get("content-type") || "").toLowerCase().trim();
    const disp = res.headers.get("content-disposition");
    let suggestedTitle: string | undefined;

    if (disp) {
      const match = disp.match(/filename\*?=(?:UTF-8'[\w%]*')?"?([^";]+)"?/i);
      if (match?.[1]) {
        try {
          suggestedTitle = decodeURIComponent(match[1].trim()).slice(0, 120);
        } catch {
          suggestedTitle = match[1].trim().slice(0, 120);
        }
      }
    }

    if (ct.startsWith("video/")) {
      return { category: "video", mimeType: "video/external-url", suggestedTitle };
    }
    if (ct.startsWith("image/")) {
      return { category: "image", mimeType: "image/external-url", suggestedTitle };
    }
    if (ct.includes("pdf") || ct.includes("application/")) {
      return { category: "document", mimeType: "document/external-url", suggestedTitle };
    }
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("SSRF_")) {
      logSecurityEvent({
        level: "warn",
        event: "security.ssrf_blocked",
        metadata: { host: safe.hostname, reason: err.message },
      });
    }
  }

  return { category: "document", mimeType: "document/external-url" };
}
