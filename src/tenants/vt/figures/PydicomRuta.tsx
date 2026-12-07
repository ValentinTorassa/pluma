"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { copy } from "../messages";
import { cubic, drawn, frame, fx, rectPts, sheetPts, type Pt } from "./ink";
import { prefersReducedMotion } from "./motion";
import { FigureFrame, Marks, Paper, type FigureProps } from "./parts";
import { after, before, DEFAULT_ROUTE, errorText, FILESET_ROOT, FIXTURE, resolveRoute, ROUTES, type Route } from "./pydicom";
import { rich } from "./rich";
import { STILL, usePlayClock } from "./sim";

const m = copy.figures.pydicomRuta;
const R = FILESET_ROOT;

/** Lo que se dibuja del árbol del fixture, de arriba hacia abajo */
export const TREE = [
  { path: "/", label: "/" },
  { path: "/secret.txt", label: "secret.txt" },
  { path: "/path/to", label: "path/to/" },
  { path: "/path/to/goback.txt", label: "goback.txt" },
  { path: R, label: "fileset/" },
  { path: `${R}/Pat1`, label: "Pat1/" },
  { path: `${R}/Pat1/St2`, label: "St2" },
  { path: `${R}/Pat1/St1`, label: "St1/" },
  { path: `${R}/Pat1/St1/Im2`, label: "Im2" },
  { path: `${R}/Pat1/St1/Im1`, label: "Im1" },
  { path: `${R}/DICOMDIR`, label: "DICOMDIR" },
] as const;

const DRAWN: ReadonlySet<string> = new Set(TREE.map((n) => n.path));

/** El padre dibujado de un nodo (`/path` no se dibuja: `path/to/` cuelga de la raíz) */
export function parentOf(path: string): string {
  let at = path;
  do at = at.slice(0, at.lastIndexOf("/")) || "/";
  while (!DRAWN.has(at));
  return at;
}

/* ---------- el recorrido del punto: función pura del tiempo ---------- */

/** Cuadro inicial y final: el punto ya llegó */
export const ARRIVED = 99;

/** Lo que tarda el punto en recorrer una ruta: medio segundo y un tercio más por tramo */
export const routeTime = (route: Route) => 0.5 + 0.32 * (resolveRoute(route).hops.length - 1);

/** Cuánto del recorrido lleva hecho en `t`, de 0 a 1, con arranque y llegada suaves */
export function progress(route: Route, t: number): number {
  const p = Math.max(0, Math.min(1, t / routeTime(route)));
  return p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
}

/* ---------- dibujo ---------- */

type Box = { x: number; y: number; w: number; h: number };

type Geo = {
  narrow: boolean;
  M: number;
  W: number;
  H: number;
  box: Record<string, Box>;
  /** El borde de la carpeta del DICOMDIR */
  bound: Box;
  boundLabel: { at: Pt; end: boolean };
  /** Por dónde cruza cada enlace: de dónde sale, dos puntos de control y a dónde llega */
  jumps: Record<string, readonly [Pt, Pt, Pt, Pt]>;
};

const b = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h });

/** Ancha: la profundidad va hacia la derecha y los hermanos, hacia abajo */
const WIDE: Geo = {
  narrow: false,
  M: 20,
  W: 720,
  H: 300,
  box: {
    "/": b(16, 77, 36, 26),
    "/secret.txt": b(88, 20, 92, 26),
    "/path/to": b(88, 134, 92, 26),
    "/path/to/goback.txt": b(232, 62, 92, 26),
    [R]: b(232, 206, 92, 26),
    [`${R}/Pat1`]: b(366, 164, 84, 26),
    [`${R}/Pat1/St2`]: b(490, 128, 58, 26),
    [`${R}/Pat1/St1`]: b(490, 200, 58, 26),
    [`${R}/Pat1/St1/Im2`]: b(590, 176, 56, 26),
    [`${R}/Pat1/St1/Im1`]: b(590, 232, 56, 26),
    [`${R}/DICOMDIR`]: b(366, 250, 84, 26),
  },
  bound: b(222, 112, 482, 176),
  boundLabel: { at: [236, 134], end: false },
  jumps: {
    [`${R}/Pat1/St1/Im2`]: [[618, 176], [618, 60], [380, 33], [180, 33]],
    [`${R}/Pat1/St2`]: [[519, 128], [519, 10], [200, 40], [52, 82]],
  },
};

/** Angosta: como la salida de `tree`, con una sangría por nivel */
const NARROW: Geo = {
  narrow: true,
  M: 12,
  W: 380,
  H: 356,
  box: {
    "/": b(10, 8, 30, 24),
    "/secret.txt": b(30, 38, 88, 24),
    "/path/to": b(30, 68, 76, 24),
    "/path/to/goback.txt": b(50, 98, 88, 24),
    [R]: b(56, 136, 76, 24),
    [`${R}/Pat1`]: b(76, 166, 56, 24),
    [`${R}/Pat1/St2`]: b(96, 196, 44, 24),
    [`${R}/Pat1/St1`]: b(96, 226, 48, 24),
    [`${R}/Pat1/St1/Im2`]: b(116, 256, 44, 24),
    [`${R}/Pat1/St1/Im1`]: b(116, 286, 44, 24),
    [`${R}/DICOMDIR`]: b(76, 316, 76, 24),
  },
  bound: b(46, 128, 326, 220),
  boundLabel: { at: [362, 338], end: true },
  jumps: {
    [`${R}/Pat1/St1/Im2`]: [[152, 256], [300, 250], [300, 50], [118, 50]],
    [`${R}/Pat1/St2`]: [[132, 196], [290, 180], [250, 20], [40, 20]],
  },
};

/** Las dos geometrías, para comprobar que los nodos entran y que el borde separa lo de adentro de lo de afuera */
export const RUTA_GEO = { wide: WIDE, narrow: NARROW };

const inPort = (box: Box): Pt => [box.x, box.y + box.h / 2];
const outPort = (G: Geo, box: Box): Pt => (G.narrow ? [box.x + 10, box.y + box.h] : [box.x + box.w, box.y + box.h / 2]);

/** La rama del árbol entre un nodo y su hijo: en codo */
export function edge(G: Geo, parent: Box, child: Box): Pt[] {
  const a = outPort(G, parent);
  const z = inPort(child);
  if (G.narrow) return [a, [a[0], z[1]], z];
  const mid = z[0] - 22;
  return [a, [mid, a[1]], [mid, z[1]], z];
}

type Leg = { pts: Pt[]; jump: boolean };

/** Los tramos de una ruta sobre el dibujo: ramas del árbol (para abajo o para arriba) y saltos por un enlace */
export function legs(G: Geo, route: Route): Leg[] {
  const { hops } = resolveRoute(route);
  const out: Leg[] = [];
  for (let i = 1; i < hops.length; i++) {
    const from = hops[i - 1].at;
    const to = hops[i].at;
    if (hops[i].via === "link") {
      const [p0, p1, p2, p3] = G.jumps[from];
      const c = cubic(p0, p1, p2, p3, 32);
      out.push({ pts: Array.from({ length: 33 }, (_, k) => c.at((c.length * k) / 32)), jump: true });
    } else if (hops[i].via === "up") out.push({ pts: edge(G, G.box[to], G.box[from]).reverse(), jump: false });
    else out.push({ pts: edge(G, G.box[from], G.box[to]), jump: false });
  }
  return out;
}

/** El punto frena un poco antes del último nodo: queda a la vista, pegado a su borde */
export const REST = 6;

/** Dónde está el punto cuando lleva hecha la parte `p` del recorrido (los tramos van unidos por adentro de cada nodo) */
export function dotAt(G: Geo, route: Route, p: number): Pt {
  const pts = legs(G, route).flatMap((leg) => leg.pts);
  const lens = [0];
  for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const target = Math.max(0, Math.min(1, p)) * (lens[lens.length - 1] - REST);
  let i = 1;
  while (i < pts.length - 1 && lens[i] < target) i++;
  const seg = lens[i] - lens[i - 1] || 1;
  const k = (target - lens[i - 1]) / seg;
  return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k];
}

const line = (pts: readonly Pt[]) => `M${pts.map((p) => `${fx(p[0])} ${fx(p[1])}`).join("L")}`;

function TreeNode({ G, path, label, seed }: { G: Geo; path: string; label: string; seed: number }) {
  const box = G.box[path];
  // lo que el fixture no crea se dibuja como un hueco
  const entry = Object.hasOwn(FIXTURE, path) ? FIXTURE[path] : null;
  const kind = entry ? entry.kind : "ghost";
  const tag = entry?.kind === "link" ? m.linkTo(entry.to) : entry ? null : m.ghost;
  const shape =
    kind === "ghost"
      ? null
      : kind === "dir"
        ? drawn(rectPts(box.x, box.y, box.w, box.h), seed, { o: 1, b: 0.5 })
        : drawn(sheetPts(box.x, box.y, box.w, box.h, 7), seed, { fold: 7, o: 1, b: 0.5 });
  return (
    <g className={`pd-node ${kind}`}>
      {shape ? (
        <>
          <path d={shape.fill} className="s-fill" />
          <path d={shape.ink} className="pd-ink" />
        </>
      ) : (
        <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={3} className="sd-ghost" />
      )}
      <text x={box.x + box.w / 2} y={box.y + box.h / 2 + 4} textAnchor="middle" className="pd-name">
        {label}
      </text>
      {tag &&
        (G.narrow ? (
          <text x={box.x + box.w + 7} y={box.y + box.h / 2 + 4} className="s-tick">
            {tag}
          </text>
        ) : (
          <text x={box.x + 2} y={box.y + box.h + 15} className="s-tick">
            {tag}
          </text>
        ))}
    </g>
  );
}

function Scene({ G, route, p, label }: { G: Geo; route: Route; p: number; label: string }) {
  const { viewBox, vb } = frame(G.W, G.H, G.M);
  const r = resolveRoute(route);
  const done = p >= 1;
  const outside = done && !r.inside;
  const dest = G.box[r.resolved];
  const [dx, dy] = dotAt(G, route, p);

  return (
    <svg className={`ink ${G.narrow ? "geo-n" : "geo-w"}`} viewBox={viewBox} role="img" aria-label={label}>
      <Paper vb={vb} step={20} />
      <rect x={G.bound.x} y={G.bound.y} width={G.bound.w} height={G.bound.h} rx={10} className={`pd-bound${outside ? " out" : ""}`} />
      <text x={G.boundLabel.at[0]} y={G.boundLabel.at[1]} textAnchor={G.boundLabel.end ? "end" : "start"} className={`pd-boundt${outside ? " out" : ""}`}>
        {m.boundary}
      </text>

      {/* el árbol */}
      {TREE.slice(1).map((n) => (
        <path key={n.path} d={line(edge(G, G.box[parentOf(n.path)], G.box[n.path]))} className={Object.hasOwn(FIXTURE, n.path) ? "pd-edge" : "s-guide"} />
      ))}

      {/* la ruta elegida: va por las ramas y salta por los enlaces */}
      <g className={`pd-route${outside ? " out" : ""}`}>
        {legs(G, route).map((leg, i) => (
          <path key={`${route}-${i}`} d={line(leg.pts)} className={leg.jump ? "pd-jump snap" : "snap"} />
        ))}
      </g>

      {/* el punto pasa por detrás de los nodos */}
      <g style={STILL}>
        {!done && <circle cx={dx} cy={dy} r={9} className="pd-ring" style={STILL} />}
        <circle cx={dx} cy={dy} r={4.5} className="s-req" style={STILL} />
      </g>

      {TREE.map((n, i) => (
        <TreeNode key={n.path} G={G} path={n.path} label={n.label} seed={3271 + i * 7} />
      ))}

      <rect
        x={dest.x - 4}
        y={dest.y - 4}
        width={dest.w + 8}
        height={dest.h + 8}
        rx={5}
        className={`pd-dest ${r.inside ? "ok" : "bad"}`}
        style={{ opacity: done ? 1 : 0 }}
      />
    </svg>
  );
}

/** El panel: a dónde resuelve la ruta y qué pregunta cada versión del código */
function Checks({ route }: { route: Route }) {
  const o = m.out;
  const r = resolveRoute(route);
  const old = before(route);
  const now = after(route);
  const yn = (v: boolean) => (v ? o.yes : o.no);
  const viaLink = r.hops.some((h) => h.via === "link");
  return (
    <div className="pd-out">
      <dl className="pd-facts">
        <div>
          <dt>{o.route}</dt>
          <dd>
            <code>{route}</code>
          </dd>
        </div>
        <div>
          <dt>{o.resolves}</dt>
          <dd>
            <code>{r.resolved}</code>
            <small data-tone={r.inside ? "plain" : "bad"}>{`${r.inside ? o.inside : o.outside}${viaLink ? `, ${o.viaLink}` : ""}`}</small>
          </dd>
        </div>
      </dl>
      <div className="pd-cols">
        <div>
          <p className="pd-kicker">{o.before}</p>
          <p className="pd-q">
            <span>{o.exists}</span> <b>{yn(r.exists)}</b>
          </p>
          <p className="pd-verdict" data-tone={old === "used" && !r.inside ? "bad" : "plain"}>
            {o[old]}
          </p>
          {old === "skipped" && <p className="pd-note">{o.ifExisted}</p>}
        </div>
        <div>
          <p className="pd-kicker">{o.after}</p>
          <p className="pd-q">
            <span>{o.absolute}</span> <b>{yn(r.absolute)}</b>
          </p>
          <p className="pd-q" data-dim={now.stoppedBy === "anchor"}>
            <span>{o.within}</span> <b>{now.stoppedBy === "anchor" ? o.notAsked : yn(r.inside)}</b>
          </p>
          {now.verdict === "rejected" ? (
            <>
              <p className="pd-verdict" data-tone="safe">
                {`${o.rejected}: `}
                <code>PermissionError</code>
              </p>
              <p className="pd-note">
                <code>{errorText(route)}</code>
              </p>
            </>
          ) : (
            <p className="pd-verdict" data-tone="plain">
              {o[now.verdict]}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/** Figura: una ruta del DICOMDIR, a dónde llega en el árbol de los tests y qué comprobación la frena */
export function PydicomRuta({ name, wide, label, caption }: FigureProps) {
  const [route, setRoute] = useState<Route>(DEFAULT_ROUTE);
  const { t, playing, canvas, play, toggle, reset } = usePlayClock(ARRIVED);
  const group = useRef<HTMLDivElement>(null);
  const p = progress(route, t);

  // cuando el punto llega, el reloj se detiene
  useEffect(() => {
    if (playing && t >= routeTime(route)) toggle();
  }, [playing, t, route, toggle]);

  function pick(next: Route) {
    setRoute(next);
    // con reduced motion el punto aparece directo en el final
    if (prefersReducedMotion()) {
      if (playing) toggle();
      reset(ARRIVED);
      return;
    }
    reset(0);
    if (!playing) play();
  }

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    const i = (ROUTES.indexOf(route) + step + ROUTES.length) % ROUTES.length;
    pick(ROUTES[i]);
    group.current?.querySelector<HTMLButtonElement>(`[data-i="${i}"]`)?.focus();
    e.preventDefault();
  }

  return (
    <FigureFrame name={name} wide={wide}>
      <div className="seg" role="radiogroup" aria-label={m.routes} ref={group} onKeyDown={onKey}>
        <span aria-hidden="true">{m.routesLabel}</span>
        {ROUTES.map((o, i) => (
          <button key={o} type="button" role="radio" aria-checked={route === o} tabIndex={route === o ? 0 : -1} data-i={i} onClick={() => pick(o)}>
            {o}
          </button>
        ))}
      </div>
      <div className="fig-canvas" ref={canvas}>
        <Scene G={WIDE} route={route} p={p} label={label} />
        <Scene G={NARROW} route={route} p={p} label={label} />
        <Marks />
      </div>
      <Checks route={route} />
      <div className="fig-foot">
        <p className="fig-result" aria-live="polite">
          {rich(m.results[route])}
        </p>
        {caption && <figcaption className="fig-small">{caption}</figcaption>}
      </div>
    </FigureFrame>
  );
}
