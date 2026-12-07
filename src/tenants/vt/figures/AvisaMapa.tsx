"use client";

import { useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { copy } from "../messages";
import { mapAfter, PIECES, type Box as BoxName, type Edge, type Piece } from "./avisa";
import { Choice, inset, line, mid, tip, type Box, type Span } from "./AvisaParts";
import { frame, rectPts, xmark, type Pt } from "./ink";
import { Drawn, FigureFrame, Marks, Paper, type FigureProps } from "./parts";

const m = copy.figures.avisaMapa;

const SEEDS: Record<BoxName, number> = { servidor: 1731, monitor: 1732, relay: 1733 };

/* ---------- dibujo ---------- */

type Lab = { at: Pt; anchor: "middle" | "start" };

type Geo = {
  narrow: boolean;
  M: number;
  W: number;
  H: number;
  /** El recuadro de la red de casa, su rótulo y la etiqueta de internet y luz */
  house: Box;
  houseLab: Pt;
  tag: Box;
  outLab: Pt;
  boxes: Record<BoxName, Box>;
  you: Box;
  youSub: Pt;
  edges: Record<Edge, Span>;
  labs: Record<Edge, Lab>;
};

const WIDE: Geo = {
  narrow: false,
  M: 20,
  W: 720,
  H: 224,
  house: { x: 0, y: 0, w: 460, h: 224 },
  houseLab: [14, 23],
  tag: { x: 340, y: 8, w: 108, h: 24 },
  outLab: [552, 23],
  boxes: {
    servidor: { x: 14, y: 78, w: 148, h: 84 },
    monitor: { x: 282, y: 78, w: 164, h: 84 },
    relay: { x: 552, y: 78, w: 168, h: 84 },
  },
  you: { x: 581, y: 192, w: 70, h: 30 },
  youSub: [661, 211],
  edges: {
    resultados: [
      [162, 104],
      [282, 104],
    ],
    chequeos: [
      [282, 138],
      [162, 138],
    ],
    alertas: [
      [446, 104],
      [552, 104],
    ],
    latido: [
      [446, 138],
      [552, 138],
    ],
    mensaje: [
      [616, 162],
      [616, 192],
    ],
  },
  labs: {
    resultados: { at: [222, 95], anchor: "middle" },
    chequeos: { at: [222, 157], anchor: "middle" },
    alertas: { at: [505, 95], anchor: "middle" },
    latido: { at: [505, 157], anchor: "middle" },
    mensaje: { at: [627, 181], anchor: "start" },
  },
};

const NARROW: Geo = {
  narrow: true,
  M: 12,
  W: 380,
  H: 404,
  house: { x: 0, y: 0, w: 380, h: 226 },
  houseLab: [12, 22],
  tag: { x: 262, y: 7, w: 106, h: 24 },
  outLab: [12, 256],
  boxes: {
    servidor: { x: 12, y: 40, w: 356, h: 56 },
    monitor: { x: 12, y: 156, w: 356, h: 56 },
    relay: { x: 12, y: 272, w: 356, h: 56 },
  },
  you: { x: 155, y: 372, w: 70, h: 30 },
  youSub: [235, 391],
  edges: {
    resultados: [
      [110, 96],
      [110, 156],
    ],
    chequeos: [
      [250, 156],
      [250, 96],
    ],
    alertas: [
      [110, 212],
      [110, 272],
    ],
    latido: [
      [250, 212],
      [250, 272],
    ],
    mensaje: [
      [190, 328],
      [190, 372],
    ],
  },
  labs: {
    resultados: { at: [121, 130], anchor: "start" },
    chequeos: { at: [261, 130], anchor: "start" },
    alertas: { at: [121, 256], anchor: "start" },
    latido: { at: [261, 256], anchor: "start" },
    mensaje: { at: [201, 354], anchor: "start" },
  },
};

/** Las dos geometrías, para comprobar que los rótulos entran */
export const MAPA_GEO = { wide: WIDE, narrow: NARROW };

/** Algo del dibujo que se puede sacar tocándolo (o con Enter) */
function Hit({ gone, name, onToggle, children }: { gone: boolean; name: string; onToggle: () => void; children: ReactNode }) {
  function onKeyDown(e: KeyboardEvent<SVGGElement>) {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    onToggle();
  }
  return (
    <g className={gone ? "av-hit av-box gone" : "av-hit av-box"} role="button" tabIndex={0} aria-pressed={gone} aria-label={m.hit(name, gone)} onClick={onToggle} onKeyDown={onKeyDown}>
      {children}
    </g>
  );
}

function Scene({ G, piece, run, label, onPick }: { G: Geo; piece: Piece; run: number; label: string; onPick: (p: Piece) => void }) {
  const { viewBox, vb } = frame(G.W, G.H, G.M);
  const s = mapAfter(piece);
  const { house, tag, you } = G;
  const toggle = (p: Piece) => onPick(piece === p ? "nada" : p);

  const edge = (id: Edge, i: number) => {
    const span = inset(G.edges[id], 3, 3);
    const c = mid(span);
    const lab = G.labs[id];
    const state = s.dead.includes(id) ? "dead" : s.news.includes(id) ? "news" : "";
    return (
      <g key={id} className={`av-edge ${state}`.trim()}>
        <path d={line(span)} className="av-shaft" />
        <path d={tip(span)} className="av-tip" />
        <circle cx={c[0]} cy={c[1]} r={7} className="s-fill av-cut" />
        <path d={xmark(c[0], c[1], 4.5)} className="s-x av-cut" />
        <text x={lab.at[0]} y={lab.at[1]} textAnchor={lab.anchor} className="s-lab av-edgelab">
          {m.edges[id]}
        </text>
        {state === "news" && run > 0 && (
          <circle
            key={`${run}-${piece}`}
            cx={span[0][0]}
            cy={span[0][1]}
            r={4.5}
            className="av-dot"
            style={{ "--av-dx": `${span[1][0] - span[0][0]}px`, "--av-dy": `${span[1][1] - span[0][1]}px`, animationDelay: `${i * 0.25}s` } as CSSProperties}
          />
        )}
      </g>
    );
  };

  const box = (id: BoxName) => {
    const b = G.boxes[id];
    return (
      <Hit key={id} gone={s.gone.includes(id)} name={m.pieces[id]} onToggle={() => toggle(id)}>
        <g className="av-solid">
          <Drawn pts={rectPts(b.x, b.y, b.w, b.h)} seed={SEEDS[id]} />
        </g>
        <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={5} className="av-ghost" />
        <text x={b.x + 12} y={b.y + 24} className="s-title">
          {m.boxes[id].title}
        </text>
        <text x={b.x + 12} y={b.y + 42} className="s-lab">
          {m.boxes[id].sub}
        </text>
      </Hit>
    );
  };

  return (
    <svg className={`ink ${G.narrow ? "geo-n" : "geo-w"}`} viewBox={viewBox} role="group" aria-label={label}>
      <Paper vb={vb} step={20} />

      {/* la red de casa: lo de adentro se atenúa cuando se corta internet o la luz */}
      <rect x={house.x} y={house.y} width={house.w} height={house.h} rx={8} className={s.house ? "av-house cut" : "av-house"} />
      <text x={G.houseLab[0]} y={G.houseLab[1]} className="s-headtxt">
        {m.house}
      </text>
      <text x={G.outLab[0]} y={G.outLab[1]} className="s-headtxt">
        {m.outside}
      </text>
      <Hit gone={s.house} name={m.pieces.casa} onToggle={() => toggle("casa")}>
        <rect x={tag.x} y={tag.y} width={tag.w} height={tag.h} rx={12} className="av-tag" />
        <text x={tag.x + tag.w / 2} y={tag.y + 16} textAnchor="middle" className="s-lab av-tagt">
          {m.power}
        </text>
      </Hit>

      <g className={s.house ? "av-inside dim" : "av-inside"}>
        {box("servidor")}
        {box("monitor")}
        {edge("resultados", 0)}
        {edge("chequeos", 0)}
      </g>
      {edge("alertas", 0)}
      {edge("latido", 0)}
      {box("relay")}
      {edge("mensaje", 1)}

      {/* vos, del otro lado del chat */}
      <rect x={you.x} y={you.y} width={you.w} height={you.h} rx={15} className="av-you" />
      <text x={you.x + you.w / 2} y={you.y + 19.5} textAnchor="middle" className="s-title">
        {m.you.title}
      </text>
      <text x={G.youSub[0]} y={G.youSub[1]} className="s-lab">
        {m.you.sub}
      </text>
    </svg>
  );
}

/** Figura: quién vigila a quién, y qué pasa cuando sacás una pieza del mapa */
export function AvisaMapa({ name, wide, label, caption }: FigureProps) {
  const [piece, setPiece] = useState<Piece>("nada");
  /** Cuenta los gestos del lector: el punto viaja solo después del primero */
  const [run, setRun] = useState(0);

  function pick(p: Piece) {
    setPiece(p);
    setRun((n) => n + 1);
  }

  return (
    <FigureFrame name={name} wide={wide}>
      <Choice name={m.pick} label={m.pickLabel} options={PIECES} value={piece} text={m.pieces} onChange={pick} />
      <div className="fig-canvas">
        <Scene G={WIDE} piece={piece} run={run} label={label} onPick={pick} />
        <Scene G={NARROW} piece={piece} run={run} label={label} onPick={pick} />
        <div className="av-out av-two av-even" aria-live="polite">
          {piece === "nada" ? (
            <p className="av-all">{m.all}</p>
          ) : (
            <>
              <div className="av-block">
                <p className="av-kicker">{m.who}</p>
                <p>{m.results[piece].who}</p>
              </div>
              <div className="av-block">
                <p className="av-kicker">{m.blind}</p>
                <p>{m.results[piece].blind}</p>
              </div>
            </>
          )}
        </div>
        <Marks />
      </div>
      <div className="fig-foot">{caption && <figcaption className="fig-small">{caption}</figcaption>}</div>
    </FigureFrame>
  );
}
