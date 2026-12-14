import type { Metadata } from "next";
import type { Article } from "@/db/schema";
import { siteUrl } from "@/lib/paths";
import * as seo from "@/lib/seo";
import type { SiteSettings } from "@/lib/settings";
import * as ld from "@/lib/structured-data";
import { config } from "../config";
import { identity } from "../identity";

/**
 * Canonical, Open Graph y JSON-LD de las páginas: el código compartido
 * (src/lib/seo.ts y src/lib/structured-data.ts) con el config y la identidad
 * de este tenant. Todo sale de lo que la página ya cargó: ninguna función
 * consulta la base.
 */

const site = (): ld.SiteData => ({ base: siteUrl(), name: config.siteName, locale: config.locale, identity });

export const alternates = (path: string) => seo.pageAlternates(config, path);

/**
 * La etiqueta con la que Google Search Console comprueba que el sitio es de quien
 * lo cargó. Va solo en el home, que es donde Google la busca, y tiene que seguir
 * ahí: si se saca, la propiedad deja de estar verificada. No es un secreto.
 */
export const verification: Metadata["verification"] = {
  google: "QxscZEXa2sdTM6GYl_AzY7YUwhL9C-jCMAfsJFxf7x8",
};

export function articleMetadata(article: Article, settings: SiteSettings, path: string): Metadata {
  return seo.articleMetadata(config, {
    article,
    authorName: settings.authorName,
    path,
    // La bajada o, si el artículo no tiene, la descripción del sitio
    description: article.excerpt || settings.siteDescription,
  });
}

/**
 * Descripción del home para buscadores, redes y el JSON-LD: la de
 * /admin/configuracion, que la home muestra entera, acortada si pasa de 200
 * caracteres (ver `homeDescription` en src/lib/seo.ts).
 */
export function homeDescription(settings: SiteSettings): string {
  return seo.homeDescription(settings.siteDescription);
}

/** Home: WebSite + Blog */
export function homeJsonLd(settings: SiteSettings) {
  return ld.homeJsonLd(site(), { authorName: settings.authorName, description: homeDescription(settings) });
}

/** /acerca: ProfilePage con la autora (lo que muestra la página: nombre, rol, bio, foto y LinkedIn) */
export function profilePageJsonLd(settings: SiteSettings) {
  return ld.profilePageJsonLd(site(), { path: "/acerca", author: settings });
}

/**
 * BlogPosting del artículo. La página del artículo no carga los settings (y no
 * se suma una consulta para esto): el nombre de la autora sale del config, y
 * un artículo sin bajada va sin `description`.
 */
export function blogPostingJsonLd(article: Article, path: string) {
  return ld.blogPostingJsonLd(site(), {
    article,
    path,
    authorName: config.author.name,
    description: article.excerpt,
  });
}
