import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { articles } from "@/db/schema";
import { hasTag } from "@/lib/tag-filter";

const ROWS: Record<string, string> = {
  simple: '["pericias","familia"]',
  frase: '["salud mental","niñez"]',
  comilla: '["el \\"yo\\"","100%"]',
  parecido: '["salud"]',
  mayuscula: '["Pericias"]',
  rota: '["pericias"',
  vacia: "[]",
};

let find: (tag: string) => Promise<string[]>;

beforeAll(async () => {
  const client = createClient({ url: ":memory:" });
  const dir = join(__dirname, "..", "..", "drizzle");
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    for (const stmt of readFileSync(join(dir, file), "utf8").split("--> statement-breakpoint")) {
      if (stmt.trim()) await client.execute(stmt);
    }
  }
  const db = drizzle(client, { schema });
  for (const [slug, tags] of Object.entries(ROWS)) {
    await db.insert(articles).values({ id: slug, slug, title: slug, excerpt: "", content: "", tags });
  }
  find = async (tag) =>
    (await db.select({ slug: articles.slug }).from(articles).where(hasTag(tag))).map((r) => r.slug).sort();
});

describe("artículos de un tema", () => {
  it("encuentra temas con espacios, tildes y signos", async () => {
    expect(await find("salud mental")).toEqual(["frase"]);
    expect(await find("niñez")).toEqual(["frase"]);
    expect(await find('el "yo"')).toEqual(["comilla"]);
    expect(await find("100%")).toEqual(["comilla"]);
  });

  it("compara el tema entero, sin distinguir mayúsculas, y un JSON roto no corta la consulta", async () => {
    expect(await find("pericias")).toEqual(["mayuscula", "simple"]);
    expect(await find("salud")).toEqual(["parecido"]);
    expect(await find("%")).toEqual([]);
  });
});
