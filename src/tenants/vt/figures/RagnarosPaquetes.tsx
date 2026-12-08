"use client";

import { useEffect, useState } from "react";
import { copy } from "../messages";
import { frame, sheetPts, type Pt } from "./ink";
import { prefersReducedMotion } from "./motion";
import { Drawn, FigureFrame, Marks, Paper, SelBox, type FigureProps } from "./parts";
import { DeckBody, KeyPicker, keyBox, keysH, type Box, type DeckGeo } from "./RagnarosDeck";
import { PACKET, packets, slotOf, type Packet } from "./ragnaros";
import { rich } from "./rich";
import { lerp, STILL, usePlayClock } from "./sim";
import { Stepper } from "./Stepper";

const m = copy.figures.ragnarosPaquetes;

/** La tecla del ejemplo del artículo */
export const FIRST_KEY = 6;
/** BAT, el JPEG en tres pedazos y STP */
export const COUNT = packets(FIRST_KEY).length;

/* ---------- simulación ---------- */

/** Lo que tarda un paquete en cruzar el cable, y la pausa hasta el siguiente */
const TRAVEL = 0.55;
const PAUSE = 0.4;
const STEP = TRAVEL + PAUSE;
const EPS = 1e-9;

export const departs = (i: number) => i * STEP;
export const arrives = (i: number) => i * STEP + TRAVEL;
/** El cuadro inicial: el primer paquete ya llegó y la tecla sigue apagada */
export const PQ_START = arrives(0);
export const PQ_END = arrives(COUNT - 1);

export type PaquetesFrame = {
  /** El paquete que está en el cable, o el último que llegó */
  index: number;
  /** Cuánto del cable recorrió (0 a 1) */
  p: number;
  /** Cuántos llegaron al deck */
  arrived: number;
  /** La tecla muestra la imagen: solo cuando llegó STP */
  lit: boolean;
};

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Los cinco paquetes salen de a uno por el endpoint 0x03. Función pura del tiempo. */
export function simulatePaquetes(t: number): PaquetesFrame {
  const index = clamp(Math.floor(t / STEP + EPS), 0, COUNT - 1);
  const p = clamp((t - departs(index)) / TRAVEL, 0, 1);
  const arrived = index + (p >= 1 - EPS ? 1 : 0);
  return { index, p: p >= 1 - EPS ? 1 : p, arrived, lit: arrived === COUNT };
}

/* ---------- dibujo ---------- */

type Geo = {
  narrow: boolean;
  M: number;
  W: number;
  H: number;
  program: Box;
  cable: readonly [Pt, Pt];
  cableLabel: Pt;
  cableAnchor: "middle" | "start";
  tray: { x: number; y: number; s: number; gap: number };
  deck: DeckGeo;
  hint: Pt;
};

const WIDE: Geo = {
  narrow: false,
  M: 20,
  W: 706,
  H: 170,
  program: { x: 0, y: 22, w: 150, h: 112 },
  cable: [
    [150, 78],
    [420, 78],
  ],
  cableLabel: [285, 62],
  cableAnchor: "middle",
  tray: { x: 192, y: 96, s: 26, gap: 14 },
  deck: { x: 420, y: 14, key: 44, gap: 9, pad: 15 },
  hint: [563, 162],
};

const NARROW: Geo = {
  narrow: true,
  M: 12,
  W: 380,
  H: 352,
  program: { x: 0, y: 0, w: 380, h: 54 },
  cable: [
    [36, 54],
    [36, 176],
  ],
  cableLabel: [58, 80],
  cableAnchor: "start",
  tray: { x: 58, y: 94, s: 30, gap: 14 },
  deck: { x: 16, y: 176, key: 56, gap: 10, pad: 14 },
  hint: [190, 345],
};

/** Las dos geometrías, para comprobar que lo que se escribe entra */
export const PAQUETES_GEO = { wide: WIDE, narrow: NARROW };

function Scene({
  G,
  f,
  list,
  keyNum,
  label,
  onPick,
}: {
  G: Geo;
  f: PaquetesFrame;
  list: Packet[];
  keyNum: number;
  label: string;
  onPick: (k: number) => void;
}) {
  const { viewBox, vb } = frame(G.W, G.H, G.M);
  const { program, tray, deck } = G;
  const flying = f.p < 1;
  const dot = flying ? lerp(G.cable[0], G.cable[1], f.p) : null;
  const sel = keyBox(deck, keyNum);

  return (
    <svg className={`ink ${G.narrow ? "geo-n" : "geo-w"}`} viewBox={viewBox} role="group" aria-label={label}>
      <Paper vb={vb} step={20} />

      {/* tu programa, con la imagen que va a mandar */}
      <Drawn pts={sheetPts(program.x, program.y, program.w, program.h, 14)} seed={1601} fold={14} />
      <text x={program.x + 12} y={program.y + (G.narrow ? 22 : 26)} className="s-title">
        {m.program.title}
      </text>
      {G.narrow ? (
        <text x={program.x + 12} y={program.y + 42} className="s-lab">
          {m.program.sub}
          <tspan className="rg-val" dx={6}>
            {m.program.size}
          </tspan>
          <tspan className="rg-val" dx={8}>
            {m.program.bytes}
          </tspan>
        </text>
      ) : (
        <>
          <text x={program.x + 12} y={program.y + 48} className="s-lab">
            {m.program.sub}
          </text>
          <text x={program.x + 12} y={program.y + 70} className="rg-val">
            {m.program.size}
          </text>
          <text x={program.x + 12} y={program.y + 90} className="rg-val">
            {m.program.bytes}
          </text>
        </>
      )}

      {/* el cable: el endpoint de salida */}
      <path d={`M${G.cable[0][0]} ${G.cable[0][1]}L${G.cable[1][0]} ${G.cable[1][1]}`} className="s-link" />
      <text x={G.cableLabel[0]} y={G.cableLabel[1]} textAnchor={G.cableAnchor} className="s-lab s-mono">
        {m.cable}
      </text>

      {/* los cinco paquetes: cuáles llegaron ya */}
      <g aria-hidden="true">
        {list.map((p, i) => {
          const x = tray.x + i * (tray.s + tray.gap);
          const here = i < f.arrived;
          const cls = `rg-pkt${here ? " on" : ""}${i === f.index ? " cur" : ""}`;
          return (
            <g key={i} className={cls}>
              <rect x={x} y={tray.y} width={tray.s} height={tray.s} rx={4} />
              <text x={x + tray.s / 2} y={tray.y + tray.s / 2 + 4} textAnchor="middle" className="rg-pktn">
                {String(i + 1)}
              </text>
              <text x={x + tray.s / 2} y={tray.y + tray.s + 13} textAnchor="middle" className="s-tick">
                {m.tray[p.kind]}
              </text>
            </g>
          );
        })}
      </g>

      {/* el deck: se elige la tecla, que se prende recién con STP */}
      <DeckBody g={deck} h={keysH(deck)} seed={1602} />
      <KeyPicker
        g={deck}
        selected={keyNum}
        label={m.keys}
        keyLabel={m.keyLabel}
        seed={1610}
        keyClass={(k) => (k === keyNum && f.lit ? "lit" : "")}
        onPick={onPick}
      >
        {(k, b) => {
          const lit = k === keyNum && f.lit;
          return (
            <>
              <text x={b.x + b.w / 2} y={b.y + b.h / 2 + 4.5} textAnchor="middle" className="rg-keyn" style={{ opacity: lit ? 0 : 1 }}>
                {String(k)}
              </text>
              <g className="rg-icon" style={{ opacity: lit ? 1 : 0 }}>
                {[0.3, 0.5, 0.7].map((q, j) => (
                  <path key={q} d={`M${b.x + b.w * 0.26} ${b.y + b.h * q}h${b.w * (j === 1 ? 0.48 : j === 0 ? 0.3 : 0.38)}`} />
                ))}
              </g>
            </>
          );
        }}
      </KeyPicker>
      <g style={{ pointerEvents: "none" }}>
        <SelBox x={sel.x - 4} y={sel.y - 4} w={sel.w + 8} h={sel.h + 8} />
      </g>
      <text x={G.hint[0]} y={G.hint[1]} textAnchor="middle" className="s-lab">
        {m.pick}
        <tspan className="rg-val" dx={8}>
          {m.picked(keyNum, slotOf(keyNum))}
        </tspan>
      </text>

      {/* el paquete en el cable */}
      {dot && (
        <g style={STILL}>
          <circle cx={dot[0]} cy={dot[1]} r={9.5} className="uf-ring" style={STILL} />
          <circle cx={dot[0]} cy={dot[1]} r={5} className="s-req" style={STILL} />
        </g>
      )}
    </svg>
  );
}

/** Lo que el paquete lleva de la imagen y la figura no muestra byte por byte */
export function hiddenImage(p: Packet): number {
  return p.image - p.groups.filter((g) => g.id === "soi").reduce((n, g) => n + g.bytes.length, 0);
}

function groupLabel(id: Packet["groups"][number]["id"], keyNum: number, size: number): string {
  if (id === "size") return m.groups.size(size);
  if (id === "slot") return m.groups.slot(slotOf(keyNum));
  return m.groups[id];
}

/** El paquete en HTML, para que los bytes corten en el celular */
function Bytes({ p, index, keyNum, size }: { p: Packet; index: number; keyNum: number; size: number }) {
  const hidden = hiddenImage(p);
  return (
    <div className="rg-out">
      <p className="rg-kicker">{m.packet(index + 1, PACKET)}</p>
      <p className="rg-bytes" key={`${index}-${keyNum}`}>
        {p.groups.map((g) => (
          <span key={g.id} className="rg-grp" data-id={g.id}>
            <code>{g.bytes.join(" ")}</code>
            <small>{groupLabel(g.id, keyNum, size)}</small>
          </span>
        ))}
        {hidden > 0 && (
          <span className="rg-grp" data-id="image">
            <code>…</code>
            <small>{p.groups.length ? m.rest.more(hidden) : m.rest.image(hidden)}</small>
          </span>
        )}
        {p.zeros > 0 && (
          <span className="rg-grp" data-id="zeros">
            <code>00 …</code>
            <small>{m.rest.zeros(p.zeros)}</small>
          </span>
        )}
      </p>
    </div>
  );
}

function stepText(p: Packet): string {
  if (p.kind === "bat") return m.steps.bat;
  if (p.kind === "stp") return m.steps.stp;
  if (p.part === 1) return m.steps.first;
  if (p.part === p.parts) return m.steps.last(p.image);
  return m.steps.middle;
}

/** Figura: una imagen de tecla sale por el endpoint 0x03 en cinco paquetes; la tecla se prende con el último */
export function RagnarosPaquetes({ name, wide, label, caption }: FigureProps) {
  const [keyNum, setKeyNum] = useState(FIRST_KEY);
  const [stopAt, setStopAt] = useState(PQ_START);
  const [played, setPlayed] = useState(false);
  const { t, playing, canvas, play, toggle, reset } = usePlayClock(PQ_START);
  const f = simulatePaquetes(Math.min(t, stopAt));
  const list = packets(keyNum);
  const size = list.reduce((n, p) => n + p.image, 0);

  // el reloj se detiene cuando el paquete llega
  useEffect(() => {
    if (playing && t >= stopAt) toggle();
  }, [playing, t, stopAt, toggle]);

  function jump(at: number) {
    if (playing) toggle();
    reset(at);
    setStopAt(at);
  }

  function run(from: number, to: number) {
    // con reduced motion se salta al final del tramo: se entiende igual
    if (prefersReducedMotion()) return jump(to);
    reset(from);
    setStopAt(to);
    if (!playing) play();
  }

  function goTo(i: number) {
    // hacia adelante el paquete viaja; hacia atrás solo se vuelve a mirar
    if (i > f.index) run(departs(i), arrives(i));
    else jump(arrives(i));
  }

  function pick(k: number) {
    if (k === keyNum) return;
    setKeyNum(k);
    jump(PQ_START);
  }

  return (
    <FigureFrame name={name} wide={wide}>
      <div className="fig-canvas" ref={canvas}>
        <Scene G={WIDE} f={f} list={list} keyNum={keyNum} label={label} onPick={pick} />
        <Scene G={NARROW} f={f} list={list} keyNum={keyNum} label={label} onPick={pick} />
        <Bytes p={list[f.index]} index={f.index} keyNum={keyNum} size={size} />
        <Marks />
      </div>
      <div className="fig-foot">
        <Stepper count={COUNT} index={f.index} label={rich(stepText(list[f.index]))} onChange={goTo} />
        <div className="sim-controls">
          <button
            type="button"
            className="plain"
            onClick={() => {
              setPlayed(true);
              run(0, PQ_END);
            }}
          >
            {played ? `↺ ${m.again}` : `▶ ${m.play}`}
          </button>
        </div>
        {caption && <figcaption className="fig-small">{caption}</figcaption>}
      </div>
    </FigureFrame>
  );
}
