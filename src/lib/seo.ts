import type { Metadata } from "next";
import type { Article } from "@/db/schema";
import type { TenantConfig } from "@/tenants/types";
import { ogLocale } from "./open-graph";

/**
 * Metadatos de las páginas públicas que no dependen del diseño del tenant:
 * URL canónica, Open Graph de un artículo y la descripción de /acerca.
 * Funciones puras: cada tenant las llama con su config desde `lib/seo.ts`.
 */

type SeoConfig = Pick<TenantConfig, "siteName" | "locale" | "features">;

/**
 * `alternates` de una página: su URL canónica y, con la feature `rss`, el feed.
 * Next reemplaza (no mezcla) el `alternates` del layout, así que el RSS se
 * repite acá.
 */
export function pageAlternates(config: SeoConfig, path: string): NonNullable<Metadata["alternates"]> {
  return {
    canonical: path,
    ...(config.features.rss
      ? { types: { "application/rss+xml": [{ url: "/feed.xml", title: config.siteName }] } }
      : {}),
  };
}

/** Metadatos de un artículo. `description` ya viene como texto plano */
export function articleMetadata(
  config: SeoConfig,
  post: { article: Article; authorName: string; path: string; description: string },
): Metadata {
  const { article, description, path } = post;
  return {
    title: article.title,
    description,
    alternates: pageAlternates(config, path),
    openGraph: {
      title: article.title,
      description,
      type: "article",
      siteName: config.siteName,
      locale: ogLocale(config.locale),
      url: path,
      publishedTime: article.publishedAt?.toISOString(),
      modifiedTime: article.updatedAt.toISOString(),
      authors: [post.authorName],
      images: [{ url: `/api/og/${article.slug}`, width: 1200, height: 630, alt: article.title }],
    },
  };
}

/** Lo que un buscador muestra de una descripción sin cortarla */
export const DESCRIPTION_MAX = 160;

/** Abreviaturas que llevan punto sin cerrar la oración ("Lic. Pérez", "Mat. 1252") */
const ABBREVIATIONS = new Set(["lic", "dr", "dra", "sr", "sra", "srta", "prof", "ing", "mg", "mat", "nro"]);

/**
 * Primera oración del primer párrafo de un texto, en una línea. Un punto no la
 * cierra dentro de un paréntesis ("(Mat. N° 12)"), antes de una minúscula
 * ("Lic. en"), después de una abreviatura ni de una inicial ("Ana L. Paz").
 * Si pasa de `max`, se corta en la última palabra que entra y termina en "…".
 */
export function firstSentence(text: string, max = DESCRIPTION_MAX): string {
  const line = (text.trim().split(/\n\s*\n/)[0] ?? "").replace(/\s+/g, " ");
  let depth = 0;
  let end = line.length;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === "(") depth++;
    else if (char === ")") depth = Math.max(0, depth - 1);
    else if (depth === 0 && ".!?…".includes(char)) {
      const rest = line.slice(i + 1);
      // Sigue la oración: "3.5", "sitio.com", "Lic. en", puntos suspensivos a mitad de frase
      if (rest !== "" && !/^ [\p{Lu}\p{N}¿¡"«“(]/u.test(rest)) continue;
      if (char === ".") {
        const word = /\p{L}+$/u.exec(line.slice(0, i))?.[0] ?? "";
        if (word.length === 1 || ABBREVIATIONS.has(word.toLowerCase())) continue;
      }
      end = i + 1;
      break;
    }
  }
  const sentence = line.slice(0, end);
  if (sentence.length <= max) return sentence;
  const cut = sentence.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${cut.slice(0, space > 0 ? space : cut.length).replace(/[\s,;:]+$/, "")}…`;
}

/**
 * Descripción de /acerca: la primera oración del texto que muestra la página.
 * Si no hay texto o esa oración dice menos que `fallback` (es más corta), queda
 * `fallback`.
 */
export function aboutDescription(text: string, fallback: string): string {
  const sentence = firstSentence(text);
  return sentence.length > fallback.length ? sentence : fallback;
}
