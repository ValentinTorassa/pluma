"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { copy } from "../messages";
import { frame, rectPts, sheetPts, type Pt } from "./ink";
import { prefersReducedMotion } from "./motion";
import { Drawn, FigureFrame, Marks, Paper, tr, type FigureProps } from "./parts";
import { CASOS, descanso, GRUB_ENV, momentos, type Caso, type Momento, type Suceso } from "./placa";
import { Arrow, type Box, type Seg } from "./PlacaParts";
import { rich } from "./rich";

const m = copy.figures.placaIntento;

/**
 * Cuánto se queda en pantalla, en ms, cada momento que la placa resuelve sola.
 * Los diez segundos de panic=10 y los quince minutos del timer van acelerados.
 */
export const ESPERA: Partial<Record<Suceso, number>> = {
  sshContesta: 1800,
  contado: 1600,
  panic: 3000,
  emergencia: 1900,
  sinRed: 4500,
};

/* ---------- dibujo ---------- */

type Geo = {
  narrow: boolean;
  M: number;
  W: number;
  H: number;
  env: Box;
  /** y de las tres líneas del entorno */
  lines: readonly [number, number, number];
  link: Seg;
  linkLabel: Pt | null;
  grub: Box;
  toA: Seg;
  toB: Seg;
  slotA: Box;
  slotB: Box;
};

const WIDE: Geo = {
  narrow: false,
  M: 20,
  W: 720,
  H: 214,
  env: { x: 0, y: 30, w: 176, h: 150 },
  lines: [92, 116, 140],
  link: [
    [176, 105],
    [262, 105],
  ],
  linkLabel: [219, 96],
  grub: { x: 262, y: 70, w: 156, h: 70 },
  toA: [
    [418, 92],
    [500, 46],
  ],
  toB: [
    [418, 118],
    [500, 150],
  ],
  slotA: { x: 500, y: 0, w: 220, h: 84 },
  slotB: { x: 500, y: 96, w: 220, h: 118 },
};

const NARROW: Geo = {
  narrow: true,
  M: 12,
  W: 380,
  H: 298,
  env: { x: 0, y: 0, w: 168, h: 124 },
  lines: [56, 78, 100],
  link: [
    [168, 62],
    [206, 62],
  ],
  linkLabel: null,
  grub: { x: 206, y: 28, w: 174, h: 68 },
  toA: [
    [258, 96],
    [110, 180],
  ],
  toB: [
    [330, 96],
    [300, 180],
  ],
  slotA: { x: 0, y: 180, w: 182, h: 118 },
  slotB: { x: 198, y: 180, w: 182, h: 118 },
};

/** Las dos geometrías, para comprobar que los rótulos entran en sus cajas */
export const INTENTO_GEO = { wide: WIDE, narrow: NARROW };

/** Ancho de la etiqueta «la placa» y de la leyenda de la barra de espera */
const TAG_W = 66;
const COUNT_W = 44;

const BAD: readonly Suceso[] = ["panic", "emergencia", "sinRed"];
const GOOD: readonly Suceso[] = ["confirmado", "enCero"];

/** Lo que dice el slot B: su estado y lo que pasa adentro */
function slotB(mo: Momento): { state: string; note: string; tone: "bad" | "ok" | "dim" | "" } {
  if (mo.suceso === "vuelveA") return { state: m.slotB.was, note: m.notes[mo.causa], tone: "dim" };
  const confirmed = mo.suceso === "confirmado" || mo.suceso === "contado" || mo.suceso === "enCero";
  return {
    state: confirmed ? m.slotB.ok : m.slotB.trial,
    note: m.notes[mo.suceso],
    tone: BAD.includes(mo.suceso) ? "bad" : GOOD.includes(mo.suceso) ? "ok" : "",
  };
}

function Scene({ G, mo, step, label }: { G: Geo; mo: Momento; step: string; label: string }) {
  const { viewBox, vb } = frame(G.W, G.H, G.M);
  const { env, grub, slotA: a, slotB: b } = G;
  const booted = mo.arranque > 0;
  const at = mo.slot === "A" ? a : b;
  const inB = slotB(mo);
  const wait = mo.suceso === "panic" || mo.suceso === "sinRed" ? mo.suceso : null;
  const barW = b.w - 24 - COUNT_W;

  return (
    <svg className={`ink ${G.narrow ? "geo-n" : "geo-w"}`} viewBox={viewBox} role="img" aria-label={label}>
      <Paper vb={vb} step={20} />

      {/* el entorno de GRUB: tres variables, y la que cuenta los intentos */}
      <Drawn pts={sheetPts(env.x, env.y, env.w, env.h, 14)} seed={3101} fold={14} />
      <text x={env.x + 12} y={env.y + 24} className="s-title">
        {m.env.title}
      </text>
      <rect x={env.x + 7} y={G.lines[2] - 15} width={env.w - 14} height={22} rx={4} className={mo.bTry !== GRUB_ENV.B_TRY ? "pl-hl on" : "pl-hl"} />
      <text x={env.x + 14} y={G.lines[0]} className="pl-mono">
        {m.env.order}
      </text>
      <text x={env.x + 14} y={G.lines[1]} className="pl-mono">
        {m.env.ok}
      </text>
      <text x={env.x + 14} y={G.lines[2]} className="pl-mono strong">
        {m.env.attempt(mo.bTry)}
      </text>

      {/* GRUB lee el entorno, guarda el intento y elige el slot */}
      <Arrow pts={G.link} state={booted ? "on" : "idle"} />
      {G.linkLabel && (
        <text x={G.linkLabel[0]} y={G.linkLabel[1]} textAnchor="middle" className="s-lab">
          {m.link}
        </text>
      )}
      <Drawn pts={rectPts(grub.x, grub.y, grub.w, grub.h)} seed={3102} />
      <text x={grub.x + 12} y={grub.y + 26} className="s-title">
        {m.grub.title}
      </text>
      <text x={grub.x + 12} y={grub.y + 46} className="s-lab">
        {booted ? m.grub.pick(mo.arranque, mo.slot) : m.grub.idle}
      </text>
      <Arrow pts={G.toA} state={booted && mo.slot === "A" ? "on" : "idle"} />
      <Arrow pts={G.toB} state={booted && mo.slot === "B" ? "on" : "idle"} />

      {/* los dos slots */}
      <Drawn pts={rectPts(a.x, a.y, a.w, a.h)} seed={3103} />
      <text x={a.x + 12} y={a.y + 24} className="s-title">
        {m.slotA.title}
      </text>
      <text x={a.x + 12} y={a.y + 42} className="s-lab">
        {m.slotA.sub}
      </text>
      <Drawn pts={rectPts(b.x, b.y, b.w, b.h)} seed={3104} />
      <text x={b.x + 12} y={b.y + 24} className="s-title">
        {m.slotB.title}
      </text>
      <text x={b.x + 12} y={b.y + 42} className="s-lab">
        {inB.state}
      </text>
      <text x={b.x + 12} y={b.y + 60} className={`pl-note ${inB.tone}`}>
        {inB.note}
      </text>
      {wait && (
        <g key={step}>
          <rect x={b.x + 12} y={b.y + 72} width={barW} height={6} rx={3} className="pl-track" />
          <rect
            x={b.x + 12}
            y={b.y + 72}
            width={barW}
            height={6}
            rx={3}
            className="pl-count"
            style={{ animationDuration: `${ESPERA[wait]}ms` } as CSSProperties}
          />
          <text x={b.x + b.w - 12} y={b.y + 79} textAnchor="end" className="s-tick">
            {m.count[wait]}
          </text>
        </g>
      )}

      {/* dónde está la placa */}
      <g style={{ transform: tr(at.x + at.w - 12 - TAG_W, at.y + at.h - 30) }}>
        <rect width={TAG_W} height={22} rx={4} className="pl-here" />
        <text x={TAG_W / 2} y={15} textAnchor="middle" className="pl-heret">
          {m.here}
        </text>
      </g>
    </svg>
  );
}

/** Figura: qué slot arranca en cada reinicio, según lo que pase en el arranque de prueba */
export function PlacaIntento({ name, wide, label, caption }: FigureProps) {
  const [caso, setCaso] = useState<Caso>("sinRed");
  const [i, setI] = useState(0);
  const seg = useRef<HTMLDivElement>(null);
  const list = momentos(caso);
  const mo = list[Math.min(i, list.length - 1)];
  const last = i >= list.length - 1;
  const key = mo.suceso === "vuelveA" ? mo.causa : mo.suceso;

  // lo que la placa resuelve sola: pasa un rato y sigue
  useEffect(() => {
    if (!mo.solo) return;
    const id = window.setTimeout(() => setI((k) => k + 1), ESPERA[mo.suceso] ?? 1600);
    return () => window.clearTimeout(id);
  }, [caso, i, mo.solo, mo.suceso]);

  function pick(c: Caso) {
    setCaso(c);
    setI(0);
  }

  function press() {
    if (last) setI(0);
    // con reduced motion no hay esperas: cada toque deja el estado en el que la placa se queda
    else setI(prefersReducedMotion() ? descanso(caso, i + 1) : i + 1);
  }

  function onSegKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const k = CASOS.indexOf(caso) + (e.key === "ArrowRight" ? 1 : CASOS.length - 1);
    const next = CASOS[k % CASOS.length];
    pick(next);
    seg.current?.querySelector<HTMLButtonElement>(`[data-case="${next}"]`)?.focus();
    e.preventDefault();
  }

  const button = last ? `↺ ${m.reset}` : mo.solo ? m.skip : `▶ ${i === 0 ? m.reboot : m.rebootAgain}`;
  const step = `${caso}-${i}`;

  return (
    <FigureFrame name={name} wide={wide}>
      <div className="seg" role="radiogroup" aria-label={m.caseAria} ref={seg} onKeyDown={onSegKey}>
        <span aria-hidden="true">{m.caseLabel}</span>
        {CASOS.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={caso === c}
            tabIndex={caso === c ? 0 : -1}
            data-case={c}
            onClick={() => pick(c)}
          >
            {m.cases[c]}
          </button>
        ))}
      </div>
      <div className="fig-canvas">
        <Scene G={WIDE} mo={mo} step={step} label={label} />
        <Scene G={NARROW} mo={mo} step={step} label={label} />
        <div className="pl-out pl-log">
          <p className="pl-kicker">{m.log[key].where}</p>
          <code>{m.log[key].line}</code>
        </div>
        <Marks />
      </div>
      <div className="fig-foot">
        <div className="sim-controls">
          <button type="button" className="plain" data-act="reboot" onClick={press}>
            {button}
          </button>
        </div>
        <p className="fig-result" aria-live="polite">
          {rich(mo.suceso === "vuelveA" ? m.back[mo.causa] : m.result[mo.suceso])}
        </p>
        {caption && <figcaption className="fig-small">{caption}</figcaption>}
      </div>
    </FigureFrame>
  );
}
