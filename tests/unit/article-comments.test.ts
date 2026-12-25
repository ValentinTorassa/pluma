import { beforeAll, describe, expect, it, vi } from "vitest";

/**
 * La página del artículo de cada tenant, sobre una SQLite en memoria con las
 * migraciones (como en view-route.test.ts). Las listas de comentarios son client
 * components: lo que la página les pasa va entero en su respuesta, se use o no.
 * Por eso se mira lo que devuelve la página y no solo la consulta.
 */
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => new Map(), headers: async () => new Headers() }));
vi.mock("@/db", async () => {
  const { readFileSync, readdirSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { createClient } = await import("@libsql/client");
  const { drizzle } = await import("drizzle-orm/libsql");
  const schema = await import("@/db/schema");
  const client = createClient({ url: ":memory:" });
  const dir = join(__dirname, "..", "..", "drizzle");
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    for (const stmt of readFileSync(join(dir, file), "utf8").split("--> statement-breakpoint")) {
      if (stmt.trim()) await client.execute(stmt);
    }
  }
  return { db: drizzle(client, { schema }) };
});

const { db } = await import("@/db");
const { articles, comments } = await import("@/db/schema");
const { articlePage: vt } = await import("@/tenants/vt/pages/article");
const { articlePage: yanina } = await import("@/tenants/yanina/pages/article");

/** Lo que usan las listas (`PublicComment`). Un campo nuevo acá es un campo nuevo en la página. */
const FIELDS = ["content", "createdAt", "id", "parentId", "username"];
const IP_HASH = "hash-de-prueba";

beforeAll(async () => {
  await db.insert(articles).values({ id: "a1", slug: "prueba", title: "Prueba", content: "Hola.", status: "published" });
  const comment = { articleId: "a1", content: "Un comentario", ipHash: IP_HASH, status: "approved" } as const;
  await db.insert(comments).values([
    { ...comment, id: "c1", username: "Lectora" },
    { ...comment, id: "c2", username: "Autora", parentId: "c1" },
  ]);
});

describe.each([
  ["vt", vt],
  ["yanina", yanina],
])("artículo de %s", (_tenant, page) => {
  it("recibe de cada comentario solo los campos que usa", async () => {
    const received: string[][] = [];
    const tree = JSON.stringify(await page.Page({ slug: "prueba" }), (_key, value) => {
      if (value && typeof value === "object" && "username" in value) received.push(Object.keys(value).sort());
      return value;
    });
    expect(received).toEqual([FIELDS, FIELDS]);
    expect(tree).not.toContain(IP_HASH);
  });
});
