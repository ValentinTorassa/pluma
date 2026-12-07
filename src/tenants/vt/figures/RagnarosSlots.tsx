"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { copy } from "../messages";
import { frame, type Pt } from "./ink";
import { prefersReducedMotion } from "./motion";
import { FigureFrame, Marks, Paper, SelBox, type FigureProps } from "./parts";
import { center, DeckBody, KeyPicker, keyBox, keysH, type DeckGeo } from "./RagnarosDeck";
import { COLS, hex, KEY_SLOTS, keyOfSlot, slotOf, wireOf } from "./ragnaros";
import { rich } from "./rich";
import { lerp, STILL, usePlayClock } from "./sim";

const m = copy.figures.ragnarosSlots;

/** Cómo se manda la imagen: girada 180°, como hace el driver, o tal cual */
export type Turn = keyof typeof m.turns;
export const TURNS: Turn[] = ["girada", "derecha"];

/** La tecla 0 es la de arriba a la izquierda, y no es el primer slot */
export const FIRST_KEY = 0;
export const rowOf = (key: number): "top" | "bottom" => (key < COLS ? "top" : "bottom");

/* ---------- simulación: pintar los diez slots en orden ---------- */

const STEP = 0.42;
const TRAVEL = 0.28;
const EPS = 1e-9;
const N = KEY_SLOTS.length;

/** Cuando ya se pintaron los diez; es también el cuadro inicial */
export const SLOTS_END = (N - 1) * STEP + TRAVEL;

export type SlotsFrame = {
  /** Cuántos slots ya aparecieron en una tecla */
  painted: number;
  /** El slot que está en camino (índice en KEY_SLOTS), o null */
  current: number | null;
  p: number;
};

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Se manda un número a cada slot, del 5 al 14, y se mira en qué tecla aparece. Función pura del tiempo. */
export function simulateSlots(t: number): SlotsFrame {
  const painted = clamp(Math.floor((t - TRAVEL) / STEP + EPS) + 1, 0, N);
  const j = Math.floor(t / STEP + EPS);
  if (j >= N || painted > j) return { painted, current: null, p: 1 };
  return { painted, current: j, p: clamp((t - j * STEP) / TRAVEL, 0, 1) };
}

/* ---------- dibujo ---------- */

type Geo = {
  narrow: boolean;
  M: number;
  W: number;
  H: number;
  cell: { x: number; y: number; w: number; h: number; gap: number };
  legend: Pt;
  deck: DeckGeo;
};

const WIDE: Geo = {
  narrow: false,
  M: 20,
  W: 720,
  H: 268,
  cell: { x: 54, y: 34, w: 54, h: 30, gap: 8 },
  legend: [54, 6],
  deck: { x: 174, y: 106, key: 60, gap: 10, pad: 16 },
};

const NARROW: Geo = {
  narrow: true,
  M: 12,
  W: 380,
  H: 256,
  cell: { x: 12, y: 34, w: 32, h: 28, gap: 4 },
  legend: [12, 6],
  deck: { x: 10, y: 100, key: 60, gap: 8, pad: 14 },
};

/** Las dos geometrías, para comprobar que la fila de slots y el deck entran */
export const SLOTS_GEO = { wide: WIDE, narrow: NARROW };

const shown = (on: boolean): CSSProperties => ({ opacity: on ? 1 : 0 });
/** La línea de base del número, debajo del centro de la tecla, y media altura de sus cifras: gira sobre su centro */
const NUM_DROP = 15;
const NUM_HALF = 8;

function Scene({
  G,
  f,
  keyNum,
  turn,
  label,
  onPick,
}: {
  G: Geo;
  f: SlotsFrame;
  keyNum: number;
  turn: Turn;
  label: string;
  onPick: (k: number) => void;
}) {
  const { viewBox, vb } = frame(G.W, G.H, G.M);
  const { cell, deck } = G;
  const cellX = (j: number) => cell.x + j * (cell.w + cell.gap);
  const cellBottom = (j: number): Pt => [cellX(j) + cell.w / 2, cell.y + cell.h];
  const paintedKey = (k: number) => KEY_SLOTS.indexOf(slotOf(k)) < f.painted;
  const selJ = KEY_SLOTS.indexOf(slotOf(keyNum));
  const selBox = keyBox(deck, keyNum);
  const selTop: Pt = [selBox.x + selBox.w / 2, selBox.y];
  const fly =
    f.current !== null ? lerp(cellBottom(f.current), center(keyBox(deck, keyOfSlot(KEY_SLOTS[f.current]))), f.p) : null;

  return (
    <svg className={`ink ${G.narrow ? "geo-n" : "geo-w"}`} viewBox={viewBox} role="group" aria-label={label}>
      <Paper vb={vb} step={20} />
      <text x={G.legend[0]} y={G.legend[1]} className="s-lab">
        {G.narrow ? m.legendShort : m.legend}
      </text>

      {/* lo que se manda: un paquete por slot, con el slot más uno */}
      <g aria-hidden="true">
        {KEY_SLOTS.map((slot, j) => {
          const x = cellX(j);
          const cls = `rg-cell${j < f.painted ? " on" : ""}${j === f.current ? " cur" : ""}`;
          return (
            <g key={slot} className={cls}>
              <text x={x + cell.w / 2} y={cell.y - 7} textAnchor="middle" className="s-tick">
                {G.narrow ? String(slot) : `${m.slot} ${slot}`}
              </text>
              <rect x={x} y={cell.y} width={cell.w} height={cell.h} rx={4} />
              <text x={x + cell.w / 2} y={cell.y + cell.h / 2 + 4} textAnchor="middle" className="rg-hex">
                {hex(slot + 1)}
              </text>
            </g>
          );
        })}
      </g>

      {/* de la caja elegida a su tecla */}
      <path d={`M${cellBottom(selJ)[0]} ${cellBottom(selJ)[1]}L${selTop[0]} ${selTop[1]}`} className="s-guide" style={shown(f.current === null)} />

      <DeckBody g={deck} h={keysH(deck)} seed={1621} />
      <KeyPicker
        g={deck}
        selected={keyNum}
        label={m.keys}
        keyLabel={(k) => m.keyLabel(k, slotOf(k))}
        seed={1630}
        keyClass={(k) => (paintedKey(k) ? "painted" : "")}
        onPick={onPick}
      >
        {(k, b) => {
          const [cx, cy] = center(b);
          const slot = slotOf(k);
          const on = paintedKey(k);
          return (
            <>
              <rect
                x={b.x + 4}
                y={b.y + 4}
                width={b.w - 8}
                height={b.h - 8}
                rx={3}
                className="rg-tint"
                style={{ ...shown(on), "--rg-h": String((slot - KEY_SLOTS[0]) * 36) } as CSSProperties}
              />
              <text x={b.x + 7} y={b.y + 14} className="s-tick">
                {`${m.key} ${k}`}
              </text>
              {/* el número va subrayado, como el 6 y el 9 de una bola de billar: se ve para qué lado quedó */}
              <g
                className="rg-num"
                style={{
                  ...shown(on),
                  transform: turn === "derecha" ? "rotate(180deg)" : "rotate(0deg)",
                  transformOrigin: `${cx}px ${cy + NUM_DROP - NUM_HALF}px`,
                }}
              >
                <text x={cx} y={cy + NUM_DROP} textAnchor="middle">
                  {String(slot)}
                </text>
                <path d={`M${cx - 10} ${cy + NUM_DROP + 5}h20`} />
              </g>
            </>
          );
        }}
      </KeyPicker>
      <g style={{ pointerEvents: "none" }}>
        <SelBox x={selBox.x - 4} y={selBox.y - 4} w={selBox.w + 8} h={selBox.h + 8} />
        <SelBox x={cellX(selJ) - 3} y={cell.y - 3} w={cell.w + 6} h={cell.h + 6} />
      </g>

      {fly && (
        <g style={STILL}>
          <circle cx={fly[0]} cy={fly[1]} r={9} className="uf-ring" style={STILL} />
          <circle cx={fly[0]} cy={fly[1]} r={4.5} className="s-req" style={STILL} />
        </g>
      )}
    </svg>
  );
}

function result(f: SlotsFrame, playing: boolean, keyNum: number, turn: Turn): string {
  if (playing) {
    const j = f.current ?? Math.max(0, f.painted - 1);
    const slot = KEY_SLOTS[j];
    const key = keyOfSlot(slot);
    return m.results.painting(slot, key, m.rows[rowOf(key)]);
  }
  const picked = m.results.picked(keyNum, m.rows[rowOf(keyNum)], slotOf(keyNum), hex(wireOf(keyNum)), wireOf(keyNum));
  return turn === "derecha" ? `${picked} ${m.results.flipped}` : picked;
}

/** Figura: en qué tecla aparece cada slot, qué byte va por el cable y cómo queda la imagen sin girar */
export function RagnarosSlots({ name, wide, label, caption }: FigureProps) {
  const [keyNum, setKeyNum] = useState(FIRST_KEY);
  const [turn, setTurn] = useState<Turn>("girada");
  const [played, setPlayed] = useState(false);
  const { t, playing, canvas, play, toggle, reset } = usePlayClock(SLOTS_END);
  const seg = useRef<HTMLDivElement>(null);
  const f = simulateSlots(Math.min(t, SLOTS_END));

  // cuando ya se pintaron los diez el reloj se detiene
  useEffect(() => {
    if (playing && t >= SLOTS_END) toggle();
  }, [playing, t, toggle]);

  function paint() {
    setPlayed(true);
    // con reduced motion queda el mapa completo, que es el cuadro inicial
    if (prefersReducedMotion()) {
      if (playing) toggle();
      reset(SLOTS_END);
      return;
    }
    reset(0);
    if (!playing) play();
  }

  function onSegKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const next = TURNS[(TURNS.indexOf(turn) + 1) % TURNS.length];
    setTurn(next);
    seg.current?.querySelector<HTMLButtonElement>(`[data-turn="${next}"]`)?.focus();
    e.preventDefault();
  }

  return (
    <FigureFrame name={name} wide={wide}>
      <div className="seg" role="radiogroup" aria-label={m.turn} ref={seg} onKeyDown={onSegKey}>
        <span aria-hidden="true">{m.turnLabel}</span>
        {TURNS.map((o) => (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={turn === o}
            tabIndex={turn === o ? 0 : -1}
            data-turn={o}
            onClick={() => setTurn(o)}
          >
            {m.turns[o]}
          </button>
        ))}
      </div>
      <div className="fig-canvas" ref={canvas}>
        <Scene G={WIDE} f={f} keyNum={keyNum} turn={turn} label={label} onPick={setKeyNum} />
        <Scene G={NARROW} f={f} keyNum={keyNum} turn={turn} label={label} onPick={setKeyNum} />
        <Marks />
      </div>
      <div className="fig-foot">
        <div className="sim-controls">
          <button type="button" className="plain" onClick={paint}>
            {played ? `↺ ${m.again}` : `▶ ${m.play}`}
          </button>
        </div>
        <p className="fig-result" aria-live="polite">
          {rich(result(f, playing, keyNum, turn))}
        </p>
        {caption && <figcaption className="fig-small">{caption}</figcaption>}
      </div>
    </FigureFrame>
  );
}
