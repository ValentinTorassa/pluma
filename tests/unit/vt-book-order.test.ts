import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import { bookOrders, rateLimits } from "@/db/schema";
import { getClientIpHash } from "@/lib/utils";
import { ORDER_RETENTION_MS, rememberOrder, rememberedOrder } from "@/tenants/vt/lib/book-order";
import { visitorEbookPurchase } from "@/tenants/vt/lib/ebook-visitor";
import { saveBookOrder } from "@/tenants/vt/lib/save-book-order";

vi.mock("@/lib/utils", () => ({ getClientIpHash: vi.fn(async () => "ip-hash") }));
vi.mock("@/tenants/vt/lib/ebook-visitor", () => ({ visitorEbookPurchase: vi.fn() }));
vi.mock("@/db", async () => {
  const { readFileSync } = await import("node:fs");
  const { createClient } = await import("@libsql/client");
  const { drizzle } = await import("drizzle-orm/libsql");
  const client = createClient({ url: "file::memory:" });
  for (const path of ["drizzle/0001_rate_limits.sql", "drizzle/0014_book_orders.sql"]) {
    await client.executeMultiple(readFileSync(path, "utf8"));
  }
  return { db: drizzle(client) };
});

const url = "https://paypal.me/example/5.61USD";
function submit(fields: Record<string, string> = {}) {
  const data = new FormData();
  const values = { name: "  Mati\u0301as  Sol  ", email: "M+libro@example.org", payer: " Ana ",
    currency: "usd", usd: "5.61", ...fields };
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return saveBookOrder(null, data);
}

describe("Datos de entrega del e-book", () => {
  beforeEach(async () => {
    await db.delete(bookOrders);
    await db.delete(rateLimits);
    vi.mocked(visitorEbookPurchase).mockResolvedValue({ usd: { url, price: 5.61 }, ars: null });
  });
  afterEach(() => vi.restoreAllMocks());

  it("guarda la dedicatoria aparte del titular y solo devuelve el enlace del servidor", async () => {
    const result = await submit({ url: "https://example.org", code: "VT-000000000000" });
    const [row] = await db.select().from(bookOrders);
    const delivery = { name: "Matías Sol", email: "M+libro@example.org", payer: "Ana" };
    expect(row).toMatchObject({ ...delivery, cents: 561, currency: "usd" });
    expect(row.code).toMatch(/^VT-[A-F0-9]{12}$/);
    expect(result).toMatchObject({ delivery, code: row.code, url });
  });

  it.each([
    ["name", "  ", "invalidName"], ["name", "<b>Sol</b>", "invalidName"],
    ["payer", "A\nB", "invalidPayer"], ["email", "a@a.org,b@b.org", "invalidEmail"],
    ["email", "a@a.org\nBcc:b@b.org", "invalidEmail"], ["email", "--x@example.org", "invalidEmail"],
    ["email", "x".repeat(65) + "@example.org", "invalidEmail"],
    ["usd", "0", "changed"], ["currency", "ars", "changed"], ["currency", "other", "changed"],
  ])("rechaza %s = %s sin guardar", async (key, value, error) => {
    expect(await submit({ [key]: value })).toEqual({ error });
    expect(await db.select().from(bookOrders)).toHaveLength(0);
  });

  it("vuelve a consultar las opciones disponibles y exige el límite por IP", async () => {
    vi.mocked(visitorEbookPurchase).mockResolvedValueOnce(null);
    expect(await submit()).toEqual({ error: "changed" });
    vi.mocked(getClientIpHash).mockResolvedValueOnce(null);
    expect(await submit()).toEqual({ error: "unavailable" });
    for (let i = 0; i < 8; i++) expect(await submit({ payer: "" })).toMatchObject({ url });
    expect(await submit()).toEqual({ error: "tooMany" });
    const rows = await db.select().from(bookOrders);
    expect(new Set(rows.map((r) => r.code)).size).toBe(8);
    expect(rows.every((r) => r.payer === null)).toBe(true);
  });

  it("borra las solicitudes vencidas al guardar otra", async () => {
    await submit();
    await db.update(bookOrders).set({ createdAt: new Date(0) });
    await submit({ name: "Sol" });
    expect(await db.select().from(bookOrders)).toMatchObject([{ name: "Sol" }]);
  });

  it("un error al guardar no expone el pago ni registra los datos personales", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(db, "batch").mockRejectedValueOnce(new Error("M+libro@example.org"));
    expect(await submit()).toEqual({ error: "unavailable" });
    expect(log).toHaveBeenCalledOnce();
    expect(JSON.stringify(log.mock.calls)).not.toContain("M+libro");
    expect(await db.select().from(bookOrders)).toHaveLength(0);
  });
});

describe("El código del pedido en el navegador", () => {
  const code = "VT-0123456789AB";
  const at = Date.UTC(2026, 11, 20);

  it("guarda el código y la fecha, sin datos del comprador", () => {
    expect(JSON.parse(rememberOrder(code, at))).toEqual({ code, at });
    expect(rememberedOrder(rememberOrder(code, at), at)).toBe(code);
    expect(rememberedOrder(rememberOrder(code, at), at + ORDER_RETENTION_MS - 1)).toBe(code);
  });

  it("lo olvida cuando la base ya borró la solicitud", () => {
    expect(rememberedOrder(rememberOrder(code, at), at + ORDER_RETENTION_MS)).toBeNull();
  });

  it.each([
    null, "", "VT-0123456789AB", "null", "[]", "{}", '{"code":"VT-0123456789AB"}',
    '{"code":"VT-0123456789ab","at":1}', '{"code":"<b>VT-0123456789AB</b>","at":1}',
    '{"code":"VT-0123456789AB","at":"1"}', JSON.stringify({ code, at: at + 1 }),
  ])("ignora lo que no es un pedido guardado: %s", (raw) => {
    expect(rememberedOrder(raw, at)).toBeNull();
  });
});
