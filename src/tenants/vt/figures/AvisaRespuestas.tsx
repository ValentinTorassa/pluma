"use client";

import { useState, type CSSProperties } from "react";
import { copy } from "../messages";
import { boardAfter, JOB_KEY, REPLIES, REPLY_CODE, reportLog, type Reply } from "./avisa";
import { along, Choice, inset, line, tip, type Box, type Span } from "./AvisaParts";
import { frame, rectPts, xmark, type Pt } from "./ink";
import { Drawn, FigureFrame, Marks, Paper, type FigureProps } from "./parts";
import { rich } from "./rich";

const m = copy.figures.avisaRespuestas;

/** Hasta dónde llega el aviso cuando el monitor no contesta */
const LOST_AT = 0.72;

/* ---------- dibujo ---------- */

type Geo = {
  narrow: boolean;
  M: number;
  W: number;
  H: number;
  job: Box;
  /** La clave del trabajo, dentro de su caja */
  key: Pt;
  keyAnchor: "start" | "end";
  jobSub: Pt;
  mon: Box;
  /** La fila del trabajo en el tablero */
  row: Box;
  /** El aviso que va y la respuesta que vuelve */
  go: Span;
  back: Span;
  goLab: Pt;
  backLab: Pt;
  labAnchor: "middle" | "start";
};

const WIDE: Geo = {
  narrow: false,
  M: 20,
  W: 720,
  H: 132,
  job: { x: 0, y: 16, w: 200, h: 100 },
  key: [12, 62],
  keyAnchor: "start",
  jobSub: [12, 82],
  mon: { x: 500, y: 0, w: 220, h: 132 },
  row: { x: 512, y: 74, w: 196, h: 44 },
  go: [
    [200, 48],
    [500, 48],
  ],
  back: [
    [500, 92],
    [200, 92],
  ],
  goLab: [350, 39],
  backLab: [350, 111],
  labAnchor: "middle",
};

const NARROW: Geo = {
  narrow: true,
  M: 12,
  W: 380,
  H: 290,
  job: { x: 0, y: 0, w: 380, h: 60 },
  key: [368, 24],
  keyAnchor: "end",
  jobSub: [12, 44],
  mon: { x: 0, y: 170, w: 380, h: 120 },
  row: { x: 12, y: 234, w: 356, h: 44 },
  go: [
    [120, 60],
    [120, 170],
  ],
  back: [
    [260, 170],
    [260, 60],
  ],
  goLab: [132, 119],
  backLab: [272, 119],
  labAnchor: "start",
};

/** Las dos geometrías, para comprobar que los rótulos entran en sus cajas */
export const RESPUESTAS_GEO = { wide: WIDE, narrow: NARROW };

type Tone = "ok" | "bad";

function Scene({ G, reply, run, label }: { G: Geo; reply: Reply; run: number; label: string }) {
  const { viewBox, vb } = frame(G.W, G.H, G.M);
  const board = boardAfter(reply);
  const tone: Tone = reply === "ok" ? "ok" : "bad";
  const { job, mon, row } = G;
  const go = inset(G.go, 3, 3);
  const back = inset(G.back, 3, 3);
  const lost = along(go, LOST_AT);
  const rowY = row.y + row.h / 2;
  const rowState = board.fresh ? "fresh" : board.listed ? "stale" : "missing";

  // el punto va; si lo rechazan vuelve por la otra flecha, y si no hay nadie se pierde a mitad de camino
  const end: Pt = board.up ? go[1] : lost;
  const dot = {
    "--av-dx": `${end[0] - go[0][0]}px`,
    "--av-dy": `${end[1] - go[0][1]}px`,
    "--av-mx": `${back[0][0] - go[0][0]}px`,
    "--av-my": `${back[0][1] - go[0][1]}px`,
    "--av-ex": `${back[1][0] - go[0][0]}px`,
    "--av-ey": `${back[1][1] - go[0][1]}px`,
  } as CSSProperties;

  return (
    <svg className={`ink ${G.narrow ? "geo-n" : "geo-w"}`} viewBox={viewBox} role="img" aria-label={label}>
      <Paper vb={vb} step={20} />

      {/* el trabajo, que avisa cómo le fue */}
      <Drawn pts={rectPts(job.x, job.y, job.w, job.h)} seed={1721} />
      <text x={job.x + 12} y={job.y + 24} className="s-title">
        {m.job.title}
      </text>
      <text x={G.key[0]} y={G.key[1]} textAnchor={G.keyAnchor} className="av-val">
        {JOB_KEY}
      </text>
      <text x={G.jobSub[0]} y={G.jobSub[1]} className="s-lab">
        {m.job.sub}
      </text>

      {/* el aviso que va */}
      <g className={board.up ? "av-edge" : "av-edge dead"}>
        <path d={line(go)} className="av-shaft" />
        <path d={tip(go)} className="av-tip" />
        <circle cx={lost[0]} cy={lost[1]} r={7} className="s-fill av-cut" />
        <path d={xmark(lost[0], lost[1], 4.5)} className="s-x-bad av-cut" />
      </g>
      <text x={G.goLab[0]} y={G.goLab[1]} textAnchor={G.labAnchor} className="s-lab">
        {m.push}
      </text>

      {/* la respuesta que vuelve */}
      <g className={`av-hop back cur ${tone}`} style={{ opacity: board.up ? 1 : 0 }}>
        <path d={line(back)} className="av-shaft" />
        <path d={tip(back)} className="av-tip" />
      </g>
      <text x={G.backLab[0]} y={G.backLab[1]} textAnchor={G.labAnchor} className={`av-code ${tone}`}>
        {m.codes[reply]}
      </text>

      {/* el monitor y la fila del trabajo en su tablero */}
      <g className={board.up ? "av-box" : "av-box gone"}>
        <g className="av-solid">
          <Drawn pts={rectPts(mon.x, mon.y, mon.w, mon.h)} seed={1722} />
        </g>
        <rect x={mon.x} y={mon.y} width={mon.w} height={mon.h} rx={5} className="av-ghost" />
        <text x={mon.x + 12} y={mon.y + 24} className="s-title">
          {m.monitor.title}
        </text>
        <text x={mon.x + 12} y={mon.y + 42} className="s-lab">
          {board.up ? m.monitor.sub : m.monitor.down}
        </text>
        <g className={`av-row ${rowState}`} style={{ opacity: board.up ? 1 : 0 }}>
          <rect x={row.x} y={row.y} width={row.w} height={row.h} rx={5} />
          <circle cx={row.x + 16} cy={rowY} r={6} />
          <text x={row.x + 30} y={rowY + 4} className="av-val">
            {JOB_KEY}
          </text>
          <text x={row.x + row.w - 10} y={rowY + 4} textAnchor="end" className="av-rowstate">
            {m.row[rowState]}
          </text>
        </g>
      </g>

      {run > 0 && (
        <circle
          key={`${run}-${reply}`}
          cx={go[0][0]}
          cy={go[0][1]}
          r={4.5}
          className={`av-dot ${reply === "ok" ? "" : reply === "none" ? "lost" : "bounce"}`.trim()}
          style={dot}
        />
      )}
    </svg>
  );
}

/** Figura: cuatro respuestas del monitor a un aviso, con la línea que queda en el log y lo que muestra el tablero */
export function AvisaRespuestas({ name, wide, label, caption }: FigureProps) {
  const [reply, setReply] = useState<Reply>("404");
  /** Cuenta los gestos del lector: el punto viaja solo después del primero */
  const [run, setRun] = useState(0);

  function pick(r: Reply) {
    setReply(r);
    setRun((n) => n + 1);
  }

  return (
    <FigureFrame name={name} wide={wide}>
      <Choice name={m.reply} label={m.replyLabel} options={REPLIES} value={reply} text={m.replies} onChange={pick} />
      <div className="fig-canvas">
        <Scene G={WIDE} reply={reply} run={run} label={label} />
        <Scene G={NARROW} reply={reply} run={run} label={label} />
        <div className="av-out av-log">
          <p className="av-kicker">{m.log}</p>
          <code>{reportLog(REPLY_CODE[reply])}</code>
          <p className="av-fixed">{m.exits}</p>
        </div>
        <Marks />
      </div>
      <div className="fig-foot">
        <p className="fig-result" aria-live="polite">
          {rich(m.results[reply])}
        </p>
        {caption && <figcaption className="fig-small">{caption}</figcaption>}
      </div>
    </FigureFrame>
  );
}
