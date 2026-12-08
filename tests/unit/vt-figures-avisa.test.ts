import { describe, expect, it } from "vitest";

/*
 * Las cuatro figuras de «Tu monitor no puede vivir en el servidor que vigila».
 * Cada valor que se fija acá sale de homelab-blueprint (público): la línea de
 * cron de backups/examples/cron.d-backups, monitoring/jobs/report-job.sh y
 * run-and-report.sh, monitoring/gatus/config.example.yaml, el README y los
 * diagramas de docs/diagrams/render.py.
 */
describe("vt: figuras de la nota del monitor", () => {
  const NAMES = ["avisa-recorrido", "avisa-respuestas", "avisa-mapa", "avisa-tablero"] as const;

  it("las cuatro figuras están registradas, anchas, con su descripción y un pie que dice de dónde salen", async () => {
    const { FIGURES, isFigureName } = await import("@/tenants/vt/figures/registry");
    for (const name of NAMES) {
      expect(isFigureName(name)).toBe(true);
      expect(FIGURES[name]).toMatchObject({ wide: true });
      expect(FIGURES[name].label.length).toBeGreaterThan(200);
    }
    // ninguna es una captura de un servidor real, y lo dicen
    expect(FIGURES["avisa-recorrido"].caption).toMatch(/ejemplo del repo\. No es una captura de mi servidor/);
    expect(FIGURES["avisa-respuestas"].caption).toMatch(/report-job\.sh/);
    expect(FIGURES["avisa-mapa"].caption).toMatch(/diagrama de arquitectura del repo/);
    // el latido no lleva minutos: el repo no publica sus umbrales
    expect(FIGURES["avisa-tablero"].caption).toMatch(/30 horas.*cada dos minutos.*no publica sus umbrales/);
  });

  it("los nombres, la hora y los plazos son los del ejemplo del repo", async () => {
    const a = await import("@/tenants/vt/figures/avisa");
    // cron.d-backups: «30 2 * * * root KEEP=7 REPORT_AS=ops run-and-report.sh backup-app-a backup_snapshot.sh app-a»
    expect(a.JOB_TIME).toBe("02:30");
    expect(a.JOB_KEY).toBe("backup-app-a");
    // report-job.sh: GATUS_GROUP=jobs y la clave completa «<grupo>_<nombre>»
    expect(a.GATUS_GROUP).toBe("jobs");
    expect(a.FULL_KEY).toBe("jobs_backup-app-a");
    // backup_snapshot.sh: die "DUMP_CMD failed"
    expect(a.JOB_ERROR).toBe("DUMP_CMD failed");
    // el ejemplo de uso de report-job.sh: backup-app-a ok "" 42
    expect(a.EXAMPLE_DURATION).toBe(42);
    // config.example.yaml: heartbeat 30h diario y 192h semanal; chequeos cada 2m; failure-threshold 3
    expect(a.HEARTBEAT_HOURS).toEqual({ daily: 30, weekly: 192 });
    expect(a.PROBE_MINUTES).toBe(2);
    expect(a.FAILURE_THRESHOLD).toBe(3);
    // README: «red, "no update received"»
    expect(a.HEARTBEAT_MISSED).toBe("no update received");
    // report-job.sh termina siempre con «exit 0»
    expect(a.REPORTER_EXIT).toBe(0);
  });

  it("el recorrido son los siete tramos del diagrama failure-path, entre sus seis columnas", async () => {
    const { chatCard, exitCode, hops, HOPS, LANES, OUTCOMES, pushLines, recorridoAt } = await import("@/tenants/vt/figures/avisa");
    expect(LANES).toEqual(["cron", "wrapper", "backup", "gatus", "relay", "vos"]);
    expect(OUTCOMES).toEqual(["falla", "bien"]);
    expect(HOPS).toBe(7);

    const fail = hops("falla");
    expect(fail.map((h) => `${h.from}>${h.to}`)).toEqual([
      "cron>wrapper",
      "wrapper>backup",
      "backup>wrapper",
      "wrapper>gatus",
      "wrapper>cron",
      "gatus>relay",
      "relay>vos",
    ]);
    // las dos vueltas son punteadas y, si falló, en rojo
    expect(fail.map((h) => h.back)).toEqual([false, false, true, false, true, false, false]);
    expect(fail.map((h) => h.tone)).toEqual(["ink", "ink", "bad", "ink", "bad", "ink", "ink"]);
    // si sale bien cambian las dos vueltas, y no hay alerta ni mensaje
    const ok = hops("bien");
    expect(ok.map((h) => `${h.from}>${h.to}`)).toEqual(fail.map((h) => `${h.from}>${h.to}`));
    expect(ok.map((h) => h.tone)).toEqual(["ink", "ink", "ok", "ink", "ok", "muted", "muted"]);

    // run-and-report.sh sale con el código del comando
    expect(exitCode("falla")).toBe(1);
    expect(exitCode("bien")).toBe(0);

    // lo que recibe Gatus, como lo escribe el diagrama
    expect(pushLines("falla")).toEqual(["POST …/endpoints/jobs_backup-app-a/external", 'success=false  error="exit 1: … DUMP_CMD failed"']);
    expect(pushLines("bien")).toEqual(["POST …/endpoints/jobs_backup-app-a/external", "success=true"]);
    // la tarjeta del chat del diagrama; si sale bien no hay tarjeta
    expect(chatCard("falla")).toEqual({ check: "Jobs / backup-app-a", state: "TRIGGERED", error: "exit 1: … DUMP_CMD failed" });
    expect(chatCard("bien")).toBeNull();

    // Gatus recibe el resultado en el paso 4 y el mensaje llega en el 7, solo si falló
    expect([0, 1, 2, 3, 4, 5, 6].map((s) => recorridoAt("falla", s).pushed)).toEqual([false, false, false, true, true, true, true]);
    expect([0, 1, 2, 3, 4, 5, 6].map((s) => recorridoAt("falla", s).delivered)).toEqual([false, false, false, false, false, false, true]);
    expect([0, 1, 2, 3, 4, 5, 6].some((s) => recorridoAt("bien", s).delivered)).toBe(false);
    // fuera de rango se queda en los extremos
    expect(recorridoAt("falla", -3).step).toBe(0);
    expect(recorridoAt("falla", 99).step).toBe(6);
  });

  it("las cuatro líneas del log son las de report-job.sh", async () => {
    const { boardAfter, REPLIES, REPLY_CODE, reportLog } = await import("@/tenants/vt/figures/avisa");
    expect(REPLIES).toEqual(["ok", "404", "auth", "none"]);
    // el curl de mentira de tests/test_job_wrappers.py contesta 200; sin conexión, curl imprime 000
    expect(REPLY_CODE).toEqual({ ok: "200", "404": "404", auth: "401", none: "000" });

    expect(reportLog(REPLY_CODE.ok)).toBe("report-job: backup-app-a -> success=true duration=42s");
    expect(reportLog(REPLY_CODE["404"])).toBe(
      "report-job: ERROR 404: Gatus does not know 'jobs_backup-app-a' (missing external endpoint, or group is not 'jobs')",
    );
    expect(reportLog(REPLY_CODE.auth)).toBe("report-job: ERROR 401: token rejected for 'jobs_backup-app-a'");
    expect(reportLog(REPLY_CODE.none)).toBe("report-job: COULD NOT PUSH jobs_backup-app-a (success=true): Gatus unreachable (http=000)");
    // el script trata igual el 403 y cualquier 2xx
    expect(reportLog("403")).toBe("report-job: ERROR 403: token rejected for 'jobs_backup-app-a'");
    expect(reportLog("204")).toBe(reportLog("200"));
    // un 500 cae en la última rama, con su código
    expect(reportLog("500")).toBe("report-job: COULD NOT PUSH jobs_backup-app-a (success=true): Gatus unreachable (http=500)");
    // una falla avisada: success=false en las dos ramas que lo imprimen
    expect(reportLog("200", { success: false, duration: 7 })).toBe("report-job: backup-app-a -> success=false duration=7s");
    expect(reportLog("000", { success: false })).toMatch(/\(success=false\): Gatus unreachable/);

    // lo que muestra el tablero después
    expect(boardAfter("ok")).toEqual({ up: true, listed: true, fresh: true });
    expect(boardAfter("404")).toEqual({ up: true, listed: false, fresh: false });
    expect(boardAfter("auth")).toEqual({ up: true, listed: true, fresh: false });
    expect(boardAfter("none")).toEqual({ up: false, listed: false, fresh: false });
  });

  it("el mapa: qué flechas mueren y cuál lleva la noticia al sacar cada pieza", async () => {
    const { EDGES, mapAfter, PIECES } = await import("@/tenants/vt/figures/avisa");
    // las cinco flechas de monitoreo del diagrama de arquitectura
    expect(EDGES).toEqual(["resultados", "chequeos", "alertas", "latido", "mensaje"]);
    expect(PIECES).toEqual(["nada", "servidor", "monitor", "casa", "relay"]);

    expect(mapAfter("nada")).toEqual({ gone: [], dead: [], news: [], house: false });
    // sin el servidor fallan los chequeos y la alerta sale por el relay
    expect(mapAfter("servidor")).toEqual({ gone: ["servidor"], dead: ["resultados", "chequeos"], news: ["alertas", "mensaje"], house: false });
    // sin el monitor mueren las cuatro flechas que lo tocan; el relay nota que no hay latidos
    expect(mapAfter("monitor")).toEqual({ gone: ["monitor"], dead: ["resultados", "chequeos", "alertas", "latido"], news: ["mensaje"], house: false });
    // sin internet o sin luz no sale nada de casa; adentro no se da nada por muerto
    expect(mapAfter("casa")).toEqual({ gone: [], dead: ["alertas", "latido"], news: ["mensaje"], house: true });
    // sin el relay no se entera nadie
    expect(mapAfter("relay")).toEqual({ gone: ["relay"], dead: ["alertas", "latido", "mensaje"], news: [], house: false });
    // una flecha no puede estar muerta y llevar la noticia a la vez
    for (const p of PIECES) {
      const s = mapAfter(p);
      expect(s.dead.filter((e) => s.news.includes(e))).toEqual([]);
    }
  });

  it("el tablero: cada rotura la ve otro vigía, y ninguna lleva minutos que el repo no da", async () => {
    const { boardAt, BREAKS, LAMPS, MOMENTS } = await import("@/tenants/vt/figures/avisa");
    expect(BREAKS).toEqual(["falla", "nocorre", "servidor", "monitor", "casa"]);
    expect(LAMPS).toEqual(["aviso", "plazo", "chequeos", "latido"]);
    expect(MOMENTS).toEqual({ falla: 2, nocorre: 3, servidor: 5, monitor: 5, casa: 5 });
    const lights = (what: (typeof BREAKS)[number], t: number) => LAMPS.map((l) => boardAt(what, t).lamps[l]);

    // antes de romper nada, todo gris
    for (const what of BREAKS) {
      expect(lights(what, 0)).toEqual(["off", "off", "off", "off"]);
      expect(boardAt(what, 0)).toMatchObject({ seen: false, silent: false, probes: 0, changed: null });
    }

    // el backup falla: lo cuenta su propio aviso esa noche
    expect(lights("falla", 1)).toEqual(["red", "off", "off", "off"]);
    expect(boardAt("falla", 1)).toMatchObject({ seen: true, changed: "aviso" });

    // el backup no corre: nadie avisa, y recién el plazo vencido lo marca
    expect(lights("nocorre", 1)).toEqual(["off", "off", "off", "off"]);
    expect(boardAt("nocorre", 1)).toMatchObject({ seen: false, silent: true, changed: null });
    expect(lights("nocorre", 2)).toEqual(["off", "red", "off", "off"]);
    expect(boardAt("nocorre", 2)).toMatchObject({ seen: true, changed: "plazo" });

    // el servidor apagado: tres chequeos seguidos, y si sigue así también vence el plazo
    expect([1, 2, 3, 4].map((t) => boardAt("servidor", t).probes)).toEqual([1, 2, 3, 3]);
    expect([1, 2, 3, 4].map((t) => boardAt("servidor", t).seen)).toEqual([false, false, true, true]);
    expect(lights("servidor", 2)).toEqual(["off", "off", "off", "off"]);
    expect(lights("servidor", 3)).toEqual(["off", "off", "red", "off"]);
    expect(lights("servidor", 4)).toEqual(["off", "red", "red", "off"]);
    expect(boardAt("servidor", 4)).toMatchObject({ silent: true, changed: "plazo" });

    // el monitor apagado: sus tres luces no ven; el relay manda aviso, crítico y una sola recuperación
    expect(lights("monitor", 1)).toEqual(["down", "down", "down", "off"]);
    expect(boardAt("monitor", 1).seen).toBe(false);
    expect(lights("monitor", 2)).toEqual(["down", "down", "down", "warn"]);
    expect(lights("monitor", 3)).toEqual(["down", "down", "down", "red"]);
    expect(lights("monitor", 4)).toEqual(["off", "off", "off", "ok"]);
    // sin internet o sin luz es lo mismo, pero adentro nada está caído: no tiene cómo avisar
    expect(lights("casa", 1)).toEqual(["blind", "blind", "blind", "off"]);
    expect(lights("casa", 2)).toEqual(["blind", "blind", "blind", "warn"]);
    expect(lights("casa", 3)).toEqual(["blind", "blind", "blind", "red"]);
    expect(lights("casa", 4)).toEqual(["off", "off", "off", "ok"]);
    for (const what of ["monitor", "casa"] as const) {
      expect([2, 3, 4].map((t) => boardAt(what, t).changed)).toEqual(["latido", "latido", "latido"]);
      expect([1, 2, 3, 4].map((t) => boardAt(what, t).seen)).toEqual([false, true, true, true]);
    }

    // fuera de rango se queda en el último momento
    expect(boardAt("falla", 9)).toEqual(boardAt("falla", 1));
  });

  it("lo que dice cada luz sale de los textos, sin números inventados", async () => {
    const { boardAt, BREAKS, MOMENTS } = await import("@/tenants/vt/figures/avisa");
    const { said } = await import("@/tenants/vt/figures/AvisaTablero");
    const phrase = (what: (typeof BREAKS)[number], t: number, lamp: Parameters<typeof said>[0]) => said(lamp, boardAt(what, t)).lines.join(" ");

    expect(phrase("falla", 1, "aviso")).toBe("rojo esa noche, con el motivo");
    expect(phrase("nocorre", 1, "aviso")).toBe("nadie avisó");
    // el texto de Gatus va tal cual y en monoespaciada
    expect(said("plazo", boardAt("nocorre", 2))).toEqual({ lines: ["no update received"], mono: true });
    expect([1, 2].map((t) => phrase("servidor", t, "chequeos"))).toEqual(["1 de 3 fallados", "2 de 3 fallados"]);
    expect(phrase("servidor", 3, "chequeos")).toBe("tres chequeos seguidos fallados");
    expect(phrase("servidor", 4, "aviso")).toBe("nadie avisó");
    expect(phrase("monitor", 1, "plazo")).toBe("vive en el monitor");
    expect(phrase("casa", 1, "plazo")).toBe("no tiene cómo avisar");
    expect([2, 3, 4].map((t) => phrase("monitor", t, "latido"))).toEqual(["aviso", "crítico", "una sola recuperación"]);

    // el latido no lleva minutos en ningún momento
    for (const what of BREAKS) {
      for (let t = 0; t < MOMENTS[what]; t++) expect(phrase(what, t, "latido")).not.toMatch(/\d/);
    }
  });

  it("los textos: uno por paso, por respuesta y por pieza, con los datos del repo", async () => {
    const { copy } = await import("@/tenants/vt/messages");
    const { BREAKS, HOPS, MOMENTS, OUTCOMES } = await import("@/tenants/vt/figures/avisa");
    const f = copy.figures;

    for (const o of OUTCOMES) {
      expect(f.avisaRecorrido.steps[o]).toHaveLength(HOPS);
      expect(f.avisaRecorrido.hops[o]).toHaveLength(HOPS);
    }
    // los rótulos de las flechas del diagrama
    expect(f.avisaRecorrido.hops.falla[0]).toBe("02:30, backup-app-a");
    expect(f.avisaRecorrido.hops.falla[2]).toBe("exit 1: DUMP_CMD failed");
    expect(f.avisaRecorrido.hops.falla[3]).toBe("success=false");
    expect(f.avisaRecorrido.hops.bien.slice(2, 5)).toEqual(["exit 0", "success=true", "sale con 0"]);
    expect(f.avisaRecorrido.hops.bien.slice(5)).toEqual(["sin alerta", "sin mensaje"]);
    expect(f.avisaRecorrido.lanes).toMatchObject({ wrapper: "run-and-report.sh", backup: "backup_snapshot.sh" });

    // 404: no figura, y lo frena antes el chequeo de CI
    expect(f.avisaRespuestas.results["404"]).toMatch(/no figura.*chequeo de CI/);
    expect(f.avisaRespuestas.exits).toMatch(/termina siempre con 0/);

    // el relay: el repo no dice quién lo vigila
    expect(f.avisaMapa.results.relay.who).toMatch(/no publica quién vigila al relay/);
    expect(Object.keys(f.avisaMapa.results)).toEqual(["servidor", "monitor", "casa", "relay"]);

    for (const what of BREAKS) expect(f.avisaTablero.moments[what]).toHaveLength(MOMENTS[what]);
    expect(f.avisaTablero.when.seen.nocorre).toMatch(/30 horas/);
    expect(f.avisaTablero.when.seen.servidor).toMatch(/tercer chequeo.*cada dos minutos/);
    // «en minutos», sin número
    expect(f.avisaTablero.when.seen.monitor).toMatch(/^En minutos\./);
    expect(f.avisaTablero.when.seen.monitor).not.toMatch(/\d/);
    expect(f.avisaTablero.when.seen.casa).toBe(f.avisaTablero.when.seen.monitor);

    // las marcas se cierran, no se anidan, y no se cuela un undefined
    const texts = [
      ...OUTCOMES.flatMap((o) => f.avisaRecorrido.steps[o]),
      ...Object.values(f.avisaRespuestas.results),
      ...BREAKS.flatMap((b) => f.avisaTablero.moments[b]),
    ];
    for (const t of texts) {
      expect(t).not.toMatch(/<(bad|code|key|you)>[^<]*<(?!\/\1>)/);
      expect((t.match(/<(bad|code)>/g) ?? []).length).toBe((t.match(/<\/(bad|code)>/g) ?? []).length);
      expect(t).not.toMatch(/undefined|NaN/);
    }
  });

  it("los rótulos entran en sus cajas, en la figura ancha y en la angosta", async () => {
    const { copy } = await import("@/tenants/vt/messages");
    const { hops, JOB_KEY, LANES, OUTCOMES } = await import("@/tenants/vt/figures/avisa");
    const { hopSpan, RECORRIDO_GEO } = await import("@/tenants/vt/figures/AvisaRecorrido");
    const { RESPUESTAS_GEO } = await import("@/tenants/vt/figures/AvisaRespuestas");
    const { MAPA_GEO } = await import("@/tenants/vt/figures/AvisaMapa");
    const { TABLERO_GEO } = await import("@/tenants/vt/figures/AvisaTablero");
    const f = copy.figures;
    // sans de 12 px a 6,2 por carácter, títulos de 13 px a 7 y mono de 11 px a 7 (lo medido en el navegador)
    const sans = (s: string) => s.length * 6.2;
    const title = (s: string) => s.length * 7;
    const mono = (s: string) => s.length * 7;

    // recorrido, ancha: cada cabecera entra en su caja y no pisa a la de al lado
    const rw = RECORRIDO_GEO.wide;
    for (const [j, l] of LANES.entries()) {
      expect(mono(f.avisaRecorrido.lanes[l])).toBeLessThanOrEqual(rw.head[l] - 6);
      if (j > 0) {
        const prev = LANES[j - 1];
        expect(rw.lane[l] - rw.head[l] / 2).toBeGreaterThan(rw.lane[prev] + rw.head[prev] / 2);
      }
    }
    expect(rw.lane.cron - rw.head.cron / 2).toBeGreaterThanOrEqual(0);
    expect(rw.lane.vos + rw.head.vos / 2).toBeLessThanOrEqual(rw.W);
    // el rótulo de cada flecha, centrado, no se sale del dibujo
    for (const o of OUTCOMES) {
      for (const [i, h] of hops(o).entries()) {
        const [a, b] = hopSpan(rw, h, i);
        const c = (a[0] + b[0]) / 2;
        const w = mono(f.avisaRecorrido.hops[o][i]);
        expect(c - w / 2).toBeGreaterThanOrEqual(-rw.M);
        expect(c + w / 2).toBeLessThanOrEqual(rw.W + rw.M);
        // la última flecha queda arriba del final de las líneas de vida
        expect(a[1]).toBeLessThan(rw.to);
      }
    }
    // recorrido, angosta: los nombres de las filas terminan antes de las líneas, y el rótulo de abajo entra
    const rn = RECORRIDO_GEO.narrow;
    for (const l of LANES) expect(mono(f.avisaRecorrido.lanes[l])).toBeLessThanOrEqual(rn.from - 6);
    expect(rn.first + 6 * rn.gap).toBeLessThanOrEqual(rn.to - 10);
    for (const o of OUTCOMES) for (const t of f.avisaRecorrido.hops[o]) expect(mono(t)).toBeLessThanOrEqual(rn.W);

    // respuestas: la clave y el estado entran en la fila del tablero
    for (const G of [RESPUESTAS_GEO.wide, RESPUESTAS_GEO.narrow]) {
      for (const state of Object.values(f.avisaRespuestas.row)) {
        expect(30 + mono(JOB_KEY) + 10 + sans(state) + 10).toBeLessThanOrEqual(G.row.w);
      }
      expect(G.row.x).toBeGreaterThanOrEqual(G.mon.x + 8);
      expect(G.row.x + G.row.w).toBeLessThanOrEqual(G.mon.x + G.mon.w - 8);
      expect(G.row.y + G.row.h).toBeLessThanOrEqual(G.mon.y + G.mon.h - 8);
      expect(12 + sans(f.avisaRespuestas.job.sub)).toBeLessThanOrEqual(G.job.w - 8);
    }
    // en la ancha el código de la respuesta entra entre las dos cajas
    const sw = RESPUESTAS_GEO.wide;
    for (const code of Object.values(f.avisaRespuestas.codes)) expect(mono(code)).toBeLessThanOrEqual(sw.mon.x - (sw.job.x + sw.job.w) - 16);

    // mapa: títulos y subtítulos dentro de cada caja, y la etiqueta de internet y luz en la suya
    for (const G of [MAPA_GEO.wide, MAPA_GEO.narrow]) {
      for (const id of ["servidor", "monitor", "relay"] as const) {
        expect(12 + sans(f.avisaMapa.boxes[id].sub)).toBeLessThanOrEqual(G.boxes[id].w - 6);
        expect(12 + title(f.avisaMapa.boxes[id].title)).toBeLessThanOrEqual(G.boxes[id].w - 6);
      }
      expect(sans(f.avisaMapa.power)).toBeLessThanOrEqual(G.tag.w - 12);
      // el servidor y el monitor quedan adentro del recuadro de casa; el relay, afuera
      for (const id of ["servidor", "monitor"] as const) {
        expect(G.boxes[id].x + G.boxes[id].w).toBeLessThanOrEqual(G.house.x + G.house.w);
        expect(G.boxes[id].y + G.boxes[id].h).toBeLessThanOrEqual(G.house.y + G.house.h);
      }
      const r = G.boxes.relay;
      expect(r.x >= G.house.x + G.house.w || r.y >= G.house.y + G.house.h).toBe(true);
      expect(r.x + r.w).toBeLessThanOrEqual(G.W);
    }
    // en la ancha, los rótulos de las flechas entran en el hueco entre las cajas
    const mw = MAPA_GEO.wide;
    const gap = mw.boxes.monitor.x - (mw.boxes.servidor.x + mw.boxes.servidor.w);
    expect(sans(f.avisaMapa.edges.resultados)).toBeLessThanOrEqual(gap);
    expect(sans(f.avisaMapa.edges.chequeos)).toBeLessThanOrEqual(gap);
    expect(sans(f.avisaMapa.edges.alertas)).toBeLessThanOrEqual(mw.boxes.relay.x - (mw.house.x + mw.house.w));

    // tablero: el nombre de cada luz, quién la mira y cada frase entran en su caja
    // las frases van en sans de 12 px, en negrita cuando la luz está prendida (6,6 por carácter); la de Gatus, en mono
    const says = Object.entries(f.avisaTablero.say).map(([id, v]) => {
      const lines = typeof v === "function" ? v(3) : v;
      return { lines, width: (l: string) => (id === "plazo" ? mono(l) : l.length * 6.6) };
    });
    const tw = TABLERO_GEO.wide;
    const tn = TABLERO_GEO.narrow;
    for (const lamp of ["aviso", "plazo", "chequeos", "latido"] as const) {
      const w = tw.lamps[lamp].w - 24;
      expect(title(f.avisaTablero.lamps[lamp])).toBeLessThanOrEqual(w);
      expect(sans(f.avisaTablero.homes[lamp])).toBeLessThanOrEqual(w);
      for (const { lines, width } of says) for (const l of lines) expect(width(l)).toBeLessThanOrEqual(w);
      // en la angosta, el nombre y quién la mira comparten renglón; la frase va entera en uno
      const n = tn.lamps[lamp].w;
      expect(54 + title(f.avisaTablero.lamps[lamp]) + 10 + sans(f.avisaTablero.homes[lamp]) + 12).toBeLessThanOrEqual(n);
      for (const { lines, width } of says) expect(54 + width(lines.join(" ")) + 70).toBeLessThanOrEqual(n);
    }
  });
});
