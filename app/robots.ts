import type { MetadataRoute } from "next";
import { SITE_INFO } from "@/lib/site-content";

const PRIVATE_DISALLOW = ["/painel", "/admin", "/login", "/aguardando-aprovacao", "/api"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: PRIVATE_DISALLOW },
      { userAgent: "ChatGPT-User", allow: "/", disallow: PRIVATE_DISALLOW },
      { userAgent: "OAI-SearchBot", allow: "/", disallow: PRIVATE_DISALLOW },
      { userAgent: "Claude-User", allow: "/", disallow: PRIVATE_DISALLOW },
      { userAgent: "PerplexityBot", allow: "/", disallow: PRIVATE_DISALLOW },
    ],
    sitemap: `${SITE_INFO.url}/sitemap.xml`,
  };
}
