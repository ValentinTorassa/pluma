"use client";

import { useState, type CSSProperties } from "react";
import { copy } from "../messages";
import { frame, fx } from "./ink";
import { FigureFrame, Marks, Paper, type FigureProps } from "./parts";
import { barra, DISCO, DISCO_PASOS, discoEn, P5_ANTES, type DiscoEstado } from "./placa";
import { shown } from "./PlacaParts";
import { rich } from "./rich";
import { Stepper } from "./Stepper";

const m = copy.figures.placaDisco;

/* ---------- dibujo ---------- */

type Geo = {
  narrow: boolean;
  M: number;
  W: number;
  H: number;
  /** y del título, del renglón de arriba de la barra y del de abajo */
  title: number;
  above: number;
  below: number;
  bar: { y: number; h: number };
  /** Ancho mínimo de la partición 1, que no va a escala */
  min1: number;
};

const WIDE: Geo = { narrow: false, M: 20, W: 720, H: 146, title: 14, above: 42, below: 136, bar: { y: 52, h: 62 }, min1: 30 };
const NARROW: Geo = { narrow: true, M: 12, W: 380, H: 146, title: 14, above: 42, below: 136, bar: { y: 52, h: 62 }, min1: 24 };

/** Las dos geometrías, para comprobar que los rótulos entran en el dibujo */
export const DISCO_GEO = { wide: WIDE, narrow: NARROW };

/** Separación entre el contorno (la tabla) y el relleno (el sistema de archivos) */
const INSET = 5;
/** Todos los números que tuvo la tabla: los que quedan y los que ya no existen */
const NUMEROS = [1, 2, 3, 4, 5, 6, 7, 8];
const QUEDAN: readonly number[] = DISCO.final.map((p) => p.n);
/** x del primer número en el renglón de la numeración, después de su rótulo */
export const NUMEROS_X = 140;

/** Rayado a 45° dentro de un rectángulo */
function hatch(x: number, y: number, w: number, h: number, step = 8): string {
  let d = "";
  for (let s = -h + step / 2; s < w; s += step) {
    const t0 = Math.max(0, -s);
    const t1 = Math.min(h, w - s);
    if (t1 > t0) d += `M${fx(x + s + t0)} ${fx(y + h - t0)}L${fx(x + s + t1)} ${fx(y + h - t1)}`;
  }
  return d;
}

const grow = (k: number): CSSProperties => ({ transformBox: "fill-box", transformOrigin: "left center", transform: `scaleX(${k})` });

function Zone({ x, y, w, h, on, text }: { x: number; y: number; w: number; h: number; on: boolean; text: string }) {
  return (
    <g style={shown(on)}>
      <rect x={x} y={y} width={w} height={h} rx={3} className="pl-zone" />
      <path d={hatch(x, y, w, h)} className="pl-hatch" />
      <text x={x + w / 2} y={y + h / 2 + 4} textAnchor="middle" className="pl-over">
        {text}
      </text>
    </g>
  );
}

function Scene({ G, e, label }: { G: Geo; e: DiscoEstado; label: string }) {
  const { viewBox, vb } = frame(G.W, G.H, G.M);
  const { p1, p2, p5 } = barra(G.W, G.min1);
  const { y, h } = G.bar;
  const cy = y + h / 2 + 4;
  /** La 5 de antes: su ancho no sale de ningún dato */
  const old5 = p5[1] * P5_ANTES;
  const gap = p5[0] + old5;
  const table = e.tabla5 && !e.fs5;

  return (
    <svg className={`ink ${G.narrow ? "geo-n" : "geo-w"}`} viewBox={viewBox} role="img" aria-label={label}>
      <Paper vb={vb} step={20} />
      <text x={0} y={G.title} className="s-title">
        {m.disk}
      </text>
      <text x={G.W} y={G.title} textAnchor="end" className="pl-mono dim">
        {m.device}
      </text>

      <rect x={0} y={y} width={G.W} height={h} rx={3} className="pl-disk" />

      {/* las seis particiones de ZimaOS, adelante y atrás de la 5: sin medida ni divisiones */}
      <Zone x={p2[0]} y={y} w={p2[1]} h={h} on={e.zimaos} text={m.zimaos} />
      <Zone x={gap} y={y} w={G.W - gap} h={h} on={e.zimaos} text={m.zimaos} />

      {/* la 1, de arranque */}
      <rect x={p1[0] + INSET} y={y + INSET} width={p1[1] - 2 * INSET} height={h - 2 * INSET} rx={2} className="pl-fs" />
      <rect x={p1[0]} y={y} width={p1[1]} height={h} rx={3} className="pl-part" />

      {/* la 2 nueva: primero la entrada en la tabla, después el sistema de archivos */}
      <rect
        x={p2[0] + INSET}
        y={y + INSET}
        width={p2[1] - 2 * INSET}
        height={h - 2 * INSET}
        rx={2}
        className="pl-fs"
        style={shown(e.fs2)}
      />
      <rect x={p2[0]} y={y} width={p2[1]} height={h} rx={3} className="pl-part" style={shown(e.tabla2)} />

      {/* la 5: la entrada crece hasta el final y el sistema de archivos la alcanza después */}
      <rect
        x={p5[0] + INSET}
        y={y + INSET}
        width={p5[1] - 2 * INSET}
        height={h - 2 * INSET}
        rx={2}
        className="pl-fs"
        style={grow(e.fs5 ? 1 : (old5 - 2 * INSET) / (p5[1] - 2 * INSET))}
      />
      <rect x={p5[0]} y={y} width={p5[1]} height={h} rx={3} className="pl-part" style={grow(e.tabla5 ? 1 : P5_ANTES)} />

      {/* los números, y lo que hay adentro */}
      <text x={p1[0] + p1[1] / 2} y={cy} textAnchor="middle" className="pl-n">
        1
      </text>
      <text x={p2[0] + p2[1] / 2} y={cy} textAnchor="middle" className="pl-n" style={shown(e.tabla2)}>
        2
      </text>
      <text x={p5[0] + 18} y={cy} textAnchor="middle" className="pl-n">
        5
      </text>
      <text x={p5[0] + 36} y={cy} className="s-lab">
        {m.arch}
      </text>
      <text x={(gap + G.W) / 2} y={cy} textAnchor="middle" className="s-lab" style={shown(table)}>
        {m.unused}
      </text>
      {[p1[0] + p1[1] / 2, p2[0] + p2[1] / 2, p5[0] + 18].map((x) => (
        <circle key={x} cx={x} cy={cy - 4} r={9.5} className="pl-ring" style={shown(e.numeros)} />
      ))}

      {/* arriba de la barra: lo que cambia en este paso */}
      <g style={shown(e.zimaos)}>
        <path d={`M${fx(gap)} ${G.above + 4}V${y}`} className="s-stem" />
        <text x={gap} y={G.above} textAnchor="middle" className="s-lab">
          {m.unknown}
        </text>
      </g>
      <g style={shown(table)}>
        <path d={`M${fx(p5[0])} ${G.above + 4}V${y}`} className="s-stem" />
        <text x={p5[0]} y={G.above} className="s-lab">
          {m.same}
        </text>
      </g>
      <text x={p5[0]} y={G.above} className="s-lab" style={shown(e.fs5 && !e.numeros)}>
        {m.grow}
      </text>
      <g style={shown(e.numeros)}>
        <text x={0} y={G.above} className="s-lab">
          {m.numbers}
        </text>
        {NUMEROS.map((n, k) => {
          const x = NUMEROS_X + k * 22;
          const stays = QUEDAN.includes(n);
          return (
            <g key={n}>
              <text x={x} y={G.above} textAnchor="middle" className={stays ? "pl-mono strong" : "pl-mono dim"}>
                {n}
              </text>
              {!stays && <path d={`M${x - 6} ${G.above - 4}h12`} className="s-strike" />}
            </g>
          );
        })}
      </g>

      {/* abajo: lo que no está a escala, y hasta dónde llega la 5 nueva */}
      <text x={0} y={G.below} className="s-lab">
        {m.notToScale}
      </text>
      <text x={G.W} y={G.below} textAnchor="end" className="s-lab" style={shown(table)}>
        {m.toEnd}
      </text>
    </svg>
  );
}

/** Las particiones del paso, en texto, y qué es el contorno y qué el relleno */
function Parts({ step }: { step: number }) {
  const rows = m.rows[Math.min(step, m.rows.length - 1)];
  return (
    <div className="pl-out">
      <p className="pl-kicker">{m.rowsLabel}</p>
      <ul className="pl-parts">
        {rows.map((r) => (
          <li key={r.n} data-span={r.name === ""}>
            <b>{r.n}</b>
            {r.name && <code>{r.name}</code>}
            <span className="size">{r.size}</span>
            <span className="note">{r.note}</span>
          </li>
        ))}
      </ul>
      <ul className="pl-legend">
        <li>
          <svg viewBox="0 0 22 12" aria-hidden="true">
            <rect x={1} y={1} width={20} height={10} rx={2} className="pl-part" />
          </svg>
          {m.legend.table}
        </li>
        <li>
          <svg viewBox="0 0 22 12" aria-hidden="true">
            <rect x={1} y={1} width={20} height={10} rx={2} className="pl-fs" />
          </svg>
          {m.legend.fs}
        </li>
      </ul>
    </div>
  );
}

/** Figura: el disco antes y después, y por qué la raíz quedó en la partición 5 */
export function PlacaDisco({ name, wide, label, caption }: FigureProps) {
  const [step, setStep] = useState(0);
  const e = discoEn(step);
  return (
    <FigureFrame name={name} wide={wide}>
      <div className="fig-canvas">
        <Scene G={WIDE} e={e} label={label} />
        <Scene G={NARROW} e={e} label={label} />
        <Parts step={step} />
        <Marks />
      </div>
      <div className="fig-foot">
        <Stepper count={DISCO_PASOS} index={step} label={rich(m.steps[step])} onChange={setStep} />
        {caption && <figcaption className="fig-small">{caption}</figcaption>}
      </div>
    </FigureFrame>
  );
}
