import { describe, expect, it } from "vitest";
import { MIN_QUERY, fold, searchArticles, searchWords } from "@/tenants/vt/lib/search";

type Row = { slug: string; title: string; excerpt: string; content: string; tags: string };

const row = (slug: string, title: string, excerpt = "", content = "", tags: string[] = []): Row => ({
  slug,
  title,
  excerpt,
  content,
  tags: JSON.stringify(tags),
});

// Como llegan de la base: del más nuevo al más viejo
const ROWS = [
  row("env", "Subiste el .env a GitHub: qué pasa en los primeros minutos", "Una contraseña en un commit público."),
  row("standby", "Pasé mi standby de AWS de bash a Terraform", "Un plan cada lunes.", "El estado vive en S3.", ["aws"]),
  row("jwt", "Decodificar no es hackear", "Qué protege la firma de un JWT.", "Con la contraseña del secreto se firma de nuevo."),
  row("permisos", "Permisos: quién puede hacer qué", "Por qué chmod 777 no es la respuesta.", "", ["linux"]),
];

const slugs = (q: string) => searchArticles(ROWS, q).map((r) => r.slug);

describe("fold", () => {
  it("saca tildes, diéresis y eñes, y pasa a minúsculas", () => {
    expect(fold("Contraseña Pingüino ÁRBOL")).toBe("contrasena pinguino arbol");
  });
});

describe("searchWords", () => {
  it("separa por espacios y descarta los vacíos", () => {
    expect(searchWords("  JWT   firma ")).toEqual(["jwt", "firma"]);
  });
});

describe("searchArticles (búsqueda del blog de VT)", () => {
  it("encuentra con o sin tildes, en los dos sentidos", () => {
    expect(slugs("contrasena")).toEqual(["env", "jwt"]);
    expect(slugs("contraseña")).toEqual(["env", "jwt"]);
    expect(slugs("QUIEN")).toEqual(["permisos"]);
  });

  it("encuentra una parte de una palabra", () => {
    expect(slugs("terra")).toEqual(["standby"]);
  });

  it("pide todas las palabras, aunque estén en partes distintas del artículo", () => {
    expect(slugs("jwt firma")).toEqual(["jwt"]);
    expect(slugs("terraform s3")).toEqual(["standby"]);
    expect(slugs("jwt terraform")).toEqual([]);
  });

  it("busca también en los temas", () => {
    expect(slugs("linux")).toEqual(["permisos"]);
  });

  it("pone primero lo que está en el título, después bajada y temas, y al final el texto", () => {
    // El título gana aunque el artículo sea el más viejo
    const older = [...ROWS, row("viejo", "Todo sobre chmod")];
    expect(searchArticles(older, "chmod").map((r) => r.slug)).toEqual(["viejo", "permisos"]);
    // Y lo que solo está en el texto queda último aunque sea el más nuevo
    const newer = [row("nuevo", "Otra cosa", "", "Usé chmod una vez."), ...ROWS];
    expect(searchArticles(newer, "chmod").map((r) => r.slug)).toEqual(["permisos", "nuevo"]);
  });

  it("dentro de un mismo grupo respeta el orden de llegada (por fecha)", () => {
    const rows = [row("nuevo", "SSH sin contraseña"), row("viejo", "SSH con llaves")];
    expect(searchArticles(rows, "ssh").map((r) => r.slug)).toEqual(["nuevo", "viejo"]);
  });

  it(`con menos de ${MIN_QUERY} letras no busca`, () => {
    expect(slugs("a")).toEqual([]);
    expect(slugs("   ")).toEqual([]);
    expect(slugs(" a ")).toEqual([]);
  });

  it("los signos cuentan como letras: «.env» y «777» encuentran", () => {
    expect(slugs(".env")).toEqual(["env"]);
    expect(slugs("777")).toEqual(["permisos"]);
  });
});
