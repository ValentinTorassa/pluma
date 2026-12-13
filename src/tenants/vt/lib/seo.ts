import type { Metadata } from "next";
import type { Article, Series } from "@/db/schema";
import * as seo from "@/lib/seo";
import type { SiteSettings } from "@/lib/settings";
import * as ld from "@/lib/structured-data";
import { config } from "../config";
import { identity } from "../identity";
import { plainText } from "./inline";

/**
 * Canonical, Open Graph y JSON-LD de las páginas: el código compartido
 * (src/lib/seo.ts y src/lib/structured-data.ts) con el config y la identidad
 * de este tenant (identity.ts). Las bajadas llevan marcas en línea, así que
 * pasan por `plainText`.
 */

export const siteUrl = () => process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

const site = (): ld.SiteData => ({ base: siteUrl(), name: config.siteName, locale: config.locale, identity });

/**
 * `alternates` de una página: canonical + el RSS. Next reemplaza (no mezcla)
 * el `alternates` del layout, así que el RSS se repite acá.
 */
export function alternates(path: string): Metadata["alternates"] {
  return seo.pageAlternates(config, path);
}

export function articleMetadata(article: Article, settings: SiteSettings, path: string): Metadata {
  return seo.articleMetadata(config, {
    article,
    authorName: settings.authorName,
    path,
    description: plainText(article.excerpt) || settings.siteDescription,
  });
}

/**
 * JSON-LD BlogPosting (https://schema.org/BlogPosting). Autor y publisher son
 * las referencias compactas de la identidad compartida (identity.ts): el
 * registro completo de la persona está en valentorassa.com y el de la
 * organización, en el home.
 */
export function blogPostingJsonLd(
  article: Article,
  settings: SiteSettings,
  path: string,
  series?: Series | null,
) {
  return ld.blogPostingJsonLd(site(), {
    article,
    path,
    authorName: settings.authorName,
    description: plainText(article.excerpt) || plainText(settings.siteDescription),
    series,
  });
}

/** Home: WebSite + Blog + la organización (registro completo, solo acá) */
export function homeJsonLd(settings: SiteSettings) {
  return ld.homeJsonLd(site(), {
    authorName: settings.authorName,
    description: plainText(settings.siteDescription),
  });
}

/** /acerca: ProfilePage con la persona, como referencia */
export function profilePageJsonLd(settings: SiteSettings) {
  return ld.profilePageJsonLd(site(), { path: "/acerca", author: settings });
}
