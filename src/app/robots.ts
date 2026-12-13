import type { MetadataRoute } from "next";
import { config } from "@tenant/config";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/api"],
        // Va dentro del grupo `User-Agent: *`; un tenant sin señal deja el archivo como estaba
        ...(config.contentSignal ? { other: { "Content-Signal": config.contentSignal } } : {}),
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
