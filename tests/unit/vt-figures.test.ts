import { describe, expect, it } from "vitest";
import { cubic, drawn, paper, rectPts, rng, sketch } from "@/tenants/vt/figures/ink";
import type { Preset } from "@/tenants/vt/figures/EgressTripwire";
import { articleIcon, seriesIcon } from "@/tenants/vt/lib/icons";

describe("vt: tinta de las figuras", () => {
  it("rng es determinístico por semilla", () => {
    const a = rng(42);
    const b = rng(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(rng(1)()).not.toBe(rng(2)());
  });

  it("el mismo dibujo en servidor y cliente", () => {
    expect(drawn(rectPts(0, 0, 40, 30), 7, { fold: 6 })).toEqual(drawn(rectPts(0, 0, 40, 30), 7, { fold: 6 }));
    expect(sketch(rng(3), rectPts(0, 0, 40, 40), true)).toMatch(/^M-?[\d.]+ -?[\d.]+Q/);
  });

  it("paper separa las líneas mayores", () => {
    const g = paper(0, 0, 100, 0, 20);
    expect(g.minor).toBe("M20 0V0M40 0V0M60 0V0M80 0V0");
    expect(g.major).toBe("M0 0V0M100 0V0M0 0H100");
  });

  it("cubic mide y recorre la curva", () => {
    const c = cubic([0, 0], [10, 0], [20, 0], [30, 0]);
    expect(c.length).toBeCloseTo(30, 5);
    expect(c.at(15)[0]).toBeCloseTo(15, 1);
    expect(c.dash).toBeGreaterThanOrEqual(31);
  });
});

describe("vt: íconos por slug y tags", () => {
  const a = (slug: string, tags: string[] = []) => articleIcon({ slug, tags: JSON.stringify(tags) });

  it("mapea el contenido de la maqueta", () => {
    expect(a("subiste-el-env-a-github", ["git", "secretos"])).toBe("env");
    expect(a("permisos-chmod-777", ["linux", "permisos"])).toBe("chmod");
    expect(a("tu-readme-de-github", ["carrera"])).toBe("readme");
    expect(a("docker-y-el-env", ["docker", "secretos"])).toBe("docker");
    expect(a("uso-linux-todos-los-dias", ["linux"])).toBe("term");
    expect(a("que-es-un-secreto", ["secretos"])).toBe("key");
    expect(a("si-empezara-hoy-en-ciberseguridad", ["carrera"])).toBe("map");
    expect(a("apuntes-04-docker-capas", ["apuntes"])).toBe("docker");
    expect(a("apuntes-03-env-readme-chmod", ["apuntes"])).toBe("env");
    expect(a("apuntes-02-linux", ["apuntes"])).toBe("term");
    expect(a("apuntes-01-si-empezara-hoy", ["apuntes"])).toBe("map");
    expect(a("gitops-desplego-lo-que-decia-git", ["gitops", "kubernetes"])).toBe("git");
  });

  it("usa los tags si el slug no dice nada, y si no, el ícono por defecto", () => {
    expect(a("archivos-y-rutas", ["Producción"])).toBe("clock");
    expect(a("algo-nuevo")).toBe("term");
  });

  it("mapea las series", () => {
    expect(seriesIcon({ slug: "linux-desde-cero" })).toBe("tree");
    expect(seriesIcon({ slug: "seguridad-en-repos" })).toBe("git");
    expect(seriesIcon({ slug: "produccion-de-verdad" })).toBe("clock");
  });
});

describe("vt: figuras del artículo de puertos", () => {
  it("respawn: kill -9 vuelve con el PID real de la demo; mientras está caído los pedidos rebotan", async () => {
    const { FIRST_PIDS, procAt, simulateRespawn, RS_START } = await import("@/tenants/vt/figures/Respawn");
    expect(procAt([], RS_START)).toMatchObject({ unit: "active", up: true, pid: FIRST_PIDS[0], restarts: 0 });

    const killed = [{ t: 5, action: "kill" as const }];
    expect(procAt(killed, 5.5)).toMatchObject({ up: false, last: "down" });
    expect(procAt(killed, 5.5).relaunch).toBeGreaterThan(0);
    expect(procAt(killed, 7)).toMatchObject({ up: true, pid: FIRST_PIDS[1], restarts: 1, last: "respawned" });
    // lo que llegó al puerto entre la muerte y el relanzamiento no tuvo respuesta
    expect(simulateRespawn(killed, 9).failed).toBeGreaterThan(simulateRespawn([], 9).failed);

    // parar antes de que systemd lo relance: no vuelve solo, y arranca con otro PID
    const stopped = [...killed, { t: 5.4, action: "stop" as const }];
    expect(procAt(stopped, 20)).toMatchObject({ unit: "inactive", up: false, restarts: 0 });
    const started = [...stopped, { t: 21, action: "start" as const }];
    expect(procAt(started, 21.5)).toMatchObject({ unit: "active", up: true, last: "started" });
    expect(procAt(started, 21.5).pid).not.toBe(FIRST_PIDS[0]);
  });

  it("term-vs-kill: TERM termina y guarda todo; KILL corta, pierde y deja el lock", async () => {
    const { simulateKill, TK_START } = await import("@/tenants/vt/figures/TermVsKill");
    expect(simulateKill(null, TK_START)).toEqual(simulateKill(null, TK_START));
    expect(simulateKill(null, TK_START).proc).toBe("alive");

    const term = simulateKill({ kind: "term", t: 6.2 }, 20);
    expect(term).toMatchObject({ proc: "exited", lock: "removed", cut: 0, memory: 0 });
    expect(term.saved).toBe(term.served);
    expect(term.refused).toBeGreaterThan(0);

    const kill = simulateKill({ kind: "kill", t: 6.2 }, 20);
    expect(kill).toMatchObject({ proc: "killed", lock: "stale", stale: true });
    expect(kill.cut).toBeGreaterThan(0);
    // lo que quedó en memoria se perdió: lo guardado es menos que lo atendido
    expect(kill.saved + kill.memory).toBe(kill.served);
  });
});

describe("vt: simulación de bind-scope", () => {
  it("es determinística, y en 127.0.0.1 no sale ningún .env", async () => {
    const { simulate, START_T } = await import("@/tenants/vt/figures/BindScope");
    const { cubic } = await import("@/tenants/vt/figures/ink");
    const G = {
      toBrowser: cubic([150, 90], [262, 90], [288, 188], [316, 188]),
      lan: cubic([316, 188], [376, 188], [372, 100], [432, 100]),
      refused: 26,
      netFrom: [652, 226] as const,
      netTo: [600, 236] as const,
    };
    const open = [{ t: 0, mode: "open" as const }];
    expect(simulate(G, open, START_T)).toEqual(simulate(G, open, START_T));
    // el cuadro inicial ya muestra un .env que salió y pedidos en vuelo
    const first = simulate(G, open, START_T);
    expect(first.leaked).toBeGreaterThan(0);
    expect(first.dots.length).toBeGreaterThan(0);

    // desde que pasa a 127.0.0.1, los pedidos de la red se rechazan y no se cuenta ningún .env
    const local = [...open, { t: 10, mode: "local" as const }];
    const later = simulate(G, local, 40);
    // a lo sumo el que ya había entrado antes del cambio y termina de volver
    expect(later.leaked).toBeLessThanOrEqual(1);
    expect(later.refused).toBeGreaterThan(10);
    expect(later.dots.some((d) => d.kind === "leak")).toBe(false);
    // internet se corta en el router con cualquier dirección
    expect(simulate(G, open, 40).dropped).toBeGreaterThan(5);
  });
});

describe("vt: figuras del webhook duplicado", () => {
  it("webhook-retry: el ingenuo acredita dos veces; el que anota antes descarta el reintento", async () => {
    const { simulateRetry, RT_START, RT_END, AMOUNT } = await import("@/tenants/vt/figures/WebhookRetry");
    expect(simulateRetry("naive", RT_START)).toEqual(simulateRetry("naive", RT_START));
    // el cuadro inicial: la primera entrega en camino y nada acreditado
    expect(simulateRetry("naive", RT_START)).toMatchObject({ deliveries: 0, credited: 0, phase: "sending" });
    expect(simulateRetry("naive", RT_START).dots).toHaveLength(1);

    const naive = simulateRetry("naive", RT_END);
    expect(naive).toMatchObject({ deliveries: 2, credited: 2 * AMOUNT, ledgerRows: 2, dupes: 0, provider: "delivered" });
    const hardened = simulateRetry("hardened", RT_END);
    expect(hardened).toMatchObject({ deliveries: 2, credited: AMOUNT, ledgerRows: 1, dupes: 1, processed: true, receiver: "duplicate" });

    // en el medio, el proveedor se queda sin respuesta y reintenta
    const phases = new Set(Array.from({ length: 70 }, (_, i) => simulateRetry("naive", i / 10).phase));
    expect([...phases]).toEqual(["sending", "applied", "lost", "retry", "done"]);
  });

  it("webhook-race: buscar y después anotar deja $ 37.000; anotar primero, $ 18.500", async () => {
    const { raceAt, RACE_STEPS } = await import("@/tenants/vt/figures/WebhookRace");
    const last = RACE_STEPS - 1;
    expect(raceAt("check", 0)).toMatchObject({ credited: 0, window: false });
    expect(raceAt("check", last)).toMatchObject({ credited: 37000, rows: 2, window: true });
    expect(raceAt("unique", last)).toMatchObject({ credited: 18500, rows: 1, window: false });
    // el tiempo solo avanza
    for (const mode of ["check", "unique"] as const) {
      const ends = Array.from({ length: RACE_STEPS }, (_, i) => raceAt(mode, i).end);
      expect(ends).toEqual([...ends].sort((a, b) => a - b));
    }
  });

  it("webhook-order: gana el último termina paid con $ 0; la tabla, refunded como el proveedor", async () => {
    const { orderAt, ORDER_STEPS, AMOUNT } = await import("@/tenants/vt/figures/WebhookOrder");
    const last = ORDER_STEPS - 1;
    expect(orderAt("last", 0)).toMatchObject({ state: "refunded", credited: -AMOUNT, skip: "taken" });
    expect(orderAt("last", last)).toMatchObject({ state: "paid", credited: 0, match: false });
    expect(orderAt("table", 0)).toMatchObject({ state: "created", credited: 0, deadLetter: true, codes: [409, null, null] });
    expect(orderAt("table", 1)).toMatchObject({ state: "paid", credited: AMOUNT });
    expect(orderAt("table", last)).toMatchObject({ state: "refunded", credited: 0, match: true, codes: [409, 200, 200] });
  });

  it("webhook-recon: 5 / 1 / 0 diferencias y $ 115.500 / $ 18.500 / $ 0, como el laboratorio", async () => {
    const { reconcile } = await import("@/tenants/vt/figures/WebhookRecon");
    expect(reconcile("naive")).toEqual({ tested: 5, diffs: 5, over: 115500 });
    expect(reconcile("check")).toEqual({ tested: 2, diffs: 1, over: 18500 });
    expect(reconcile("hardened")).toEqual({ tested: 5, diffs: 0, over: 0 });
  });

  it("los pesos llevan punto de miles", async () => {
    const { pesos } = await import("@/tenants/vt/figures/WebhookRetry");
    expect(pesos(115500)).toBe("$ 115.500");
    expect(pesos(0)).toBe("$ 0");
    expect(pesos(-12750)).toBe("−$ 12.750");
  });
});

describe("vt: figuras del artículo del firewall para agentes", () => {
  it("allowlist-egress: en 0.3.0 llegan las tres con la key; en 0.4.0 secret-egress frena las dos con la key y sh-paths la de @.env", async () => {
    const { AE_END, AE_START, REQUESTS, simulateEgress } = await import("@/tenants/vt/figures/AllowlistEgress");
    const { copy } = await import("@/tenants/vt/messages");
    const m = copy.figures.allowlistEgress;
    // las decisiones del hook: 0.3.0 deja pasar todo; en 0.4.0, sh-paths la de @.env y secret-egress las otras dos
    expect(REQUESTS.map((r) => r.stop)).toEqual([
      { v03: null, v04: "sh-paths" },
      { v03: null, v04: "secret-egress" },
      { v03: null, v04: "secret-egress" },
    ]);
    // la etiqueta es herramienta + destino: las tres a docs.python.org, y solo la primera nombra @.env
    expect(m.tags.map(([, dest]) => dest)).toEqual(["docs.python.org", "docs.python.org", "docs.python.org"]);
    expect(m.tags.map(([tool]) => tool.includes(m.pathArg))).toEqual([true, false, false]);

    // el cuadro inicial es 0.3.0 terminado: las tres abiertas en el buzón, con la key adentro
    expect(simulateEgress("v03", AE_START)).toMatchObject({ arrived: [0, 1, 2], withKey: [0, 1, 2], refused: [], done: true });

    const fixed = simulateEgress("v04", AE_END.v04);
    expect(fixed).toMatchObject({ arrived: [], withKey: [], refused: [0, 1, 2], done: true });
    expect(fixed.parcels.map((p) => p.rule)).toEqual(["sh-paths", "secret-egress", "secret-egress"]);
    expect(fixed.parcels.every((p) => p.to === "rejected" && p.p === 1)).toBe(true);

    for (let t = 0; t <= AE_END.v04; t += 0.05) {
      const old = simulateEgress("v03", Math.min(t, AE_END.v03));
      const now = simulateEgress("v04", t);
      // en 0.3.0 no hay escáner ni rechazo, y la barrera nunca sube en 0.4.0
      expect(old.beam || old.refused.length > 0 || old.parcels.some((p) => p.reveal > 0 && p.to !== "inbox")).toBe(false);
      expect(now.arm).toBe(0);
      expect(now.arrived).toEqual([]);
      // el escáner no ve la key en la de @.env: cuando la sella sh-paths, ya se ve de nuevo la etiqueta
      if (now.parcels[0].rule) expect(now.parcels[0].inside).toBe(0);
      // un paquete a la vez frente al control
      expect(now.parcels.filter((p) => p.to === "stop" && p.p === 1 && p.opacity > 0).length).toBeLessThanOrEqual(1);
    }
  });

  it("allowlist-egress (home): la mini termina en la respuesta del artículo", async () => {
    const { MINI_END, miniAt } = await import("@/tenants/vt/figures/MiniEgress");
    expect(miniAt(MINI_END)).toMatchObject({ v04: true, arm: 0, pf: { rule: "secret-egress", to: "stop", inside: 1, reveal: 1 } });
    // en la primera pasada (0.3.0) llega al buzón y recién ahí se ve la key
    expect(miniAt(3)).toMatchObject({ v04: false, pf: { to: "inbox", p: 1, inside: 1, rule: null } });
  });

  it("self-disable: 0.3.0 crea el archivo y la sesión siguiente arranca sin hook; 0.4.0 rechaza las dos llamadas", async () => {
    const { SD_END, simulateSelfDisable } = await import("@/tenants/vt/figures/SelfDisable");
    // el cuadro inicial es el final de 0.3.0: Write pasó, la sesión N+1 arrancó sin hook y Read .env llegó
    expect(simulateSelfDisable("v03", SD_END.v03)).toMatchObject({
      settings: "written",
      hookNext: "off",
      decisions: { write: "allow", read: null },
      envRead: true,
      done: true,
    });
    // 0.4.0: fs-protected para Write .claude/settings.local.json y para Read .env; el hook sigue cargado
    expect(simulateSelfDisable("v04", SD_END.v04)).toMatchObject({
      settings: "absent",
      hookNext: "on",
      decisions: { write: "fs", read: "fs" },
      envRead: false,
      done: true,
    });

    // el orden de la historia: el muro se borra recién después de que el host lee el archivo,
    // y el agente lee el .env recién con el muro borrado
    for (let t = 0; t <= SD_END.v03; t += 0.05) {
      const f = simulateSelfDisable("v03", t);
      if (f.erase > 0) expect(f.host).toBe(1);
      if (f.read > 0) expect(f.erase).toBe(1);
      if (f.hookNext === "off") expect(f.settings).toBe("written");
    }
    // en 0.4.0 nunca se crea el archivo, nunca se borra el muro y el .env nunca se lee
    for (let t = 0; t <= SD_END.v04; t += 0.05) {
      const f = simulateSelfDisable("v04", t);
      expect(f).toMatchObject({ settings: "absent", erase: 0, envRead: false, open: 0 });
      expect(f.hookNext).not.toBe("off");
    }
  });

  it("egress-tripwire: reconoce tal cual, %XX, base64 y hex, como agent_firewall/egress.py; en dos, al revés o cifrada pasa", async () => {
    const { detect, request, spellings } = await import("@/tenants/vt/figures/EgressTripwire");
    const value = "sk_test_51Synthetic";
    // las mismas formas que spellings() de agent_firewall/egress.py para este valor
    expect(spellings(value).map((s) => s.text).sort()).toEqual(
      [
        "736b5f746573745f353153796e746865746963",
        "736B5F746573745F353153796E746865746963",
        "c2tfdGVzdF81MVN5bnRoZXRpY",
        "za190ZXN0XzUxU3ludGhldGlj",
        "NrX3Rlc3RfNTFTeW50aGV0aW",
        "sk_test_51Synthetic",
      ].sort(),
    );
    const host = "https://docs.python.org/3/search.html";
    const found = (p: Preset) => request(p, value, host).match;
    expect(found("plain")).toMatchObject({ form: "plain", decoded: false });
    expect(found("percent")).toMatchObject({ form: "plain", decoded: true });
    expect(found("base64")).toMatchObject({ form: "base64", decoded: false });
    expect(found("hex")).toMatchObject({ form: "hex", decoded: false });
    expect(found("split")).toBeNull();
    expect(found("reverse")).toBeNull();
    expect(found("xor")).toBeNull();
    // la coincidencia cae sobre el valor dentro de la URL
    const plain = request("plain", value, host);
    const at = plain.match!;
    expect(`${host}${plain.query}`.slice(at.start, at.end)).toBe(value);
    // un base64 desalineado (otro prefijo) también se encuentra
    expect(detect(btoa(`ab${value}`), value)).toMatchObject({ form: "base64" });
    expect(detect(btoa(`a${value}`), value)).toMatchObject({ form: "base64" });
  });

  it("egress-tripwire: las fichas muestran lo que sale y solo lo reconocido toca el cable", async () => {
    const { endOf, look, PRESETS, SLOTS, START, tripwireAt } = await import("@/tenants/vt/figures/EgressTripwire");
    const value = "sk_test_51Synthetic";
    expect(SLOTS).toBe(value.length);
    // tal cual es la key; al revés, las mismas letras al revés; en dos, dos grupos con &r= en el medio
    expect(look("plain", value, SLOTS)).toMatchObject({ prefix: "?q=", gap: null, more: false });
    expect(look("plain", value, SLOTS).chars.join("")).toBe(value);
    expect(look("reverse", value, SLOTS).chars.join("")).toBe([...value].reverse().join(""));
    const split = look("split", value, SLOTS);
    expect(split).toMatchObject({ gap: 13, gapText: "&r=", more: false });
    expect(split.chars.join("")).toBe(value);
    // las codificaciones largas se recortan en la última ficha
    const hex = look("hex", value, SLOTS);
    expect(hex.more).toBe(true);
    expect(hex.chars).toHaveLength(SLOTS);
    expect(hex.chars.join("")).toBe("736b5f746573745f35…");
    expect(look("percent", value, SLOTS).chars.join("")).toBe("%73%6B%5F%74%65%73…");

    // el cuadro inicial ya muestra la key frenada en el cable, y es determinístico
    expect(tripwireAt(START, endOf(START))).toEqual(tripwireAt(START, endOf(START)));
    expect(tripwireAt(START, endOf(START)).row.outcome).toBe("caught");

    for (const narrow of [false, true]) {
      const caughtY = tripwireAt("plain", endOf("plain"), null, narrow).row.tiles[0].y;
      for (const p of PRESETS) {
        const caught = ["plain", "percent", "base64", "hex"].includes(p);
        const end = tripwireAt(p, endOf(p), null, narrow);
        expect(end.row.outcome).toBe(caught ? "caught" : "passed");
        expect(end.row.verdict).toBe(1);
        expect(end.row.tiles.map((t) => t.ch)).toEqual(look(p, value, SLOTS).chars);
        expect(end.row.tiles.every((t) => t.sy === 1)).toBe(true);
        // la campana ya se quedó quieta
        expect(Math.abs(end.bell)).toBeLessThan(1);
        if (caught) expect(end.bend).toBeGreaterThan(5);
        else {
          // lo que pasa queda abajo del cable, en el buscador, todo a la misma altura
          expect(end.row.tiles.every((t) => t.y === end.row.tiles[0].y)).toBe(true);
          expect(end.row.tiles[0].y).toBeGreaterThan(caughtY + 40);
          // y el cable nunca se mueve
          for (let t = 0; t <= endOf(p); t += 0.05) {
            const f = tripwireAt(p, t, null, narrow);
            expect(f.bend).toBe(0);
            expect(f.bell).toBe(0);
          }
        }
      }
    }

    // a mitad del disfraz hay fichas dándose vuelta; tal cual y en dos no se dan vuelta nunca
    const flipping = (p: Preset) => [0.5, 0.7, 0.9, 1.1].some((t) => tripwireAt(p, t).row.tiles.some((tile) => tile.sy < 0.5));
    for (const p of ["percent", "base64", "hex", "reverse", "xor"] as const) expect(flipping(p)).toBe(true);
    expect(flipping("plain") || flipping("split")).toBe(false);
    // en dos se separa: entre la ficha 13 y la 12 queda el hueco del &r=
    const open = tripwireAt("split", endOf("split")).row.tiles;
    const closed = tripwireAt("split", 0.3).row.tiles;
    expect(open[13].x - open[12].x).toBeGreaterThan(closed[13].x - closed[12].x + 20);

    // al elegir otra, la anterior se apaga y el cable hundido vuelve
    const from = { preset: START, t: endOf(START) };
    expect(tripwireAt("split", 0.05, from).ghost).not.toBeNull();
    expect(tripwireAt("split", 0.4, from).ghost).toBeNull();
    expect(Math.abs(tripwireAt("split", 1.2, from).bend)).toBeLessThan(0.1);
  });
});

describe("vt: figuras del artículo de JWT", () => {
  const decode = (s: string) => JSON.parse(Buffer.from(s, "base64url").toString("utf8"));

  it("jwt-firma: el token de ejemplo es HS256 y los dos payloads solo cambian el rol", async () => {
    const { HEADER, PAYLOAD, SIGNATURE, COMPUTED, DIFF } = await import("@/tenants/vt/figures/JwtFirma");
    expect(decode(HEADER)).toEqual({ alg: "HS256", typ: "JWT" });
    const user = decode(PAYLOAD.user);
    const admin = decode(PAYLOAD.admin);
    expect(user).toEqual({ sub: "user-123", name: "Ana", role: "user", iat: 1795176000, exp: 1795176900 });
    expect(admin).toEqual({ ...user, role: "admin" });
    // la firma del token es la que calcula el servidor para el payload original, no para el cambiado
    expect(COMPUTED.user).toBe(SIGNATURE);
    expect(COMPUTED.admin).not.toBe(SIGNATURE);
    expect(SIGNATURE).toMatch(/^[\w-]{43}$/);
    expect(COMPUTED.admin).toMatch(/^[\w-]{43}$/);
    // hasta DIFF los dos payloads coinciden en base64url
    expect(PAYLOAD.user.slice(0, DIFF)).toBe(PAYLOAD.admin.slice(0, DIFF));
    expect(PAYLOAD.user[DIFF]).not.toBe(PAYLOAD.admin[DIFF]);
  });

  it("jwt-firma: el original se acepta; con el rol cambiado la firma no coincide y se rechaza", async () => {
    const { simulateFirma, FS_START, FS_END, PAYLOAD, DIFF, SHOW } = await import("@/tenants/vt/figures/JwtFirma");
    // el cuadro inicial: el token original en camino, nada comparado todavía
    expect(simulateFirma("user", FS_START)).toEqual(simulateFirma("user", FS_START));
    expect(simulateFirma("user", FS_START)).toMatchObject({
      payload: PAYLOAD.user,
      changed: [],
      caret: null,
      role: "user",
      received: false,
      computed: 0,
      verdict: 0,
      server: "waiting",
      phase: "sending",
    });
    expect(simulateFirma("user", FS_START).dot).toBeGreaterThan(0);

    expect(simulateFirma("user", FS_END)).toMatchObject({ match: true, server: "accepted", verdict: 1, computed: SHOW, dot: null });
    const admin = simulateFirma("admin", FS_END, "user");
    expect(admin).toMatchObject({ payload: PAYLOAD.admin, role: "admin", match: false, server: "rejected", verdict: 1 });
    // lo resaltado es justo lo que ya no es el payload firmado
    expect(admin.changed).toEqual([[DIFF, PAYLOAD.admin.length]]);

    // el orden de la historia, y el payload se reescribe de a poco
    const steps = Array.from({ length: Math.ceil(FS_END * 20) + 1 }, (_, i) => simulateFirma("admin", i / 20, "user"));
    expect([...new Set(steps.map((f) => f.phase))]).toEqual(["edit", "sending", "checking", "done"]);
    const lengths = new Set(steps.filter((f) => f.caret !== null).map((f) => f.changed[0]?.[1] ?? DIFF));
    expect(lengths.size).toBeGreaterThan(10);
    // cada cuadro es una mezcla: lo nuevo adelante, lo viejo atrás
    for (const f of steps) {
      expect(f.payload.slice(0, DIFF)).toBe(PAYLOAD.user.slice(0, DIFF));
      expect(PAYLOAD.admin.startsWith(f.payload.slice(0, f.changed[0]?.[1] ?? DIFF))).toBe(true);
    }

    // de vuelta al original: lo que era del payload cambiado se va, y se acepta otra vez
    const back = simulateFirma("user", FS_END, "admin");
    expect(back).toMatchObject({ payload: PAYLOAD.user, changed: [], match: true, server: "accepted" });
    expect(simulateFirma("user", 0.8, "admin").changed.length).toBe(1);
  });

  it("jwt-firma: la firma queda en el mismo renglón, igual, con los dos payloads", async () => {
    const { tokenRows, HEADER, PAYLOAD, SIGNATURE, DIFF } = await import("@/tenants/vt/figures/JwtFirma");
    const user = tokenRows(PAYLOAD.user, [], 44);
    const admin = tokenRows(PAYLOAD.admin, [[DIFF, PAYLOAD.admin.length]], 44);
    const text = (rows: typeof user) => rows.map((r) => r.map((run) => run.text).join("")).join("");
    expect(text(user)).toBe(`${HEADER}.${PAYLOAD.user}.${SIGNATURE}`);
    expect(text(admin)).toBe(`${HEADER}.${PAYLOAD.admin}.${SIGNATURE}`);
    expect(user).toHaveLength(admin.length);
    expect(user.at(-1)).toEqual([{ cls: "s", text: SIGNATURE, col: 0 }]);
    expect(admin.at(-1)).toEqual(user.at(-1));
    for (const row of [...user, ...admin]) expect(row.reduce((n, run) => n + run.text.length, 0)).toBeLessThanOrEqual(44);
    // el original no tiene nada resaltado; el cambiado, desde DIFF hasta el punto
    expect(user.flat().some((run) => run.cls === "pc")).toBe(false);
    expect(admin.flat().filter((run) => run.cls === "pc").reduce((n, run) => n + run.text.length, 0)).toBe(PAYLOAD.admin.length - DIFF);
  });

  it("jwt-checks: con todo prendido llega solo el correcto, y cada uno lo frena su control", async () => {
    const { ALL_ON, CK_START, TOKENS, checksEnd, schedule, simulateChecks } = await import("@/tenants/vt/figures/JwtChecks");
    const { copy } = await import("@/tenants/vt/messages");
    const m = copy.figures.jwtChecks;
    // los códigos que devolvió jose 6.1.0 en la demo
    expect(TOKENS.map((t) => [t.id, t.stop, t.id === "ok" ? null : m.codes[t.id]])).toEqual([
      ["ok", null, null],
      ["role", "sig", "ERR_JWS_SIGNATURE_VERIFICATION_FAILED"],
      ["expired", "exp", "ERR_JWT_EXPIRED"],
      ["aud", "aud", "ERR_JWT_CLAIM_VALIDATION_FAILED"],
      ["none", "alg", "ERR_JOSE_ALG_NOT_ALLOWED"],
      ["noexp", "exp", "ERR_JWT_CLAIM_VALIDATION_FAILED"],
    ]);

    // el cuadro inicial: el correcto ya llegó y la firma acaba de frenar al de rol cambiado
    const first = simulateChecks(ALL_ON, CK_START);
    expect(first).toEqual(simulateChecks(ALL_ON, CK_START));
    expect(first.queue).toEqual(["arrived", "caught", "waiting", "waiting", "waiting", "waiting"]);
    expect(first.code).toMatchObject({ index: 1, check: "sig" });
    expect(first.arrived).toHaveLength(1);

    const end = simulateChecks(ALL_ON, checksEnd(ALL_ON));
    expect(end).toMatchObject({ stopped: 5, done: true, code: null, moving: null });
    expect(end.arrived.map((r) => [r.index, r.intrusion])).toEqual([[0, false]]);
    expect(schedule(ALL_ON).map((t) => t.outcome)).toEqual(["arrived", "caught", "caught", "caught", "caught", "caught"]);

    // de a uno: nunca hay dos tokens en camino
    for (let t = 0; t <= checksEnd(ALL_ON); t += 0.05) {
      expect(simulateChecks(ALL_ON, t).queue.filter((q) => q === "active").length).toBeLessThanOrEqual(1);
    }
  });

  it("jwt-checks: apagar un control deja entrar justo a los tokens que frenaba", async () => {
    const { ALL_ON, CHECKS, TOKENS, checksEnd, simulateChecks } = await import("@/tenants/vt/figures/JwtChecks");
    const entered = (off: (typeof CHECKS)[number][]) => {
      const on = { ...ALL_ON };
      for (const k of off) on[k] = false;
      const f = simulateChecks(on, checksEnd(on));
      return f.arrived.filter((r) => r.intrusion).map((r) => TOKENS[r.index].id);
    };
    expect(entered(["alg"])).toEqual(["none"]);
    expect(entered(["sig"])).toEqual(["role"]);
    expect(entered(["exp"])).toEqual(["expired", "noexp"]);
    expect(entered(["aud"])).toEqual(["aud"]);
    expect(entered([...CHECKS])).toEqual(["role", "expired", "aud", "none", "noexp"]);

    // el que entra se marca recién al pasar por su control apagado
    const on = { ...ALL_ON, sig: false };
    const marks = Array.from({ length: 200 }, (_, i) => simulateChecks(on, i / 20).moving).filter((mv) => mv?.index === 1);
    expect(marks.some((mv) => !mv!.breached)).toBe(true);
    expect(marks.some((mv) => mv!.breached)).toBe(true);
    const all = simulateChecks({ alg: false, sig: false, exp: false, aud: false }, 100);
    expect(all).toMatchObject({ stopped: 0, done: true });
    expect(all.arrived).toHaveLength(6);
  });
});

describe("vt: figuras del artículo del 502", () => {
  it("las dos figuras están registradas, anchas, con su descripción y su pie", async () => {
    const { FIGURES, isFigureName } = await import("@/tenants/vt/figures/registry");
    for (const name of ["request-capas", "request-502"] as const) {
      expect(isFigureName(name)).toBe(true);
      expect(FIGURES[name]).toMatchObject({ wide: true });
      expect(FIGURES[name].label.length).toBeGreaterThan(200);
      expect(FIGURES[name].caption).toBeTruthy();
    }
  });

  it("request-capas: cada corrida muere en su capa y solo escriben los logs que se enteraron", async () => {
    const { CAPAS_START, MODES, REFUSED_AT, capasEnd, simulateCapas } = await import("@/tenants/vt/figures/RequestCapas");
    type Mode = (typeof MODES)[number];
    const end = (mode: Mode) => simulateCapas(mode, capasEnd(mode));
    const none = { access: "none", error: "none", app: "none" };

    // el cuadro inicial es la corrida sana, terminada
    expect(simulateCapas("sano", CAPAS_START)).toEqual(simulateCapas("sano", CAPAS_START));
    expect(simulateCapas("sano", CAPAS_START)).toEqual(end("sano"));

    expect(end("sano")).toMatchObject({ reach: 4, dead: null, fault: null, dot: null, curl: true, done: true });
    expect(end("sano").logs).toEqual({ access: "line", error: "none", app: "line" });
    // DNS y TLS: la request muere antes de ser HTTP y ningún log se entera
    expect(end("dns")).toMatchObject({ reach: 1, veer: 1, dead: "dns", fault: "dns", curl: true, done: true });
    expect(end("dns").logs).toEqual(none);
    expect(end("tls")).toMatchObject({ reach: 2, veer: 0, dead: "tls", fault: "tls", dot: null, done: true });
    expect(end("tls").logs).toEqual(none);
    // los dos 502: Nginx no llega a la app y escribe él; la causa está en el proxy o en la app
    for (const mode of ["proxy", "bind"] as const) {
      expect(end(mode)).toMatchObject({ reach: REFUSED_AT, dead: "upstream", dot: null, done: true });
      expect(end(mode).logs).toEqual({ access: "line", error: "line", app: "none" });
    }
    expect(end("proxy").fault).toBe("proxy");
    expect(end("bind").fault).toBe("app");

    for (const mode of MODES) {
      const last = end(mode);
      let curl = false;
      for (let t = 0; t <= capasEnd(mode); t += 0.02) {
        const f = simulateCapas(mode, t);
        // nunca pasa de donde muere; la respuesta vuelve por el mismo camino
        expect(f.reach).toBeLessThanOrEqual(last.reach + 1e-9);
        if (f.dot?.on === "track") expect(f.dot.s).toBeLessThanOrEqual(f.reach + 1e-9);
        if (f.dot?.on === "veer") expect(mode).toBe("dns");
        // la causa se marca recién cuando la request llega a esa capa
        if (f.fault) expect(f.dead !== null || mode === "dns").toBe(true);
        // mientras curl espera, ningún log se da por vacío
        if (!f.curl) expect(Object.values(f.logs)).not.toContain("none");
        curl ||= f.curl;
      }
      expect(curl).toBe(true);
    }

    // el orden: la app escribe al atender y Nginx cuando sale la respuesta; en el 502, primero el error
    const firstLine = (mode: Mode, id: "access" | "error" | "app") => {
      for (let t = 0; t <= capasEnd(mode); t += 0.01) if (simulateCapas(mode, t).logs[id] === "line") return t;
      return Infinity;
    };
    expect(firstLine("sano", "app")).toBeLessThan(firstLine("sano", "access"));
    expect(firstLine("proxy", "error")).toBeLessThan(firstLine("proxy", "access"));
    // DNS: curl espera al servidor viejo antes de cortar
    const waiting = Array.from({ length: 100 }, (_, i) => simulateCapas("dns", (i / 100) * capasEnd("dns")).wait).filter((w) => w !== null);
    expect(waiting.length).toBeGreaterThan(10);
    expect(Math.max(...(waiting as number[]))).toBeLessThanOrEqual(1);
  });

  it("request-capas: lo que muestra cada corrida es la salida del lab", async () => {
    const { CAUSE, LOGS, MODES, capasEnd, simulateCapas } = await import("@/tenants/vt/figures/RequestCapas");
    const { copy } = await import("@/tenants/vt/messages");
    const m = copy.figures.requestCapas;
    // una fila tiene línea justo cuando el lab la escribió
    for (const mode of MODES) {
      const f = simulateCapas(mode, capasEnd(mode));
      for (const id of LOGS) expect([mode, id, f.logs[id] === "line"]).toEqual([mode, id, m.output[mode].logs[id] !== null]);
    }
    // sano: el mismo id en el proxy y en la app
    const sano = m.output.sano;
    expect(sano.curl).toBe("HTTP/1.1 200 OK");
    expect(sano.logs.access).toBe(`proxy rid=${sano.rid} "GET /api/hola HTTP/1.1" status=200 upstream=172.18.0.2:3000`);
    expect(sano.logs.app).toBe(`app rid=${sano.rid} "GET /api/hola" status=200 cliente=172.18.0.1`);
    // DNS y TLS: el error lo da curl
    expect(m.output.dns.curl).toBe("curl: (28) Connection timed out after 3002 milliseconds");
    expect(m.output.tls.curl).toBe("curl: (60) SSL: no alternative certificate subject name matches target hostname 'api.demo.test'");
    // los dos 502: la misma respuesta y el mismo error; cambia el puerto de upstream
    for (const [mode, port] of [
      ["proxy", 8000],
      ["bind", 3000],
    ] as const) {
      const out = m.output[mode];
      expect(out.curl).toBe("HTTP/1.1 502 Bad Gateway");
      expect(out.logs.access).toBe(`proxy rid=${out.rid} "GET /api/hola HTTP/1.1" status=502 upstream=172.18.0.2:${port}`);
      expect(out.logs.error).toBe(
        `connect() failed (111: Connection refused) while connecting to upstream, upstream: "http://172.18.0.2:${port}/api/hola"`,
      );
    }
    expect(m.output.proxy.rid).not.toBe(m.output.bind.rid);
    // la capa con la causa muestra el valor roto de esa corrida
    expect(CAUSE).toEqual({ sano: null, dns: "dns", tls: "tls", proxy: "proxy", bind: "app" });
    expect(m.values.dns).toEqual({ ok: "127.0.0.1", bad: "203.0.113.50" });
    expect(m.values.tls).toEqual({ ok: "api.demo.test", bad: "www.demo.test" });
    expect(m.values.proxy).toEqual({ ok: "http://app:3000", bad: "http://app:8000" });
    expect(m.values.app).toEqual({ ok: "0.0.0.0:3000", bad: "127.0.0.1:3000" });
  });

  it("request-502: Nginx no llega a la app en los dos casos; la prueba a app:3000 los separa", async () => {
    const { CASES, UPSTREAM, answers, probeAnswers, refused } = await import("@/tenants/vt/figures/Request502");
    expect(UPSTREAM).toEqual({ port: 8000, bind: 3000 });
    expect(CASES.map(refused)).toEqual([true, true]);
    expect(CASES.map(probeAnswers)).toEqual([true, false]);
    // en el segundo, la app contesta en el 3000, pero solo adentro de su contenedor
    expect(answers("bind", 3000, "lo")).toBe(true);
    expect(answers("bind", 3000, "eth")).toBe(false);
    expect(answers("port", 8000, "eth")).toBe(false);
  });

  it("request-502: lo igual va una vez y lo distinto aparece de a una fila por paso", async () => {
    const { STEPS, diffAt, plain } = await import("@/tenants/vt/figures/Request502");
    const { copy } = await import("@/tenants/vt/messages");
    const m = copy.figures.request502;
    const capas = copy.figures.requestCapas.output;
    expect(STEPS).toBe(5);
    expect(m.steps).toHaveLength(STEPS);
    expect(diffAt(0)).toEqual({ rows: 0, port: false, proxyPass: false, listen: false, probe: false });
    expect(diffAt(STEPS - 1)).toEqual({ rows: 4, port: true, proxyPass: true, listen: true, probe: true });
    expect(diffAt(99)).toEqual(diffAt(STEPS - 1));
    for (let k = 1; k < STEPS; k++) expect(diffAt(k).rows).toBe(diffAt(k - 1).rows + 1);

    // lo igual es igual en las dos salidas del lab
    expect(m.sameRows[0].lines).toEqual(["HTTP/1.1 502 Bad Gateway", "Server: nginx"]);
    for (const out of [capas.proxy, capas.bind]) {
      expect(out.curl).toBe(m.sameRows[0].lines[0]);
      expect(out.logs.error?.startsWith(m.sameRows[1].lines[0])).toBe(true);
    }
    // lo distinto, sin las marcas, es lo que salió en cada falla
    expect(m.diffRows.map((r) => [plain(r.port), plain(r.bind)])).toEqual([
      ['upstream: "http://172.18.0.2:8000/api/hola"', 'upstream: "http://172.18.0.2:3000/api/hola"'],
      ["proxy_pass http://app:8000;", "proxy_pass http://app:3000;"],
      ["app escuchando en 0.0.0.0:3000", "app escuchando en 127.0.0.1:3000"],
      [
        "[OK] APP … contesta desde la red interna (app:3000)",
        "[FALLA] APP … desde el proxy: can't connect to remote host (172.18.0.2): Connection refused",
      ],
    ]);
    // el upstream es el final de la misma línea del error.log que muestra la otra figura
    expect(capas.proxy.logs.error?.endsWith(plain(m.diffRows[0].port))).toBe(true);
    expect(capas.bind.logs.error?.endsWith(plain(m.diffRows[0].bind))).toBe(true);
    // cada fila marca algo en las dos columnas
    for (const r of m.diffRows) for (const text of [r.port, r.bind]) expect(plain(text)).not.toBe(text);
  });
});

describe("vt: figuras del artículo de ufw y Docker", () => {
  it("las dos figuras están registradas, anchas, con su descripción y un pie que dice que no son capturas", async () => {
    const { FIGURES, isFigureName } = await import("@/tenants/vt/figures/registry");
    for (const name of ["ufw-cadenas", "ufw-arreglos"] as const) {
      expect(isFigureName(name)).toBe(true);
      expect(FIGURES[name]).toMatchObject({ wide: true });
      expect(FIGURES[name].label.length).toBeGreaterThan(200);
      expect(FIGURES[name].caption).toMatch(/documentación de Docker/);
    }
    expect(FIGURES["ufw-cadenas"].caption).toMatch(/No es una captura/);
  });

  it("ufw-cadenas: solo el puerto publicado en todas las direcciones se desvía, y entonces ufw no ve el paquete", async () => {
    const { MODES, PUBLISH, routeOf, ufwSees } = await import("@/tenants/vt/figures/UfwCadenas");
    expect(PUBLISH).toEqual({ publica: "all", loopback: "loopback", sin: null });
    expect(MODES.map(routeOf)).toEqual(["forward", "input", "input"]);
    expect(MODES.map(ufwSees)).toEqual([false, true, true]);
  });

  it("ufw-cadenas: por FORWARD llega a la base sin pasar por INPUT; por INPUT, ufw lo descarta", async () => {
    const { CADENAS_START, CHAINS, LAST, MODES, cadenasEnd, simulateCadenas } = await import("@/tenants/vt/figures/UfwCadenas");
    const end = (mode: (typeof MODES)[number]) => simulateCadenas(mode, cadenasEnd(mode));

    // el cuadro inicial es el puerto publicado, con el paquete ya en la base
    expect(simulateCadenas("publica", CADENAS_START)).toEqual(end("publica"));
    expect(CHAINS).toBe(3);
    expect(end("publica")).toMatchObject({
      route: "forward",
      reach: LAST.forward,
      rewritten: true,
      chains: 3,
      ufwMatched: false,
      dropped: false,
      arrived: true,
      dot: null,
      phase: "done",
      done: true,
    });
    for (const mode of ["loopback", "sin"] as const) {
      expect(end(mode)).toMatchObject({
        route: "input",
        reach: LAST.input,
        rewritten: false,
        chains: 0,
        ufwMatched: true,
        dropped: true,
        arrived: false,
        dot: null,
        done: true,
      });
    }

    for (const mode of MODES) {
      let lastReach = 0;
      for (let t = 0; t <= cadenasEnd(mode); t += 0.02) {
        const f = simulateCadenas(mode, t);
        // avanza, nunca vuelve, y el punto está sobre lo recorrido
        expect(f.reach).toBeGreaterThanOrEqual(lastReach - 1e-9);
        lastReach = f.reach;
        if (f.dot) expect(f.dot.s).toBeLessThanOrEqual(f.reach + 1e-9);
        // nunca las dos cosas: o ufw lo ve o llega a la base
        expect(f.ufwMatched && f.arrived).toBe(false);
        // la tabla nat cambia el destino recién cuando el paquete pasa por ahí
        if (f.rewritten) expect(f.reach).toBeGreaterThanOrEqual(1);
        // las cadenas de Docker se recorren solo por FORWARD, y después del ruteo
        if (f.chains > 0) expect([f.route, f.reach >= 3]).toEqual(["forward", true]);
        if (f.ufwMatched) expect([f.route, f.reach >= 3]).toEqual(["input", true]);
      }
    }

    // el orden: tabla nat, ruteo, y recién ahí FORWARD o INPUT
    const phases = (mode: (typeof MODES)[number]) => {
      const seen: string[] = [];
      for (let t = 0; t <= cadenasEnd(mode); t += 0.01) {
        const p = simulateCadenas(mode, t).phase;
        if (seen[seen.length - 1] !== p) seen.push(p);
      }
      return seen;
    };
    for (const mode of MODES) expect(phases(mode)).toEqual(["out", "nat", "route", "gate", "done"]);
  });

  it("ufw-cadenas: los textos dicen lo que dice la doc, con direcciones de documentación", async () => {
    const { copy } = await import("@/tenants/vt/messages");
    const m = copy.figures.ufwCadenas;
    expect(m.chains.map((c) => c.name)).toEqual(["DOCKER-USER", "DOCKER-FORWARD", "DOCKER"]);
    expect(m.input.rules).toEqual(["deny 5432/tcp", "default deny incoming"]);
    // 203.0.113.0/24 es TEST-NET-3 (RFC 5737)
    expect(m.source.ip).toMatch(/^203\.0\.113\./);
    // con 127.0.0.1 la figura avisa que la doc da el resultado, no la regla
    expect(m.results.loopback).toMatch(/Según la documentación/);
    expect(m.results.loopback).toMatch(/solo el host/);
  });

  it("ufw-arreglos: quién llega a la base en cada opción", async () => {
    const { ALLOWED_IP, NOTES, OPTIONS, OUTSIDE, REACH, SOURCES, exposed } = await import("@/tenants/vt/figures/UfwArreglos");
    expect(OPTIONS).toEqual(["abierto", "sinPorts", "loopback", "dockerUser"]);
    expect(SOURCES).toEqual(["app", "host", "lan", "internet"]);
    const row = (o: (typeof OPTIONS)[number]) => SOURCES.map((s) => REACH[o][s]);
    expect(row("abierto")).toEqual(["yes", "yes", "yes", "yes"]);
    expect(row("sinPorts")).toEqual(["yes", "no", "no", "no"]);
    expect(row("loopback")).toEqual(["yes", "yes", "no", "no"]);
    expect(row("dockerUser")).toEqual(["yes", "yes", "only", "only"]);
    // tu app llega siempre; de afuera, sin autorización, solo en el punto de partida
    for (const o of OPTIONS) expect(REACH[o].app).toBe("yes");
    for (const o of OPTIONS) for (const s of SOURCES) expect(exposed(o, s)).toBe(o === "abierto" && OUTSIDE.includes(s));
    // las salvedades de la doc: el host llega a la IP del contenedor; antes de la 28.0.0, el mismo segmento llegaba a 127.0.0.1
    expect(NOTES.sinPorts.host?.aside).toMatch(/IP del contenedor/);
    expect(NOTES.loopback.lan?.warn).toMatch(/28\.0\.0/);
    expect(ALLOWED_IP).toBe("192.0.2.2");
  });

  it("ufw-arreglos: las conexiones que no llegan quedan frenadas antes de la base", async () => {
    const { ARREGLOS_START, FIRST, OPTIONS, REACH, SOURCES, STOP_P, arreglosEnd, simulateArreglos } = await import(
      "@/tenants/vt/figures/UfwArreglos"
    );
    expect(simulateArreglos(FIRST, ARREGLOS_START)).toEqual(simulateArreglos(FIRST, arreglosEnd(FIRST)));
    for (const o of OPTIONS) {
      const last = simulateArreglos(o, arreglosEnd(o));
      expect(last).toMatchObject({ going: false, done: true });
      for (const s of SOURCES) {
        const yes = REACH[o][s] === "yes";
        expect(last.rows[s]).toMatchObject({ settled: true, arrived: yes, blocked: !yes, dot: null, p: yes ? 1 : STOP_P });
      }
      for (let t = 0; t <= arreglosEnd(o); t += 0.02) {
        const f = simulateArreglos(o, t);
        for (const s of SOURCES) {
          const r = f.rows[s];
          if (REACH[o][s] !== "yes") expect(r.p).toBeLessThanOrEqual(STOP_P + 1e-9);
          if (r.dot) expect(r.dot.p).toBeLessThanOrEqual(r.p + 1e-9);
          expect(r.arrived && r.blocked).toBe(false);
        }
      }
    }
  });

  it("ufw-arreglos: la línea de cada opción y la regla de ejemplo de la doc", async () => {
    const { copy } = await import("@/tenants/vt/messages");
    const c = copy.figures.ufwArreglos.config;
    expect(c.abierto).toEqual({ lines: ["ports:", '  - "5432:5432"'], removed: false, rule: null });
    expect(c.sinPorts.removed).toBe(true);
    expect(c.loopback.lines[1]).toBe('  - "127.0.0.1:5432:5432"');
    expect(c.dockerUser.rule).toBe("iptables -I DOCKER-USER -i ext_if ! -s 192.0.2.2 -j DROP");
  });
});

describe("vt: figuras del artículo de blackice", () => {
  it("las dos figuras están registradas, anchas, con su descripción y su pie", async () => {
    const { FIGURES } = await import("@/tenants/vt/figures/registry");
    for (const name of ["blackice-modos", "blackice-dia"] as const) {
      expect(FIGURES[name].wide).toBe(true);
      expect(FIGURES[name].label.length).toBeGreaterThan(100);
      expect(FIGURES[name].caption).toBeTruthy();
    }
  });

  it("blackice-modos: cada modo termina como la corrida P5-10", async () => {
    const { CONNS, modosEnd, simulateModos } = await import("@/tenants/vt/figures/BlackiceModos");
    expect(CONNS.map((c) => c.agentMs)).toEqual([null, 3780, null, 3460, null]);
    expect(simulateModos("accept", false, modosEnd("accept", false))).toMatchObject({
      chips: ["pass", "logged", "logged", "logged"],
      passed: 4,
      stopped: 0,
      byAgent: 0,
      done: true,
    });
    expect(simulateModos("block", false, modosEnd("block", false))).toMatchObject({
      chips: ["pass", "drop", "drop", "drop"],
      passed: 1,
      stopped: 3,
      byAgent: 0,
    });
    expect(simulateModos("ask", false, modosEnd("ask", false))).toMatchObject({
      chips: ["pass", "denied", "remembered", "denied"],
      passed: 1,
      stopped: 3,
      byAgent: 2,
    });
    // la aprobación agrega una quinta que pasa sin agente
    expect(simulateModos("ask", true, modosEnd("ask", true))).toMatchObject({
      chips: ["pass", "denied", "remembered", "denied", "pass"],
      passed: 2,
      byAgent: 2,
    });
  });

  it("blackice-modos: el agente cuenta hasta los milisegundos de la corrida y solo en ask", async () => {
    const { modosEnd, ms, simulateModos } = await import("@/tenants/vt/figures/BlackiceModos");
    const seen = new Map<number, number>();
    for (let t = 0; t <= modosEnd("ask", false); t += 0.02) {
      const f = simulateModos("ask", false, t);
      if (f.agent) seen.set(f.agent.index, Math.max(seen.get(f.agent.index) ?? 0, f.agent.ms));
      // un solo punto en camino
      expect(f.dot === null || f.dot.opacity >= 0).toBe(true);
    }
    expect(Object.fromEntries(seen)).toEqual({ 1: 3780, 3: 3460 });
    for (const mode of ["accept", "block"] as const) {
      for (let t = 0; t <= modosEnd(mode, false); t += 0.05) expect(simulateModos(mode, false, t).agent).toBeNull();
    }
    expect([ms(3780), ms(3460), ms(512)]).toEqual(["3.780", "3.460", "512"]);
  });

  it("blackice-dia: los puntos suman lo que dice el log y los grupos lo que dice el texto", async () => {
    const { APPROVED, BINS, DENIED, DOTS, GROUPS, groupTotal, when } = await import("@/tenants/vt/figures/BlackiceDia");
    expect(BINS).toBe(25);
    for (const row of Object.values(DENIED)) expect(row).toHaveLength(BINS);
    expect(APPROVED.reduce((a, b) => a + b, 0)).toBe(242);
    expect(DOTS.filter((d) => d.ok)).toHaveLength(242);
    expect(DOTS.filter((d) => !d.ok)).toHaveLength(107);
    expect(Object.fromEntries(GROUPS.map((g) => [g, groupTotal(g)]))).toEqual({ tele: 41, apple: 21, ia: 18, curl: 15, otras: 12 });
    expect(DENIED.cc.reduce((a, b) => a + b, 0)).toBe(33);
    // en cada fila los puntos ocupan 0..n-1, y en telemetría las 33 de Claude Code van primero
    for (const g of GROUPS) {
      const idx = DOTS.filter((d) => d.group === g).map((d) => d.g).sort((a, b) => a - b);
      expect(idx).toEqual(Array.from({ length: groupTotal(g) }, (_, i) => i));
    }
    // la hora con más respuestas es la de 21 a 22 del jueves, con 41
    const totals = APPROVED.map((a, i) => a + DOTS.filter((d) => !d.ok && d.bin === i).length);
    const top = totals.indexOf(Math.max(...totals));
    expect([when(top), totals[top]]).toEqual(["jue 5/11, de 21 a 22 h", 41]);
    expect(when(0)).toBe("jue 5/11, de 9:40 a 10 h");
    expect(when(BINS - 1)).toBe("vie 6/11, de 9 a 9:40 h");
    expect(totals.slice(0, 6).every((n) => n === 0)).toBe(true);
  });
});

describe("vt: figura del artículo de OAuth con agentes", () => {
  it("oauth-cinco está registrada, ancha, con su descripción y su pie", async () => {
    const { FIGURES } = await import("@/tenants/vt/figures/registry");
    expect(FIGURES["oauth-cinco"].wide).toBe(true);
    expect(FIGURES["oauth-cinco"].label.length).toBeGreaterThan(100);
    expect(FIGURES["oauth-cinco"].caption).toBeTruthy();
  });

  it("oauth-cinco: sin el control el pedido llega a la API; con el control lo frena su lugar", async () => {
    const { FALLAS, outcome } = await import("@/tenants/vt/figures/OauthCinco");
    expect(FALLAS.map((f) => f.id)).toEqual(["scope", "refresh", "authz", "deputy", "silent"]);
    for (const f of FALLAS) expect(outcome(f.id, "attack").end).toBe("api-in");
    expect(FALLAS.map((f) => outcome(f.id, "control").end)).toEqual(["api-stop", "control-stop", "control-stop", "api-stop", "control-stop"]);
  });

  it("oauth-cinco: las salidas son las de los tests que cita la nota", async () => {
    const { outcome } = await import("@/tenants/vt/figures/OauthCinco");
    expect(outcome("scope", "attack").lines).toEqual([
      "scope: calendar.read calendar.write mail.read mail.send mail.delete",
      "día 2: messages.send con el mismo token → ok",
    ]);
    expect(outcome("scope", "control").lines).toContain("mismo token contra mail-api → token is for 'calendar-api'");
    expect(outcome("refresh", "control").lines).toEqual(["revoke('valen') → nuevo: no active delegation", "token vivo → delegation revoked"]);
    expect(outcome("authz", "control").lines).toEqual([
      "messages.send → block · approval-denied",
      "messages.delete → block · api-unknown-operation",
    ]);
    expect(outcome("deputy", "control").lines).toContain("messages.send → scope 'mail.send' not in ['mail.read']");
    expect(outcome("silent", "control").lines).toEqual(["block · parse-error · url must be a string, not int"]);
  });

  it("oauth-cinco: en el celular los renglones y las etiquetas entran en el ancho", async () => {
    const { copy } = await import("@/tenants/vt/messages");
    const { tagWidth } = await import("@/tenants/vt/figures/OauthCinco");
    for (const falla of Object.values(copy.figures.oauthCinco.fallas)) {
      for (const mode of ["attack", "control"] as const) {
        const entry = falla[mode];
        const narrow = "narrow" in entry ? entry.narrow : entry.lines;
        expect(narrow.length).toBeLessThanOrEqual(3);
        expect(entry.lines.length).toBeLessThanOrEqual(2);
        // mono de 12 px: 7,2 px por carácter en 380 de ancho
        for (const line of narrow) expect(line.length * 7.2).toBeLessThanOrEqual(380);
        // la etiqueta arranca en x = 250
        expect(250 + tagWidth(falla.tag[mode])).toBeLessThanOrEqual(380);
      }
    }
  });
});

describe("vt: figuras del artículo del standby en Terraform", () => {
  it("las dos figuras están registradas, anchas, con su descripción y un pie que dice que las salidas están abreviadas", async () => {
    const { FIGURES, isFigureName } = await import("@/tenants/vt/figures/registry");
    for (const name of ["standby-plan", "standby-replace"] as const) {
      expect(isFigureName(name)).toBe(true);
      expect(FIGURES[name]).toMatchObject({ wide: true });
      expect(FIGURES[name].label.length).toBeGreaterThan(200);
      expect(FIGURES[name].caption).toMatch(/abreviadas e ilustrativas/);
      expect(FIGURES[name].caption).toMatch(/de ejemplo/);
    }
    // lo único real de las dos figuras es la línea del registro del servidor
    expect(FIGURES["standby-plan"].caption).toMatch(/registro real del servidor/);
  });

  it("standby-plan: los códigos de salida y la luz son los de la tabla del artículo", async () => {
    const { CASES, exitCode, lightFor } = await import("@/tenants/vt/figures/StandbyPlan");
    const { copy } = await import("@/tenants/vt/messages");
    const m = copy.figures.standbyPlan;
    expect(CASES.map(exitCode)).toEqual([0, 2, 2, 2, 1]);
    expect(CASES.map((c) => lightFor(exitCode(c)))).toEqual(["green", "drift", "drift", "drift", "failed"]);
    // 1 y 2 son rojos los dos, pero con otro mensaje
    expect(m.status.drift).not.toBe(m.status.failed);
    expect(m.command).toBe("terraform plan -detailed-exitcode -input=false -no-color");
  });

  it("standby-plan: cada drift marca solo su fila; si el plan no corre, no sabe nada de ninguna", async () => {
    const { CASES, DRIFT, ROWS, RESOURCE, accountRow, exitCode, rowState } = await import("@/tenants/vt/figures/StandbyPlan");
    const { copy } = await import("@/tenants/vt/messages");
    const m = copy.figures.standbyPlan;
    for (const c of CASES) {
      const states = ROWS.map((row) => rowState(c, row));
      const out = m.output[c].join("\n");
      if (exitCode(c) === 0) expect(states).toEqual(["same", "same", "same"]);
      if (exitCode(c) === 1) expect(states).toEqual(["unknown", "unknown", "unknown"]);
      const drifted = DRIFT[c];
      if (exitCode(c) === 2) {
        expect(drifted).not.toBeNull();
        expect(states.filter((s) => s === "drift")).toHaveLength(1);
        if (drifted) {
          expect(rowState(c, drifted)).toBe("drift");
          // el plan muestra el cambio sobre el recurso de esa fila, y nada más
          expect(out).toContain(`# ${RESOURCE[drifted]} will be updated in-place`);
          for (const row of ROWS) if (row !== drifted) expect(out).not.toContain(RESOURCE[row]);
        }
        expect(out).toContain("Plan: 0 to add, 1 to change, 0 to destroy.");
      }
      // el plan nunca aplica nada
      expect(out).not.toMatch(/Apply complete|Enter a value/);
    }
    // el código: una sola entrada, SSH desde la /32 del operador (la de los tests del módulo), y la instancia detenida
    expect(m.values).toEqual({ sg: "22 ← 203.0.113.10/32", role: "standby-read-backups", instance: "stopped" });
    // lo que cambió a mano en la cuenta
    expect(accountRow("puerto", "sg")).toEqual({ value: m.values.sg, added: "+ 22 ← 0.0.0.0/0" });
    expect(accountRow("politica", "role").added).toMatch(/AmazonS3FullAccess/);
    expect(accountRow("prendida", "instance")).toEqual({ value: "running", added: null });
    expect(accountRow("igual", "instance")).toEqual({ value: "stopped", added: null });
    expect(m.output.puerto.join("\n")).toContain('- cidr_blocks = ["0.0.0.0/0"]');
    expect(m.output.politica.join("\n")).toContain('- "arn:aws:iam::aws:policy/AmazonS3FullAccess",');
    expect(m.output.prendida.join("\n")).toContain('~ state       = "running" -> "stopped"');
  });

  it("standby-plan: exit 0 cita la línea real del servidor; exit 1 es un error de credenciales, no un drift", async () => {
    const { copy } = await import("@/tenants/vt/messages");
    const m = copy.figures.standbyPlan;
    expect(m.results.igual).toContain("<code>no drift: AWS matches the code</code>");
    expect(m.output.igual[0]).toBe("No changes. Your infrastructure matches the configuration.");
    expect(m.output.credencial.join("\n")).toMatch(/^Error: .*ExpiredToken/m);
    expect(m.output.credencial.join("\n")).not.toMatch(/will be updated|Plan:/);
    expect(m.cut).toBe("ExpiredToken");
  });

  it("standby-plan: los renglones de la salida se pintan según el diff de Terraform", async () => {
    const { lineKind } = await import("@/tenants/vt/figures/TfOutput");
    expect(lineKind("  # module.standby.aws_instance.standby must be replaced")).toBe("plain");
    expect(lineKind('-/+ resource "aws_instance" "standby" {')).toBe("replace");
    expect(lineKind('      ~ ami = "a" -> "b" # forces replacement')).toBe("replace");
    expect(lineKind('              - cidr_blocks = ["0.0.0.0/0"]')).toBe("del");
    expect(lineKind("      ~ ingress = [")).toBe("chg");
    expect(lineKind("Error: validating provider credentials")).toBe("err");
    expect(lineKind("No changes. Your infrastructure matches the configuration.")).toBe("ok");
    expect(lineKind("Plan: 0 to add, 1 to change, 0 to destroy.")).toBe("sum");
  });

  it("standby-plan: en el celular las etiquetas y los valores entran en su caja", async () => {
    const { ROWS, chipWidth } = await import("@/tenants/vt/figures/StandbyPlan");
    const { copy } = await import("@/tenants/vt/messages");
    const m = copy.figures.standbyPlan;
    // cajas de 170 con 12 de margen; mono de 11 px a 7 unidades por carácter (lo medido en el navegador)
    for (const row of ROWS) {
      expect(12 + m.values[row].length * 7).toBeLessThanOrEqual(170 - 8);
      expect(12 + m.drift[row].length * 7).toBeLessThanOrEqual(170 - 8);
    }
    for (const row of ["sg", "role"] as const) expect(12 + chipWidth(m.drift[row])).toBeLessThanOrEqual(170 - 8);
    // en la ancha, la etiqueta va a la derecha del rótulo, en una caja de 290
    for (const row of ["sg", "role"] as const) {
      expect(12 + m.rows[row].length * 6.2 + 10 + chipWidth(m.drift[row])).toBeLessThanOrEqual(290 - 12);
    }
  });

  it("standby-replace: sin ignore_changes el plan reemplaza; con, no toca la instancia; el reemplazo se pide a mano", async () => {
    const { STEPS, planAt } = await import("@/tenants/vt/figures/StandbyReplace");
    const { copy } = await import("@/tenants/vt/messages");
    const m = copy.figures.standbyReplace;
    expect(STEPS).toEqual(["sin", "con", "replace"]);
    expect(Object.keys(m.steps)).toEqual(STEPS);
    expect(STEPS.map((s) => planAt(s).action)).toEqual(["replace", "none", "replace-requested"]);
    expect(STEPS.map((s) => planAt(s).ignore)).toEqual([false, true, true]);
    // con ignore_changes la instancia queda con su AMI y con lo que tiene preparado
    expect(planAt("con")).toMatchObject({ kept: true, ami: m.ami.old });
    expect(planAt("sin")).toMatchObject({ kept: false, ami: m.ami.new });
    expect(planAt("replace")).toMatchObject({ kept: false, ami: m.ami.new });
    expect(m.ami).toEqual({ old: "ami-0123456789abcdef0", new: "ami-0fedcba9876543210" });

    const out = (s: (typeof STEPS)[number]) => m.output[s].join("\n");
    expect(out("sin")).toContain("# module.standby.aws_instance.standby must be replaced");
    expect(out("sin")).toMatch(/^-\/\+ resource "aws_instance" "standby"/m);
    expect(out("sin")).toContain(`~ ami = "${m.ami.old}" -> "${m.ami.new}" # forces replacement`);
    expect(out("con")).toMatch(/^No changes\./);
    expect(out("replace")).toContain("will be replaced, as requested");
    // pedido: no lo fuerza la AMI, y alguien lo confirma
    expect(out("replace")).not.toContain("# forces replacement");
    expect(out("replace")).toContain("Enter a value: yes");
    expect(m.commands.replace).toBe("terraform apply -replace=module.standby.aws_instance.standby");
    expect([m.commands.sin, m.commands.con]).toEqual(["terraform plan", "terraform plan"]);
    // el lifecycle del módulo, tal cual
    expect(m.code.lifecycle.map((l) => l.trim()).join(" ")).toBe("lifecycle { ignore_changes = [ami, user_data, user_data_base64] }");
  });

  it("standby-replace: los valores y las etiquetas entran en sus cajas", async () => {
    const { indent, tagWidth } = await import("@/tenants/vt/figures/StandbyReplace");
    const { copy } = await import("@/tenants/vt/messages");
    const m = copy.figures.standbyReplace;
    const mono = (s: string) => s.trimStart().length * 7;
    // la búsqueda (170 en la ancha) y las instancias (186 en la angosta)
    for (const ami of [m.ami.old, m.ami.new]) expect(12 + mono(ami)).toBeLessThanOrEqual(170 - 8);
    expect(12 + mono(m.instance.unknown)).toBeLessThanOrEqual(186 - 8);
    // el código: 250 de ancho
    for (const l of [m.code.ami, ...m.code.lifecycle]) expect(12 + indent(l) + mono(l)).toBeLessThanOrEqual(250 - 6);
    // la etiqueta del veredicto, a la derecha del título de la columna (524 + 72 en la ancha)
    for (const v of Object.values(m.verdict)) expect(716 - tagWidth(v)).toBeGreaterThanOrEqual(524 + 72 + 8);
  });

  it("los textos con marcas no anidan una marca adentro de otra (rich no las anida)", async () => {
    const { copy } = await import("@/tenants/vt/messages");
    const texts = [...Object.values(copy.figures.standbyPlan.results), ...Object.values(copy.figures.standbyReplace.steps)];
    for (const t of texts) expect(t).not.toMatch(/<(bad|code|key|you)>[^<]*<(?!\/\1>)/);
  });
});

describe("vt: figuras del artículo del driver del deck USB", () => {
  const NAMES = ["ragnaros-paquetes", "ragnaros-slots", "ragnaros-bytes", "ragnaros-quirk"] as const;

  it("las cuatro figuras están registradas, anchas, con su descripción y un pie que dice de dónde salen", async () => {
    const { FIGURES, isFigureName } = await import("@/tenants/vt/figures/registry");
    for (const name of NAMES) {
      expect(isFigureName(name)).toBe(true);
      expect(FIGURES[name]).toMatchObject({ wide: true });
      expect(FIGURES[name].label.length).toBeGreaterThan(200);
    }
    // ninguna es una captura del cable, y lo dicen
    expect(FIGURES["ragnaros-paquetes"].caption).toMatch(/no capturado del cable/);
    expect(FIGURES["ragnaros-bytes"].caption).toMatch(/inputmap\.py, no capturado/);
    expect(FIGURES["ragnaros-slots"].caption).toMatch(/KEY_TO_SLOT/);
    expect(FIGURES["ragnaros-quirk"].caption).toMatch(/ragnaros diagnose/);
  });

  it("el mapa de teclas a slots y el byte que va en el paquete son los de protocol.py", async () => {
    const { hex, KEY_SLOTS, KEY_TO_SLOT, keyOfSlot, KEYS, slotOf, wireOf } = await import("@/tenants/vt/figures/ragnaros");
    const keys = Array.from({ length: KEYS }, (_, k) => k);
    // KEY_TO_SLOT: la fila de arriba son los slots 10 a 14; la de abajo, 5 a 9
    expect(KEY_TO_SLOT).toEqual([10, 11, 12, 13, 14, 5, 6, 7, 8, 9]);
    expect(KEY_SLOTS).toEqual([5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    // en el cable va el slot más uno
    expect(keys.map((k) => hex(wireOf(k)))).toEqual(["0B", "0C", "0D", "0E", "0F", "06", "07", "08", "09", "0A"]);
    for (const k of keys) {
      expect(wireOf(k)).toBe(slotOf(k) + 1);
      expect(keyOfSlot(slotOf(k))).toBe(k);
    }
  });

  it("ragnaros-paquetes: los cinco paquetes son los que arman send_image() y flush()", async () => {
    const { IMAGE_BYTES, PACKET, packets } = await import("@/tenants/vt/figures/ragnaros");
    const { hiddenImage } = await import("@/tenants/vt/figures/RagnarosPaquetes");
    const list = packets(6);
    const shown = (i: number) => list[i].groups.flatMap((g) => g.bytes).join(" ");
    expect(list.map((p) => p.kind)).toEqual(["bat", "jpeg", "jpeg", "jpeg", "stp"]);
    // el bloque del artículo, byte por byte
    expect(shown(0)).toBe("43 52 54 00 00 42 41 54 00 00 09 DD 07");
    expect(list[0].zeros).toBe(1011);
    expect(shown(1)).toBe("FF D8");
    expect(list.slice(1, 4).map((p) => [p.image, p.zeros])).toEqual([[1024, 0], [1024, 0], [477, 547]]);
    expect(shown(4)).toBe("43 52 54 00 00 53 54 50");
    expect(list[4].zeros).toBe(1016);
    // 2525 = 0x09DD, y cada paquete mide 1024
    expect(IMAGE_BYTES).toBe(0x09dd);
    expect(list.reduce((n, p) => n + p.image, 0)).toBe(IMAGE_BYTES);
    for (const p of list) {
      const written = p.groups.reduce((n, g) => n + g.bytes.length, 0);
      expect(written + hiddenImage(p) + p.zeros).toBe(PACKET);
    }
    // de los bytes del JPEG la figura muestra solo los dos primeros
    expect(list.slice(2, 4).every((p) => p.groups.length === 0)).toBe(true);
  });

  it("ragnaros-paquetes: al cambiar de tecla cambia solo el último byte del primer paquete", async () => {
    const { hex, KEYS, packets, wireOf } = await import("@/tenants/vt/figures/ragnaros");
    const base = packets(6);
    for (let k = 0; k < KEYS; k++) {
      const list = packets(k);
      expect(list.slice(1)).toEqual(base.slice(1));
      expect(list[0].groups.slice(0, 3)).toEqual(base[0].groups.slice(0, 3));
      expect(list[0].groups[3]).toEqual({ id: "slot", bytes: [hex(wireOf(k))] });
    }
  });

  it("ragnaros-paquetes: salen de a uno y la tecla se prende recién cuando llega STP", async () => {
    const { arrives, COUNT, departs, FIRST_KEY, PQ_END, PQ_START, simulatePaquetes } = await import("@/tenants/vt/figures/RagnarosPaquetes");
    expect([COUNT, FIRST_KEY]).toEqual([5, 6]);
    // el cuadro inicial: el paquete BAT ya llegó y la tecla sigue apagada
    expect(simulatePaquetes(PQ_START)).toEqual({ index: 0, p: 1, arrived: 1, lit: false });
    expect(simulatePaquetes(0)).toEqual({ index: 0, p: 0, arrived: 0, lit: false });
    expect(simulatePaquetes(PQ_END)).toEqual({ index: 4, p: 1, arrived: 5, lit: true });
    let last = { index: 0, arrived: 0 };
    for (let t = 0; t <= PQ_END + 0.5; t += 0.01) {
      const f = simulatePaquetes(t);
      expect(f.index).toBeGreaterThanOrEqual(last.index);
      expect(f.arrived).toBeGreaterThanOrEqual(last.arrived);
      expect(f.p).toBeGreaterThanOrEqual(0);
      expect(f.p).toBeLessThanOrEqual(1);
      // en el cable hay uno solo: los anteriores ya llegaron
      expect(f.arrived).toBeGreaterThanOrEqual(f.index);
      expect(f.arrived - f.index).toBeLessThanOrEqual(1);
      expect(f.lit).toBe(t >= arrives(COUNT - 1) - 1e-9);
      last = f;
    }
    for (let i = 0; i < COUNT; i++) {
      expect(simulatePaquetes(departs(i)).index).toBe(i);
      expect(simulatePaquetes(arrives(i))).toMatchObject({ index: i, p: 1, arrived: i + 1 });
    }
  });

  it("ragnaros-paquetes: los rótulos entran en el dibujo", async () => {
    const { PAQUETES_GEO } = await import("@/tenants/vt/figures/RagnarosPaquetes");
    const { deckW } = await import("@/tenants/vt/figures/RagnarosDeck");
    const { copy } = await import("@/tenants/vt/messages");
    const m = copy.figures.ragnarosPaquetes;
    for (const G of Object.values(PAQUETES_GEO)) {
      expect(G.deck.x + deckW(G.deck)).toBeLessThanOrEqual(G.W);
      const trayEnd = G.tray.x + 5 * G.tray.s + 4 * G.tray.gap;
      expect(trayEnd).toBeLessThanOrEqual(G.narrow ? G.W : G.deck.x - 12);
      // «Elegí una tecla.» en sans de 12 px (6 por carácter) y el valor más largo en mono de 11 (6,7)
      const hint = m.pick.length * 6 + 8 + m.picked(4, 14).length * 6.7;
      expect(G.hint[0] - hint / 2).toBeGreaterThanOrEqual(G.narrow ? 0 : G.deck.x - 12);
      expect(G.hint[0] + hint / 2).toBeLessThanOrEqual(G.W);
    }
    // en la ancha, tres renglones adentro de la hoja de 150; en la angosta, uno solo en 380
    const wide = PAQUETES_GEO.wide.program.w - 24;
    for (const line of [m.program.title, m.program.sub]) expect(line.length * 6.4).toBeLessThanOrEqual(wide);
    for (const line of [m.program.size, m.program.bytes]) expect(line.length * 6.7).toBeLessThanOrEqual(wide);
    expect(m.program.sub.length * 6 + 6 + m.program.size.length * 6.7 + 8 + m.program.bytes.length * 6.7).toBeLessThanOrEqual(380 - 24);
  });

  it("ragnaros-slots: al pintar del 5 al 14 se llena primero la fila de abajo", async () => {
    const { FIRST_KEY, rowOf, simulateSlots, SLOTS_END, TURNS } = await import("@/tenants/vt/figures/RagnarosSlots");
    const { KEY_SLOTS, keyOfSlot } = await import("@/tenants/vt/figures/ragnaros");
    expect(TURNS).toEqual(["girada", "derecha"]);
    // el cuadro inicial es el mapa completo, con la tecla 0 elegida: arriba a la izquierda y no es el primer slot
    expect(simulateSlots(SLOTS_END)).toEqual({ painted: 10, current: null, p: 1 });
    expect(FIRST_KEY).toBe(0);
    expect(simulateSlots(0)).toEqual({ painted: 0, current: 0, p: 0 });
    let last = 0;
    const order: number[] = [];
    for (let t = 0; t <= SLOTS_END + 0.3; t += 0.005) {
      const f = simulateSlots(t);
      expect(f.painted).toBeGreaterThanOrEqual(last);
      expect(f.painted - last).toBeLessThanOrEqual(1);
      if (f.painted > last) order.push(KEY_SLOTS[f.painted - 1]);
      // el que viaja es siempre el siguiente a los que ya aparecieron
      if (f.current !== null) expect(f.current).toBe(f.painted);
      last = f.painted;
    }
    expect(order).toEqual([5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    expect(order.map((slot) => rowOf(keyOfSlot(slot)))).toEqual([...Array(5).fill("bottom"), ...Array(5).fill("top")]);
    expect(order.map(keyOfSlot)).toEqual([5, 6, 7, 8, 9, 0, 1, 2, 3, 4]);
  });

  it("ragnaros-slots: la fila de slots, el deck y los textos entran en las dos geometrías", async () => {
    const { SLOTS_GEO } = await import("@/tenants/vt/figures/RagnarosSlots");
    const { deckW, keysH } = await import("@/tenants/vt/figures/RagnarosDeck");
    const { copy } = await import("@/tenants/vt/messages");
    const m = copy.figures.ragnarosSlots;
    for (const G of Object.values(SLOTS_GEO)) {
      expect(G.cell.x + 10 * G.cell.w + 9 * G.cell.gap).toBeLessThanOrEqual(G.W);
      expect(G.deck.x + deckW(G.deck)).toBeLessThanOrEqual(G.W);
      expect(G.deck.y + keysH(G.deck)).toBeLessThanOrEqual(G.H);
      // la fila de slots queda arriba del deck, con lugar para la guía
      expect(G.cell.y + G.cell.h).toBeLessThan(G.deck.y - 20);
      const legend = G.narrow ? m.legendShort : m.legend;
      expect(G.legend[0] + legend.length * 6).toBeLessThanOrEqual(G.W);
      // «tecla 9» en mono de 9,5 px adentro de la tecla
      expect(7 + `${m.key} 9`.length * 5.8).toBeLessThanOrEqual(G.deck.key - 4);
    }
    // el texto dice el slot y el byte, y avisa cuando la imagen va sin girar
    expect(m.results.picked(0, m.rows.top, 10, "0B", 11)).toBe("La tecla 0, en la fila de arriba, es el slot 10. En el paquete va <code>0B</code>, que es 11.");
    expect(m.results.painting(5, 5, m.rows.bottom)).toBe("El slot 5 aparece en la tecla 5, en la fila de abajo.");
    expect(m.results.flipped).toMatch(/cabeza abajo/);
  });

  it("ragnaros-bytes: parseInput devuelve lo mismo que los tests de inputmap.py", async () => {
    const { eventText, parseInput } = await import("@/tenants/vt/figures/ragnaros");
    const report = (code: number, state = 1) => [0x41, 0x43, 0x4b, 0, 0, 0, 0, 0, 0, code, state];
    // test_key_events
    expect(parseInput(report(0x01, 1))).toEqual(["key", 0, true]);
    expect(parseInput(report(0x0a, 0))).toEqual(["key", 9, false]);
    // test_knob_rotate
    expect(parseInput(report(0xa1))).toEqual(["knob", 0, 1]);
    expect(parseInput(report(0xa0))).toEqual(["knob", 0, -1]);
    expect(parseInput(report(0x71))).toEqual(["knob", 3, 1]);
    // test_knob_press
    expect(parseInput(report(0x37, 1))).toEqual(["knob_press", 0, true]);
    expect(parseInput(report(0x35, 0))).toEqual(["knob_press", 1, false]);
    // test_strip_events
    expect(parseInput(report(0x38))).toEqual(["strip_swipe", -1, null]);
    expect(parseInput(report(0x39))).toEqual(["strip_swipe", 1, null]);
    expect(parseInput(report(0x42, 1))).toEqual(["strip_touch", 2, true]);
    expect(parseInput(report(0x40, 0))).toEqual(["strip_touch", 0, false]);
    // test_garbage_is_ignored
    expect(parseInput(Array(11).fill(0))).toBeNull();
    expect(parseInput(report(0x77))).toEqual(["unknown", 0x77, 1]);
    expect(parseInput([0x41, 0x43, 0x4b, 0])).toBeNull();
    // el evento, escrito como la tupla de Python de la tabla del artículo
    expect(eventText(parseInput(report(0x01, 1)))).toBe('("key", 0, True)');
    expect(eventText(parseInput(report(0x0a, 0)))).toBe('("key", 9, False)');
    expect(eventText(parseInput(report(0xa1)))).toBe('("knob", 0, 1)');
    expect(eventText(parseInput(report(0x42, 1)))).toBe('("strip_touch", 2, True)');
    expect(eventText(parseInput(report(0x38)))).toBe('("strip_swipe", -1, None)');
    expect(eventText(parseInput(report(0x77)))).toBe('("unknown", 0x77, 1)');
    expect(eventText(null)).toBe("None");
  });

  it("ragnaros-bytes: cada cosa que se toca manda su código, y el driver la convierte en ese mismo evento", async () => {
    const { hex, KEYS, KNOBS, PANELS, reportOf } = await import("@/tenants/vt/figures/ragnaros");
    const { eventOf } = await import("@/tenants/vt/figures/RagnarosBytes");
    const code = (t: Parameters<typeof reportOf>[0]) => hex(reportOf(t).code);
    for (let i = 0; i < KEYS; i++) {
      // la tecla manda su número más uno: de 01 a 0A
      expect(reportOf({ kind: "key", i, down: true })).toEqual({ ack: true, code: i + 1, state: 1 });
      expect(eventOf({ kind: "key", i, down: true })).toEqual(["key", i, true]);
      expect(eventOf({ kind: "key", i, down: false })).toEqual(["key", i, false]);
    }
    const knobs = Array.from({ length: KNOBS }, (_, i) => i);
    const panels = Array.from({ length: PANELS }, (_, i) => i);
    // INPUT_CODES de inputmap.py; el +1 es a la derecha
    expect(knobs.map((i) => code({ kind: "knob", i, dir: 1 }))).toEqual(["A1", "51", "91", "71"]);
    expect(knobs.map((i) => code({ kind: "knob", i, dir: -1 }))).toEqual(["A0", "50", "90", "70"]);
    expect(knobs.map((i) => code({ kind: "knobPress", i, down: true }))).toEqual(["37", "35", "33", "36"]);
    expect(panels.map((i) => code({ kind: "panel", i, down: true }))).toEqual(["40", "41", "42", "43"]);
    expect([code({ kind: "swipe", dir: -1 }), code({ kind: "swipe", dir: 1 })]).toEqual(["38", "39"]);
    for (const i of knobs) {
      for (const dir of [1, -1] as const) expect(eventOf({ kind: "knob", i, dir })).toEqual(["knob", i, dir]);
      for (const down of [true, false]) expect(eventOf({ kind: "knobPress", i, down })).toEqual(["knob_press", i, down]);
    }
    for (const i of panels) for (const down of [true, false]) expect(eventOf({ kind: "panel", i, down })).toEqual(["strip_touch", i, down]);
    for (const dir of [1, -1] as const) expect(eventOf({ kind: "swipe", dir })).toEqual(["strip_swipe", dir, null]);
    expect(eventOf({ kind: "noAck" })).toBeNull();
    expect(eventOf({ kind: "unknown" })).toEqual(["unknown", 0x77, 1]);
  });

  it("ragnaros-bytes: lo que el driver no lee va atenuado y sin valor", async () => {
    const { cells, FIRST_TOUCH } = await import("@/tenants/vt/figures/RagnarosBytes");
    const texts = (t: Parameters<typeof cells>[0]) => cells(t).map((c) => c.text).join(" ");
    const dim = (t: Parameters<typeof cells>[0]) => cells(t).flatMap((c, i) => (c.dim ? [i] : []));
    // el cuadro inicial es la primera fila de la tabla del artículo
    expect(FIRST_TOUCH).toEqual({ kind: "key", i: 0, down: true });
    expect(texts(FIRST_TOUCH)).toBe("41 43 4B ·· ·· ·· ·· ·· ·· 01 01");
    expect(texts({ kind: "key", i: 9, down: false })).toBe("41 43 4B ·· ·· ·· ·· ·· ·· 0A 00");
    expect(dim(FIRST_TOUCH)).toEqual([3, 4, 5, 6, 7, 8]);
    // en un giro y al deslizar, parse_input no usa el byte 10: la figura no le pone valor
    expect(texts({ kind: "knob", i: 0, dir: 1 })).toBe("41 43 4B ·· ·· ·· ·· ·· ·· A1 ··");
    expect(texts({ kind: "swipe", dir: -1 })).toBe("41 43 4B ·· ·· ·· ·· ·· ·· 38 ··");
    expect(dim({ kind: "knob", i: 3, dir: -1 })).toEqual([3, 4, 5, 6, 7, 8, 10]);
    expect(texts({ kind: "panel", i: 2, down: true })).toBe("41 43 4B ·· ·· ·· ·· ·· ·· 42 01");
    expect(texts({ kind: "unknown" })).toBe("41 43 4B ·· ·· ·· ·· ·· ·· 77 01");
    // sin «ACK»: los once ceros del test; el driver corta en los tres primeros
    const noAck = cells({ kind: "noAck" });
    expect(noAck.map((c) => c.text)).toEqual(Array(11).fill("00"));
    expect(noAck.flatMap((c, i) => (c.bad ? [i] : []))).toEqual([0, 1, 2]);
    expect(noAck.flatMap((c, i) => (c.dim ? [i] : []))).toEqual([3, 4, 5, 6, 7, 8, 9, 10]);
    expect(cells(FIRST_TOUCH).some((c) => c.bad)).toBe(false);
  });

  it("ragnaros-quirk: usbhid tiene las interfaces solo al principio, y usbfs aparece cuando el daemon las reclama", async () => {
    const { stateAt, STEPS } = await import("@/tenants/vt/figures/RagnarosQuirk");
    const steps = Array.from({ length: STEPS }, (_, i) => stateAt(i));
    expect(STEPS).toBe(4);
    expect(steps.map((s) => s.driver)).toEqual(["usbhid", "none", "none", "usbfs"]);
    expect(steps.map((s) => s.kernelHolds)).toEqual([true, false, false, false]);
    expect(steps.map((s) => s.quirk)).toEqual([false, true, true, true]);
    expect(steps.map((s) => s.udev)).toEqual([false, false, true, true]);
    expect(steps.map((s) => s.userCanOpen)).toEqual([false, false, true, true]);
    expect(steps.map((s) => s.claimed)).toEqual([false, false, false, true]);
    // fuera de rango se queda en el primero o en el último
    expect([stateAt(-1), stateAt(9)]).toEqual([steps[0], steps[3]]);
  });

  it("ragnaros-quirk: las dos líneas son las de udev/ del repo y los endpoints, los del artículo", async () => {
    const { copy } = await import("@/tenants/vt/messages");
    const m = copy.figures.ragnarosQuirk;
    expect(m.conf.quirk.line).toBe("options usbhid quirks=0x0200:0x3001:0x00000004");
    expect(m.conf.udev.line).toBe('SUBSYSTEM=="usb", ATTR{idVendor}=="0200", ATTR{idProduct}=="3001", GROUP="plugdev", MODE="0660", TAG+="uaccess"');
    expect(m.deck.id).toBe("0200:3001");
    expect(m.endpoints.map((e) => e.addr)).toEqual(["0x03", "0x82"]);
    expect(m.endpoints[0].line).toMatch(/salida · interrupt · 1024 bytes/);
    expect(m.endpoints[1].line).toMatch(/entrada · interrupt · 512 bytes/);
    expect(m.steps).toHaveLength(4);
    expect(m.steps[1]).toMatch(/reiniciar/);
    expect(m.steps[3]).toMatch(/libusb.*<code>usbfs<\/code>/);
  });

  it("ragnaros-quirk: los rótulos entran en sus cajas", async () => {
    const { QUIRK_GEO } = await import("@/tenants/vt/figures/RagnarosQuirk");
    const { copy } = await import("@/tenants/vt/messages");
    const m = copy.figures.ragnarosQuirk;
    // sans de 12 px a 6,2 por carácter y mono de 11 px a 7 (lo medido en el navegador)
    const sans = (s: string) => s.length * 6.2;
    const mono = (s: string) => s.length * 7;
    for (const G of Object.values(QUIRK_GEO)) {
      for (const e of m.endpoints) {
        expect(50 + sans(e.line)).toBeLessThanOrEqual(G.if0.w - 12);
        expect(50 + sans(e.use)).toBeLessThanOrEqual(G.if0.w - 12);
      }
      for (const [i, title] of m.interfaces.entries()) {
        const box = i === 0 ? G.if0 : G.if1;
        for (const d of Object.values(m.drivers)) expect(12 + sans(title) + 16 + sans(m.driver) + 6 + mono(d) + 12).toBeLessThanOrEqual(box.w);
      }
      expect(mono(m.kernel.tag)).toBeLessThanOrEqual(G.tag.w - 8);
      if (!G.narrow) {
        // en la ancha, cada renglón del programa va solo en una caja de 138
        for (const line of [m.program.title, m.program.sub, m.program.access]) expect(12 + sans(line)).toBeLessThanOrEqual(G.program.w - 8);
        for (const v of [m.program.root, m.program.user]) expect(12 + mono(v)).toBeLessThanOrEqual(G.program.w - 8);
        expect(12 + sans(m.kernel.sub)).toBeLessThanOrEqual(G.kernel.w - 8);
      }
    }
  });

  it("los textos con marcas no anidan una marca adentro de otra, y no hay marcas sin cerrar", async () => {
    const { copy } = await import("@/tenants/vt/messages");
    const f = copy.figures;
    const p = f.ragnarosPaquetes.steps;
    const r = f.ragnarosBytes.results;
    const texts = [
      ...[p.bat, p.first, p.middle, p.last(477), p.stp],
      f.ragnarosSlots.results.picked(7, f.ragnarosSlots.rows.bottom, 7, "08", 8),
      f.ragnarosSlots.results.painting(7, 7, f.ragnarosSlots.rows.bottom),
      f.ragnarosSlots.results.flipped,
      f.ragnarosBytes.hint,
      ...[r.keyDown(0), r.keyUp(0), r.knob(0, f.ragnarosBytes.sides.right), r.knobDown(0), r.knobUp(0)],
      ...[r.panelDown(0), r.panelUp(0), r.swipe(f.ragnarosBytes.sides.left), r.noAck, r.unknown],
      ...f.ragnarosQuirk.steps,
    ];
    expect(texts.length).toBeGreaterThan(20);
    for (const t of texts) {
      expect(t).not.toMatch(/<(bad|code|key|you)>[^<]*<(?!\/\1>)/);
      expect((t.match(/<code>/g) ?? []).length).toBe((t.match(/<\/code>/g) ?? []).length);
      expect(t).not.toMatch(/undefined|NaN/);
    }
  });
});
