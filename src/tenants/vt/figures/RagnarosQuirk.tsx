"use client";

import { useState, type CSSProperties } from "react";
import { copy } from "../messages";
import { frame, rectPts, sheetPts, xmark, type Pt } from "./ink";
import { Drawn, FigureFrame, Marks, Paper, type FigureProps } from "./parts";
import type { Box } from "./RagnarosDeck";
import { rich } from "./rich";
import { Stepper } from "./Stepper";

const m = copy.figures.ragnarosQuirk;

/* ---------- el modelo ---------- */

/** Recién enchufado, con el quirk, con la regla de udev y con el daemon corriendo */
export const STEPS = m.steps.length;

export type Driver = keyof typeof m.drivers;

export type QuirkState = {
  /** Lo que muestra la columna del driver de las dos interfaces */
  driver: Driver;
  /** usbhid tiene las interfaces */
  kernelHolds: boolean;
  /** Tu usuario puede abrir el aparato sin root */
  userCanOpen: boolean;
  /** El daemon reclamó las dos interfaces con libusb */
  claimed: boolean;
  /** Las líneas de configuración ya aplicadas */
  quirk: boolean;
  udev: boolean;
};

export function stateAt(step: number): QuirkState {
  const s = Math.max(0, Math.min(STEPS - 1, step));
  return {
    driver: s === 0 ? "usbhid" : s === 3 ? "usbfs" : "none",
    kernelHolds: s === 0,
    userCanOpen: s >= 2,
    claimed: s === 3,
    quirk: s >= 1,
    udev: s >= 2,
  };
}

/* ---------- dibujo ---------- */

type Geo = {
  narrow: boolean;
  M: number;
  W: number;
  H: number;
  kernel: Box;
  tag: Box;
  kernelSub: Pt;
  klink: readonly [Pt, Pt];
  sheet: Box;
  if0: Box;
  if1: Box;
  /** Del programa al deck (0x03) y del deck al programa (0x82) */
  out: readonly [Pt, Pt];
  inn: readonly [Pt, Pt];
  outLabel: Pt;
  innLabel: Pt;
  laneAnchor: "middle" | "start";
  program: Box;
  access: Pt;
  accessAnchor: "start" | "end";
};

const WIDE: Geo = {
  narrow: false,
  M: 20,
  W: 720,
  H: 206,
  kernel: { x: 0, y: 44, w: 138, h: 104 },
  tag: { x: 12, y: 80, w: 78, h: 24 },
  kernelSub: [12, 130],
  klink: [
    [138, 96],
    [214, 96],
  ],
  sheet: { x: 214, y: 0, w: 292, h: 206 },
  if0: { x: 226, y: 38, w: 268, h: 110 },
  if1: { x: 226, y: 156, w: 268, h: 38 },
  out: [
    [582, 80],
    [506, 80],
  ],
  inn: [
    [506, 118],
    [582, 118],
  ],
  outLabel: [544, 70],
  innLabel: [544, 138],
  laneAnchor: "middle",
  program: { x: 582, y: 44, w: 138, h: 104 },
  access: [594, 134],
  accessAnchor: "start",
};

const NARROW: Geo = {
  narrow: true,
  M: 12,
  W: 380,
  H: 404,
  kernel: { x: 0, y: 0, w: 380, h: 52 },
  tag: { x: 284, y: 14, w: 84, h: 24 },
  kernelSub: [12, 40],
  klink: [
    [190, 52],
    [190, 94],
  ],
  sheet: { x: 0, y: 94, w: 380, h: 194 },
  if0: { x: 12, y: 130, w: 356, h: 110 },
  if1: { x: 12, y: 246, w: 356, h: 34 },
  out: [
    [120, 338],
    [120, 288],
  ],
  inn: [
    [260, 288],
    [260, 338],
  ],
  outLabel: [130, 317],
  innLabel: [270, 317],
  laneAnchor: "start",
  program: { x: 0, y: 338, w: 380, h: 66 },
  access: [368, 386],
  accessAnchor: "end",
};

/** Las dos geometrías, para comprobar que los rótulos entran en sus cajas */
export const QUIRK_GEO = { wide: WIDE, narrow: NARROW };

const shown = (on: boolean): CSSProperties => ({ opacity: on ? 1 : 0 });
const mid = ([a, b]: readonly [Pt, Pt]): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const line = ([a, b]: readonly [Pt, Pt]) => `M${a[0]} ${a[1]}L${b[0]} ${b[1]}`;

/** Punta de flecha en el extremo `b` de un tramo recto */
function tip([a, b]: readonly [Pt, Pt]): string {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const ux = (b[0] - a[0]) / L;
  const uy = (b[1] - a[1]) / L;
  const back: Pt = [b[0] - ux * 7, b[1] - uy * 7];
  return `M${back[0] - uy * 4.5} ${back[1] + ux * 4.5}L${b[0]} ${b[1]}L${back[0] + uy * 4.5} ${back[1] - ux * 4.5}`;
}

/** Un endpoint: punteado hasta que el daemon reclama la interfaz; después corren los paquetes */
function Lane({ pts, on, delay }: { pts: readonly [Pt, Pt]; on: boolean; delay: number }) {
  const [a, b] = pts;
  return (
    <g>
      <path d={line(pts)} className={on ? "s-link" : "s-guide"} />
      <path d={tip(pts)} className="s-link" style={shown(on)} />
      {on && (
        <circle
          cx={a[0]}
          cy={a[1]}
          r={4.5}
          className="s-req rg-flow"
          style={{ "--rg-dx": `${b[0] - a[0]}px`, "--rg-dy": `${b[1] - a[1]}px`, animationDelay: `${delay}s` } as CSSProperties}
        />
      )}
    </g>
  );
}

function Interface({ b, title, driver, endpoints }: { b: Box; title: string; driver: Driver; endpoints: boolean }) {
  return (
    <g>
      <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={5} className="sd-ghost" />
      <text x={b.x + 12} y={b.y + 23} className="s-title">
        {title}
      </text>
      <text x={b.x + b.w - 12} y={b.y + 23} textAnchor="end" className="s-lab">
        {m.driver}
        <tspan className={`rg-val rg-drv ${driver}`} dx={6}>
          {m.drivers[driver]}
        </tspan>
      </text>
      {endpoints &&
        m.endpoints.map((e, i) => {
          const y = b.y + 48 + i * 34;
          return (
            <g key={e.addr}>
              <text x={b.x + 12} y={y} className="rg-val">
                {e.addr}
              </text>
              <text x={b.x + 50} y={y} className="s-lab">
                {e.line}
              </text>
              <text x={b.x + 50} y={y + 15} className="rg-use">
                {e.use}
              </text>
            </g>
          );
        })}
    </g>
  );
}

function Scene({ G, s, label }: { G: Geo; s: QuirkState; label: string }) {
  const { viewBox, vb } = frame(G.W, G.H, G.M);
  const { kernel, tag, sheet, program } = G;
  const k = mid(G.klink);

  return (
    <svg className={`ink ${G.narrow ? "geo-n" : "geo-w"}`} viewBox={viewBox} role="img" aria-label={label}>
      <Paper vb={vb} step={20} />

      {/* el kernel, con su driver HID genérico */}
      <Drawn pts={rectPts(kernel.x, kernel.y, kernel.w, kernel.h)} seed={1681} />
      <text x={kernel.x + 12} y={kernel.y + 24} className="s-title">
        {m.kernel.title}
      </text>
      <rect x={tag.x} y={tag.y} width={tag.w} height={tag.h} rx={4} className={s.kernelHolds ? "rg-tag on" : "rg-tag"} />
      <text x={tag.x + tag.w / 2} y={tag.y + 16} textAnchor="middle" className={s.kernelHolds ? "rg-tagt on" : "rg-tagt"}>
        {m.kernel.tag}
      </text>
      <text x={G.kernelSub[0]} y={G.kernelSub[1]} className="s-lab">
        {m.kernel.sub}
      </text>
      <path d={line(G.klink)} className={s.kernelHolds ? "s-link" : "s-guide"} />
      <circle cx={k[0]} cy={k[1]} r={7} className="s-fill" style={shown(!s.kernelHolds)} />
      <path d={xmark(k[0], k[1], 4.5)} className="s-x" style={shown(!s.kernelHolds)} />

      {/* el aparato y sus dos interfaces */}
      <Drawn pts={sheetPts(sheet.x, sheet.y, sheet.w, sheet.h, 14)} seed={1682} fold={14} />
      <text x={sheet.x + 12} y={sheet.y + 24} className="s-title">
        {m.deck.title}
        <tspan className="rg-val" dx={8}>
          {m.deck.id}
        </tspan>
      </text>
      <Interface b={G.if0} title={m.interfaces[0]} driver={s.driver} endpoints />
      <Interface b={G.if1} title={m.interfaces[1]} driver={s.driver} endpoints={false} />

      {/* los dos endpoints, hacia tu programa */}
      <Lane pts={G.out} on={s.claimed} delay={0} />
      <Lane pts={G.inn} on={s.claimed} delay={0.6} />
      <text x={G.outLabel[0]} y={G.outLabel[1]} textAnchor={G.laneAnchor} className="s-lab s-mono">
        {m.endpoints[0].addr}
      </text>
      <text x={G.innLabel[0]} y={G.innLabel[1]} textAnchor={G.laneAnchor} className="s-lab s-mono">
        {m.endpoints[1].addr}
      </text>

      {/* tu programa */}
      <Drawn pts={rectPts(program.x, program.y, program.w, program.h)} seed={1683} />
      <text x={program.x + 12} y={program.y + 24} className="s-title">
        {m.program.title}
      </text>
      <text x={program.x + 12} y={program.y + 42} className="s-lab">
        {m.program.sub}
      </text>
      <text x={G.access[0]} y={G.access[1] - 18} textAnchor={G.accessAnchor} className="s-lab">
        {m.program.access}
      </text>
      <text x={G.access[0]} y={G.access[1]} textAnchor={G.accessAnchor} className={`rg-val rg-acc ${s.userCanOpen ? "ok" : "no"}`}>
        {s.userCanOpen ? m.program.user : m.program.root}
      </text>
    </svg>
  );
}

/** Las dos líneas de configuración: en gris hasta que el paso las aplica */
function Config({ s }: { s: QuirkState }) {
  return (
    <div className="rg-out">
      {(["quirk", "udev"] as const).map((id) => (
        <div key={id} className="rg-conf" data-on={s[id]}>
          <p className="rg-kicker">
            {m.conf[id].where}
            {!s[id] && <span>{` · ${m.conf.pending}`}</span>}
          </p>
          <code>{m.conf[id].line}</code>
        </div>
      ))}
    </div>
  );
}

/** Figura: quién tiene el aparato, paso a paso, hasta que el daemon lo reclama con libusb */
export function RagnarosQuirk({ name, wide, label, caption }: FigureProps) {
  const [step, setStep] = useState(0);
  const s = stateAt(step);
  return (
    <FigureFrame name={name} wide={wide}>
      <div className="fig-canvas">
        <Scene G={WIDE} s={s} label={label} />
        <Scene G={NARROW} s={s} label={label} />
        <Config s={s} />
        <Marks />
      </div>
      <div className="fig-foot">
        <Stepper count={STEPS} index={step} label={rich(m.steps[step])} onChange={setStep} />
        {caption && <figcaption className="fig-small">{caption}</figcaption>}
      </div>
    </FigureFrame>
  );
}
