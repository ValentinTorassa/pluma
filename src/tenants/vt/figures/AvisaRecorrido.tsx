"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { copy } from "../messages";
import { chatCard, hops, HOPS, LANES, OUTCOMES, pushLines, recorridoAt, type Hop, type Lane, type Outcome } from "./avisa";
import { Choice, inset, line, mid, tip, type Span } from "./AvisaParts";
import { frame, rectPts } from "./ink";
import { Drawn, FigureFrame, Marks, Paper, type FigureProps } from "./parts";
import { rich } from "./rich";
import { Stepper } from "./Stepper";

const m = copy.figures.avisaRecorrido;

/** Cuánto se queda en cada paso cuando se ven los siete seguidos */
const PLAY_MS = 1500;

/** Las columnas y los rótulos que son nombres de comandos o salidas: van en monoespaciada */
const MONO_LANES: readonly Lane[] = ["cron", "wrapper", "backup"];
const MONO_HOPS: readonly number[] = [2, 3];

/* ---------- dibujo ---------- */

type Geo = {
  narrow: boolean;
  M: number;
  W: number;
  H: number;
  /** Ancha: la x de cada línea de vida. Angosta: la y de cada fila. */
  lane: Record<Lane, number>;
  /** Ancho de la cabecera de cada columna (figura ancha) */
  head: Record<Lane, number>;
  /** Ancha: la y de la primera flecha. Angosta: la x. Y cuánto hay entre una y la siguiente. */
  first: number;
  gap: number;
  /** Dónde empiezan y terminan las líneas de vida */
  from: number;
  to: number;
};

const WIDE: Geo = {
  narrow: false,
  M: 20,
  W: 720,
  H: 286,
  lane: { cron: 36, wrapper: 146, backup: 292, gatus: 428, relay: 556, vos: 684 },
  head: { cron: 52, wrapper: 134, backup: 140, gatus: 64, relay: 60, vos: 48 },
  first: 64,
  gap: 32,
  from: 28,
  to: 282,
};

const NARROW: Geo = {
  narrow: true,
  M: 12,
  W: 380,
  H: 292,
  lane: { cron: 44, wrapper: 84, backup: 124, gatus: 164, relay: 204, vos: 244 },
  head: { cron: 0, wrapper: 0, backup: 0, gatus: 0, relay: 0, vos: 0 },
  first: 160,
  gap: 34,
  from: 138,
  to: 380,
};

/** Las dos geometrías, para comprobar que los rótulos entran */
export const RECORRIDO_GEO = { wide: WIDE, narrow: NARROW };

/** De dónde a dónde va la flecha del paso `i` */
export function hopSpan(G: Geo, hop: Hop, i: number): Span {
  const at = G.first + i * G.gap;
  return G.narrow
    ? [
        [at, G.lane[hop.from]],
        [at, G.lane[hop.to]],
      ]
    : [
        [G.lane[hop.from], at],
        [G.lane[hop.to], at],
      ];
}

function Lanes({ G }: { G: Geo }) {
  return (
    <>
      {LANES.map((l, j) => {
        const at = G.lane[l];
        const cls = MONO_LANES.includes(l) ? "av-val" : "s-title";
        if (G.narrow)
          return (
            <g key={l}>
              <path d={`M${G.from} ${at}H${G.to}`} className="s-guide" />
              <text x={0} y={at + 4} className={cls}>
                {m.lanes[l]}
              </text>
            </g>
          );
        const w = G.head[l];
        return (
          <g key={l}>
            <path d={`M${at} ${G.from}V${G.to}`} className="s-guide" />
            <Drawn pts={rectPts(at - w / 2, 0, w, 28)} seed={1710 + j} />
            <text x={at} y={18.5} textAnchor="middle" className={cls}>
              {m.lanes[l]}
            </text>
          </g>
        );
      })}
    </>
  );
}

function Scene({ G, outcome, step, run, label }: { G: Geo; outcome: Outcome; step: number; run: number; label: string }) {
  const { viewBox, vb } = frame(G.W, G.H, G.M);
  const list = hops(outcome);
  const cur = list[step];
  const [a, b] = inset(hopSpan(G, cur, step), 3, 3);

  return (
    <svg className={`ink ${G.narrow ? "geo-n" : "geo-w"}`} viewBox={viewBox} role="img" aria-label={label}>
      <Paper vb={vb} step={20} />
      <Lanes G={G} />

      {list.map((h, i) => {
        const span = inset(hopSpan(G, h, i), 3, 2);
        const c = mid(span);
        const when = i < step ? "past" : i === step ? "cur" : "next";
        return (
          <g key={i} className={`av-hop ${when} ${h.tone}${h.back ? " back" : ""}`}>
            <path d={line(span)} className="av-shaft" />
            <path d={tip(span)} className="av-tip" />
            {G.narrow ? (
              <text x={c[0]} y={22} textAnchor="middle" className="s-tick av-n">
                {i + 1}
              </text>
            ) : (
              <text x={c[0]} y={c[1] - 8} textAnchor="middle" className={`av-halo av-hoplab${MONO_HOPS.includes(i) ? " mono" : ""}`}>
                {m.hops[outcome][i]}
              </text>
            )}
          </g>
        );
      })}

      {/* el punto que viaja por la flecha del paso, solo cuando el lector lo mueve */}
      {run > 0 && cur.tone !== "muted" && (
        <circle
          key={`${run}-${step}`}
          cx={a[0]}
          cy={a[1]}
          r={4.5}
          className={`av-dot ${cur.tone}`}
          style={{ "--av-dx": `${b[0] - a[0]}px`, "--av-dy": `${b[1] - a[1]}px` } as CSSProperties}
        />
      )}

      {/* en la angosta no entra un rótulo por flecha: abajo va el del paso actual */}
      {G.narrow && (
        <text x={(G.from + G.to) / 2} y={G.H - 6} textAnchor="middle" className={`av-now ${cur.tone}${MONO_HOPS.includes(step) ? " mono" : ""}`}>
          {m.hops[outcome][step]}
        </text>
      )}
    </svg>
  );
}

/** Lo que recibe Gatus y lo que llega al chat: en gris hasta que el paso llega ahí */
function Outputs({ outcome, pushed, delivered }: { outcome: Outcome; pushed: boolean; delivered: boolean }) {
  const card = chatCard(outcome);
  return (
    <div className="av-out av-two">
      <div className="av-block" data-on={pushed}>
        <p className="av-kicker">
          {m.received.title}
          {!pushed && <span>{` · ${m.received.pending}`}</span>}
        </p>
        {pushLines(outcome).map((l) => (
          <code key={l}>{l}</code>
        ))}
      </div>
      <div className="av-block" data-on={delivered}>
        <p className="av-kicker">
          {m.chat.title}
          {card && !delivered && <span>{` · ${m.chat.pending}`}</span>}
        </p>
        {card ? (
          <div className="av-card">
            <p>
              <b>{card.check}</b>
              <span className="av-state">{card.state}</span>
            </p>
            <code>{card.error}</code>
          </div>
        ) : (
          <p className="av-nocard">{m.chat.none}</p>
        )}
      </div>
    </div>
  );
}

/** Figura: una falla, del cron al mensaje, en siete pasos; con el selector, el mismo recorrido cuando sale bien */
export function AvisaRecorrido({ name, wide, label, caption }: FigureProps) {
  const [outcome, setOutcome] = useState<Outcome>("falla");
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [played, setPlayed] = useState(false);
  /** Cuenta los gestos del lector: el punto viaja solo después del primero */
  const [run, setRun] = useState(0);
  const s = recorridoAt(outcome, step);

  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(() => {
      const next = Math.min(HOPS - 1, step + 1);
      setStep(next);
      if (next === HOPS - 1) setPlaying(false);
    }, PLAY_MS);
    return () => clearTimeout(id);
  }, [playing, step]);

  function goTo(i: number) {
    setPlaying(false);
    setRun((n) => n + 1);
    setStep(i);
  }

  function pick(o: Outcome) {
    if (o === outcome) return;
    setPlaying(false);
    setRun((n) => n + 1);
    setOutcome(o);
    setStep(0);
  }

  function playAll() {
    setPlayed(true);
    setRun((n) => n + 1);
    setStep(0);
    setPlaying(true);
  }

  return (
    <FigureFrame name={name} wide={wide}>
      <Choice name={m.outcome} label={m.outcomeLabel} options={OUTCOMES} value={outcome} text={m.outcomes} onChange={pick} />
      <div className="fig-canvas">
        <Scene G={WIDE} outcome={outcome} step={s.step} run={run} label={label} />
        <Scene G={NARROW} outcome={outcome} step={s.step} run={run} label={label} />
        <Outputs outcome={outcome} pushed={s.pushed} delivered={s.delivered} />
        <Marks />
      </div>
      <div className="fig-foot">
        <Stepper count={HOPS} index={s.step} label={rich(m.steps[outcome][s.step])} onChange={goTo} />
        <div className="sim-controls">
          <button type="button" className="plain" onClick={playAll}>
            {played ? `↺ ${m.again}` : `▶ ${m.play}`}
          </button>
        </div>
        {caption && <figcaption className="fig-small">{caption}</figcaption>}
      </div>
    </FigureFrame>
  );
}
