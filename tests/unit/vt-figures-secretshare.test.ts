import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * Las cuatro figuras de la nota del secreto que se lee una sola vez. Los valores
 * que se comprueban acá son los de VT-SecretShare en el commit 6f23803: el
 * script de store.go, los pedidos y las respuestas de main.go, y el cifrado de
 * web/crypto.js, con el vector que el propio repo usa para comparar el
 * navegador con su cliente de terminal.
 */
describe("vt: figuras de la nota del secreto que se lee una sola vez", () => {
  const NAMES = ["secretshare-carriles", "secretshare-link", "secretshare-carrera", "secretshare-clave"] as const;

  /** internal/secretshare/secretshare_test.go: hecho con web/crypto.js bajo Node */
  const REPO = {
    plaintext: "Mensaje privado 🔒 — áéí\nsegunda línea",
    ciphertext: "JMieXb5yM4ZZuaRlkpnNsC56rW3i+qIi/rL3NDV4PvRamSpdZbxcW1dqKQJrN847cTWEXDsP+PhKqChXZDNk7ViwvDj6TYAMXVs=",
    key: "K0Fda1L57KkR65fmw68OFj8RxfqL1nw9hngqPtV_2d8",
    verifier: "QHBFir7nCg0opq_84eh5c7-yCXzZE2wN_We-05SXIrE",
    verifierHash: "ze9FOfhA3dAGatdBRQ6HKTI38gu5Uf2wNGxT-MJ_VZM",
  };

  /** vtDecrypt, escrito de nuevo acá para no comprobar el módulo contra sí mismo */
  async function open(ciphertext: string, keyFragment: string): Promise<string> {
    const blob = Buffer.from(ciphertext, "base64");
    const key = await crypto.subtle.importKey("raw", Buffer.from(keyFragment, "base64url"), { name: "AES-GCM" }, false, ["decrypt"]);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: blob.subarray(0, 12) }, key, blob.subarray(12));
    return new TextDecoder().decode(plain);
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("las cuatro figuras están registradas, anchas, con su descripción y un pie que dice de dónde salen", async () => {
    const { FIGURES, isFigureName } = await import("@/tenants/vt/figures/registry");
    for (const name of NAMES) {
      expect(isFigureName(name)).toBe(true);
      expect(FIGURES[name]).toMatchObject({ wide: true });
      expect(FIGURES[name].label.length).toBeGreaterThan(200);
    }
    // la primera cifra de verdad y no manda nada; las otras son dibujos armados con el código
    expect(FIGURES["secretshare-carriles"].caption).toMatch(/no sale de esta página y el servidor es un dibujo/);
    expect(FIGURES["secretshare-carriles"].caption).toMatch(/ejemplo fijo/);
    expect(FIGURES["secretshare-link"].caption).toMatch(/el ejemplo que muestra la propia página/);
    expect(FIGURES["secretshare-carrera"].caption).toMatch(/No es una captura de un servidor en marcha/);
    expect(FIGURES["secretshare-clave"].caption).toMatch(/store\.go/);
  });

  it("los tamaños, las formas y los pedidos son los del repo", async () => {
    const s = await import("@/tenants/vt/figures/secretshare");
    expect([s.KEY_BYTES, s.KEY_CHARS, s.IV_BYTES, s.TAG_BYTES, s.IV_CHARS, s.ID_BYTES, s.ID_CHARS]).toEqual([32, 43, 12, 16, 16, 16, 22]);
    expect(s.VERIFIER_INFO).toBe("vt-secretshare/reveal-verifier/v1");
    expect(s.TTLS).toEqual([600, 3600, 86400, 604800]);
    expect(s.DEFAULT_TTL).toBe(86400);
    expect(s.CREATE).toEqual({
      request: "POST /api/secret",
      fields: ["ciphertext", "ttl_seconds", "verifier_hash"],
      status: 201,
      answer: ["id", "share_url", "ttl_seconds", "expires_at"],
    });
    expect(s.viewRequest("abc")).toBe("GET /s/abc");
    expect(s.metaRequest("abc")).toBe("GET /api/secret/abc/meta");
    expect(s.META).toEqual({ status: 200, answer: ["alive", "ttl_seconds", "expires_at"] });
    expect(s.revealRequest("abc")).toBe("POST /api/secret/abc/reveal");
    expect(s.REVEAL_HEADER).toBe("X-VT-Reveal: 1");
    expect(s.keySlot("abc")).toBe("vt_key:abc");
    expect(s.redisKey("abc")).toBe("secret:abc");
    expect(s.storedValue("CT", "HASH")).toBe("v1:HASH:CT");
    expect(s.storedValue("CT", "")).toBe("CT");
    expect(s.setCommand("abc", "v1:HASH:CT", 86400)).toBe("SET secret:abc v1:HASH:CT NX EX 86400");
    // el blob: 12 bytes de IV, el secreto en UTF-8 y 16 de etiqueta
    expect(s.blobBytes("s3cr3t")).toBe(34);
    expect(s.blobBytes("ñ🔒")).toBe(12 + 6 + 16);
  });

  it("base64 y la forma de la clave, como en web/crypto.js", async () => {
    const { fromBase64, toBase64, toBase64Url, validKeyFragment } = await import("@/tenants/vt/figures/secretshare");
    for (const n of [0, 1, 2, 3, 12, 16, 31, 32, 33, 34]) {
      const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 37 + 251) & 255);
      expect(toBase64(bytes)).toBe(Buffer.from(bytes).toString("base64"));
      expect(toBase64Url(bytes)).toBe(Buffer.from(bytes).toString("base64url"));
      expect([...fromBase64(toBase64(bytes))]).toEqual([...bytes]);
      expect([...fromBase64(toBase64Url(bytes))]).toEqual([...bytes]);
    }
    expect(() => fromBase64("no es base64 ?")).toThrow();
    // los mismos casos que TestValidKey del repo
    expect(validKeyFragment(REPO.key)).toBe(true);
    for (const bad of ["", "short", "a".repeat(44), "?".repeat(43), REPO.key.slice(0, 42)]) expect(validKeyFragment(bad)).toBe(false);
  });

  it("deriva el verificador y su hash como el repo: el vector que comparten el navegador y vtss", async () => {
    const { verifierHashOf, verifierOf } = await import("@/tenants/vt/figures/secretshare");
    expect(await verifierOf(REPO.key)).toBe(REPO.verifier);
    expect(await verifierHashOf(REPO.key)).toBe(REPO.verifierHash);
    expect(await open(REPO.ciphertext, REPO.key)).toBe(REPO.plaintext);
  });

  it("makeSecret cifra de verdad: se abre con su clave, mide lo que tiene que medir y cada vez la clave es otra", async () => {
    const s = await import("@/tenants/vt/figures/secretshare");
    for (const text of ["x", "s3cr3t", "Mensaje privado 🔒 — áéí", "k".repeat(60)]) {
      const made = await s.makeSecret(text);
      expect(made.secret).toBe(text);
      expect(s.validKeyFragment(made.key)).toBe(true);
      expect(made.id).toMatch(/^[A-Za-z0-9_-]{22}$/);
      expect(made.verifierHash).toBe(await s.verifierHashOf(made.key));
      expect(Buffer.from(made.ciphertext, "base64").length).toBe(s.blobBytes(text));
      expect(await open(made.ciphertext, made.key)).toBe(text);
    }
    const a = await s.makeSecret("igual");
    const b = await s.makeSecret("igual");
    expect(a.key).not.toBe(b.key);
    expect(a.ciphertext).not.toBe(b.ciphertext);
    expect(a.id).not.toBe(b.id);
  });

  it("el ejemplo fijo sale de las mismas llamadas, y la clave cambiada no abre nada", async () => {
    const s = await import("@/tenants/vt/figures/secretshare");
    const E = s.EXAMPLE;
    // empieza como el ejemplo de la propia página: /s/k2Lq… y #Xa9f…
    expect(E.id.startsWith("k2Lq")).toBe(true);
    expect(E.key.startsWith("Xa9f")).toBe(true);
    expect(E.id).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(s.validKeyFragment(E.key)).toBe(true);
    expect(await s.verifierOf(E.key)).toBe(E.verifier);
    expect(await s.verifierHashOf(E.key)).toBe(E.verifierHash);
    expect(await open(E.ciphertext, E.key)).toBe(E.secret);
    expect(Buffer.from(E.ciphertext, "base64").length).toBe(34);
    // la clave cambiada difiere en un solo carácter, sigue teniendo forma de clave y da otro verificador
    const diff = [...E.key].flatMap((c, i) => (c === E.changedKey[i] ? [] : [i]));
    expect(diff).toEqual([E.changedAt]);
    expect(s.validKeyFragment(E.changedKey)).toBe(true);
    expect(await s.verifierOf(E.changedKey)).toBe(E.changedVerifier);
    expect(await s.verifierHashOf(E.changedKey)).toBe(E.changedVerifierHash);
    expect(E.changedVerifierHash).not.toBe(E.verifierHash);
    await expect(open(E.ciphertext, E.changedKey)).rejects.toThrow();
    // la cortada no tiene forma de clave
    expect(s.fragmentOf("cortado")).toBe(E.key.slice(0, 20));
    expect(s.validKeyFragment(s.fragmentOf("cortado"))).toBe(false);
  });

  it("el script es el de store.go y devuelve lo mismo en cada caso", async () => {
    const { burn, BURN_SCRIPT } = await import("@/tenants/vt/figures/secretshare");
    expect(BURN_SCRIPT).toEqual([
      "local v = redis.call('GET', KEYS[1])",
      "if not v then return {0, ''} end",
      "if string.sub(v, 1, 3) == 'v1:' then",
      "  local sep = string.find(v, ':', 4, true)",
      "  if not sep then return {3, ''} end",
      "  if string.sub(v, 4, sep - 1) ~= ARGV[1] then return {2, ''} end",
      "  redis.call('DEL', KEYS[1])",
      "  return {1, string.sub(v, sep + 1)}",
      "end",
      "redis.call('DEL', KEYS[1])",
      "return {1, v}",
    ]);
    // no está: devuelve en la línea 2
    expect(burn(null, "H")).toEqual({ status: 0, value: "", ran: [1, 2], deleted: false });
    // con verificador y el hash correcto: compara, borra y devuelve el texto cifrado
    expect(burn("v1:H:CT", "H")).toEqual({ status: 1, value: "CT", ran: [1, 2, 3, 4, 5, 6, 7, 8], deleted: true });
    // con otro hash, o sin presentar ninguno: la línea 6 devuelve 2 y no borra
    expect(burn("v1:H:CT", "X")).toEqual({ status: 2, value: "", ran: [1, 2, 3, 4, 5, 6], deleted: false });
    expect(burn("v1:H:CT", "")).toMatchObject({ status: 2, deleted: false });
    // valor mal formado
    expect(burn("v1:sin-separador", "H")).toEqual({ status: 3, value: "", ran: [1, 2, 3, 4, 5], deleted: false });
    // guardado sin verificador: borra y devuelve, presente lo que presente
    expect(burn("CT", "X")).toEqual({ status: 1, value: "CT", ran: [1, 2, 3, 10, 11], deleted: true });
    expect(burn("CT", "")).toMatchObject({ status: 1, value: "CT", deleted: true });
    // cada corrida termina en una línea que devuelve
    for (const b of [burn(null, ""), burn("v1:H:CT", "H"), burn("v1:H:CT", "X"), burn("CT", "")]) {
      expect(BURN_SCRIPT[b.ran[b.ran.length - 1] - 1]).toMatch(/return/);
      expect(b.ran.includes(7) || b.ran.includes(10)).toBe(b.deleted);
    }
  });

  it("lo que contesta el servidor y lo que queda en la pantalla", async () => {
    const s = await import("@/tenants/vt/figures/secretshare");
    expect([s.httpOf(1), s.httpOf(0), s.httpOf(2), s.httpOf(3)]).toEqual([200, 404, 403, 502]);
    expect(s.GONE_ERROR).toBe("this secret is gone - wrong link, expired, or already viewed");
    expect(s.WRONG_KEY_ERROR).toBe("the key in this link does not match the secret; it was not opened and is still there");
    expect(s.WRONG_KEY_CODE).toBe("wrong_key");
    expect(s.reveal("v1:H:CT", "H", true)).toMatchObject({ http: 200, state: "revealed" });
    expect(s.reveal("v1:H:CT", "X", false)).toMatchObject({ http: 403, state: "wrongkey" });
    expect(s.reveal(null, "H", true)).toMatchObject({ http: 404, state: "gone" });
    expect(s.reveal("CT", "X", false)).toMatchObject({ http: 200, state: "undecryptable" });
    // la página: sin clave entera no pide nada; con clave pregunta, y un 404 es «ya no existe»
    expect(s.pageOnLoad("", true)).toEqual({ state: "badlink", asked: false });
    expect(s.pageOnLoad(REPO.key.slice(0, 30), true)).toEqual({ state: "badlink", asked: false });
    expect(s.pageOnLoad(REPO.key.slice(0, 30), false)).toEqual({ state: "badlink", asked: false });
    expect(s.pageOnLoad(REPO.key, true)).toEqual({ state: "ready", asked: true });
    expect(s.pageOnLoad(REPO.key, false)).toEqual({ state: "gone", asked: true });
  });

  it("32 lecturas a la vez: un solo ganador, el primero de la fila", async () => {
    const { race } = await import("@/tenants/vt/figures/secretshare");
    const everyone = Array.from({ length: 32 }, (_, i) => i);
    for (const first of [0, 7, 31]) {
      const order = [first, ...everyone.filter((i) => i !== first)];
      for (const stored of ["v1:H:CT", "CT"]) {
        const r = race(stored, "H", order);
        expect(r.winners).toEqual([first]);
        expect(r.runs.filter((x) => x.http === 200)).toHaveLength(1);
        expect(r.runs.filter((x) => x.http === 404)).toHaveLength(31);
        expect(r.runs[0].burn.value).toBe("CT");
      }
    }
    // con el hash equivocado nadie gana y el secreto sigue
    expect(race("v1:H:CT", "X", [0, 1, 2]).winners).toEqual([]);
  });

  it("secretshare-carriles: cada paso suma lo suyo y el servidor nunca tiene el secreto ni la clave", async () => {
    const { cipherParts, CARRILES_GEO, chips, MAX_SECRET, serverHas, stateAt, STEPS, VAL_PX } = await import("@/tenants/vt/figures/SecretshareCarriles");
    const { monoWidth } = await import("@/tenants/vt/figures/SecretshareParts");
    const { EXAMPLE } = await import("@/tenants/vt/figures/secretshare");
    const { copy } = await import("@/tenants/vt/messages");
    const m = copy.figures.secretshareCarriles;
    expect(STEPS).toBe(6);
    expect(m.panel).toHaveLength(STEPS);
    expect(MAX_SECRET).toBe(60);
    expect(stateAt(0)).toEqual({ cipher: false, hash: false, sent: false, stored: false, linked: false });
    expect(stateAt(2)).toEqual({ cipher: true, hash: true, sent: false, stored: false, linked: false });
    expect(stateAt(5)).toEqual({ cipher: true, hash: true, sent: true, stored: true, linked: true });
    // hasta que sale el pedido el servidor no tiene nada; el id lo pone Go al guardar
    expect(Object.values(serverHas(stateAt(2)))).toEqual([false, false, false, false]);
    expect(serverHas(stateAt(3))).toEqual({ cipher: true, hash: true, ttl: true, id: false });
    expect(serverHas(stateAt(4))).toEqual({ cipher: true, hash: true, ttl: true, id: true });
    expect(m.hasNot.items).toEqual(["el secreto", "la clave"]);
    expect(Object.values(m.has.items).join(" ")).not.toMatch(/secreto|clave/);
    // el IV son los primeros 16 caracteres del base64
    expect(cipherParts(EXAMPLE.ciphertext, 54)).toEqual({ iv: "CjowN+EASE6NBaZZ", rest: EXAMPLE.ciphertext.slice(16) });
    expect(Buffer.from(EXAMPLE.ciphertext, "base64").subarray(0, 12).toString("base64")).toBe("CjowN+EASE6NBaZZ");
    for (const G of Object.values(CARRILES_GEO)) {
      // los tres campos entran en la caja de Go, y el texto cifrado más largo, en su ficha
      const last = chips(G.go.x + 12).at(-1);
      expect(last && last.x + last.w).toBeLessThanOrEqual(G.go.x + G.go.w - 12);
      const long = cipherParts("A".repeat(360), G.cipherRoom);
      expect(monoWidth(long.iv.length + long.rest.length, VAL_PX) + 20).toBeLessThanOrEqual(G.cipher.w);
      // el ejemplo fijo entra entero, sin recortar
      expect(cipherParts(EXAMPLE.ciphertext, G.cipherRoom).rest.endsWith("…")).toBe(false);
      expect(long.rest.endsWith("…")).toBe(true);
    }
  });

  it("secretshare-carriles: el servidor la dibuja con el ejemplo fijo, sin tocar WebCrypto", async () => {
    const { SecretshareCarriles } = await import("@/tenants/vt/figures/SecretshareCarriles");
    const { FIGURES } = await import("@/tenants/vt/figures/registry");
    const { EXAMPLE } = await import("@/tenants/vt/figures/secretshare");
    const touched: string[] = [];
    vi.stubGlobal(
      "crypto",
      new Proxy(
        {},
        {
          get(_, prop) {
            touched.push(String(prop));
            throw new Error(`crypto.${String(prop)} during render`);
          },
        },
      ),
    );
    const figure = FIGURES["secretshare-carriles"];
    const html = renderToStaticMarkup(createElement(SecretshareCarriles, { name: "secretshare-carriles", wide: true, label: figure.label, caption: figure.caption }));
    vi.unstubAllGlobals();
    expect(touched).toEqual([]);
    // el primer cuadro: la clave del ejemplo, entera, y el campo con el secreto de prueba
    expect(html).toContain(EXAMPLE.key);
    expect(html).toContain('value="s3cr3t"');
    expect(html).toContain("Crear link");
    expect(html).not.toMatch(/<form|action=|https?:\/\//);
  });

  it("ninguna de las cuatro tiene con qué mandar ni guardar lo que el lector escribe", () => {
    const dir = join(process.cwd(), "src/tenants/vt/figures");
    const files = readdirSync(dir).filter((f) => /^secretshare/i.test(f));
    expect(files.sort()).toEqual(["SecretshareCarrera.tsx", "SecretshareCarriles.tsx", "SecretshareClave.tsx", "SecretshareLink.tsx", "SecretshareParts.tsx", "secretshare.ts"]);
    for (const file of files) {
      const source = readFileSync(join(dir, file), "utf8");
      expect(source, file).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|localStorage|sessionStorage|indexedDB|document\.cookie|<form|https?:\/\//);
    }
  });

  it("secretshare-link: al servidor le llegan dos pedidos y ninguno trae la clave", async () => {
    const { ID, KEY, LINK_GEO, META_ANSWER, partBoxes, PART_TEXT, PARTS, stateAt, STEPS } = await import("@/tenants/vt/figures/SecretshareLink");
    const { EXAMPLE } = await import("@/tenants/vt/figures/secretshare");
    const { copy } = await import("@/tenants/vt/messages");
    const m = copy.figures.secretshareLink;
    expect(STEPS).toBe(4);
    // el id y la clave se ven como en el ejemplo de la propia página
    expect([ID, KEY]).toEqual(["k2Lq…", "Xa9f…"]);
    expect(PARTS.map((p) => PART_TEXT[p]).join("")).toBe("/s/k2Lq…#Xa9f…");
    expect(stateAt(0)).toEqual({ keyInBar: true, asked: false, requests: [], ready: false });
    expect(stateAt(1)).toEqual({ keyInBar: true, asked: true, requests: ["GET /s/k2Lq…"], ready: false });
    expect(stateAt(2)).toMatchObject({ keyInBar: false, ready: false });
    expect(stateAt(3)).toEqual({ keyInBar: false, asked: true, requests: ["GET /s/k2Lq…", "GET /api/secret/k2Lq…/meta"], ready: true });
    for (let step = 0; step < STEPS; step++) {
      for (const request of stateAt(step).requests) {
        expect(request).not.toContain("#");
        expect(request).not.toContain("Xa9f");
        expect(request).not.toContain(EXAMPLE.key.slice(0, 8));
      }
    }
    expect(META_ANSWER).toBe('200 {"alive": true, …}');
    const { monoWidth } = await import("@/tenants/vt/figures/SecretshareParts");
    expect([monoWidth(10, 11), monoWidth(1, 13), monoWidth(6, 15)]).toEqual([66, 7.8, 54]);
    const mono = (s: string) => monoWidth(s.length, 11) + 4;
    for (const G of Object.values(LINK_GEO)) {
      // las tres partes entran en la barra, también con el rótulo «no viaja» al lado
      const boxes = partBoxes(G.linkX, G.bar.y);
      expect(boxes.key.x + boxes.key.w + 10 + m.stays.length * 6.6).toBeLessThanOrEqual(G.bar.x + G.bar.w - 8);
      // la clave guardada entra en la memoria de la pestaña, a la derecha del nombre de su casillero
      expect(G.keyHome[0]).toBeGreaterThanOrEqual(G.memory.x + 12 + mono("vt_key:k2Lq…") + 6);
      expect(G.keyHome[0] + boxes.key.w).toBeLessThanOrEqual(G.memory.x + G.memory.w - 8);
      // los pedidos entran en la hoja del servidor
      const room = G.narrow ? G.server.w - 24 - m.noKey.length * 6.4 - 8 : G.server.w - 24;
      expect(mono("GET /s/k2Lq…")).toBeLessThanOrEqual(room);
      expect(mono("GET /api/secret/k2Lq…/meta")).toBeLessThanOrEqual(G.server.w - 24);
    }
  });

  it("secretshare-carrera: las dos corridas van una después de la otra, y una sola se lleva el secreto", async () => {
    const { simulateTwo, TWO_END, twoRuns } = await import("@/tenants/vt/figures/SecretshareCarrera");
    for (const first of [0, 1] as const) {
      const second = first === 0 ? 1 : 0;
      expect(twoRuns(first).end).toBe(TWO_END);
      // el cuadro inicial: el secreto vivo, las dos pestañas con el botón y el script sin marcar
      const start = simulateTwo(0, first);
      expect(start).toMatchObject({ queued: false, running: null, current: null, alive: true, tabs: ["ready", "ready"], http: [null, null] });
      expect(start.ran).toEqual([[], []]);
      // el final: el primero de la fila ve el secreto y el otro, que ya no existe
      const end = simulateTwo(TWO_END, first);
      expect(end.ran).toEqual([
        [1, 2, 3, 4, 5, 6, 7, 8],
        [1, 2],
      ]);
      expect(end.done).toEqual([true, true]);
      expect(end.alive).toBe(false);
      expect(end.tabs[first]).toBe("revealed");
      expect(end.tabs[second]).toBe("gone");
      expect(end.http[first]).toBe(200);
      expect(end.http[second]).toBe(404);
      for (let t = 0; t <= TWO_END; t += 0.05) {
        const f = simulateTwo(t, first);
        // nunca mezcladas: la segunda no empieza hasta que la primera terminó
        if (f.ran[1].length) expect(f.done[0]).toBe(true);
        // la fila se borra cuando corre la línea 7 de la primera, y no antes
        expect(f.alive).toBe(!f.ran[0].includes(7));
        // nadie ve el secreto antes de que el script lo haya devuelto
        if (f.tabs.includes("revealed")) expect(f.done[0]).toBe(true);
        expect(f.tabs.filter((s) => s === "revealed").length).toBeLessThanOrEqual(1);
      }
    }
  });

  it("secretshare-carrera: de los 32, un punto verde y 31 con 404", async () => {
    const { dotKinds, MANY, MANY_END, manyRuns, simulateMany } = await import("@/tenants/vt/figures/SecretshareCarrera");
    expect(MANY).toBe(32);
    for (const winner of [0, 13, 31]) {
      const r = manyRuns(winner);
      expect(r.winners).toEqual([winner]);
      expect(r.end).toBe(MANY_END);
      const end = simulateMany(MANY_END, winner);
      expect(end).toMatchObject({ sent: 32, winners: 1, lost: 31, alive: false, current: null });
      expect(end.ran).toEqual([
        [1, 2, 3, 4, 5, 6, 7, 8],
        [1, 2],
      ]);
      const kinds = dotKinds({ sent: end.sent, winner, lost: end.lost });
      expect(kinds).toHaveLength(32);
      expect(kinds[winner]).toBe("win");
      expect(kinds.filter((k) => k === "win")).toHaveLength(1);
      expect(kinds.filter((k) => k === "lost")).toHaveLength(31);
      for (let t = 0; t <= MANY_END; t += 0.05) {
        const f = simulateMany(t, winner);
        expect(f.winners + f.lost).toBeLessThanOrEqual(32);
        // ningún 404 antes de que el que gana haya terminado
        if (f.lost) expect(f.done[0]).toBe(true);
      }
    }
    expect(simulateMany(0, 5)).toMatchObject({ sent: 0, winners: 0, lost: 0, alive: true });
    expect(dotKinds({ sent: 3, winner: null, lost: 0 }).slice(0, 4)).toEqual(["sent", "sent", "sent", ""]);
  });

  it("secretshare-clave: los seis casos, y lo que queda en Redis después de cada uno", async () => {
    const { openLink } = await import("@/tenants/vt/figures/secretshare");
    const { codeKind, panelRows, resultText, rowKind } = await import("@/tenants/vt/figures/SecretshareClave");
    const { copy } = await import("@/tenants/vt/messages");
    const r = copy.figures.secretshareClave.results;

    // con verificador, entero: compara, borra y devuelve
    const ok = openLink("entero", "verificador", true);
    expect(ok.reveal).toMatchObject({ http: 200, state: "revealed", burn: { deleted: true, ran: [1, 2, 3, 4, 5, 6, 7, 8] } });
    expect(panelRows("entero", "revealed", ok.reveal)?.script).toEqual([7, 8]);
    expect(rowKind("revealed", false)).toBe("read");
    expect(resultText("revealed", "verificador")).toBe(r.revealed);

    // con verificador, un carácter cambiado: 403 wrong_key y el secreto sigue
    const wrong = openLink("cambiado", "verificador", true);
    expect(wrong.reveal).toMatchObject({ http: 403, state: "wrongkey", burn: { status: 2, deleted: false } });
    const rows = panelRows("cambiado", "wrongkey", wrong.reveal);
    expect(rows?.request).toEqual(["POST /api/secret/k2Lq…/reveal", "X-VT-Reveal: 1", '{ "verifier": "1upT4kK6…" }']);
    expect(rows?.script).toEqual([6]);
    expect(rows?.answer).toEqual(["403", '{ "error": "the key in this link does not match the secret; it was not opened and is still there", "code": "wrong_key" }']);
    expect(rowKind("wrongkey", true)).toBe("intact");
    expect(codeKind("wrongkey")).toBe("no");
    // como en verifier_test.go: después de los intentos malos, el link entero abre, y una segunda vez ya no existe
    expect(openLink("entero", "verificador", true).reveal?.state).toBe("revealed");
    expect(openLink("entero", "verificador", false)).toEqual({ load: { state: "gone", asked: true }, reveal: null });

    // cortado: la página no pide nada, con verificador o sin él, y el secreto sigue
    for (const created of ["verificador", "sin"] as const) {
      expect(openLink("cortado", created, true)).toEqual({ load: { state: "badlink", asked: false }, reveal: null });
      expect(panelRows("cortado", "badlink", null)).toEqual({ request: [], script: [], answer: [] });
    }
    expect(rowKind("badlink", true)).toBe("intact");
    expect(resultText("badlink", "verificador")).toBe(r.badlink);
    expect(resultText("badlink", "sin")).toMatch(/curl/);

    // sin verificador, entero: borra y devuelve sin comparar
    const legacy = openLink("entero", "sin", true);
    expect(legacy.reveal).toMatchObject({ http: 200, state: "revealed", burn: { ran: [1, 2, 3, 10, 11] } });
    expect(panelRows("entero", "revealed", legacy.reveal)?.script).toEqual([10, 11]);
    expect(resultText("revealed", "sin")).toBe(r.revealedLegacy);

    // sin verificador, un carácter cambiado: 200, pero se borró y no se puede descifrar
    const burned = openLink("cambiado", "sin", true);
    expect(burned.reveal).toMatchObject({ http: 200, state: "undecryptable", burn: { deleted: true, ran: [1, 2, 3, 10, 11] } });
    expect(rowKind("undecryptable", false)).toBe("burned");
    expect(codeKind("undecryptable")).toBe("bad");
    expect(resultText("undecryptable", "sin")).toMatch(/^<bad>El secreto se borró y nadie lo leyó\.<\/bad>/);
    // y después ni el link entero lo trae de vuelta
    expect(openLink("entero", "sin", false).load.state).toBe("gone");
    expect(panelRows("entero", "gone", null)).toEqual({ request: ["GET /api/secret/k2Lq…/meta"], script: [], answer: ["404", '{ "error": "gone" }'] });

    // antes de tocar el botón el recuadro espera
    expect(panelRows("cambiado", "ready", null)).toBeNull();
    expect(rowKind("ready", true)).toBe("alive");
  });

  it("secretshare-clave: en la barra, el carácter cambiado y el corte se ven", async () => {
    const { linkPieces, storedShort } = await import("@/tenants/vt/figures/SecretshareClave");
    expect(linkPieces("entero")).toEqual({ pre: "Xa9feTan…nUsg", bad: "", post: "", cut: false });
    // el mismo largo que el link entero, con una sola letra distinta
    expect(linkPieces("cambiado")).toEqual({ pre: "Xa9fe", bad: "U", post: "an…nUsg", cut: false });
    expect(linkPieces("cortado")).toEqual({ pre: "Xa9feTanO1YNV6zTu5Xj", bad: "", post: "", cut: true });
    expect(storedShort("verificador")).toBe("v1:Uas5Hb…:CjowN+…");
    expect(storedShort("sin")).toBe("CjowN+EASE6N…");
  });

  it("los textos de la página entran en las pestañas, en las dos geometrías", async () => {
    const { monoWidth, pageLayout } = await import("@/tenants/vt/figures/SecretshareParts");
    const { CARRERA_GEO, pageBox } = await import("@/tenants/vt/figures/SecretshareCarrera");
    const { CLAVE_GEO } = await import("@/tenants/vt/figures/SecretshareClave");
    const { wrapWords } = await import("@/tenants/vt/figures/secretshare");
    expect(wrapWords("uno dos tres cuatro", 8)).toEqual(["uno dos", "tres", "cuatro"]);
    expect(wrapWords("Te compartieron un secreto.", 22)).toEqual(["Te compartieron un", "secreto."]);
    for (const G of Object.values(CARRERA_GEO)) {
      for (const tab of G.tabs) {
        for (const state of ["ready", "revealed", "gone"] as const) expect(pageLayout(state, pageBox(tab).w).height).toBeLessThanOrEqual(pageBox(tab).h);
      }
    }
    for (const G of Object.values(CLAVE_GEO)) {
      for (const state of ["ready", "revealed", "gone", "badlink", "wrongkey", "undecryptable"] as const) {
        expect(pageLayout(state, G.body.w).height).toBeLessThanOrEqual(G.body.h);
      }
      // el link cortado, que es el más largo, entra en la barra con su marca
      expect(G.linkX + monoWidth("/s/k2Lq…#".length + 20, 13) + 12).toBeLessThanOrEqual(G.bar.x + G.bar.w - 8);
    }
  });

  it("los textos son los de la página, no nombran ninguna instancia y no prometen nada sin su condición", async () => {
    const { copy } = await import("@/tenants/vt/messages");
    const { FIGURES } = await import("@/tenants/vt/figures/registry");
    const f = copy.figures;
    // web/i18n.js, en español
    expect(f.secretsharePagina.states.ready).toEqual({ title: "Te compartieron un secreto.", lede: "Se puede abrir una sola vez. Al mostrarlo se borra del servidor." });
    expect(f.secretsharePagina.states.gone.title).toBe("Este secreto ya no existe.");
    expect(f.secretsharePagina.states.badlink.title).toBe("A este link le falta la clave.");
    expect(f.secretsharePagina.states.wrongkey.title).toBe("La clave del link no coincide.");
    expect(f.secretsharePagina.states.undecryptable.title).toBe("No se pudo descifrar.");
    expect([f.secretsharePagina.create, f.secretsharePagina.again, f.secretsharePagina.reveal]).toEqual(["Crear link", "Crear otro", "Mostrar secreto"]);
    expect(f.secretsharePagina.expires(f.secretsharePagina.ttls[86400])).toBe("vence en 1 día");

    const strings: string[] = [];
    const collect = (value: unknown) => {
      if (typeof value === "string") strings.push(value);
      else if (Array.isArray(value)) value.forEach(collect);
      else if (value && typeof value === "object") Object.values(value).forEach(collect);
    };
    for (const part of [f.secretsharePagina, f.secretshareCarriles, f.secretshareLink, f.secretshareCarrera, f.secretshareClave]) collect(part);
    const c = f.secretshareCarrera.results;
    strings.push(c.first("A"), c.second("B"), c.done("Navegador A", "Navegador B"), f.secretshareCarriles.bytes(6, 34));
    for (const name of NAMES) strings.push(FIGURES[name].label, FIGURES[name].caption ?? "");
    expect(strings.length).toBeGreaterThan(100);
    for (const t of strings) {
      // ninguna dirección: ni la de una instancia ni ninguna otra
      expect(t).not.toMatch(/https?:|:\/\/|\b[a-z0-9-]+\.(com|ar|io|dev|net|org|app)\b/i);
      expect(t).not.toMatch(/\bsegur[oa]s?\b|\binviolable|\bimposible/i);
      // las marcas de rich() no se anidan ni quedan abiertas
      expect(t).not.toMatch(/<(bad|code|key|you)>[^<]*<(?!\/\1>)/);
      expect((t.match(/<code>/g) ?? []).length).toBe((t.match(/<\/code>/g) ?? []).length);
      expect(t).not.toMatch(/undefined|NaN/);
    }
  });
});
