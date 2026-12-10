import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/siteUrl";

export const dynamic = "force-dynamic";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const baseUrl = await getSiteUrl();

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin",
          "/admin/",
          "/api/admin",
          "/api/admin/",
          "/api/share",
          "/api/share/",
          "/photos/",
        ],
      },
      // Opt out of AI training & bulk dataset scrapers while keeping standard search engines (Google, Bing, etc.) searchable
      {
        userAgent: [
          "GPTBot",
          "ChatGPT-User",
          "CCBot",
          "ClaudeBot",
          "anthropic-ai",
          "Bytespider",
          "Amazonbot",
          "Meta-ExternalAgent",
          "Google-Extended",
          "Applebot-Extended",
          "Diffbot",
          "Omgilibot",
        ],
        disallow: "/",
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
