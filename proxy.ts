import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { prefersMarkdown } from "@/lib/accept-markdown";

const MARKDOWN_PATHS = new Set(["/", "/sobre", "/contato", "/privacidade"]);
const STATIC_PASSTHROUGH = new Set([
  "/llms.txt",
  "/sitemap.xml",
  "/robots.txt",
  "/logos",
  "/opengraph-image",
]);

const SENSITIVE_FILE_PATTERN =
  /(^|\/)\.(git|env|svn|hg|DS_Store|htaccess|htpasswd|npmrc|dockerignore)|(\.(sql|bak|backup|dump|log|pem|key|crt|swp|orig)$)/i;

// Hash SRI oficial do Cloudflare Web Analytics (beacon.min.js) injetado na borda
const CF_BEACON_SRI_HASH =
  "'sha512-UKNk8GbxkABxKcXYuLkO16EleLGUkcvJWtpSNmExE0Too3ZaFAxTscNWEc1OdAv5/BikHawapSCaiD2XCmp+Bw=='";

const PERMISSIONS_POLICY =
  "accelerometer=(), autoplay=(), camera=(), display-capture=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), midi=(), payment=(), usb=(), browsing-topics=()";

const TRUSTED_TYPES_REPORT_ONLY =
  "require-trusted-types-for 'script'; trusted-types nextjs nextjs#bundler default";

function isHttps(request: NextRequest): boolean {
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (proto === "https") return true;
  if (proto === "http") return false;
  return request.nextUrl.protocol === "https:";
}

function buildCsp(nonce: string, https: boolean): string {
  const isDev = process.env.NODE_ENV === "development";
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://static.cloudflareinsights.com ${CF_BEACON_SRI_HASH}${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://*.r2.cloudflarestorage.com https://lh3.googleusercontent.com https://drive.google.com",
    "media-src 'self' blob: https://*.r2.cloudflarestorage.com",
    "font-src 'self'",
    "connect-src 'self' https://*.r2.cloudflarestorage.com https://cloudflareinsights.com https://*.cloudflareinsights.com",
    "frame-src 'self' https://www.youtube.com https://player.vimeo.com https://drive.google.com https://docs.google.com https://www.loom.com https://*.r2.cloudflarestorage.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(https ? ["upgrade-insecure-requests"] : []),
  ];
  return directives.join("; ");
}

function isSensitiveRoute(pathname: string): boolean {
  return (
    pathname === "/login" ||
    pathname === "/aguardando-aprovacao" ||
    pathname.startsWith("/painel") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/api/admin") ||
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/api/files") ||
    pathname.startsWith("/api/media") ||
    pathname === "/api/health"
  );
}

function applySecurityHeaders(
  response: NextResponse,
  pathname: string,
  cspValue: string,
  isApi: boolean
): NextResponse {
  response.headers.set("Content-Security-Policy", cspValue);
  if (!isApi) {
    response.headers.set("Content-Security-Policy-Report-Only", TRUSTED_TYPES_REPORT_ONLY);
  }
  response.headers.set("Strict-Transport-Security", "max-age=63072000");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Permissions-Policy", PERMISSIONS_POLICY);
  response.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  response.headers.set(
    "Cross-Origin-Resource-Policy",
    pathname.startsWith("/opengraph-image") ? "cross-origin" : "same-origin"
  );

  if (isSensitiveRoute(pathname)) {
    response.headers.set("Cache-Control", "no-store, private, max-age=0");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }

  return response;
}

export function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;

  // Redirecionamento permanente 301 de www para o host canônico sem saltos extras na aplicação
  const host = request.headers.get("host")?.split(":")[0]?.trim().toLowerCase();
  if (host === "www.energiaprospectar.com.br") {
    const canonicalUrl = new URL(
      `${pathname}${request.nextUrl.search}`,
      "https://energiaprospectar.com.br"
    );
    const redirectRes = NextResponse.redirect(canonicalUrl, 301);
    redirectRes.headers.set("Strict-Transport-Security", "max-age=63072000");
    redirectRes.headers.set("X-Content-Type-Options", "nosniff");
    return redirectRes;
  }

  // Bloqueio explícito de arquivos sensíveis / backups / dotfiles (CORE-08)
  if (
    SENSITIVE_FILE_PATTERN.test(pathname) &&
    !pathname.startsWith("/.well-known/")
  ) {
    return new NextResponse("Not Found", {
      status: 404,
      headers: {
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      },
    });
  }

  const https = isHttps(request);
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isApi = pathname.startsWith("/api/");
  const cspValue = isApi
    ? "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
    : buildCsp(nonce, https);

  if (pathname.startsWith("/_next") || isApi || pathname.includes(".")) {
    const res = NextResponse.next();
    return applySecurityHeaders(res, pathname, cspValue, isApi);
  }

  const accept = request.headers.get("accept");
  const isAgentMode = pathname === "/" && searchParams.get("mode") === "agent";
  const wantsMarkdown = isAgentMode || prefersMarkdown(accept);

  if (wantsMarkdown) {
    if (MARKDOWN_PATHS.has(pathname)) {
      const url = new URL("/api/markdown", request.url);
      url.searchParams.set("path", pathname);
      const res = NextResponse.rewrite(url);
      return applySecurityHeaders(res, pathname, cspValue, false);
    }

    if (!STATIC_PASSTHROUGH.has(pathname) && !pathname.startsWith("/opengraph-image")) {
      const url = new URL("/api/markdown", request.url);
      url.searchParams.set("notFound", "1");
      const res = NextResponse.rewrite(url);
      return applySecurityHeaders(res, pathname, cspValue, false);
    }
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", cspValue);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
  response.headers.set("Vary", "Accept");
  return applySecurityHeaders(response, pathname, cspValue, false);
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
