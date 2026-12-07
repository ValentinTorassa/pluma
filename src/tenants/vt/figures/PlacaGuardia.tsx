"use client";

import { useEffect, useRef, useState } from "react";
import { copy } from "../messages";
import { frame, fx, GLYPHS, rectPts, rl, rng, xmark, type Pt } from "./ink";
import { prefersReducedMotion, useSvgId } from "./motion";
import { Drawn, FigureFrame, Marks, Node, Paper, type FigureProps } from "./parts";
import { guardia, GUARDIA_MIN, reloj, type Guardia } from "./placa";
import { Arrow, shown, type Box, type Seg } from "./PlacaParts";
import { rich } from "./rich";

const m = copy.figures.placaGuardia;

/** El control va de 1 a 15 minutos; 15 es no confirmar nunca. Arranca ahí: es para lo que está el timer. */
const NUNCA = GUARDIA_MIN;
/** Los quince minutos, en lo que tarda la reproducción */
export const REPLAY_MS = 9000;

/* ---------- dibujo ---------- */

type Item = { at: Pt; state: Pt; anchor: "start" | "end" };

type Geo = {
  narrow: boolean;
  M: number;
  W: number;
  H: number;
  x0: number;
  x1: number;
  /** y de la línea de tiempo */
  yL: number;
  me: Box;
  ssh: Seg;
  sshLabel: Pt;
  board: Box;
  file: Item;
  timer: Item;
  counter: Item;
};

const WIDE: Geo = {
  narrow: false,
  M: 20,
  W: 720,
  H: 222,
  x0: 30,
  x1: 690,
  yL: 76,
  me: { x: 0, y: 136, w: 200, h: 86 },
  ssh: [
    [200, 179],
    [282, 179],
  ],
  sshLabel: [241, 170],
  board: { x: 282, y: 136, w: 438, h: 86 },
  file: { at: [296, 186], state: [316, 204], anchor: "start" },
  timer: { at: [440, 186], state: [440, 204], anchor: "start" },
  counter: { at: [604, 186], state: [604, 204], anchor: "start" },
};

const NARROW: Geo = {
  narrow: true,
  M: 12,
  W: 380,
  H: 346,
  x0: 22,
  x1: 358,
  yL: 76,
  me: { x: 0, y: 134, w: 380, h: 56 },
  ssh: [
    [190, 190],
    [190, 228],
  ],
  sshLabel: [202, 214],
  board: { x: 0, y: 228, w: 380, h: 118 },
  file: { at: [12, 276], state: [368, 276], anchor: "end" },
  timer: { at: [12, 300], state: [368, 300], anchor: "end" },
  counter: { at: [12, 324], state: [368, 324], anchor: "end" },
};

/** Las dos geometrías, para comprobar que los rótulos entran en sus cajas */
export const GUARDIA_GEO = { wide: WIDE, narrow: NARROW };

const X = (G: Pick<Geo, "x0" | "x1">, min: number) => G.x0 + ((G.x1 - G.x0) * min) / GUARDIA_MIN;

/** Reproducción: minuto simulado; `still` = primer cuadro, sin transiciones */
type Play = { sim: number; still: boolean } | null;

function Scene({ G, g, at, play, label }: { G: Geo; g: Guardia; at: number | null; play: Play; label: string }) {
  const { viewBox, vb } = frame(G.W, G.H, G.M);
  const { me, board } = G;
  const xe = X(G, GUARDIA_MIN);
  const xa = X(G, at ?? GUARDIA_MIN);
  const right = xa > G.W - 110;
  /** Hasta dónde contó el timer: hasta ahora, o hasta que lo desactivaste */
  const counted = Math.min(g.min, at ?? GUARDIA_MIN);

  let ticks = "";
  for (let t = 0; t <= GUARDIA_MIN; t++) ticks += `M${fx(X(G, t))} ${G.yL}v${t % 5 === 0 ? 7 : 4}`;

  const meState = at === null ? "never" : g.confirmado ? "done" : "wait";

  return (
    <svg
      className={`ink ${G.narrow ? "geo-n" : "geo-w"}${play?.still ? " still" : ""}`}
      viewBox={viewBox}
      role="img"
      aria-label={label}
    >
      <Paper vb={vb} step={(G.x1 - G.x0) / GUARDIA_MIN / (G.narrow ? 1 : 2)} ox={G.x0} oy={G.yL} major={G.narrow ? 5 : 10} />

      {/* la línea de tiempo del arranque: lo que el timer lleva contado va marcado sobre ella */}
      <path
        d={`M${G.x0} ${G.yL}H${G.x1}`}
        className="pl-span quick"
        style={{ transformBox: "fill-box", transformOrigin: "left center", transform: `scaleX(${Math.max(counted, 0.001) / GUARDIA_MIN})` }}
      />
      <path d={rl(rng(G.narrow ? 3212 : 3211), G.x0, G.yL, G.x1, G.yL, 1.1, 0.5)} className="s-ruler" />
      <path d={ticks} className="s-ticks" />
      {m.ticks.map((t, k) => (
        <text
          key={t}
          x={X(G, k * 5)}
          y={G.yL + 22}
          textAnchor={k === 0 ? "start" : k === m.ticks.length - 1 ? "end" : "middle"}
          className="s-tick"
        >
          {t}
        </text>
      ))}

      {/* el reloj, y el minuto quince con lo que hace el timer ahí */}
      <text x={G.x0} y={16} className="s-lab">
        {m.clock}
        <tspan className="pl-mono strong" dx={6}>
          {reloj(g.min)}
        </tspan>
      </text>
      <text x={xe} y={16} textAnchor="end" className="pl-mono">
        {m.timerLabel}
      </text>
      <line x1={xe} x2={xe} y1={22} y2={G.yL - 9} className="s-stem" />
      <circle cx={xe} cy={G.yL} r={6.5} className={g.reinicia ? "pl-fire on" : "pl-fire"} />
      <path d={xmark(xe, G.yL, 3.5)} className="pl-off" style={shown(g.timer === "desactivado")} />
      <text x={xe} y={G.yL + 40} textAnchor="end" className="pl-mono strong" style={shown(g.reinicia)}>
        {m.fire}
      </text>
      <text x={xe} y={G.yL + 40} textAnchor="end" className="s-lab" style={shown(g.timer === "desactivado")}>
        {m.off}
      </text>

      {/* cuándo confirmás */}
      <g className="quick" style={{ transform: `translate(${xa}px,0px)`, opacity: at === null ? 0 : 1 }}>
        <line x1={0} x2={0} y1={G.yL - 34} y2={G.yL + 11} className="s-you" />
        <Node cx={0} cy={G.yL - 34} r={6} className={g.confirmado ? "pl-done on" : "pl-done"} />
        <text x={right ? -11 : 11} y={G.yL - 30} textAnchor={right ? "end" : "start"} className="s-youtxt">
          {m.you}
        </text>
      </g>
      <line
        x1={X(G, g.min)}
        x2={X(G, g.min)}
        y1={G.yL - 44}
        y2={G.yL + 12}
        className="s-play"
        style={{ opacity: play ? 1 : 0, transition: "none" }}
      />

      {/* vos y la placa */}
      <Drawn pts={rectPts(me.x, me.y, me.w, me.h)} seed={3213} />
      <text x={me.x + 12} y={me.y + 24} className="s-title">
        {m.me.title}
      </text>
      <text x={me.x + 12} y={me.y + 42} className={`pl-note ${meState === "never" ? "bad" : meState === "done" ? "ok" : "dim"}`}>
        {meState === "never" ? m.me.never : meState === "done" ? m.me.done(reloj(at ?? 0)) : m.me.wait}
      </text>
      <Arrow pts={G.ssh} state={at === null ? "cut" : g.confirmado ? "on" : "idle"} />
      <text x={G.sshLabel[0]} y={G.sshLabel[1]} textAnchor={G.narrow ? "start" : "middle"} className="s-lab">
        {m.ssh}
      </text>

      <Drawn pts={rectPts(board.x, board.y, board.w, board.h)} seed={3214} />
      <text x={board.x + 12} y={board.y + 24} className="s-title">
        {m.board[g.sistema]}
      </text>

      {/* el archivo: contorno vacío hasta que existe */}
      <g transform={`translate(${G.file.at[0]} ${G.file.at[1] - 13})`}>
        <path d={GLYPHS.file[0].d} className={g.confirmado ? "pl-file on" : "pl-file"} />
      </g>
      <text x={G.file.at[0] + 20} y={G.file.at[1]} className="pl-mono">
        {m.file.name}
      </text>
      <text x={G.file.state[0]} y={G.file.state[1]} textAnchor={G.file.anchor} className={`pl-note ${g.confirmado ? "ok" : "dim"}`}>
        {g.confirmado ? m.file.yes : m.file.no}
      </text>

      {/* el timer: tachado cuando lo desactivás */}
      <text x={G.timer.at[0]} y={G.timer.at[1]} className={`pl-mono${g.timer === "desactivado" ? " dim" : ""}`}>
        {m.timer.name}
      </text>
      <path
        d={`M${G.timer.at[0] - 3} ${G.timer.at[1] - 4}h${m.timer.name.length * 6.9 + 6}`}
        className="s-strike"
        style={shown(g.timer === "desactivado")}
      />
      <text x={G.timer.state[0]} y={G.timer.state[1]} textAnchor={G.timer.anchor} className={`pl-note ${g.reinicia ? "" : "dim"}`}>
        {m.timer[g.timer]}
      </text>

      {/* el contador de GRUB */}
      <text x={G.counter.at[0]} y={G.counter.at[1]} className="pl-mono strong">
        {m.counter.name(g.bTry)}
      </text>
      <text x={G.counter.state[0]} y={G.counter.state[1]} textAnchor={G.counter.anchor} className="pl-note dim">
        {g.bTry === 0 ? m.counter.zero : m.counter.counted}
      </text>
    </svg>
  );
}

/** Las unidades de la placa y los comandos de confirmar: se apagan o se prenden con lo que pasa */
function Lines({ g }: { g: Guardia }) {
  return (
    <div className="pl-out pl-two">
      <div className="pl-conf" data-state={g.timer}>
        <p className="pl-kicker">
          {m.units.where}
          {g.timer !== "armado" && <span>{` · ${m.timer[g.timer]}`}</span>}
        </p>
        {m.units.lines.map((l, k) => (
          <code key={l} data-hot={g.reinicia && k === m.units.lines.length - 1}>
            {l}
          </code>
        ))}
      </div>
      <div className="pl-conf" data-state={g.confirmado ? "hecho" : "pendiente"}>
        <p className="pl-kicker">
          {m.confirm.where}
          {!g.confirmado && <span>{` · ${m.confirm.pending}`}</span>}
        </p>
        {m.confirm.lines.map((l) => (
          <code key={l}>{l}</code>
        ))}
      </div>
    </div>
  );
}

/** Figura: los quince minutos del arranque de prueba, según en qué minuto confirmás */
export function PlacaGuardia({ name, wide, label, caption }: FigureProps) {
  const uid = useSvgId();
  const inputId = `guardia-t-${uid}`;
  const [min, setMin] = useState(NUNCA);
  const [play, setPlay] = useState<Play>(null);
  const raf = useRef(0);

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const at = min < GUARDIA_MIN ? min : null;
  const g = guardia(play ? play.sim : GUARDIA_MIN, at);

  function choose(v: number) {
    cancelAnimationFrame(raf.current);
    setPlay(null);
    setMin(v);
  }

  function replay() {
    cancelAnimationFrame(raf.current);
    // con reduced motion el dibujo ya muestra cómo termina el arranque
    if (prefersReducedMotion()) {
      setPlay(null);
      return;
    }
    setPlay({ sim: 0, still: true });
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.max(0, Math.min(1, (now - t0) / REPLAY_MS));
      if (p < 1) {
        setPlay({ sim: GUARDIA_MIN * p, still: false });
        raf.current = requestAnimationFrame(tick);
      } else {
        setPlay(null);
      }
    };
    raf.current = requestAnimationFrame(tick);
  }

  return (
    <FigureFrame name={name} wide={wide}>
      <div className="fig-canvas">
        <Scene G={WIDE} g={g} at={at} play={play} label={label} />
        <Scene G={NARROW} g={g} at={at} play={play} label={label} />
        <Lines g={g} />
        <Marks />
      </div>
      <div className="fig-foot">
        <div className="scrub">
          <label htmlFor={inputId}>{m.when}</label>
          <input
            type="range"
            id={inputId}
            min={1}
            max={GUARDIA_MIN}
            step={1}
            value={min}
            aria-valuetext={m.unit(min)}
            onChange={(e) => choose(Number(e.target.value))}
          />
          <output htmlFor={inputId}>{m.unit(min)}</output>
        </div>
        <p className="fig-result" aria-live="polite">
          {rich(at === null ? m.result.never : m.result.confirmed(m.unit(at)))}
        </p>
        <figcaption className="fig-small">
          {caption && `${caption} `}
          <button type="button" className="plain replay" onClick={replay}>
            {m.replay}
          </button>
        </figcaption>
      </div>
    </FigureFrame>
  );
}
