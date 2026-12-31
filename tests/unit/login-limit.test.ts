import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, expect, it, vi } from "vitest";
import * as schema from "@/db/schema";

const mocks = vi.hoisted(() => ({ db: null as unknown, ip: "ip-1", checked: 0 }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirect:${to}`);
  },
}));
vi.mock("@/db", () => ({
  get db() {
    return mocks.db;
  },
}));
vi.mock("@/lib/auth", () => ({
  checkCredentials: (_user: string, password: string) => {
    mocks.checked++;
    return password === "la-buena";
  },
  createSession: async () => {},
  destroySession: async () => {},
  isAuthenticated: async () => false,
}));
vi.mock("@/lib/utils", async (original) => ({
  ...(await original<typeof import("@/lib/utils")>()),
  getClientIpHash: async () => mocks.ip,
}));

const { login } = await import("@/app/admin/actions");

function form(password: string, next?: string) {
  const data = new FormData();
  if (next !== undefined) data.set("next", next);
  data.set("username", "autora");
  data.set("password", password);
  return data;
}

beforeEach(async () => {
  const client = createClient({ url: ":memory:" });
  const dir = join(__dirname, "..", "..", "drizzle");
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    for (const stmt of readFileSync(join(dir, file), "utf8").split("--> statement-breakpoint")) {
      if (stmt.trim()) await client.execute(stmt);
    }
  }
  mocks.db = drizzle(client, { schema });
  mocks.checked = 0;
});

it("los intentos simultáneos también cuentan", async () => {
  await Promise.all(Array.from({ length: 20 }, () => login(undefined, form("mala"))));
  expect(mocks.checked).toBe(5);
});

it("entrar bien borra los intentos anteriores", async () => {
  for (let i = 0; i < 4; i++) await login(undefined, form("mala"));
  await expect(login(undefined, form("la-buena"))).rejects.toThrow("redirect:/admin");
  for (let i = 0; i < 4; i++) await login(undefined, form("mala"));
  await expect(login(undefined, form("la-buena"))).rejects.toThrow("redirect:/admin");
});

it("después de ingresar solo se va a rutas del panel", async () => {
  const destinations: [string, string][] = [
    ["/admin/comentarios", "/admin/comentarios"],
    ["/admin/libro?page=2", "/admin/libro?page=2"],
    ["/admin/..//otro.example/x", "/admin"],
    ["/admin/../\\otro.example/x", "/admin"],
    ["/admin/%2e%2e//otro.example", "/admin"],
    ["/admin/../libro", "/admin"],
    ["/administrar", "/admin"],
    ["//otro.example/admin", "/admin"],
    ["https://otro.example/admin", "/admin"],
    ["http://[", "/admin"],
  ];
  for (const [next, to] of destinations) {
    await expect(login(undefined, form("la-buena", next)), next).rejects.toThrow(new Error(`redirect:${to}`));
  }
});
