import "server-only";
import dns from "node:dns/promises";
import net from "node:net";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata.google.internal",
  "metadata.goog",
  "metadata",
]);

function ipv4ToInt(ip: string): number {
  const parts = ip.split(".").map((p) => Number(p));
  return (((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0);
}

function isBlockedIpv4(ip: string): boolean {
  if (net.isIPv4(ip) === false) return true;
  const n = ipv4ToInt(ip);
  const ranges: Array<[number, number]> = [
    [0x00000000, 0x00ffffff], // 0.0.0.0/8 (this network)
    [0x0a000000, 0x0affffff], // 10.0.0.0/8 (private)
    [0x64400000, 0x647fffff], // 100.64.0.0/10 (CGNAT)
    [0x7f000000, 0x7fffffff], // 127.0.0.0/8 (loopback)
    [0xa9fe0000, 0xa9feffff], // 169.254.0.0/16 (link-local & cloud metadata)
    [0xac100000, 0xac1fffff], // 172.16.0.0/12 (private)
    [0xc0000000, 0xc00000ff], // 192.0.0.0/24
    [0xc0000200, 0xc00002ff], // 192.0.2.0/24 (TEST-NET-1)
    [0xc0a80000, 0xc0a8ffff], // 192.168.0.0/16 (private)
    [0xc6120000, 0xc613ffff], // 198.18.0.0/15 (benchmark)
    [0xc6336400, 0xc63364ff], // 198.51.100.0/24 (TEST-NET-2)
    [0xcb007100, 0xcb0071ff], // 203.0.113.0/24 (TEST-NET-3)
    [0xe0000000, 0xffffffff], // 224.0.0.0/4 multicast + 240/4 reserved
  ];
  return ranges.some(([start, end]) => n >= start && n <= end);
}

export function isBlockedIpAddress(rawIp: string): boolean {
  const ip = rawIp.trim().replace(/^\[|\]$/g, "").split("%")[0].toLowerCase();
  const ipType = net.isIP(ip);
  if (ipType === 0) return true;
  if (ipType === 4) return isBlockedIpv4(ip);

  // IPv6: loopback, unspecified, link-local, unique-local, multicast, IPv4-mapped
  if (ip === "::" || ip === "::1") return true;
  if (ip.startsWith("fe8") || ip.startsWith("fe9") || ip.startsWith("fea") || ip.startsWith("feb")) return true; // fe80::/10
  if (ip.startsWith("fc") || ip.startsWith("fd")) return true; // fc00::/7 ULA
  if (ip.startsWith("ff")) return true; // ff00::/8 multicast

  // IPv4-mapped IPv6 (::ffff:127.0.0.1 ou ::ffff:7f00:1)
  if (ip.startsWith("::ffff:")) {
    const rest = ip.slice("::ffff:".length);
    if (net.isIPv4(rest)) {
      return isBlockedIpv4(rest);
    }
    const hexMatch = rest.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (hexMatch) {
      const hi = parseInt(hexMatch[1], 16);
      const lo = parseInt(hexMatch[2], 16);
      const v4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
      return isBlockedIpv4(v4);
    }
    return true;
  }

  return false;
}

export function isBlockedHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.$/, "");
  if (!host) return true;
  if (BLOCKED_HOSTNAMES.has(host)) return true;
  if (
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".localhost") ||
    host.endsWith(".localdomain") ||
    host.endsWith(".home.arpa")
  ) {
    return true;
  }
  // Bloqueia IPs literais (decimais, octais, hex, IPv6) diretamente como hostname
  if (net.isIP(host.replace(/^\[|\]$/g, "")) !== 0) return true;
  if (/^(0x[0-9a-f]+|0[0-7]+|\d+)$/i.test(host)) return true;
  if (/^(\d+|0x[0-9a-f]+|0[0-7]+)(\.(\d+|0x[0-9a-f]+|0[0-7]+)){1,3}$/i.test(host)) return true;
  return false;
}

/**
 * Valida URL de saída server-side contra SSRF (API-06 / CWE-918):
 * - Exige exclusivamente HTTPS e porta padrão (443)
 * - Bloqueia credenciais embutidas na URL e hostnames internos/IPs
 * - Resolve DNS imediatamente antes da conexão e rejeita qualquer IP não público
 */
export async function validateOutboundHttpsUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("SSRF_INVALID_URL");
  }

  if (parsed.protocol !== "https:") {
    throw new Error("SSRF_HTTPS_REQUIRED");
  }
  if (parsed.username || parsed.password) {
    throw new Error("SSRF_CREDENTIALS_FORBIDDEN");
  }
  if (parsed.port && parsed.port !== "443") {
    throw new Error("SSRF_PORT_FORBIDDEN");
  }
  if (isBlockedHostname(parsed.hostname)) {
    throw new Error("SSRF_BLOCKED_HOST");
  }

  const records = await dns.lookup(parsed.hostname, { all: true, verbatim: true });
  if (!records || records.length === 0) {
    throw new Error("SSRF_DNS_EMPTY");
  }
  for (const record of records) {
    if (isBlockedIpAddress(record.address)) {
      throw new Error("SSRF_PRIVATE_IP");
    }
  }

  return parsed;
}

/**
 * Executa fetch server-side protegido contra SSRF com validação de DNS por salto
 * (redirecionamentos manuais) e timeout obrigatório.
 */
export async function safeServerFetch(
  rawUrl: string,
  options: {
    headers?: Record<string, string>;
    timeoutMs?: number;
    maxRedirects?: number;
  } = {}
): Promise<Response> {
  const maxRedirects = options.maxRedirects ?? 3;
  const timeoutMs = options.timeoutMs ?? 8000;
  let currentUrl = rawUrl;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const validatedUrl = await validateOutboundHttpsUrl(currentUrl);
    const res = await fetch(validatedUrl.toString(), {
      method: "GET",
      headers: options.headers,
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) {
        throw new Error("SSRF_REDIRECT_WITHOUT_LOCATION");
      }
      currentUrl = new URL(location, validatedUrl).toString();
      continue;
    }

    return res;
  }

  throw new Error("SSRF_TOO_MANY_REDIRECTS");
}
