import { sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cyberMonstersVisit, visitCounters } from "@/lib/cybermonsters-event";

/**
 * POST /api/cybermonsters de punta a punta, sin Turso: la base es una SQLite
 * en memoria con las migraciones. El pedido es como el del sitio: JSON como
 * texto, sin Content-Type de JSON y con el Origin de Cyber Monsters.
 */
const features = vi.hoisted(() => ({ cyberMonstersStats: true }));
vi.mock("server-only", () => ({}));
vi.mock("@tenant/config", () => ({
  config: { features, timeZone: "America/Argentina/Buenos_Aires" },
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
  return { db: drizzle(client, { schema }) };
});

const { POST, OPTIONS } = await import("@/feature-routes/api/cybermonsters/route");
const { db } = await import("@/db");
const { cyberMonstersDaily } = await import("@/db/schema");

const ORIGIN = "https://cybermonsters.vtsecurity.com.ar";
const VISIT = { page: "/2026-w50/", ref: "x", from: "t.co", visitor: "nuevo" };

afterEach(async () => {
  features.cyberMonstersStats = true;
  vi.useRealTimers();
  vi.restoreAllMocks();
  await db.delete(cyberMonstersDaily);
});

function post(body: string, headers: Record<string, string> = { origin: ORIGIN }) {
  return POST(
    new NextRequest("http://localhost/api/cybermonsters", {
      method: "POST",
      // Lo que pone el navegador para un body string (pedido simple, sin preflight)
      headers: { "content-type": "text/plain;charset=UTF-8", ...headers },
      body,
    }),
  );
}

/** Todas las filas como `día evento clave` → cantidad, para comparar de una vez */
async function rows() {
  const all = await db.select().from(cyberMonstersDaily);
  return Object.fromEntries(all.map((r) => [`${r.day} ${r.event} ${r.key}`, r.count]));
}

describe("visitas de Cyber Monsters", () => {
  it("acepta las tres formas de página que publica el sitio, y ninguna otra", () => {
    for (const page of ["/", "/weeks/", "/2026-w50/", "/2027-w01/"]) {
      expect(cyberMonstersVisit({ ...VISIT, page })?.page, page).toBe(page);
    }
    for (const page of ["", "/index.html", "/2026-w50", "/2026-w5/", "/weeks", "/x/", "//", "/2026-w50/index.html", "/../", 50]) {
      expect(cyberMonstersVisit({ ...VISIT, page }), String(page)).toBeNull();
    }
  });

  it("ref y from se normalizan como en comandle", () => {
    expect(cyberMonstersVisit({ ...VISIT, ref: "Discord" })?.ref).toBe("discord");
    expect(cyberMonstersVisit({ ...VISIT, ref: "" })?.ref).toBe("directo");
    expect(cyberMonstersVisit({ ...VISIT, ref: "<script>" })?.ref).toBe("otro");
    expect(cyberMonstersVisit({ ...VISIT, from: "" })?.from).toBe("ninguno");
    expect(cyberMonstersVisit({ ...VISIT, from: "interno" })?.from).toBe("interno");
    expect(cyberMonstersVisit({ ...VISIT, from: "WWW.LinkedIn.com" })?.from).toBe("www.linkedin.com");
    expect(cyberMonstersVisit({ ...VISIT, from: "a b" })?.from).toBe("otro");
  });

  it("visitor es nuevo, vuelve o nada; otra cosa no es una visita", () => {
    expect(cyberMonstersVisit({ ...VISIT, visitor: "vuelve" })?.visitor).toBe("vuelve");
    expect(cyberMonstersVisit({ ...VISIT, visitor: null })?.visitor).toBeNull();
    expect(cyberMonstersVisit({ page: "/", ref: "", from: "" })?.visitor).toBeNull();
    for (const visitor of ["Nuevo", "otro", 1, true]) {
      expect(cyberMonstersVisit({ ...VISIT, visitor }), String(visitor)).toBeNull();
    }
  });

  it("sin ref o sin from, o si no es un objeto, no es una visita", () => {
    expect(cyberMonstersVisit({ page: "/", from: "" })).toBeNull();
    expect(cyberMonstersVisit({ page: "/", ref: "" })).toBeNull();
    expect(cyberMonstersVisit(null)).toBeNull();
    expect(cyberMonstersVisit([VISIT])).toBeNull();
    expect(cyberMonstersVisit("/")).toBeNull();
  });

  it("una visita suma la página, el ref y el host, y visitor solo si vino", () => {
    const visit = cyberMonstersVisit(VISIT)!;
    expect(visitCounters(visit)).toEqual([
      { event: "open", key: "/2026-w50/" },
      { event: "ref", key: "x" },
      { event: "from", key: "t.co" },
      { event: "visitor", key: "nuevo" },
    ]);
    expect(visitCounters({ ...visit, visitor: null })).toHaveLength(3);
  });
});

describe("POST /api/cybermonsters", () => {
  it("una visita suma 1 en cada contador del día y responde 204 sin cuerpo", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-14T15:00:00Z"));
    const res = await post(JSON.stringify(VISIT));
    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
    expect(res.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    expect(res.headers.get("vary")).toBe("Origin");

    // La segunda página del mismo navegador ese día ya no trae visitor
    await post(JSON.stringify({ page: "/", ref: "", from: "interno" }));
    expect(await rows()).toEqual({
      "2026-12-14 open /2026-w50/": 1,
      "2026-12-14 open /": 1,
      "2026-12-14 ref x": 1,
      "2026-12-14 ref directo": 1,
      "2026-12-14 from t.co": 1,
      "2026-12-14 from interno": 1,
      "2026-12-14 visitor nuevo": 1,
    });

    await post(JSON.stringify({ ...VISIT, visitor: "vuelve" }));
    const after = await rows();
    expect(after["2026-12-14 open /2026-w50/"]).toBe(2);
    expect(after["2026-12-14 visitor vuelve"]).toBe(1);
  });

  it("cambia de día a la medianoche argentina", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-15T02:59:59Z"));
    await post(JSON.stringify(VISIT));
    vi.setSystemTime(new Date("2026-12-15T03:00:00Z"));
    await post(JSON.stringify(VISIT));
    const after = await rows();
    expect(after["2026-12-14 visitor nuevo"]).toBe(1);
    expect(after["2026-12-15 visitor nuevo"]).toBe(1);
  });

  it("otro Origin, o ninguno, es 403 y no cuenta", async () => {
    const cases: Record<string, string>[] = [{ origin: "https://evil.example" }, { origin: "http://cybermonsters.vtsecurity.com.ar" }, { origin: "null" }, {}];
    for (const headers of cases) {
      const res = await post(JSON.stringify(VISIT), headers);
      expect(res.status, JSON.stringify(headers)).toBe(403);
    }
    expect(await rows()).toEqual({});
  });

  it("un body roto, una página que no es del sitio o uno de más de 512 bytes es 400 y no cuenta nada", async () => {
    const bodies = [
      "no es json",
      "",
      JSON.stringify({ ...VISIT, page: "/admin/" }),
      JSON.stringify({ ...VISIT, visitor: "siempre" }),
      JSON.stringify({ ...VISIT, relleno: "a".repeat(512) }),
    ];
    for (const body of bodies) {
      expect((await post(body)).status, body.slice(0, 40)).toBe(400);
    }
    expect(await rows()).toEqual({});
  });

  it("sin cybermonsters_daily (deploy antes que la 0013) responde 204 y queda en el log", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await db.run(sql`ALTER TABLE cybermonsters_daily RENAME TO cybermonsters_daily_offline`);
    try {
      expect((await post(JSON.stringify(VISIT))).status).toBe(204);
      expect(log).toHaveBeenCalledOnce();
    } finally {
      await db.run(sql`ALTER TABLE cybermonsters_daily_offline RENAME TO cybermonsters_daily`);
    }
    expect(await rows()).toEqual({});
  });

  it("el preflight deja pasar solo al sitio", async () => {
    const res = await OPTIONS();
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    expect(res.headers.get("access-control-allow-methods")).toBe("POST, OPTIONS");
  });

  it("con la feature apagada es 404", async () => {
    features.cyberMonstersStats = false;
    await expect(post(JSON.stringify(VISIT))).rejects.toThrow();
    await expect(OPTIONS()).rejects.toThrow();
  });
});
