import type { CSSProperties } from "react";
import { xmark, type Pt } from "./ink";

/** Piezas de dibujo que comparten las figuras de la placa */

export type Box = { x: number; y: number; w: number; h: number };
export type Seg = readonly [Pt, Pt];

export const shown = (on: boolean): CSSProperties => ({ opacity: on ? 1 : 0 });
export const mid = ([a, b]: Seg): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const line = ([a, b]: Seg) => `M${a[0]} ${a[1]}L${b[0]} ${b[1]}`;

/** Punta de flecha en el extremo `b` de un tramo recto */
function tip([a, b]: Seg): string {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const ux = (b[0] - a[0]) / L;
  const uy = (b[1] - a[1]) / L;
  const back: Pt = [b[0] - ux * 7, b[1] - uy * 7];
  return `M${back[0] - uy * 4.5} ${back[1] + ux * 4.5}L${b[0]} ${b[1]}L${back[0] + uy * 4.5} ${back[1] - ux * 4.5}`;
}

/**
 * Un tramo con flecha. `on`: el camino que se usa; `dots`: uno que existe y no
 * se usa; `idle`: una guía gris sin punta; `off`: no se dibuja; `cut`: guía con
 * una × en el medio (no se llega).
 */
export function Arrow({ pts, state }: { pts: Seg; state: "on" | "dots" | "idle" | "off" | "cut" }) {
  const c = mid(pts);
  return (
    <g style={shown(state !== "off")}>
      <path d={line(pts)} className={state === "on" ? "s-link" : "s-guide"} />
      <path d={tip(pts)} className={state === "on" ? "s-link" : "pl-tip"} style={shown(state === "on" || state === "dots")} />
      <circle cx={c[0]} cy={c[1]} r={7} className="pl-gap" style={shown(state === "cut")} />
      <path d={xmark(c[0], c[1], 4.5)} className="s-x" style={shown(state === "cut")} />
    </g>
  );
}
