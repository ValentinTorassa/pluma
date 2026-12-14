import { describe, expect, it } from "vitest";
import type { Article } from "@/db/schema";
import { aboutDescription, articleMetadata, firstSentence, homeDescription, pageAlternates } from "@/lib/seo";
import { config as vt } from "@/tenants/vt/config";
import { config as yanina } from "@/tenants/yanina/config";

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

describe("canonical", () => {
  it("todos los tenants llevan canonical; el RSS se repite solo si el tenant lo tiene", () => {
    expect(pageAlternates(yanina, "/acerca")).toEqual({ canonical: "/acerca" });
    expect(pageAlternates(vt, "/acerca")).toEqual({
      canonical: "/acerca",
      types: { "application/rss+xml": [{ url: "/feed.xml", title: "VT Security" }] },
    });
  });
});

describe("metadatos de un artículo", () => {
  it("canonical y Open Graph completo: sitio, locale con guion bajo, URL, fechas e imagen con alt", () => {
    const metadata = articleMetadata(yanina, {
      article,
      authorName: "Yanina L. Colombero",
      path: "/articulo/la-pericia",
      description: "Qué aporta una pericia.",
    });
    expect(metadata).toEqual({
      title: "La pericia",
      description: "Qué aporta una pericia.",
      alternates: { canonical: "/articulo/la-pericia" },
      openGraph: {
        title: "La pericia",
        description: "Qué aporta una pericia.",
        type: "article",
        siteName: "Pluma",
        locale: "es_AR",
        url: "/articulo/la-pericia",
        publishedTime: "2026-09-02T13:00:00.000Z",
        modifiedTime: "2026-09-21T11:30:00.000Z",
        authors: ["Yanina L. Colombero"],
        images: [{ url: "/api/og/la-pericia", width: 1200, height: 630, alt: "La pericia" }],
      },
    });
  });
});

describe("primera oración", () => {
  it("corta en el primer punto que cierra una oración", () => {
    expect(firstSentence("Vivo en Rosario. Soy ingeniero.")).toBe("Vivo en Rosario.");
    expect(firstSentence("¿Qué es una pericia? Una evaluación.")).toBe("¿Qué es una pericia?");
  });

  it("un punto dentro de un paréntesis, antes de minúscula o en un número no la cierra", () => {
    const bio =
      "Soy Licenciada en Psicología (Mat. N° 1252), con 16 años de experiencia profesional. Desde mis comienzos me he especializado.";
    expect(firstSentence(bio)).toBe("Soy Licenciada en Psicología (Mat. N° 1252), con 16 años de experiencia profesional.");
    expect(firstSentence("Lic. en Psicología por la UCSE. Trabajo en Santa Fe.")).toBe("Lic. en Psicología por la UCSE.");
    expect(firstSentence("La versión 3.5 del test ya salió. Después vino otra.")).toBe("La versión 3.5 del test ya salió.");
  });

  it("una abreviatura o una inicial antes de un nombre tampoco", () => {
    expect(firstSentence("Soy la Lic. Yanina L. Colombero, psicóloga. Atiendo en Rafaela.")).toBe(
      "Soy la Lic. Yanina L. Colombero, psicóloga.",
    );
  });

  it("toma solo el primer párrafo y lo deja en una línea", () => {
    expect(firstSentence("Psicóloga\nforense\n\nSegundo párrafo. Tercera oración.")).toBe("Psicóloga forense");
    expect(firstSentence("")).toBe("");
  });

  it("si pasa del máximo corta en la última palabra que entra, con puntos suspensivos", () => {
    const long = `${"palabra ".repeat(30).trim()}.`;
    const cut = firstSentence(long, 60);
    expect(cut.length).toBeLessThanOrEqual(60);
    expect(cut).toBe(`${"palabra ".repeat(7).trim()}…`);
    expect(firstSentence("Corta, pero entra.", 18)).toBe("Corta, pero entra.");
  });
});

describe("descripción de /acerca", () => {
  it("la primera oración de la bio por defecto de yanina entra entera", () => {
    const description = aboutDescription(yanina.author.bio, "Sobre Yanina L. Colombero");
    expect(description).toBe(
      "Licenciada en Psicología (UCSE, sede Rafaela) con diplomatura en Criminalística y Criminología.",
    );
    expect(description.length).toBeGreaterThanOrEqual(70);
    expect(description.length).toBeLessThanOrEqual(160);
  });

  it("sin bio, o si la primera oración dice menos que la descripción actual, queda la actual", () => {
    expect(aboutDescription("", "Sobre Yanina L. Colombero")).toBe("Sobre Yanina L. Colombero");
    expect(aboutDescription("Soy psicóloga. Atiendo en Rafaela.", "Sobre Yanina L. Colombero")).toBe(
      "Sobre Yanina L. Colombero",
    );
  });
});

describe("descripción del home", () => {
  it("hasta 200 caracteres va tal cual", () => {
    expect(homeDescription(yanina.siteDescription)).toBe(yanina.siteDescription);
    const exact = `${"a".repeat(198)}.`;
    expect(homeDescription(exact)).toBe(exact);
  });

  it("la de yanina en producción (213) llega hasta sus dos puntos y entra entera en un buscador", () => {
    const live =
      "Artículos y análisis sobre psicología jurídica, forense y criminología, junto con reflexiones surgidas de la práctica profesional y la vida cotidiana: vínculos, angustia, deseo y otros aspectos de la subjetividad.";
    const description = homeDescription(live);
    expect(description).toBe(
      "Artículos y análisis sobre psicología jurídica, forense y criminología, junto con reflexiones surgidas de la práctica profesional y la vida cotidiana.",
    );
    expect(description.length).toBeGreaterThanOrEqual(70);
    expect(description.length).toBeLessThanOrEqual(160);
  });

  it("con varias oraciones queda la primera", () => {
    const first = "Artículos sobre psicología jurídica y forense, escritos desde la práctica pericial en Santa Fe.";
    expect(homeDescription(`${first} ${"Otra oración más larga. ".repeat(6)}`)).toBe(first);
  });

  it("sin dos puntos que dejen 70 caracteres, corta en una palabra con puntos suspensivos", () => {
    const long = `Psicología: ${"palabra ".repeat(30).trim()}.`;
    const description = homeDescription(long);
    expect(description.endsWith("…")).toBe(true);
    expect(description.length).toBeLessThanOrEqual(160);
  });
});
