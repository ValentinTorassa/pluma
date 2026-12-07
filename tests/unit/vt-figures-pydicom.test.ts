import { describe, expect, it } from "vitest";

/**
 * Figuras del artículo «Cómo llega un arreglo de seguridad a Debian» (pydicom, CVE-2026-32711).
 * Los valores de acá son los de los registros públicos leídos el 07/12/2026 y los del debdiff del
 * paquete: si cambia uno, cambia en figures/pydicom.ts, en el registro y acá.
 */
describe("vt: figuras del artículo del arreglo de pydicom en Debian", () => {
  const NAMES = ["pydicom-ruta", "pydicom-estaciones", "pydicom-debdiff", "pydicom-versiones"] as const;

  it("las cuatro figuras están registradas, anchas, con su descripción y un pie que dice de dónde salen", async () => {
    const { FIGURES, isFigureName } = await import("@/tenants/vt/figures/registry");
    for (const name of NAMES) {
      expect(isFigureName(name)).toBe(true);
      expect(FIGURES[name]).toMatchObject({ wide: true });
      expect(FIGURES[name].label.length).toBeGreaterThan(200);
    }
    expect(FIGURES["pydicom-ruta"].caption).toMatch(/tests del parche\. No se ejecutó nada/);
    expect(FIGURES["pydicom-estaciones"].caption).toMatch(/tracker de paquetes de Debian/);
    expect(FIGURES["pydicom-debdiff"].caption).toMatch(/debdiff que publica el equipo de release/);
    expect(FIGURES["pydicom-versiones"].caption).toMatch(/Cambian, así que mirá el tuyo/);
  });

  it("la fecha de lectura es una sola, el 07/12/2026, y la dicen las tres figuras que muestran un estado", async () => {
    const { READ, READ_LABEL, SPAN, dayOf } = await import("@/tenants/vt/figures/pydicom");
    const { FIGURES } = await import("@/tenants/vt/figures/registry");
    const { copy } = await import("@/tenants/vt/messages");
    const f = copy.figures;
    expect(READ).toBe("2026-12-07");
    expect(READ_LABEL).toBe("07/12/2026");
    expect(dayOf(READ)).toBe(263);
    expect(SPAN).toBe(263);
    for (const name of ["pydicom-estaciones", "pydicom-debdiff", "pydicom-versiones"] as const) {
      expect(FIGURES[name].caption).toContain(READ_LABEL);
      expect(FIGURES[name].label).toContain(READ_LABEL);
    }
    // en el dibujo la fecha entra como parámetro: sale del módulo de datos, no del texto
    expect(f.pydicomEstaciones.pending(READ_LABEL)).toBe("sin fecha al 07/12/2026");
    expect(f.pydicomEstaciones.today(READ_LABEL, "2.4.3-2")).toMatch(/^Al 07\/12\/2026 /);
    expect(f.pydicomDebdiff.title("2.4.3-2+deb13u1", READ_LABEL, 593)).toMatch(/en la cola al 07\/12\/2026\. 593 líneas/);
    expect(f.pydicomVersiones.asOf(READ_LABEL)).toBe("al 07/12/2026");
    expect(f.pydicomVersiones.notYet(READ_LABEL)).toBe("todavía no pasó al 07/12/2026");
    // la figura de la ruta no muestra ningún estado con fecha
    expect(FIGURES["pydicom-ruta"].label).not.toMatch(/\d\d\/\d\d\/\d{4}/);
  });

  /* ---------- pydicom-ruta ---------- */

  it("pydicom-ruta: el árbol y las cinco rutas son los del fixture de los tests del parche", async () => {
    const { DEFAULT_ROUTE, FILESET_ROOT, FIXTURE, ROUTES } = await import("@/tenants/vt/figures/pydicom");
    // FILESET_ROOT, ABS_FILE_PATH, SYMLINK_TO_ABS_FILE, SYMLINK_TO_ABS_DIR y DOT_DOT_FILE
    expect(FILESET_ROOT).toBe("/path/to/fileset");
    expect(FIXTURE["/secret.txt"]).toEqual({ kind: "file" });
    expect(FIXTURE["/path/to/fileset/Pat1/St1/Im1"]).toEqual({ kind: "file" });
    expect(FIXTURE["/path/to/fileset/Pat1/St1/Im2"]).toEqual({ kind: "link", to: "/secret.txt" });
    expect(FIXTURE["/path/to/fileset/Pat1/St2"]).toEqual({ kind: "link", to: "/" });
    expect(Object.hasOwn(FIXTURE, "/path/to/goback.txt")).toBe(false);
    // la buena y los cuatro params, en ese orden
    expect([...ROUTES]).toEqual(["Pat1/St1/Im1", "/secret.txt", "../goback.txt", "Pat1/St1/Im2", "Pat1/St2/secret.txt"]);
    expect(DEFAULT_ROUTE).toBe("../goback.txt");
  });

  it("pydicom-ruta: a dónde resuelve cada ruta, y qué hace con ella el código de antes y el del parche", async () => {
    const { after, before, errorText, resolveRoute, ROUTES } = await import("@/tenants/vt/figures/pydicom");
    const table = ROUTES.map((r) => {
      const res = resolveRoute(r);
      return [r, res.resolved, res.absolute, res.inside, res.exists, before(r), after(r).verdict, after(r).stoppedBy];
    });
    expect(table).toEqual([
      ["Pat1/St1/Im1", "/path/to/fileset/Pat1/St1/Im1", false, true, true, "used", "used", null],
      ["/secret.txt", "/secret.txt", true, false, true, "used", "rejected", "anchor"],
      ["../goback.txt", "/path/to/goback.txt", false, false, false, "skipped", "rejected", "outside"],
      ["Pat1/St1/Im2", "/secret.txt", false, false, true, "used", "rejected", "outside"],
      ["Pat1/St2/secret.txt", "/secret.txt", false, false, true, "used", "rejected", "outside"],
    ]);
    // los tramos: sube con «..», cruza los enlaces y la absoluta arranca en la raíz
    const via = (r: string) => resolveRoute(r).hops.map((h) => h.via);
    expect(via("../goback.txt")).toEqual(["start", "up", "down"]);
    expect(via("/secret.txt")).toEqual(["root", "down"]);
    expect(via("Pat1/St1/Im2")).toEqual(["start", "down", "down", "down", "link"]);
    expect(via("Pat1/St2/secret.txt")).toEqual(["start", "down", "down", "link", "down"]);
    expect(resolveRoute("Pat1/St2/secret.txt").hops.map((h) => h.at).slice(-2)).toEqual(["/", "/secret.txt"]);
    // el mensaje del PermissionError, tal cual está en el parche
    expect(errorText("../goback.txt")).toBe("ReferencedFileID ('../goback.txt') must be inside the DICOMDIR root path");
  });

  it("pydicom-ruta: el punto sale del primer nodo, llega al último y el borde separa lo de adentro de lo de afuera", async () => {
    const { ARRIVED, dotAt, legs, parentOf, progress, REST, routeTime, RUTA_GEO, TREE } = await import("@/tenants/vt/figures/PydicomRuta");
    const { FILESET_ROOT, resolveRoute, ROUTES } = await import("@/tenants/vt/figures/pydicom");
    expect(parentOf("/path/to")).toBe("/");
    expect(parentOf("/path/to/goback.txt")).toBe("/path/to");
    expect(parentOf(`${FILESET_ROOT}/Pat1/St1/Im2`)).toBe(`${FILESET_ROOT}/Pat1/St1`);
    for (const G of Object.values(RUTA_GEO)) {
      const inBound = (b: { x: number; y: number; w: number; h: number }) =>
        b.x >= G.bound.x && b.y >= G.bound.y && b.x + b.w <= G.bound.x + G.bound.w && b.y + b.h <= G.bound.y + G.bound.h;
      for (const node of TREE) {
        const box = G.box[node.path];
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.w).toBeLessThanOrEqual(G.W);
        expect(box.y + box.h).toBeLessThanOrEqual(G.H);
        // adentro del borde, solo lo que está en la carpeta del DICOMDIR
        expect(inBound(box)).toBe(node.path === FILESET_ROOT || node.path.startsWith(`${FILESET_ROOT}/`));
      }
      for (const route of ROUTES) {
        const all = legs(G, route).flatMap((l) => l.pts);
        expect(dotAt(G, route, 0)).toEqual(all[0]);
        // frena un poco antes del último nodo, para quedar a la vista
        const end = dotAt(G, route, 1);
        const last = all[all.length - 1];
        expect(Math.hypot(end[0] - last[0], end[1] - last[1])).toBeCloseTo(REST, 0);
        // un tramo por paso de la ruta, y un salto por cada enlace
        const { hops } = resolveRoute(route);
        expect(legs(G, route)).toHaveLength(hops.length - 1);
        expect(legs(G, route).filter((l) => l.jump)).toHaveLength(hops.filter((h) => h.via === "link").length);
        for (const [x, y] of all) {
          expect(x).toBeGreaterThanOrEqual(0);
          expect(x).toBeLessThanOrEqual(G.W);
          expect(y).toBeGreaterThanOrEqual(0);
          expect(y).toBeLessThanOrEqual(G.H);
        }
      }
    }
    // el cuadro inicial es el final del recorrido; al elegir, arranca en cero
    expect(progress("../goback.txt", ARRIVED)).toBe(1);
    expect(progress("../goback.txt", 0)).toBe(0);
    expect(progress("../goback.txt", routeTime("../goback.txt") / 2)).toBeCloseTo(0.5, 5);
    expect(routeTime("Pat1/St1/Im2")).toBeGreaterThan(routeTime("/secret.txt"));
  });

  it("pydicom-ruta: los textos dicen qué pasa con cada ruta sin pasos de ataque", async () => {
    const { copy } = await import("@/tenants/vt/messages");
    const { ROUTES } = await import("@/tenants/vt/figures/pydicom");
    const m = copy.figures.pydicomRuta;
    for (const route of ROUTES) expect(m.results[route]).toContain("<code>");
    expect(m.results["Pat1/St1/Im1"]).not.toMatch(/<bad>/);
    for (const route of ROUTES.filter((r) => r !== "Pat1/St1/Im1")) expect(m.results[route]).toMatch(/<bad>/);
    expect(m.out.ifExisted).toMatch(/no existe\. Si existiera, la usaría/);
    expect(JSON.stringify(m)).not.toMatch(/DICOMDIR2|payload|exploit/i);
  });

  /* ---------- pydicom-estaciones ---------- */

  it("pydicom-estaciones: las once estaciones, con el día contado desde el arreglo", async () => {
    const { DATED, dayOf, FIX_DAY, MAIL_DAY, NEXT_POINT, STATIONS } = await import("@/tenants/vt/figures/pydicom");
    expect(FIX_DAY).toBe("2026-03-19");
    expect(STATIONS.map((s) => [s.id, s.date, s.date ? dayOf(s.date) : null])).toEqual([
      ["pydicom3", "2026-03-19", 0],
      ["pydicom2", "2026-03-20", 1],
      ["unstable", "2026-05-08", 50],
      ["testing", "2026-06-18", 91],
      ["parche", "2026-09-16", 181],
      ["pedido", "2026-09-17", 182],
      ["merge", "2026-11-16", 242],
      ["cola", "2026-11-24", 250],
      ["proposed", null, null],
      ["point", null, null],
      ["apt", null, null],
    ]);
    expect(DATED).toHaveLength(8);
    // la única fecha deducida es la de la cola
    expect(STATIONS.filter((s) => s.inferred).map((s) => s.id)).toEqual(["cola"]);
    expect(dayOf(MAIL_DAY)).toBe(236);
    expect(NEXT_POINT).toEqual({ version: "13.9", date: "2027-01-16" });
  });

  it("pydicom-estaciones: cuántas alcanzó cada día y a dónde saltan las flechas", async () => {
    const { dateOfDay, reached, SPAN, stepDay } = await import("@/tenants/vt/figures/pydicom");
    expect([0, 1, 49, 50, 90, 91, 180, 181, 182, 241, 242, 249, 250, 263].map(reached)).toEqual([1, 2, 2, 3, 3, 4, 4, 5, 6, 6, 7, 7, 8, 8]);
    expect(dateOfDay(0)).toBe("2026-03-19");
    expect(dateOfDay(50)).toBe("2026-05-08");
    expect(dateOfDay(263)).toBe("2026-12-07");
    // de estación en estación, y después de la última, al día de la lectura
    const right = [0];
    while (right[right.length - 1] < SPAN) right.push(stepDay(right[right.length - 1], 1));
    expect(right).toEqual([0, 1, 50, 91, 181, 182, 242, 250, 263]);
    expect(stepDay(263, 1)).toBe(263);
    expect(stepDay(263, -1)).toBe(250);
    expect(stepDay(120, -1)).toBe(91);
    expect(stepDay(120, 1)).toBe(181);
    expect(stepDay(0, -1)).toBe(0);
  });

  it("pydicom-estaciones: qué versión tiene cada rama cada día; la estable no cambia", async () => {
    const { BRANCHES, dateOfDay, hasFix, SPAN, versionAt } = await import("@/tenants/vt/figures/pydicom");
    const at = (iso: string) => [versionAt("unstable", iso), versionAt("testing", iso), versionAt("stable", iso)];
    expect(at("2026-03-19")).toEqual(["2.4.3-3", "2.4.3-3", "2.4.3-2"]);
    expect(at("2026-05-07")).toEqual(["2.4.3-3", "2.4.3-3", "2.4.3-2"]);
    expect(at("2026-05-08")).toEqual(["3.0.2-1", "2.4.3-3", "2.4.3-2"]);
    expect(at("2026-06-17")).toEqual(["3.0.2-3", "2.4.3-3", "2.4.3-2"]);
    expect(at("2026-06-18")).toEqual(["3.0.2-3", "3.0.2-3", "2.4.3-2"]);
    expect(at("2026-09-16")).toEqual(["3.0.2-5", "3.0.2-4", "2.4.3-2"]);
    expect(at("2026-10-23")).toEqual(["3.0.2-10", "3.0.2-5", "2.4.3-2"]);
    expect(at("2026-12-07")).toEqual(["3.0.2-10", "3.0.2-10", "2.4.3-2"]);
    expect(BRANCHES.unstable.map(([, v]) => v)).toEqual([
      "2.4.3-3", "3.0.2-1", "3.0.2-2", "3.0.2-3", "3.0.2-4", "3.0.2-5", "3.0.2-6", "3.0.2-7", "3.0.2-8", "3.0.2-9", "3.0.2-10",
    ]);
    expect(BRANCHES.unstable.map(([d]) => d).slice(1)).toEqual([
      "2026-05-08", "2026-05-12", "2026-06-10", "2026-08-24", "2026-09-12", "2026-10-13", "2026-10-16", "2026-10-19", "2026-10-20", "2026-10-22",
    ]);
    expect(BRANCHES.testing.slice(1)).toEqual([
      ["2026-06-18", "3.0.2-3"], ["2026-08-31", "3.0.2-4"], ["2026-09-19", "3.0.2-5"], ["2026-10-24", "3.0.2-10"],
    ]);
    // con arreglo: las 3.0.2 y la actualización en cola; las 2.4.3, no
    expect(["2.4.3-3", "2.4.3-2", "2.3.1-1", "3.0.2-1", "3.0.2-10", "2.4.3-2+deb13u1"].map(hasFix)).toEqual([false, false, false, true, true, true]);
    for (let day = 0; day <= SPAN; day++) {
      const iso = dateOfDay(day);
      expect(versionAt("stable", iso)).toBe("2.4.3-2");
      expect(hasFix(versionAt("unstable", iso))).toBe(day >= 50);
      expect(hasFix(versionAt("testing", iso))).toBe(day >= 91);
    }
  });

  it("pydicom-estaciones: el recorrido va parejo entre estaciones, termina en el día de la lectura y el punto no pasa de la cola", async () => {
    const { JOURNEY, journeyDay, posOf, resultFor } = await import("@/tenants/vt/figures/PydicomEstaciones");
    const { copy } = await import("@/tenants/vt/messages");
    const m = copy.figures.pydicomEstaciones;
    expect(JOURNEY).toBe(8);
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(journeyDay)).toEqual([0, 1, 50, 91, 181, 182, 242, 250, 263, 263]);
    expect(journeyDay(1.5)).toBe(26);
    expect(journeyDay(7.5)).toBe(257);
    expect([0, 1, 50, 91, 181, 182, 242, 250, 263].map(posOf)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 7]);
    expect(posOf(136)).toBeCloseTo(3.5, 5);
    // la oración de cada tramo
    expect(resultFor(0)).toBe(m.results.pydicom3);
    expect(resultFor(49)).toBe(m.results.pydicom2);
    expect(resultFor(50)).toBe(m.results.unstable);
    expect(resultFor(120)).toBe(m.results.testing);
    expect(resultFor(181)).toBe(m.results.parche);
    expect(resultFor(182)).toBe(m.results.pedido);
    expect(resultFor(242)).toBe(m.results.merge);
    expect(resultFor(262)).toBe(m.results.cola);
    expect(resultFor(263)).toBe(m.today("07/12/2026", "2.4.3-2"));
  });

  it("pydicom-estaciones: cada paso nombra a quien los registros se lo atribuyen", async () => {
    const { copy } = await import("@/tenants/vt/messages");
    const r = copy.figures.pydicomEstaciones.results;
    expect(r.pydicom3).toMatch(/El commit lo firma Darcy Mason/);
    expect(r.unstable).toMatch(/changelog firmado por Karsten Schöke/);
    expect(r.parche).toMatch(/^El parche para Debian 13 es de Karsten Schöke y lleva esta fecha/);
    expect(r.pedido).toMatch(/^Karsten Schöke abre el pedido al equipo de release/);
    expect(r.merge).toMatch(/^Andreas Tille mergea/);
    // la subida a la cola no tiene un nombre en los registros, y la fecha es deducida
    expect(r.cola).not.toMatch(/Schöke|Tille|Torassa|Mason|sub[ií]/);
    expect(r.cola).toMatch(/La fecha está deducida/);
    expect(copy.figures.pydicomEstaciones.inferred).toBe("fecha deducida");
  });

  it("pydicom-estaciones: las estaciones y sus rótulos entran en las dos geometrías", async () => {
    const { ESTACIONES_GEO, stationAt } = await import("@/tenants/vt/figures/PydicomEstaciones");
    const { STATIONS } = await import("@/tenants/vt/figures/pydicom");
    const { copy } = await import("@/tenants/vt/messages");
    const m = copy.figures.pydicomEstaciones;
    // sans de 12 px en negrita (una estación alcanzada): 6,5 por letra, lo medido en el navegador
    const sans = (s: string) => s.length * 6.5;
    const { wide, narrow } = ESTACIONES_GEO;
    for (const [i, s] of STATIONS.entries()) {
      // ancha: los rótulos van alternados arriba y abajo, así que el vecino del mismo lado está a dos pasos
      const half = sans(m.stations[s.id].short) / 2;
      expect(stationAt(wide, i) - half).toBeGreaterThanOrEqual(-wide.M);
      expect(stationAt(wide, i) + half).toBeLessThanOrEqual(wide.W + wide.M);
      if (i + 2 < STATIONS.length) expect(half + sans(m.stations[STATIONS[i + 2].id].short) / 2).toBeLessThan(2 * wide.line.step);
      // angosta: el nombre a la izquierda y «dd/mm/aaaa · día N» (hasta 20 letras de 6,4) a la derecha
      expect(narrow.line.x + 18 + sans(m.stations[s.id].name)).toBeLessThan(narrow.W - 12 - 20 * 6.4);
      if (i) expect(stationAt(narrow, i) - stationAt(narrow, i - 1)).toBeGreaterThanOrEqual(narrow.line.step);
    }
    expect(stationAt(narrow, STATIONS.length - 1)).toBeLessThan(narrow.rows.head - 20);
    expect(narrow.rows.y + 2 * narrow.rows.step).toBeLessThan(narrow.H);
    expect(wide.rows.y + 2 * wide.rows.step).toBeLessThan(wide.H);
  });

  /* ---------- pydicom-debdiff ---------- */

  it("pydicom-debdiff: las líneas que agrega cada archivo son las del debdiff, y suman 593", async () => {
    const { DEBDIFF, PATCH_PARTS, TESTS, TOTAL_LINES } = await import("@/tenants/vt/figures/pydicom");
    expect(DEBDIFF.map((f) => [f.path, f.lines])).toEqual([
      ["debian/changelog", 14],
      ["debian/control", 1],
      ["debian/gbp.conf", 3],
      ["debian/patches/0006-Insert-CVE-2026-32711-patch.patch", 574],
      ["debian/patches/series", 1],
    ]);
    expect(TOTAL_LINES).toBe(593);
    // el archivo del parche: la cabecera y sus cuatro archivos, en el orden del diff
    expect(PATCH_PARTS.map((p) => [p.path, p.lines])).toEqual([
      [null, 18],
      ["pydicom/cli/codify.py", 13],
      ["pydicom/fileset.py", 305],
      ["pydicom/tests/conftest.py", 19],
      ["pydicom/tests/test_fileset.py", 219],
    ]);
    expect(PATCH_PARTS.reduce((n, p) => n + p.lines, 0)).toBe(574);
    expect(TESTS).toEqual({ before: 2110, after: 2117 });
  });

  it("pydicom-debdiff: a nombre de Valentín Torassa van siete líneas, y ninguna es del arreglo", async () => {
    const { debdiffLines, DEP3, ownerTotals, SNIPPETS } = await import("@/tenants/vt/figures/pydicom");
    const lines = debdiffLines();
    expect(lines).toHaveLength(593);
    expect(ownerTotals()).toEqual({ torassa: 7, parche: 571, resto: 15 });
    // la de control, las tres de gbp.conf y los tres campos DEP-3 (renglones 9 a 11 del archivo del parche)
    const mine = lines.flatMap((l, i) => (l.owner === "torassa" ? [i] : []));
    expect(mine).toEqual([14, 15, 16, 17, 26, 27, 28]);
    expect(DEP3).toEqual({ first: 9, lines: 3 });
    expect(lines.filter((l) => l.file === "changelog" || l.file === "series").every((l) => l.owner === "resto")).toBe(true);
    // lo que se cita marcado como propio es exactamente eso
    const marked = Object.values(SNIPPETS).flatMap((list) => list.filter((s) => s.mine).map((s) => s.text));
    expect(marked).toEqual([
      "python3-pyfakefs <!nocheck>,",
      "[DEFAULT]",
      "debian-branch = debian/trixie",
      "pristine-tar = True",
      "Origin: upstream, https://github.com/pydicom/pydicom/commit/ed4ddeac21de09101ee0732a0a2168dd73491370",
      "Bug: https://github.com/pydicom/pydicom/security/advisories/GHSA-v856-2rf8-9f28",
      "Bug-Debian: https://bugs.debian.org/1131492",
    ]);
    // la comprobación del parche no va marcada, y el mensaje es el mismo que usa la figura de la ruta
    const check = SNIPPETS.patch.filter((s) => s.code).map((s) => s.text);
    expect(check).toHaveLength(6);
    expect(Object.values(SNIPPETS).flat().filter((s) => s.code && s.mine)).toEqual([]);
    expect(check).toContain("if path.anchor or not (");
    expect(check).toContain("    (root_path / path).resolve().is_relative_to(root_path)");
    expect(check).toContain("        f\"ReferencedFileID ('{path}') must be inside the DICOMDIR root path\"");
  });

  it("pydicom-debdiff: el changelog se cita como está, con los dos nombres, y sin direcciones de mail", async () => {
    const { SNIPPETS } = await import("@/tenants/vt/figures/pydicom");
    expect(SNIPPETS.changelog.map((s) => s.text)).toEqual([
      "  [ Karsten Schöke ]",
      "  * Fix CVE-2026-32711 vulnerable to Path Traversal (Closes: #1131492)",
      "",
      "  [ Valentín Torassa ]",
      "  * d/control: python3-pyfakefs is only needed by the tests (<!nocheck>).",
      "  * d/patches: DEP-3 fields for the CVE-2026-32711 patch.",
      "  * d/gbp.conf: build from the debian/trixie branch.",
    ]);
    expect(SNIPPETS.series.map((s) => s.text)).toEqual(["0006-Insert-CVE-2026-32711-patch.patch"]);
    expect(JSON.stringify(SNIPPETS)).not.toMatch(/@|From:/);
  });

  it("pydicom-debdiff: un cuadrito por línea, sin pisarse, y cada bloque adentro del dibujo", async () => {
    const { blockBox, DEBDIFF_GEO, DEFAULT_FILE, FILES, markAt, partRange, partSpan, toneOf } = await import("@/tenants/vt/figures/PydicomDebdiff");
    const { DEBDIFF } = await import("@/tenants/vt/figures/pydicom");
    expect(FILES).toEqual(["changelog", "control", "gbp", "patch", "series"]);
    expect(DEFAULT_FILE).toBe("patch");
    for (const G of Object.values(DEBDIFF_GEO)) {
      const seen = new Set<string>();
      for (const f of DEBDIFF) {
        for (let k = 0; k < f.lines; k++) {
          const [x, y] = markAt(G, f.id, k);
          seen.add(`${Math.round(x * 10)},${Math.round(y * 10)}`);
          expect(x).toBeGreaterThanOrEqual(0);
          expect(x + G.size).toBeLessThanOrEqual(G.W);
          expect(y + G.size).toBeLessThanOrEqual(G.H);
        }
        expect(G.size).toBeLessThan(G.pitch);
      }
      expect(seen.size).toBe(593);
      // los bloques no se tocan
      const boxes = DEBDIFF.map((f) => blockBox(G, f.id));
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i];
          const b = boxes[j];
          const apart = a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y;
          expect(apart).toBe(true);
        }
      }
    }
    // los tonos salen de a nombre de quién está la línea
    const tones = (file: Parameters<typeof toneOf>[0], n: number) => Array.from({ length: n }, (_, k) => toneOf(file, k));
    expect(new Set(tones("changelog", 14))).toEqual(new Set(["rest"]));
    expect(tones("control", 1)).toEqual(["mine"]);
    expect(tones("gbp", 3)).toEqual(["mine", "mine", "mine"]);
    expect(tones("series", 1)).toEqual(["rest"]);
    const patch = tones("patch", 574);
    expect(patch.flatMap((t, k) => (t === "mine" ? [k] : []))).toEqual([8, 9, 10]);
    expect(patch.filter((t) => t === "fix")).toHaveLength(571);
    // las partes del parche que se rotulan en la ancha
    expect(partRange("fileset")).toEqual([31, 335]);
    expect(partRange("tests")).toEqual([355, 573]);
    const [fa, fz] = partSpan(DEBDIFF_GEO.wide, "fileset");
    const [ta] = partSpan(DEBDIFF_GEO.wide, "tests");
    expect(fa).toBeLessThan(fz);
    expect(fz).toBeLessThan(ta);
  });

  it("pydicom-debdiff: los textos no le atribuyen el arreglo a quien no lo escribió", async () => {
    const { copy } = await import("@/tenants/vt/messages");
    const m = copy.figures.pydicomDebdiff;
    expect(m.mine(7)).toBe("lo mío: 7 líneas");
    expect(m.fix(571)).toBe("el arreglo de pydicom, que llevó Karsten Schöke: 571 líneas");
    expect(m.results.changelog).toMatch(/El arreglo va a nombre de Karsten Schöke\. A mi nombre van tres cambios de empaquetado/);
    expect(m.results.patch(574, 593)).toMatch(/Es el arreglo de pydicom para la serie 2\.4, con sus tests, y lo llevó a Debian 13 Karsten Schöke\. Lo mío ahí son las tres líneas/);
    expect(m.results.control(2110, 2117)).toMatch(/suben de 2110 a 2117/);
    expect(m.lines(1)).toBe("1 línea");
    expect(m.lines(574)).toBe("574 líneas");
  });

  /* ---------- pydicom-versiones ---------- */

  it("pydicom-versiones: lo que da cada sistema y el estado de su tracker, leídos el 07/12/2026", async () => {
    const { CASES, caseView, DEFAULT_CASE, PATCHED, QUEUED, RULER, SYSTEMS } = await import("@/tenants/vt/figures/pydicom");
    expect(SYSTEMS.map((s) => [s.id, s.distro, s.pkg, s.state, Boolean(s.noDsa)])).toEqual([
      ["bookworm", "debian", "2.3.1-1", "vulnerable", true],
      ["trixie", "debian", "2.4.3-2", "vulnerable", true],
      ["forky", "debian", "3.0.2-10", "fixed", false],
      ["jammy", "ubuntu", "2.2.2-1", "needed", false],
      ["noble", "ubuntu", "2.4.3-1", "needed", false],
    ]);
    expect([...PATCHED]).toEqual(["2.4.5", "3.0.2"]);
    expect(QUEUED).toBe("2.4.3-2+deb13u1");
    expect([...RULER]).toEqual(["2.2.2", "2.3.1", "2.4.3", "2.4.4", "2.4.5", "3.0.0", "3.0.1", "3.0.2"]);
    expect([...CASES]).toEqual(["bookworm", "trixie", "trixie-update", "forky", "jammy", "noble", "pip"]);
    expect(DEFAULT_CASE).toBe("trixie");
    const view = (c: (typeof CASES)[number]) => {
      const v = caseView(c);
      return [v.pkg, v.version, v.state, v.fixed, v.hypothetical];
    };
    expect(view("bookworm")).toEqual(["2.3.1-1", "2.3.1", "vulnerable", false, false]);
    expect(view("trixie")).toEqual(["2.4.3-2", "2.4.3", "vulnerable", false, false]);
    expect(view("forky")).toEqual(["3.0.2-10", "3.0.2", "fixed", true, false]);
    expect(view("jammy")).toEqual(["2.2.2-1", "2.2.2", "needed", false, false]);
    expect(view("noble")).toEqual(["2.4.3-1", "2.4.3", "needed", false, false]);
    // el único caso que no pasó: el número de pydicom queda igual que el de la vulnerable
    expect(view("trixie-update")).toEqual(["2.4.3-2+deb13u1", "2.4.3", "fixed", true, true]);
    expect(caseView("trixie-update").version).toBe(caseView("trixie").version);
    expect(view("pip")).toEqual([null, null, null, null, false]);
    expect(CASES.filter((c) => caseView(c).hypothetical)).toEqual(["trixie-update"]);
  });

  it("pydicom-versiones: la etiqueta cae sobre su versión y no se sale del dibujo", async () => {
    const { DEBIAN_FIXED_SINCE, rulerIndex, tagCenter, VERSIONES_GEO } = await import("@/tenants/vt/figures/PydicomVersiones");
    const { CASES, caseView, RULER } = await import("@/tenants/vt/figures/pydicom");
    expect(DEBIAN_FIXED_SINCE).toBe("3.0.2-1");
    expect(CASES.map((c) => rulerIndex(caseView(c).version))).toEqual([1, 2, 2, 7, 0, 2, -1]);
    for (const G of Object.values(VERSIONES_GEO)) {
      expect(G.x + (RULER.length - 1) * G.step).toBeLessThan(G.W);
      for (let i = 0; i < RULER.length; i++) {
        const cx = tagCenter(G, i);
        expect(cx - G.tag.w / 2).toBeGreaterThanOrEqual(0);
        expect(cx + G.tag.w / 2).toBeLessThanOrEqual(G.W);
        // en la ancha no hace falta correrla
        if (!G.narrow) expect(cx).toBe(G.x + i * G.step);
      }
      expect(G.tag.y + G.tag.h).toBeLessThan(G.y - 9);
    }
  });

  it("pydicom-versiones: habla de apt y de pip, y el caso que no pasó va en condicional", async () => {
    const { copy } = await import("@/tenants/vt/messages");
    const m = copy.figures.pydicomVersiones;
    expect(m.results["trixie-update"]("2.4.3-2+deb13u1", "2.4.3")).toMatch(
      /^Todavía no pasó\. Si la actualización llega, apt te da la <code>2\.4\.3-2\+deb13u1<\/code>, con el parche adentro, y <code>pydicom\.__version__<\/code> sigue diciendo 2\.4\.3\./,
    );
    expect(m.results.trixie("2.4.3-2", "07/12/2026")).toMatch(/Al 07\/12\/2026 el tracker la marca <bad>vulnerable<\/bad>/);
    expect(m.results.pip("2.4.5 y la 3.0.2")).toMatch(/Con pip, apt no interviene/);
    expect(m.upgrade.queued("2.4.3-2+deb13u1")).toBe("no trae el arreglo. La 2.4.3-2+deb13u1 sigue en la cola");
    expect(JSON.stringify(m)).not.toMatch(/Ubuntu Pro|ESM/);
  });

  /* ---------- las cuatro ---------- */

  it("ningún texto dice que la actualización fue aceptada, ni le da a Valentín Torassa el arreglo, el parche o el pedido", async () => {
    const { copy } = await import("@/tenants/vt/messages");
    const { FIGURES } = await import("@/tenants/vt/figures/registry");
    const f = copy.figures;
    const flat = (v: unknown): string[] => {
      if (typeof v === "string") return [v];
      if (typeof v === "function") return flat((v as (...a: unknown[]) => unknown)("2.4.3-2", "07/12/2026", 7));
      if (Array.isArray(v)) return v.flatMap(flat);
      if (v && typeof v === "object") return Object.values(v).flatMap(flat);
      return [];
    };
    const texts = [
      ...flat(f.pydicomRuta),
      ...flat(f.pydicomEstaciones),
      ...flat(f.pydicomDebdiff),
      ...flat(f.pydicomVersiones),
      ...NAMES.flatMap((n) => [FIGURES[n].label, FIGURES[n].caption ?? ""]),
    ];
    expect(texts.length).toBeGreaterThan(120);
    for (const t of texts) {
      expect(t).not.toMatch(/acept|aprob|accepted|approved/i);
      expect(t).not.toMatch(/mi (arreglo|parche|pedido)|arregl[eé]\b|mi fix/i);
      expect(t).not.toMatch(/undefined|NaN|\[object/);
    }
    // el nombre propio aparece solo donde lo pone el changelog
    const named = texts.filter((t) => /Torassa/.test(t));
    expect(named).toEqual([FIGURES["pydicom-debdiff"].label]);
    expect(FIGURES["pydicom-debdiff"].label).toMatch(/A nombre de Valentín Torassa hay siete líneas/);
    // a quién se nombra en total
    const people = new Set(texts.flatMap((t) => t.match(/Karsten Schöke|Andreas Tille|Darcy Mason|JeongAhn Jang|Valentín Torassa/g) ?? []));
    expect([...people].sort()).toEqual(["Andreas Tille", "Darcy Mason", "Karsten Schöke", "Valentín Torassa"]);
  });

  it("los textos con marcas no anidan una marca adentro de otra, y no hay marcas sin cerrar", async () => {
    const { copy } = await import("@/tenants/vt/messages");
    const f = copy.figures;
    const v = f.pydicomVersiones.results;
    const texts = [
      ...Object.values(f.pydicomRuta.results),
      ...Object.values(f.pydicomEstaciones.results),
      f.pydicomEstaciones.today("07/12/2026", "2.4.3-2"),
      f.pydicomDebdiff.results.changelog,
      f.pydicomDebdiff.results.control(2110, 2117),
      f.pydicomDebdiff.results.gbp,
      f.pydicomDebdiff.results.patch(574, 593),
      f.pydicomDebdiff.results.series,
      v.bookworm("2.3.1-1", "07/12/2026"),
      v.trixie("2.4.3-2", "07/12/2026"),
      v["trixie-update"]("2.4.3-2+deb13u1", "2.4.3"),
      v.forky("3.0.2-10", "3.0.2-1"),
      v.jammy("2.2.2-1", "07/12/2026"),
      v.noble("2.4.3-1", "07/12/2026"),
      v.pip("2.4.5 y la 3.0.2"),
    ];
    expect(texts).toHaveLength(26);
    for (const t of texts) {
      expect(t).not.toMatch(/<(bad|code|key|you)>[^<]*<(?!\/\1>)/);
      expect((t.match(/<code>/g) ?? []).length).toBe((t.match(/<\/code>/g) ?? []).length);
      expect((t.match(/<bad>/g) ?? []).length).toBe((t.match(/<\/bad>/g) ?? []).length);
      expect(t).not.toMatch(/undefined|NaN/);
    }
  });
});
