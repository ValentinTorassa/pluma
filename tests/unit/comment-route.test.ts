import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";

/**
 * POST /api/comentarios sin Turso: SQLite en memoria con las migraciones. Cada
 * consulta tarda un poco, como una base remota: sin eso los pedidos
 * simultáneos se atienden de a uno y no se cruzan.
 */
const mocks = vi.hoisted(() => ({ ip: "ip-1" }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/utils", async (original) => ({
  ...(await original<typeof import("@/lib/utils")>()),
  getClientIpHash: async () => mocks.ip,
}));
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
  const execute = client.execute.bind(client) as (stmt: unknown) => Promise<unknown>;
  Object.assign(client, {
    execute: async (stmt: unknown) => {
      const result = await execute(stmt);
      await new Promise((done) => setTimeout(done, 5));
      return result;
    },
  });
  return { db: drizzle(client, { schema }) };
});

const { POST } = await import("@/app/api/comentarios/route");
const { db } = await import("@/db");
const { articles, comments, rateLimits } = await import("@/db/schema");

const post = (content: string) =>
  POST(
    new NextRequest("http://localhost/api/comentarios", {
      method: "POST",
      body: JSON.stringify({ articleId: "uno", username: "Ana", content }),
    }),
  );

beforeEach(async () => {
  mocks.ip = "ip-1";
  for (const table of [comments, articles, rateLimits]) await db.delete(table);
  await db.insert(articles).values({ id: "uno", slug: "uno", title: "Uno", status: "published" });
});

it("de varios comentarios a la vez desde una IP entra uno", async () => {
  const responses = await Promise.all(Array.from({ length: 10 }, (_, i) => post(`comentario ${i}`)));
  expect(responses.filter((r) => r.status === 200)).toHaveLength(1);
  expect(responses.filter((r) => r.status === 429)).toHaveLength(9);
  expect(await db.select().from(comments)).toHaveLength(1);
});

it("otra IP puede comentar al mismo tiempo, y uno inválido no gasta el turno", async () => {
  expect((await post("x")).status).toBe(400);
  expect((await post("primer comentario")).status).toBe(200);
  mocks.ip = "ip-2";
  expect((await post("segundo comentario")).status).toBe(200);
});
