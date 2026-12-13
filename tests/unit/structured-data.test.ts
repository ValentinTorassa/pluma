import { describe, expect, it } from "vitest";
import type { Article } from "@/db/schema";
import type { SiteSettings } from "@/lib/settings";
import { blogPostingJsonLd, homeJsonLd, profilePageJsonLd, type SiteData } from "@/lib/structured-data";
import { identity } from "@/tenants/yanina/identity";

/** Un tenant sin referencias externas (yanina): la persona es la del sitio y publica ella */
const site: SiteData = { base: "https://example.com", name: "Pluma", locale: "es-AR", identity };

const settings: SiteSettings = {
  authorName: "Ana L. Paz",
  authorRole: "Lic. en Psicología",
  siteDescription: "Artículos de psicología.",
  authorBio: "Soy psicóloga en Rafaela. Atiendo adultos.\n\nEscribo sobre mi práctica.",
  authorEmail: "ana@example.com",
  authorLinkedin: "https://www.linkedin.com/in/ana",
  authorAvatar: "/images/ana.jpg",
};

const article: Article = {
  id: "a1",
  slug: "la-pericia",
  title: "La pericia",
  excerpt: "Qué aporta una pericia.",
  content: "## Uno",
  coverImage: null,
  tags: "[]",
  status: "published",
  publishedAt: new Date("2026-09-02T13:00:00Z"),
  createdAt: new Date("2026-09-01T13:00:00Z"),
  updatedAt: new Date("2026-09-21T11:30:00Z"),
  seriesId: null,
  seriesOrder: null,
  issueNumber: null,
};

const person = {
  "@type": "Person",
  "@id": "https://example.com/#person",
  name: "Ana L. Paz",
  url: "https://example.com/",
};

const json = (data: unknown) => JSON.parse(JSON.stringify(data));

describe("JSON-LD de un tenant sin organización", () => {
  it("el home lleva WebSite y Blog, y los publica la persona del sitio", () => {
    const common = {
      url: "https://example.com/",
      name: "Pluma",
      description: "Artículos de psicología.",
      inLanguage: "es-AR",
    };
    expect(json(homeJsonLd(site, { authorName: "Ana L. Paz", description: "Artículos de psicología." }))).toEqual({
      "@context": "https://schema.org",
      "@graph": [
        { "@type": "WebSite", "@id": "https://example.com/#website", ...common, publisher: person },
        {
          "@type": "Blog",
          "@id": "https://example.com/#blog",
          ...common,
          isPartOf: { "@id": "https://example.com/#website" },
          author: person,
          publisher: person,
        },
      ],
    });
  });

  it("/acerca es una ProfilePage con lo que muestra la página: rol, primera oración de la bio, foto y LinkedIn", () => {
    expect(json(profilePageJsonLd(site, { path: "/acerca", author: settings }))).toEqual({
      "@context": "https://schema.org",
      "@type": "ProfilePage",
      url: "https://example.com/acerca",
      inLanguage: "es-AR",
      isPartOf: { "@id": "https://example.com/#website" },
      mainEntity: {
        ...person,
        jobTitle: "Lic. en Psicología",
        description: "Soy psicóloga en Rafaela.",
        image: "https://example.com/images/ana.jpg",
        sameAs: ["https://www.linkedin.com/in/ana"],
      },
    });
  });

  it("la persona no lleva campos vacíos ni el mail", () => {
    const bare = { ...settings, authorRole: "", authorBio: "", authorAvatar: "", authorLinkedin: "" };
    const data = json(profilePageJsonLd(site, { path: "/acerca", author: bare }));
    expect(data.mainEntity).toEqual(person);
    expect(JSON.stringify(profilePageJsonLd(site, { path: "/acerca", author: settings }))).not.toContain("ana@example.com");
  });

  it("una foto con URL absoluta (Blob) queda como está", () => {
    const blob = { ...settings, authorAvatar: "https://blob.example.net/pluma/ana.jpg" };
    const data = json(profilePageJsonLd(site, { path: "/acerca", author: blob }));
    expect(data.mainEntity.image).toBe("https://blob.example.net/pluma/ana.jpg");
  });

  it("BlogPosting con autora, fechas, imagen, publisher y mainEntityOfPage", () => {
    const url = "https://example.com/articulo/la-pericia";
    const post = { article, path: "/articulo/la-pericia", authorName: "Ana L. Paz", description: article.excerpt };
    expect(json(blogPostingJsonLd(site, post))).toEqual({
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: "La pericia",
      description: "Qué aporta una pericia.",
      url,
      mainEntityOfPage: { "@type": "WebPage", "@id": url },
      datePublished: "2026-09-02T13:00:00.000Z",
      dateModified: "2026-09-21T11:30:00.000Z",
      inLanguage: "es-AR",
      image: "https://example.com/api/og/la-pericia",
      author: person,
      publisher: person,
    });
  });

  it("sin bajada no hay description; sin publishedAt, la fecha de creación", () => {
    const post = { article: { ...article, excerpt: "", publishedAt: null }, path: "/articulo/x", authorName: "Ana", description: "" };
    const data = blogPostingJsonLd(site, post);
    expect(data).not.toHaveProperty("description");
    expect(data.datePublished).toBe("2026-09-01T13:00:00.000Z");
  });
});
