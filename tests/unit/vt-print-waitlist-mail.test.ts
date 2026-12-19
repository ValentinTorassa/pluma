import { describe, expect, it, vi } from "vitest";
import { MAIL, run } from "../../scripts/vt-print-waitlist-mail.mjs";

/**
 * scripts/vt-print-waitlist-mail.mjs sin listmonk: un fetch falso que anota
 * cada llamado y contesta como la API de listmonk.
 */
const ENV = {
  LISTMONK_URL: "https://listmonk.invalid/",
  LISTMONK_API_USER: "pluma",
  LISTMONK_API_TOKEN: "token-de-prueba",
  NEWSLETTER_PRINT_LIST_UUIDS: "uuid-impreso",
};
const LIST = { id: 7, uuid: "uuid-impreso", name: "Libro: segunda tirada", optin: "double", subscriber_count: 3, subscriber_statuses: { confirmed: 2, unconfirmed: 1 } };

function listmonk(campaigns: { id: number; name: string; status: string }[] = []) {
  const calls: { method: string; path: string; body?: unknown; auth?: string }[] = [];
  const fetch = vi.fn(async (url: RequestInfo | URL, init: RequestInit = {}) => {
    const path = String(url).replace("https://listmonk.invalid", "");
    const method = init.method ?? "GET";
    calls.push({
      method,
      path,
      body: init.body ? JSON.parse(String(init.body)) : undefined,
      auth: (init.headers as Record<string, string>).Authorization,
    });
    const data =
      path.startsWith("/api/lists")
        ? { results: [{ ...LIST, id: 3, uuid: "uuid-ebook", name: "Libro: e-book" }, LIST] }
        : path.startsWith("/api/campaigns?")
          ? { results: campaigns }
          : method === "POST"
            ? { id: 41, status: "draft" }
            : { id: 41, status: "running" };
    return Response.json({ data });
  });
  return { fetch, calls };
}

const quiet = () => {};

describe("el mail de la segunda tirada", () => {
  it("corto, sin signos de exclamación, firmado por Valentín y con el link a /libro#impreso", () => {
    expect(MAIL.subject).toContain("segunda tirada");
    expect(MAIL.body).toContain("https://vtsecurity.com.ar/libro#impreso");
    expect(MAIL.body.trim().endsWith("Valentín")).toBe(true);
    expect(`${MAIL.subject}${MAIL.body}`).not.toMatch(/[!¡—–]/);
  });
});

describe("scripts/vt-print-waitlist-mail.mjs", () => {
  it("sin flags no crea ni manda nada: solo lee la lista", async () => {
    const { fetch, calls } = listmonk();
    const log = vi.fn();
    expect(await run({ argv: [], env: ENV, fetch, log })).toBe(0);
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual(["GET /api/lists?per_page=all"]);
    expect(calls[0].auth).toBe("token pluma:token-de-prueba");
    expect(log.mock.calls.flat().join("\n")).toContain("3 suscriptores, 2 confirmados");
  });

  it("sin credenciales, la prueba muestra el mail y no llama a nadie; --draft y --send fallan", async () => {
    const { fetch } = listmonk();
    expect(await run({ argv: [], env: {}, fetch, log: quiet })).toBe(0);
    expect(await run({ argv: ["--draft"], env: { ...ENV, LISTMONK_API_TOKEN: "" }, fetch, log: quiet })).toBe(1);
    expect(await run({ argv: ["--send"], env: { ...ENV, NEWSLETTER_PRINT_LIST_UUIDS: "" }, fetch, log: quiet })).toBe(1);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("--draft crea la campaña como borrador para esa lista, y no la arranca", async () => {
    const { fetch, calls } = listmonk();
    expect(await run({ argv: ["--draft"], env: ENV, fetch, log: quiet })).toBe(0);
    const post = calls.find((c) => c.method === "POST");
    expect(post).toMatchObject({
      path: "/api/campaigns",
      body: { name: MAIL.name, subject: MAIL.subject, lists: [7], type: "regular", body: MAIL.body },
    });
    expect(calls.some((c) => c.method === "PUT")).toBe(false);
  });

  it("--draft con el borrador ya creado no crea otro", async () => {
    const { fetch, calls } = listmonk([{ id: 40, name: MAIL.name, status: "draft" }]);
    expect(await run({ argv: ["--draft"], env: ENV, fetch, log: quiet })).toBe(0);
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });

  it("--send arranca el borrador", async () => {
    const { fetch, calls } = listmonk([{ id: 40, name: MAIL.name, status: "draft" }]);
    expect(await run({ argv: ["--send"], env: ENV, fetch, log: quiet })).toBe(0);
    expect(calls.at(-1)).toMatchObject({ method: "PUT", path: "/api/campaigns/40/status", body: { status: "running" } });
  });

  it("una campaña con ese nombre que ya salió no se vuelve a mandar", async () => {
    const { fetch, calls } = listmonk([{ id: 40, name: MAIL.name, status: "finished" }]);
    expect(await run({ argv: ["--send"], env: ENV, fetch, log: quiet })).toBe(1);
    expect(calls.some((c) => c.method !== "GET")).toBe(false);
  });

  it("un UUID que no está en listmonk no sigue", async () => {
    const { fetch, calls } = listmonk();
    expect(await run({ argv: ["--send"], env: { ...ENV, NEWSLETTER_PRINT_LIST_UUIDS: "otro" }, fetch, log: quiet })).toBe(1);
    expect(calls).toHaveLength(1);
  });
});
