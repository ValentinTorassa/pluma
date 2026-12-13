import type { Metadata, ResolvingMetadata } from "next";
import { config } from "@tenant/config";

/**
 * Open Graph pide el locale como idioma_TERRITORIO (`es_AR`). `config.locale`
 * es la etiqueta BCP 47 que usa Intl (`es-AR`), así que se convierte acá.
 */
export function ogLocale(locale: string): string {
  return locale.replace("-", "_");
}

/**
 * Open Graph del sitio (lo pone el layout). Next no mezcla `openGraph`: una
 * página que define el suyo reemplaza este entero, así que lo repite.
 */
export function siteOpenGraph() {
  return { siteName: config.siteName, locale: ogLocale(config.locale), type: "website" as const };
}

/**
 * Suma og:url a una página que no arma su propio Open Graph. Como el de una
 * página reemplaza entero al del layout, se repite la base del sitio y la
 * imagen de /opengraph-image (que ya resolvió el segmento de arriba).
 */
export async function withOpenGraphUrl(
  metadata: Metadata,
  parent: ResolvingMetadata,
  url: string,
): Promise<Metadata> {
  const images = (await parent).openGraph?.images;
  return { ...metadata, openGraph: { ...siteOpenGraph(), images, url, ...metadata.openGraph } };
}
