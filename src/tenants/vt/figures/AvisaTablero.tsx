"use client";

import { useState } from "react";
import { copy } from "../messages";
import { boardAt, BREAKS, FAILURE_THRESHOLD, LAMPS, MOMENTS, type BoardState, type Break, type Lamp } from "./avisa";
import { Choice, type Box } from "./AvisaParts";
import { frame, rectPts, xmark, type Pt } from "./ink";
import { Drawn, FigureFrame, Marks, Paper, SelBox, type FigureProps } from "./parts";
import { rich } from "./rich";
import { Stepper } from "./Stepper";

const m = copy.figures.avisaTablero;

const SEEDS: Record<Lamp, number> = { aviso: 1741, plazo: 1742, chequeos: 1743, latido: 1744 };

/* ---------- qué dice cada luz ---------- */

type Said = { lines: readonly string[]; mono: boolean };

/** La frase de una luz en un momento dado */
export function said(lamp: Lamp, s: BoardState): Said {
  const light = s.lamps[lamp];
  const plain = (lines: readonly string[]): Said => ({ lines, mono: false });
  if (light === "down") return plain(m.say.down);
  if (light === "blind") return plain(m.say.blind);
  if (light === "warn") return plain(m.say.warn);
  if (light === "ok") return plain(m.say.ok);
  if (light === "red") {
    if (lamp === "plazo") return { lines: m.say.plazo, mono: true };
    if (lamp === "latido") return plain(m.say.crit);
    return plain(m.say[lamp]);
  }
  if (lamp === "aviso" && s.silent) return plain(m.say.silent);
  if (lamp === "chequeos" && s.probes > 0) return plain(m.say.probing(s.probes));
  return plain(m.say.quiet);
}

/* ---------- dibujo ---------- */

type Group = { at: Pt; rule: readonly [Pt, Pt] };

type Geo = {
  narrow: boolean;
  M: number;
  W: number;
  H: number;
  lamps: Record<Lamp, Box>;
  /** Los rótulos de dónde vive cada vigía, con su raya */
  inside: Group;
  outside: Group;
};

const WIDE: Geo = {
  narrow: false,
  M: 20,
  W: 720,
  H: 186,
  lamps: {
    aviso: { x: 0, y: 36, w: 168, h: 150 },
    plazo: { x: 184, y: 36, w: 168, h: 150 },
    chequeos: { x: 368, y: 36, w: 168, h: 150 },
    latido: { x: 552, y: 36, w: 168, h: 150 },
  },
  inside: {
    at: [0, 12],
    rule: [
      [0, 21],
      [536, 21],
    ],
  },
  outside: {
    at: [552, 12],
    rule: [
      [552, 21],
      [720, 21],
    ],
  },
};

const NARROW: Geo = {
  narrow: true,
  M: 12,
  W: 380,
  H: 366,
  lamps: {
    aviso: { x: 0, y: 30, w: 380, h: 66 },
    plazo: { x: 0, y: 106, w: 380, h: 66 },
    chequeos: { x: 0, y: 182, w: 380, h: 66 },
    latido: { x: 0, y: 300, w: 380, h: 66 },
  },
  inside: {
    at: [0, 12],
    rule: [
      [0, 20],
      [380, 20],
    ],
  },
  outside: {
    at: [0, 282],
    rule: [
      [0, 290],
      [380, 290],
    ],
  },
};

/** Las dos geometrías, para comprobar que los rótulos entran en sus cajas */
export const TABLERO_GEO = { wide: WIDE, narrow: NARROW };

function LampView({ G, lamp, s }: { G: Geo; lamp: Lamp; s: BoardState }) {
  const b = G.lamps[lamp];
  const light = s.lamps[lamp];
  const { lines, mono } = said(lamp, s);
  // en la angosta la frase va en un solo renglón
  const rows = G.narrow ? [lines.join(" ")] : lines;
  const bulb: Pt = G.narrow ? [b.x + 28, b.y + 33] : [b.x + 28, b.y + 80];
  const text: Pt = G.narrow ? [b.x + 54, b.y + 49] : [b.x + 12, b.y + 118];
  const pips: Pt = G.narrow ? [b.x + b.w - 60, b.y + 45] : [b.x + 60, b.y + 80];

  return (
    <g className={`av-lamp ${light}`}>
      <g className="av-solid">
        <Drawn pts={rectPts(b.x, b.y, b.w, b.h)} seed={SEEDS[lamp]} />
      </g>
      <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={5} className="av-ghost" />
      <text x={G.narrow ? b.x + 54 : b.x + 12} y={b.y + 24} className="s-title">
        {m.lamps[lamp]}
      </text>
      <text x={G.narrow ? b.x + b.w - 12 : b.x + 12} y={G.narrow ? b.y + 24 : b.y + 42} textAnchor={G.narrow ? "end" : "start"} className="s-lab">
        {m.homes[lamp]}
      </text>

      <circle cx={bulb[0]} cy={bulb[1]} r={13} className="av-bulb" />
      <path d={xmark(bulb[0], bulb[1], 6)} className="s-x av-cross" />

      {/* los tres chequeos seguidos que hacen falta para la alerta */}
      {lamp === "chequeos" &&
        Array.from({ length: FAILURE_THRESHOLD }, (_, k) => (
          <circle key={k} cx={pips[0] + k * 16} cy={pips[1]} r={5} className={k < s.probes ? "av-pip on" : "av-pip"} />
        ))}

      {rows.map((row, k) => (
        <text key={k} x={text[0]} y={text[1] + k * 16} className={mono ? "av-say mono" : "av-say"}>
          {row}
        </text>
      ))}
    </g>
  );
}

function Scene({ G, s, label }: { G: Geo; s: BoardState; label: string }) {
  const { viewBox, vb } = frame(G.W, G.H, G.M);
  const sel = s.changed ? G.lamps[s.changed] : null;

  return (
    <svg className={`ink ${G.narrow ? "geo-n" : "geo-w"}`} viewBox={viewBox} role="img" aria-label={label}>
      <Paper vb={vb} step={20} />
      {([
        ["inside", G.inside],
        ["outside", G.outside],
      ] as const).map(([id, g]) => (
        <g key={id}>
          <text x={g.at[0]} y={g.at[1]} className="s-headtxt">
            {m.groups[id]}
          </text>
          <path d={`M${g.rule[0][0]} ${g.rule[0][1]}L${g.rule[1][0]} ${g.rule[1][1]}`} className="s-bracket" />
        </g>
      ))}
      {LAMPS.map((lamp) => (
        <LampView key={lamp} G={G} lamp={lamp} s={s} />
      ))}
      {/* la luz que acaba de cambiar */}
      {sel && (
        <g style={{ pointerEvents: "none" }}>
          <SelBox x={sel.x - 5} y={sel.y - 5} w={sel.w + 10} h={sel.h + 10} />
        </g>
      )}
    </svg>
  );
}

/** Figura: cinco cosas que se rompen y cuatro vigías; cada rotura la ve otro, y a otro tiempo */
export function AvisaTablero({ name, wide, label, caption }: FigureProps) {
  const [what, setWhat] = useState<Break>("falla");
  const [moment, setMoment] = useState(0);
  const s = boardAt(what, moment);

  function pick(b: Break) {
    if (b === what) return;
    setWhat(b);
    setMoment(0);
  }

  return (
    <FigureFrame name={name} wide={wide}>
      <Choice name={m.pick} label={m.pickLabel} options={BREAKS} value={what} text={m.breaks} onChange={pick} />
      <div className="fig-canvas">
        <Scene G={WIDE} s={s} label={label} />
        <Scene G={NARROW} s={s} label={label} />
        <div className="av-out av-when" data-on={s.seen}>
          <p className="av-kicker">{m.when.title}</p>
          <p>{s.seen ? m.when.seen[what] : m.when.notYet}</p>
        </div>
        <Marks />
      </div>
      <div className="fig-foot">
        <Stepper count={MOMENTS[what]} index={moment} label={rich(m.moments[what][moment])} onChange={setMoment} />
        {caption && <figcaption className="fig-small">{caption}</figcaption>}
      </div>
    </FigureFrame>
  );
}
