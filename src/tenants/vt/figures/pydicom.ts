/**
 * Datos y lógica de las figuras del artículo «Cómo llega un arreglo de seguridad a Debian»
 * (CVE-2026-32711 en pydicom). Funciones puras: lo que dibuja cada figura sale de acá.
 *
 * Todo lo que tiene fecha (versiones, estados de los trackers, la cola de la estable) se leyó
 * el día de `READ` en los registros públicos, y las figuras lo dicen con esa fecha. Antes de
 * publicar hay que leerlos de nuevo y cambiar `READ` y los datos de este archivo, que es el
 * único donde están.
 *
 * Fuentes: los releases de pydicom en GitHub y su aviso GHSA-v856-2rf8-9f28; las noticias de
 * tracker.debian.org/pkg/pydicom; security-tracker.debian.org/tracker/CVE-2026-32711; la cola
 * del equipo de release (release.debian.org/proposed-updates/stable.html) y el debdiff que
 * publica ahí; ubuntu.com/security/CVE-2026-32711 y Launchpad; y el repo público
 * VT-Security-Fixes (pydicom/debian/), que guarda el mismo debdiff.
 */

/** El día en que se leyeron los registros públicos */
export const READ = "2026-12-07";

const DAY = 86_400_000;
const utc = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));

/** "2026-03-19" → "19/03/2026" */
export const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
/** "2026-03-19" → "19/03" */
export const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** La fecha de lectura como la muestran las figuras: «al 07/12/2026» */
export const READ_LABEL = dmy(READ);

/* ---------- pydicom-ruta: el árbol del fixture de los tests del parche ---------- */

/** FILESET_ROOT del fixture `fileset_fs` (test_fileset.py del parche) */
export const FILESET_ROOT = "/path/to/fileset";

type Entry = { kind: "dir" } | { kind: "file" } | { kind: "link"; to: string };

/**
 * Lo que crea el fixture: el archivo del conjunto (Pat1/St1/Im1), /secret.txt, un enlace
 * simbólico a ese archivo (Pat1/St1/Im2) y otro a la raíz (Pat1/St2), el DICOMDIR bueno y el
 * DICOMDIR2 con la ruta cambiada, que la figura no dibuja. `/path/to/goback.txt` no está: el
 * fixture no lo crea.
 */
export const FIXTURE: Readonly<Record<string, Entry>> = {
  "/": { kind: "dir" },
  "/secret.txt": { kind: "file" },
  "/path": { kind: "dir" },
  "/path/to": { kind: "dir" },
  "/path/to/copied": { kind: "dir" },
  [FILESET_ROOT]: { kind: "dir" },
  [`${FILESET_ROOT}/DICOMDIR`]: { kind: "file" },
  [`${FILESET_ROOT}/DICOMDIR2`]: { kind: "file" },
  [`${FILESET_ROOT}/Pat1`]: { kind: "dir" },
  [`${FILESET_ROOT}/Pat1/St1`]: { kind: "dir" },
  [`${FILESET_ROOT}/Pat1/St1/Im1`]: { kind: "file" },
  [`${FILESET_ROOT}/Pat1/St1/Im2`]: { kind: "link", to: "/secret.txt" },
  [`${FILESET_ROOT}/Pat1/St2`]: { kind: "link", to: "/" },
};

/** La ruta buena (el archivo que el fixture agrega) y los cuatro `params` del fixture */
export const ROUTES = ["Pat1/St1/Im1", "/secret.txt", "../goback.txt", "Pat1/St1/Im2", "Pat1/St2/secret.txt"] as const;
export type Route = (typeof ROUTES)[number];
export const DEFAULT_ROUTE: Route = "../goback.txt";

/** Un tramo del recorrido: a dónde llega y cómo (bajando, subiendo con `..`, por un enlace o desde la raíz) */
export type Hop = { at: string; via: "start" | "down" | "up" | "link" | "root" };

export type Resolved = {
  /** `path.anchor`: la ruta empieza en la raíz */
  absolute: boolean;
  /** `(root_path / path).resolve()` */
  resolved: string;
  exists: boolean;
  /** `.is_relative_to(root_path)` */
  inside: boolean;
  hops: Hop[];
};

const join = (dir: string, name: string) => (dir === "/" ? `/${name}` : `${dir}/${name}`);
const parent = (path: string) => path.slice(0, path.lastIndexOf("/")) || "/";

/** Resuelve una ruta del DICOMDIR sobre el árbol del fixture, como `Path.resolve()`: sigue los enlaces y los `..` */
export function resolveRoute(route: string): Resolved {
  const absolute = route.startsWith("/");
  let at = absolute ? "/" : FILESET_ROOT;
  const hops: Hop[] = [{ at, via: absolute ? "root" : "start" }];
  for (const part of route.split("/").filter(Boolean)) {
    if (part === "..") {
      at = parent(at);
      hops.push({ at, via: "up" });
      continue;
    }
    at = join(at, part);
    hops.push({ at, via: "down" });
    const entry = FIXTURE[at];
    if (entry?.kind === "link") {
      at = entry.to;
      hops.push({ at, via: "link" });
    }
  }
  const inside = at === FILESET_ROOT || at.startsWith(`${FILESET_ROOT}/`);
  return { absolute, resolved: at, exists: Object.hasOwn(FIXTURE, at), inside, hops };
}

/** El mensaje del PermissionError del parche, tal cual */
export const errorText = (route: string) => `ReferencedFileID ('${route}') must be inside the DICOMDIR root path`;

export type Verdict = "used" | "skipped" | "rejected";

/** El código viejo: `resolve(strict=True)`; si el archivo no existe, avisa y lo saltea. No mira dónde queda. */
export function before(route: string): Verdict {
  return resolveRoute(route).exists ? "used" : "skipped";
}

/** Con el parche: corta si la ruta es absoluta o si, resuelta, queda fuera de la carpeta. Recién después mira si existe. */
export function after(route: string): { verdict: Verdict; stoppedBy: "anchor" | "outside" | null } {
  const r = resolveRoute(route);
  if (r.absolute) return { verdict: "rejected", stoppedBy: "anchor" };
  if (!r.inside) return { verdict: "rejected", stoppedBy: "outside" };
  return { verdict: r.exists ? "used" : "skipped", stoppedBy: null };
}

/* ---------- pydicom-estaciones: el recorrido del parche, con fechas ---------- */

/** El día 0: pydicom publica el arreglo en la 3.0.2 */
export const FIX_DAY = "2026-03-19";

/** Días desde el arreglo */
export const dayOf = (iso: string) => Math.round((utc(iso) - utc(FIX_DAY)) / DAY);
/** El día N como fecha ISO */
export const dateOfDay = (day: number) => new Date(utc(FIX_DAY) + day * DAY).toISOString().slice(0, 10);

/** Hasta dónde llega el control de fecha: el día de la lectura */
export const SPAN = dayOf(READ);

export type StationId =
  | "pydicom3"
  | "pydicom2"
  | "unstable"
  | "testing"
  | "parche"
  | "pedido"
  | "merge"
  | "cola"
  | "proposed"
  | "point"
  | "apt";

export type Station = {
  id: StationId;
  /** null: todavía no pasó el día de la lectura */
  date: string | null;
  /** La fecha no sale de un registro que la diga: se dedujo */
  inferred?: boolean;
};

/**
 * Las once estaciones. Las ocho primeras tienen fecha en un registro; las tres últimas no
 * habían ocurrido el día de `READ`.
 * - pydicom 3.0.2 y 2.4.5: releases de GitHub.
 * - unstable y testing: «Accepted pydicom 3.0.2-1 (source) into unstable» y «pydicom 3.0.2-3
 *   MIGRATED to testing» (tracker.debian.org).
 * - parche: la cabecera del parche que está en el paquete en cola (From: Karsten Schöke).
 * - pedido y merge: pydicom/debian/trixie-pu-request.md del repo VT-Security-Fixes.
 * - cola: la fecha del debdiff que publica el equipo de release (Last-Modified). Es una
 *   inferencia: el mail de la subida daría la fecha exacta.
 */
export const STATIONS: readonly Station[] = [
  { id: "pydicom3", date: "2026-03-19" },
  { id: "pydicom2", date: "2026-03-20" },
  { id: "unstable", date: "2026-05-08" },
  { id: "testing", date: "2026-06-18" },
  { id: "parche", date: "2026-09-16" },
  { id: "pedido", date: "2026-09-17" },
  { id: "merge", date: "2026-11-16" },
  { id: "cola", date: "2026-11-24", inferred: true },
  { id: "proposed", date: null },
  { id: "point", date: null },
  { id: "apt", date: null },
];

/** El mail al equipo de Debian Med, antes del merge (email-debian-med.md) */
export const MAIL_DAY = "2026-11-10";

/** El próximo point release de Debian 13 según release.debian.org el día de la lectura («subject to change») */
export const NEXT_POINT = { version: "13.9", date: "2027-01-16" } as const;

/** Las estaciones con fecha, en orden */
export const DATED = STATIONS.filter((s): s is Station & { date: string } => s.date !== null);

/** Cuántas estaciones alcanzó el parche el día `day` (0 si ninguna) */
export function reached(day: number): number {
  return DATED.filter((s) => dayOf(s.date) <= day).length;
}

/** El día de la estación siguiente o anterior con fecha, para las flechas del teclado */
export function stepDay(day: number, dir: 1 | -1): number {
  const days = DATED.map((s) => dayOf(s.date));
  if (dir === 1) return days.find((d) => d > day) ?? SPAN;
  return [...days].reverse().find((d) => d < day) ?? 0;
}

export type Branch = "unstable" | "testing" | "stable";

/** Desde qué día tiene cada rama cada versión (tracker.debian.org/pkg/pydicom/news). La estable no cambia. */
export const BRANCHES: Readonly<Record<Branch, readonly (readonly [string, string])[]>> = {
  unstable: [
    ["2025-12-19", "2.4.3-3"],
    ["2026-05-08", "3.0.2-1"],
    ["2026-05-12", "3.0.2-2"],
    ["2026-06-10", "3.0.2-3"],
    ["2026-08-24", "3.0.2-4"],
    ["2026-09-12", "3.0.2-5"],
    ["2026-10-13", "3.0.2-6"],
    ["2026-10-16", "3.0.2-7"],
    ["2026-10-19", "3.0.2-8"],
    ["2026-10-20", "3.0.2-9"],
    ["2026-10-22", "3.0.2-10"],
  ],
  testing: [
    ["2025-12-25", "2.4.3-3"],
    ["2026-06-18", "3.0.2-3"],
    ["2026-08-31", "3.0.2-4"],
    ["2026-09-19", "3.0.2-5"],
    ["2026-10-24", "3.0.2-10"],
  ],
  stable: [["2025-08-09", "2.4.3-2"]],
};

/** La versión de pydicom de una rama en una fecha */
export function versionAt(branch: Branch, iso: string): string {
  let version = BRANCHES[branch][0][1];
  for (const [from, v] of BRANCHES[branch]) if (from <= iso) version = v;
  return version;
}

/** La parte de pydicom de una versión de paquete: "2.4.3-2+deb13u1" → "2.4.3" */
export const upstreamOf = (pkg: string) => pkg.split("-")[0];

/** Las versiones de pydicom que traen el arreglo (aviso de GitHub, «patched versions») */
export const PATCHED = ["2.4.5", "3.0.2"] as const;

/** La actualización de Debian 13 que está en la cola: lleva el parche y deja el número en 2.4.3 */
export const QUEUED = "2.4.3-2+deb13u1";

/** Un paquete de Debian trae el arreglo si su pydicom es una versión arreglada o si es la actualización con el parche */
export const hasFix = (pkg: string) => pkg === QUEUED || (PATCHED as readonly string[]).includes(upstreamOf(pkg));

/* ---------- pydicom-debdiff: las 593 líneas de la actualización ---------- */

export type FileId = "changelog" | "control" | "gbp" | "patch" | "series";

/** Los cinco archivos del debdiff, en su orden, con las líneas que agrega cada uno */
export const DEBDIFF: readonly { id: FileId; path: string; lines: number }[] = [
  { id: "changelog", path: "debian/changelog", lines: 14 },
  { id: "control", path: "debian/control", lines: 1 },
  { id: "gbp", path: "debian/gbp.conf", lines: 3 },
  { id: "patch", path: "debian/patches/0006-Insert-CVE-2026-32711-patch.patch", lines: 574 },
  { id: "series", path: "debian/patches/series", lines: 1 },
];

export const TOTAL_LINES = DEBDIFF.reduce((n, f) => n + f.lines, 0);

/** El archivo del parche por dentro: la cabecera y los cuatro archivos de pydicom que toca */
export const PATCH_PARTS: readonly { id: string; path: string | null; lines: number }[] = [
  { id: "header", path: null, lines: 18 },
  { id: "codify", path: "pydicom/cli/codify.py", lines: 13 },
  { id: "fileset", path: "pydicom/fileset.py", lines: 305 },
  { id: "conftest", path: "pydicom/tests/conftest.py", lines: 19 },
  { id: "tests", path: "pydicom/tests/test_fileset.py", lines: 219 },
];

/** Los tres campos DEP-3 (Origin, Bug y Bug-Debian): renglones 9 a 11 de la cabecera del parche */
export const DEP3 = { first: 9, lines: 3 } as const;

/**
 * A nombre de quién está cada línea, según el changelog del paquete:
 * - `torassa`: lo que el changelog pone bajo «Valentín Torassa» (la línea de control, gbp.conf y los campos DEP-3);
 * - `parche`: el resto del archivo del parche, que el changelog pone bajo «Karsten Schöke» y es el arreglo de pydicom;
 * - `resto`: el changelog y la lista de parches. El changelog no dice de quién son.
 */
export type Owner = "torassa" | "parche" | "resto";

export type Line = { file: FileId; owner: Owner };

/** Las 593 líneas, de a una, en el orden del debdiff */
export function debdiffLines(): Line[] {
  const out: Line[] = [];
  for (const f of DEBDIFF) {
    for (let i = 1; i <= f.lines; i++) {
      let owner: Owner = "resto";
      if (f.id === "control" || f.id === "gbp") owner = "torassa";
      else if (f.id === "patch") owner = i >= DEP3.first && i < DEP3.first + DEP3.lines ? "torassa" : "parche";
      out.push({ file: f.id, owner });
    }
  }
  return out;
}

/** Cuántas líneas quedan a nombre de cada uno */
export function ownerTotals(): Record<Owner, number> {
  const totals: Record<Owner, number> = { torassa: 0, parche: 0, resto: 0 };
  for (const l of debdiffLines()) totals[l.owner]++;
  return totals;
}

/** Tests que pasan en el build: antes y con la actualización (trixie-pu-request.md) */
export const TESTS = { before: 2110, after: 2117 } as const;

/**
 * Una línea citada del debdiff. `mine`: está entre las que el changelog pone a nombre de Valentín
 * Torassa. `gap`: se saltean líneas. `code`: es código, y en pantallas angostas no se corta.
 */
export type Snippet = { text: string; mine?: boolean; gap?: boolean; code?: boolean };

/**
 * Las líneas que muestra la figura, tal cual están en el debdiff (sin el «+» del diff). Las de
 * la comprobación van sin la sangría que tienen en fileset.py. La cabecera del parche no incluye
 * el renglón «From:», que trae una dirección de mail.
 */
export const SNIPPETS: Readonly<Record<FileId, readonly Snippet[]>> = {
  changelog: [
    { text: "  [ Karsten Schöke ]" },
    { text: "  * Fix CVE-2026-32711 vulnerable to Path Traversal (Closes: #1131492)" },
    { text: "" },
    { text: "  [ Valentín Torassa ]" },
    { text: "  * d/control: python3-pyfakefs is only needed by the tests (<!nocheck>)." },
    { text: "  * d/patches: DEP-3 fields for the CVE-2026-32711 patch." },
    { text: "  * d/gbp.conf: build from the debian/trixie branch." },
  ],
  control: [{ text: "python3-pyfakefs <!nocheck>,", mine: true }],
  gbp: [
    { text: "[DEFAULT]", mine: true },
    { text: "debian-branch = debian/trixie", mine: true },
    { text: "pristine-tar = True", mine: true },
  ],
  patch: [
    { text: "Subject: Insert CVE-2026-32711 patch." },
    { text: "…", gap: true },
    { text: "Origin: upstream, https://github.com/pydicom/pydicom/commit/ed4ddeac21de09101ee0732a0a2168dd73491370", mine: true },
    { text: "Bug: https://github.com/pydicom/pydicom/security/advisories/GHSA-v856-2rf8-9f28", mine: true },
    { text: "Bug-Debian: https://bugs.debian.org/1131492", mine: true },
    { text: "…", gap: true },
    { text: "if path.anchor or not (", code: true },
    { text: "    (root_path / path).resolve().is_relative_to(root_path)", code: true },
    { text: "):", code: true },
    { text: "    raise PermissionError(", code: true },
    { text: "        f\"ReferencedFileID ('{path}') must be inside the DICOMDIR root path\"", code: true },
    { text: "    )", code: true },
  ],
  series: [{ text: "0006-Insert-CVE-2026-32711-patch.patch" }],
};

/* ---------- pydicom-versiones: qué tenés según de dónde lo instalaste ---------- */

/** El estado como lo escribe cada tracker */
export type TrackerState = "vulnerable" | "fixed" | "needed";

export type SystemId = "bookworm" | "trixie" | "forky" | "jammy" | "noble";

export type System = {
  id: SystemId;
  distro: "debian" | "ubuntu";
  /** La versión que da el repositorio el día de la lectura */
  pkg: string;
  state: TrackerState;
  /** `no-dsa`: Debian no saca un aviso de seguridad por esta falla */
  noDsa?: boolean;
};

/**
 * Leído el día de `READ`. Debian: la tabla de security-tracker.debian.org/tracker/CVE-2026-32711
 * y sus notas. Ubuntu: los estados de ubuntu.com/security/CVE-2026-32711 y las versiones
 * publicadas en Launchpad (pocket Release, universe).
 */
export const SYSTEMS: readonly System[] = [
  { id: "bookworm", distro: "debian", pkg: "2.3.1-1", state: "vulnerable", noDsa: true },
  { id: "trixie", distro: "debian", pkg: "2.4.3-2", state: "vulnerable", noDsa: true },
  { id: "forky", distro: "debian", pkg: "3.0.2-10", state: "fixed" },
  { id: "jammy", distro: "ubuntu", pkg: "2.2.2-1", state: "needed" },
  { id: "noble", distro: "ubuntu", pkg: "2.4.3-1", state: "needed" },
];

/** Los casos que se pueden elegir: los cinco sistemas, Debian 13 cuando llegue la actualización, y pip */
export const CASES = ["bookworm", "trixie", "trixie-update", "forky", "jammy", "noble", "pip"] as const;
export type Case = (typeof CASES)[number];
export const DEFAULT_CASE: Case = "trixie";

/** Versiones de pydicom de la regla, en orden: las de los cinco sistemas y las dos series con arreglo. No están todas. */
export const RULER = ["2.2.2", "2.3.1", "2.4.3", "2.4.4", "2.4.5", "3.0.0", "3.0.1", "3.0.2"] as const;

export type CaseView = {
  /** La versión del paquete; null con pip */
  pkg: string | null;
  /** Lo que dice `pydicom.__version__`; null con pip (depende de la que instalaste) */
  version: string | null;
  state: TrackerState | null;
  noDsa: boolean;
  /** Tiene el arreglo; null con pip */
  fixed: boolean | null;
  /** No ocurrió el día de la lectura */
  hypothetical: boolean;
};

export function caseView(c: Case): CaseView {
  if (c === "pip") return { pkg: null, version: null, state: null, noDsa: false, fixed: null, hypothetical: false };
  if (c === "trixie-update") {
    return { pkg: QUEUED, version: upstreamOf(QUEUED), state: "fixed", noDsa: false, fixed: true, hypothetical: true };
  }
  const s = SYSTEMS.find((x) => x.id === c)!;
  return {
    pkg: s.pkg,
    version: upstreamOf(s.pkg),
    state: s.state,
    noDsa: Boolean(s.noDsa),
    fixed: hasFix(s.pkg),
    hypothetical: false,
  };
}
