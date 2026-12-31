import { readFileSync } from "node:fs";
import { join } from "node:path";
import { eq, sql } from "drizzle-orm";
import { SignJWT } from "jose";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * POST /api/newsletter de punta a punta, sin red ni Turso: la base es una
 * SQLite en memoria con las migraciones, listmonk es un fetch falso y la IP
 * cambia en cada pedido para no chocar con el rate limit. La cookie de sesión
 * sale de `next/headers`, simulada con un jar como en view-route.test.ts.
 */
const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("server-only", () => ({}));
vi.mock("@tenant/config", () => ({
  config: {
    id: "vt",
    sessionCookie: "pluma_vt_session",
    features: { newsletter: true },
    timeZone: "America/Argentina/Buenos_Aires",
  },
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined) }),
}));
vi.mock("@/lib/utils", () => {
  let n = 0;
  return { getClientIpHash: async () => `ip-de-test-${++n}` };
});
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

const { POST } = await import("@/feature-routes/api/newsletter/route");
const { db } = await import("@/db");
const { newsletterRejections, newsletterSignups, rateLimits } = await import("@/db/schema");
const { createChallenge } = await import("@/lib/altcha");
const { solveChallenge } = await import("@/lib/altcha-solve");
const { messages } = await import("@tenant/messages");

const KEY = "clave-de-test";
const ENDPOINT = "https://listmonk.invalid/api/public/subscription";
const COOKIE = "pluma_vt_session";
const SECRET = "secreto-de-prueba-de-al-menos-32-bytes";
const ENV = {
  AUTH_SECRET: SECRET,
  ADMIN_PASSWORD: "clave-del-panel",
  ALTCHA_HMAC_KEY: KEY,
  NEWSLETTER_SUBSCRIBE_URL: ENDPOINT,
  NEWSLETTER_LIST_UUIDS: "uuid-apuntes",
  NEWSLETTER_BOOK_LIST_UUIDS: "uuid-libro",
  NEWSLETTER_PRINT_LIST_UUIDS: "uuid-impreso",
};

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(
  async () => new Response("{}", { status: 200 }),
);

const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
const error = vi.spyOn(console, "error").mockImplementation(() => {});

beforeEach(async () => {
  for (const [k, v] of Object.entries(ENV)) vi.stubEnv(k, v);
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => new Response("{}", { status: 200 }));
  warn.mockClear();
  error.mockClear();
  jar.clear();
  await db.delete(newsletterSignups);
  await db.delete(newsletterRejections);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

/** El mismo token que firma createSession */
function sessionToken({ audience = "vt", secret = SECRET } = {}) {
  return new SignJWT({ sub: "admin", role: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer("pluma")
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(new TextEncoder().encode(`${secret}:${ENV.ADMIN_PASSWORD}`));
}

/** Los motivos de rechazo que quedaron en el log, en orden */
function rejections() {
  return [...warn.mock.calls, ...error.mock.calls]
    .map(([line]) => String(line))
    .filter((line) => line.startsWith("[pluma] newsletter: rechazo "))
    .map((line) => JSON.parse(line.slice("[pluma] newsletter: rechazo ".length)) as Record<string, unknown>);
}

async function signups() {
  return db
    .select({ ref: newsletterSignups.ref, form: newsletterSignups.form, count: newsletterSignups.count })
    .from(newsletterSignups);
}

/** Lo que quedó en newsletter_rejections, sin el día (es el de hoy en el sitio) */
async function counted() {
  const rows = await db
    .select({ reason: newsletterRejections.reason, form: newsletterRejections.form, count: newsletterRejections.count })
    .from(newsletterRejections);
  return rows.sort((a, b) => `${a.reason}${a.form}`.localeCompare(`${b.reason}${b.form}`));
}

/** Un challenge chico resuelto, como el que manda el navegador */
async function altcha() {
  const raw = await solveChallenge(createChallenge(KEY, Date.now(), 500));
  expect(raw).not.toBeNull();
  return raw!;
}

async function post(body: unknown, raw = false) {
  const res = await POST(
    new NextRequest("http://localhost/api/newsletter", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: raw ? String(body) : JSON.stringify(body),
    }),
  );
  return { status: res.status, data: (await res.json()) as { ok: boolean; message: string } };
}

/** Lo que recibió listmonk en el único llamado */
function sentToListmonk() {
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [url, init] = fetchMock.mock.calls[0]!;
  expect(url).toBe(ENDPOINT);
  return JSON.parse(String(init?.body)) as { email: string; list_uuids: string[] };
}

describe("POST /api/newsletter", () => {
  it("sin lista va a Apuntes, como siempre", async () => {
    const { status, data } = await post({ email: "Ana@Example.com", altcha: await altcha(), form: "nl-q" });
    expect(status).toBe(200);
    expect(data).toEqual({ ok: true, message: messages.api.newsletterThanks });
    expect(sentToListmonk()).toEqual({ email: "ana@example.com", list_uuids: ["uuid-apuntes"] });
  });

  it("con NEWSLETTER_SUBSCRIBE_KEY, el alta lleva la clave; sin ella, no", async () => {
    await post({ email: "sin@example.com", altcha: await altcha() });
    expect(fetchMock.mock.calls[0]![1]?.headers).toEqual({ "Content-Type": "application/json" });
    vi.stubEnv("NEWSLETTER_SUBSCRIBE_KEY", "clave-de-prueba");
    await post({ email: "con@example.com", altcha: await altcha() });
    expect(fetchMock.mock.calls[1]![1]?.headers).toEqual({
      "Content-Type": "application/json",
      "X-Newsletter-Key": "clave-de-prueba",
    });
  });

  it("list: apuntes es lo mismo que no mandarla", async () => {
    const { status } = await post({ email: "beto@example.com", altcha: await altcha(), list: "apuntes" });
    expect(status).toBe(200);
    expect(sentToListmonk().list_uuids).toEqual(["uuid-apuntes"]);
  });

  it("list: libro va a la lista de espera, con su mensaje, y cuenta como formulario libro", async () => {
    const { status, data } = await post({
      email: "caro@example.com",
      altcha: await altcha(),
      list: "libro",
      form: "nl-libro",
      ref: "youtube",
    });
    expect(status).toBe(200);
    expect(data).toEqual({ ok: true, message: messages.api.newsletterBookThanks });
    expect(sentToListmonk()).toEqual({ email: "caro@example.com", list_uuids: ["uuid-libro"] });

    const rows = await db.select().from(newsletterSignups).where(eq(newsletterSignups.form, "libro"));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ ref: "youtube", form: "libro", count: 1 });
  });

  it("libro sin NEWSLETTER_BOOK_LIST_UUIDS: 503 y no llama a listmonk", async () => {
    vi.stubEnv("NEWSLETTER_BOOK_LIST_UUIDS", "");
    const { status, data } = await post({ email: "dani@example.com", altcha: await altcha(), list: "libro" });
    expect(status).toBe(503);
    expect(data).toEqual({ ok: false, message: messages.api.newsletterUnavailable });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("list: impreso va a la lista de la segunda tirada, no a la del e-book, y cuenta como formulario impreso", async () => {
    const { status, data } = await post({
      email: "Gala@Example.com ",
      altcha: await altcha(),
      list: "impreso",
      form: "nl-impreso",
      ref: "web-libro",
    });
    expect(status).toBe(200);
    expect(data).toEqual({ ok: true, message: messages.api.newsletterBookThanks });
    expect(sentToListmonk()).toEqual({ email: "gala@example.com", list_uuids: ["uuid-impreso"] });
    expect(await signups()).toEqual([{ ref: "web-libro", form: "impreso", count: 1 }]);
  });

  it("impreso sin NEWSLETTER_PRINT_LIST_UUIDS: 503, no llama a listmonk y no cae en la lista del e-book", async () => {
    vi.stubEnv("NEWSLETTER_PRINT_LIST_UUIDS", "");
    const { status, data } = await post({ email: "hugo@example.com", altcha: await altcha(), list: "impreso" });
    expect(status).toBe(503);
    expect(data).toEqual({ ok: false, message: messages.api.newsletterUnavailable });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(rejections()).toEqual([{ reason: "lista-sin-configurar", status: 503, form: "impreso" }]);
  });

  it("el impreso también exige la prueba de trabajo, y una solución sirve una sola vez", async () => {
    const { status } = await post({ email: "ivo@example.com", list: "impreso" });
    expect(status).toBe(400);
    const solved = await altcha();
    expect((await post({ email: "ivo@example.com", altcha: solved, list: "impreso" })).status).toBe(200);
    expect((await post({ email: "ivo@example.com", altcha: solved, list: "impreso" })).status).toBe(400);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("a una misma casilla le llegan cinco altas por día, aunque cambie la IP", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 7; i++) {
      const email = i % 2 ? "nora@example.com" : `Nora+${i}@example.com`;
      statuses.push((await post({ email, altcha: await altcha(), list: "libro" })).status);
    }
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429, 429]);
    expect(fetchMock).toHaveBeenCalledTimes(5);
    expect((await post({ email: "otra@example.com", altcha: await altcha(), list: "libro" })).status).toBe(200);
    // La base no guarda el mail
    expect(JSON.stringify(await db.select().from(rateLimits))).not.toContain("example.com");
  });

  it("una lista desconocida es un pedido inválido y no cae en Apuntes", async () => {
    const { status, data } = await post({ email: "eva@example.com", altcha: await altcha(), list: "otra" });
    expect(status).toBe(400);
    expect(data).toEqual({ ok: false, message: messages.api.invalidRequest });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("el libro también exige la prueba de trabajo", async () => {
    const { status, data } = await post({ email: "fede@example.com", list: "libro" });
    expect(status).toBe(400);
    expect(data).toEqual({ ok: false, message: messages.api.newsletterFailed });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("altas del admin", () => {
  it("sin sesión el alta se cuenta con su ref y su formulario", async () => {
    const { status } = await post({ email: "gabi@example.com", altcha: await altcha(), form: "nl-art", ref: "discord" });
    expect(status).toBe(200);
    expect(await signups()).toEqual([{ ref: "discord", form: "articulo", count: 1 }]);
  });

  it("con la sesión del admin va a listmonk igual, pero no se cuenta", async () => {
    jar.set(COOKIE, await sessionToken());
    const { status, data } = await post({ email: "admin@example.com", altcha: await altcha(), form: "nl-q", ref: "prueba" });
    expect(status).toBe(200);
    expect(data).toEqual({ ok: true, message: messages.api.newsletterThanks });
    expect(sentToListmonk().email).toBe("admin@example.com");
    expect(await signups()).toEqual([]);
  });

  it("una cookie que no es una sesión válida de este blog no frena el contador", async () => {
    for (const token of ["no-es-un-jwt", await sessionToken({ audience: "yanina" })]) {
      jar.set(COOKIE, token);
      expect((await post({ email: "hugo@example.com", altcha: await altcha(), form: "nl-home" })).status).toBe(200);
    }
    expect(await signups()).toEqual([{ ref: "directo", form: "home", count: 2 }]);
  });
});

describe("rechazos: un motivo por línea en el log", () => {
  it("body roto o que no es un objeto: body-invalido (y ya no un 500)", async () => {
    expect((await post("{no es json", true)).status).toBe(400);
    expect((await post(null)).status).toBe(400);
    expect((await post(42)).status).toBe(400);
    expect(rejections()).toEqual([
      { reason: "body-invalido", status: 400 },
      { reason: "body-invalido", status: 400 },
      { reason: "body-invalido", status: 400 },
    ]);
  });

  it("lista desconocida, libro sin lista y mail inválido", async () => {
    await post({ email: "ines@example.com", list: "otra" });
    vi.stubEnv("NEWSLETTER_BOOK_LIST_UUIDS", "");
    await post({ email: "ines@example.com", list: "libro" });
    await post({ email: "no-es-un-mail", form: "nl-q" });
    expect(rejections()).toEqual([
      { reason: "lista-invalida", status: 400 },
      { reason: "lista-sin-configurar", status: 503, form: "libro" },
      { reason: "mail-invalido", status: 400, form: "apuntes" },
    ]);
  });

  it("sin NEWSLETTER_SUBSCRIBE_URL: sin-endpoint", async () => {
    vi.stubEnv("NEWSLETTER_SUBSCRIBE_URL", "");
    expect((await post({ email: "juan@example.com" })).status).toBe(503);
    expect(rejections()).toEqual([{ reason: "sin-endpoint", status: 503 }]);
  });

  it("captcha que no verifica y captcha usado dos veces", async () => {
    await post({ email: "kai@example.com", form: "nl-art" });
    await post({ email: "kai@example.com", form: "nl-art", altcha: "bm8tZXMtdW4tcGF5bG9hZA==" });
    const solved = await altcha();
    expect((await post({ email: "lu@example.com", altcha: solved, form: "nl-q" })).status).toBe(200);
    expect((await post({ email: "lu@example.com", altcha: solved, form: "nl-q" })).status).toBe(400);
    expect(rejections()).toEqual([
      { reason: "captcha-invalido", status: 400, form: "articulo" },
      { reason: "captcha-invalido", status: 400, form: "articulo" },
      { reason: "captcha-repetido", status: 400, form: "apuntes" },
    ]);
    expect(warn).toHaveBeenCalledTimes(3);
    expect(error).not.toHaveBeenCalled();
  });

  it("listmonk 4xx, 5xx o sin respuesta: 502, con el status de listmonk, como error y sin contar", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 409 }));
    expect((await post({ email: "mia@example.com", altcha: await altcha(), form: "nl-q" })).status).toBe(502);
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 503 }));
    expect((await post({ email: "mia@example.com", altcha: await altcha(), form: "nl-q" })).status).toBe(502);
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    expect((await post({ email: "mia@example.com", altcha: await altcha(), form: "nl-q" })).status).toBe(502);
    expect(rejections()).toEqual([
      { reason: "listmonk-4xx", status: 502, form: "apuntes", upstream: 409 },
      { reason: "listmonk-5xx", status: 502, form: "apuntes", upstream: 503 },
      { reason: "listmonk-sin-respuesta", status: 502, form: "apuntes", error: "TypeError" },
    ]);
    expect(warn).not.toHaveBeenCalled();
    expect(await signups()).toEqual([]);
  });

  it("un alta aceptada no deja línea de rechazo", async () => {
    await post({ email: "nico@example.com", altcha: await altcha() });
    expect(rejections()).toEqual([]);
  });
});

describe("rechazos: el contador de newsletter_rejections", () => {
  it("suma 1 por motivo y formulario; antes de saber la lista el formulario es ninguno", async () => {
    await post("{no es json", true);
    await post({ email: "ofe@example.com", list: "otra" });
    await post({ email: "no-es-un-mail", form: "nl-q" });
    await post({ email: "tampoco", form: "nl-q" });
    await post({ email: "ofe@example.com", form: "nl-art" });
    await post({ email: "ofe@example.com", list: "libro", form: "nl-q" });
    expect(await counted()).toEqual([
      { reason: "body-invalido", form: "ninguno", count: 1 },
      { reason: "captcha-invalido", form: "articulo", count: 1 },
      { reason: "captcha-invalido", form: "libro", count: 1 },
      { reason: "lista-invalida", form: "ninguno", count: 1 },
      { reason: "mail-invalido", form: "apuntes", count: 2 },
    ]);
    const [row] = await db.select({ day: newsletterRejections.day }).from(newsletterRejections).limit(1);
    expect(row?.day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("listmonk que falla se cuenta con su motivo y el alta no", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 503 }));
    expect((await post({ email: "pia@example.com", altcha: await altcha(), form: "nl-home" })).status).toBe(502);
    expect(await counted()).toEqual([{ reason: "listmonk-5xx", form: "home", count: 1 }]);
    expect(await signups()).toEqual([]);
  });

  it("un alta aceptada no suma rechazos", async () => {
    expect((await post({ email: "quique@example.com", altcha: await altcha() })).status).toBe(200);
    expect(await counted()).toEqual([]);
  });

  it("con la sesión del admin el rechazo queda en el log pero no se cuenta", async () => {
    jar.set(COOKIE, await sessionToken());
    expect((await post({ email: "no-es-un-mail", form: "nl-q" })).status).toBe(400);
    expect(rejections()).toEqual([{ reason: "mail-invalido", status: 400, form: "apuntes" }]);
    expect(await counted()).toEqual([]);
  });

  it("sin la tabla (deploy antes que la migración) responde el mismo error y deja la línea", async () => {
    await db.run(sql`DROP TABLE newsletter_rejections`);
    try {
      const { status, data } = await post({ email: "no-es-un-mail", form: "nl-q" });
      expect(status).toBe(400);
      expect(data).toEqual({ ok: false, message: messages.api.newsletterInvalid });
      expect(rejections()).toEqual([{ reason: "mail-invalido", status: 400, form: "apuntes" }]);
      expect(error).toHaveBeenCalledWith(
        "[pluma] no se pudo contar el rechazo del alta, sigue de largo:",
        expect.anything(),
      );
    } finally {
      const migration = readFileSync(join(__dirname, "..", "..", "drizzle", "0009_newsletter_rejections.sql"), "utf8");
      await db.run(sql.raw(migration));
    }
  });
});
