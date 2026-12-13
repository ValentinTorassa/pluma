import type { Article, Series } from "@/db/schema";
import type { OrganizationRef, PersonRef, TenantIdentity } from "@/tenants/types";
import { firstSentence } from "./seo";
import type { SiteSettings } from "./settings";

/**
 * Datos estructurados (JSON-LD, https://schema.org) de las páginas públicas.
 * Funciones puras: cada tenant las llama desde su `lib/seo.ts` con su config,
 * su `identity.ts` y los datos que la página ya cargó. Acá no se consulta nada.
 *
 * - Home: WebSite + Blog (y la organización, si el tenant tiene una).
 * - /acerca: ProfilePage con la persona que escribe.
 * - Artículo: BlogPosting con autor, fechas, imagen y publisher.
 */

/** Lo que hace falta saber del sitio */
export type SiteData = {
  /** URL pública sin barra final (NEXT_PUBLIC_SITE_URL) */
  base: string;
  /** `config.siteName` */
  name: string;
  /** `config.locale` */
  locale: string;
  identity: TenantIdentity;
};

type JsonLd = Record<string, unknown>;

const CONTEXT = "https://schema.org";

const websiteId = (site: SiteData) => `${site.base}/#website`;

/** Lo que /acerca muestra de quien escribe */
type Author = Pick<SiteSettings, "authorName" | "authorRole" | "authorBio" | "authorAvatar" | "authorLinkedin">;

/**
 * Quién escribe, en forma compacta: la referencia del tenant o la persona del
 * sitio, con `authorName` (que el tenant con referencia propia no usa).
 */
export function personRef(site: SiteData, authorName: string): PersonRef {
  return (
    site.identity.person ?? {
      "@type": "Person",
      "@id": `${site.base}/#person`,
      name: authorName,
      url: `${site.base}/`,
    }
  );
}

/** Quién publica: la organización del tenant o, si no tiene, la misma persona */
function publisherRef(site: SiteData, authorName: string): OrganizationRef | PersonRef {
  return site.identity.organization?.ref ?? personRef(site, authorName);
}

/**
 * La persona de /acerca. Con referencia en el tenant, el registro completo vive
 * en otro sitio y acá va solo esa referencia. Sin referencia, es la persona del
 * sitio, con lo que muestra la página: rol, la primera oración de la bio, foto
 * y LinkedIn. El mail no va.
 */
function profilePerson(site: SiteData, author: Author): JsonLd {
  if (site.identity.person) return site.identity.person;
  const bio = firstSentence(author.authorBio);
  return {
    ...personRef(site, author.authorName),
    ...(author.authorRole ? { jobTitle: author.authorRole } : {}),
    ...(bio ? { description: bio } : {}),
    ...(author.authorAvatar ? { image: new URL(author.authorAvatar, `${site.base}/`).href } : {}),
    ...(author.authorLinkedin ? { sameAs: [author.authorLinkedin] } : {}),
  };
}

/** Home: el sitio, el blog y el registro completo de la organización */
export function homeJsonLd(site: SiteData, home: { authorName: string; description: string }): JsonLd {
  const url = `${site.base}/`;
  const organization = site.identity.organization;
  const author = personRef(site, home.authorName);
  const publisher = organization ? { "@id": organization.ref["@id"] } : author;
  const common = { url, name: site.name, description: home.description, inLanguage: site.locale };
  return {
    "@context": CONTEXT,
    "@graph": [
      { "@type": "WebSite", "@id": websiteId(site), ...common, publisher },
      {
        "@type": "Blog",
        "@id": `${site.base}/#blog`,
        ...common,
        isPartOf: { "@id": websiteId(site) },
        author,
        publisher,
      },
      ...(organization ? [organization.record] : []),
    ],
  };
}

/** /acerca: la página de perfil de quien escribe */
export function profilePageJsonLd(site: SiteData, profile: { path: string; author: Author }): JsonLd {
  return {
    "@context": CONTEXT,
    "@type": "ProfilePage",
    url: `${site.base}${profile.path}`,
    inLanguage: site.locale,
    isPartOf: { "@id": websiteId(site) },
    mainEntity: profilePerson(site, profile.author),
  };
}

/**
 * Artículo (https://schema.org/BlogPosting). `description` ya viene como texto
 * plano; vacía, no sale.
 */
export function blogPostingJsonLd(
  site: SiteData,
  post: { article: Article; path: string; authorName: string; description: string; series?: Series | null },
): JsonLd {
  const { article, series } = post;
  const url = `${site.base}${post.path}`;
  return {
    "@context": CONTEXT,
    "@type": "BlogPosting",
    headline: article.title,
    ...(post.description ? { description: post.description } : {}),
    url,
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    datePublished: (article.publishedAt ?? article.createdAt).toISOString(),
    dateModified: article.updatedAt.toISOString(),
    inLanguage: site.locale,
    image: `${site.base}/api/og/${article.slug}`,
    author: personRef(site, post.authorName),
    publisher: publisherRef(site, post.authorName),
    ...(series
      ? { isPartOf: { "@type": "CreativeWorkSeries", name: series.title, url: `${site.base}/serie/${series.slug}` } }
      : {}),
  };
}
