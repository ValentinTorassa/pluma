"use client";

import { useState, type KeyboardEvent } from "react";
import { copy } from "../messages";
import { frame, sheetPts, type Pt } from "./ink";
import { Drawn, FigureFrame, Glyph, Marks, Paper, tr, type FigureProps } from "./parts";
import { rich } from "./rich";
import { abbr, EXAMPLE, keySlot, META, metaRequest, viewPath, viewRequest, wrapWords } from "./secretshare";
import { InkButton, Lines, monoWidth, path, Run, shown, Tab, Wire, type Box } from "./SecretshareParts";
import { Stepper } from "./Stepper";

const m = copy.figures.secretshareLink;
const page = copy.figures.secretsharePagina;

/* ---------- el modelo ---------- */

/** Pegar el link, pedir la página, sacar la clave de la barra y preguntar si el secreto sigue vivo */
export const STEPS = m.steps.length;

export type LinkPart = keyof typeof m.parts;
export const PARTS: LinkPart[] = ["path", "id", "key"];

/** El id y la clave, abreviados como en el ejemplo de la propia página */
export const ID = abbr(EXAMPLE.id, 4);
export const KEY = abbr(EXAMPLE.key, 4);
/** Lo que se lee en la barra de cada parte del link */
export const PART_TEXT: Record<LinkPart, string> = { path: "/s/", id: ID, key: `#${KEY}` };

export type LinkState = {
  /** La clave sigue en la barra de direcciones */
  keyInBar: boolean;
  /** El navegador ya pidió la página: el fragmento se quedó de este lado */
  asked: boolean;
  /** Los pedidos que le llegaron al servidor hasta este paso, en orden */
  requests: string[];
  /** La página supo que el secreto sigue vivo y muestra el botón */
  ready: boolean;
};

export function stateAt(step: number): LinkState {
  const s = Math.max(0, Math.min(STEPS - 1, step));
  const requests: string[] = [];
  if (s >= 1) requests.push(viewRequest(ID));
  if (s >= 3) requests.push(metaRequest(ID));
  return { keyInBar: s < 2, asked: s >= 1, requests, ready: s >= 3 };
}

/** Lo que contesta /meta, con los valores sin mostrar */
export const META_ANSWER = `${META.status} {"${META.answer[0]}": true, …}`;

/* ---------- dibujo ---------- */

type Geo = {
  narrow: boolean;
  M: number;
  W: number;
  H: number;
  tab: Box;
  bar: Box;
  /** Dónde empieza el link adentro de la barra */
  linkX: number;
  memory: Box;
  /** Dónde queda la clave cuando la página la guarda */
  keyHome: Pt;
  history: Pt;
  title: Pt;
  button: Box;
  lede: Pt;
  ledeMax: number;
  /** La línea punteada de la red y su rótulo */
  net: readonly [Pt, Pt];
  netLab: Pt;
  netAnchor: "start" | "middle";
  pageWire: readonly [Pt, Pt];
  metaWire: readonly [Pt, Pt];
  server: Box;
  serverMax: number;
  rows: readonly [Pt, Pt, Pt];
  note: Pt;
  noteAnchor: "start" | "end";
};

const WIDE: Geo = {
  narrow: false,
  M: 20,
  W: 720,
  H: 252,
  tab: { x: 0, y: 0, w: 436, h: 252 },
  bar: { x: 14, y: 42, w: 408, h: 38 },
  linkX: 52,
  memory: { x: 14, y: 94, w: 408, h: 58 },
  keyHome: [118, 120],
  history: [26, 176],
  title: [26, 202],
  button: { x: 26, y: 212, w: 132, h: 28 },
  lede: [172, 223],
  ledeMax: 36,
  net: [
    [476, 26],
    [476, 252],
  ],
  netLab: [476, 16],
  netAnchor: "middle",
  pageWire: [
    [436, 61],
    [516, 61],
  ],
  metaWire: [
    [436, 226],
    [516, 226],
  ],
  server: { x: 516, y: 0, w: 204, h: 252 },
  serverMax: 18,
  rows: [
    [528, 72],
    [528, 98],
    [528, 114],
  ],
  note: [528, 144],
  noteAnchor: "start",
};

const NARROW: Geo = {
  narrow: true,
  M: 12,
  W: 380,
  H: 444,
  tab: { x: 0, y: 0, w: 380, h: 286 },
  bar: { x: 12, y: 42, w: 356, h: 38 },
  linkX: 50,
  memory: { x: 12, y: 94, w: 356, h: 58 },
  keyHome: [116, 120],
  history: [24, 176],
  title: [24, 202],
  button: { x: 24, y: 212, w: 132, h: 28 },
  lede: [24, 260],
  ledeMax: 52,
  net: [
    [0, 313],
    [380, 313],
  ],
  netLab: [12, 308],
  netAnchor: "start",
  pageWire: [
    [120, 286],
    [120, 340],
  ],
  metaWire: [
    [270, 286],
    [270, 340],
  ],
  server: { x: 0, y: 340, w: 380, h: 104 },
  serverMax: 40,
  rows: [
    [12, 390],
    [12, 410],
    [12, 426],
  ],
  note: [368, 390],
  noteAnchor: "end",
};

/** Las dos geometrías, para comprobar que los rótulos entran en sus cajas */
export const LINK_GEO = { wide: WIDE, narrow: NARROW };

/** La barra va en mono de 15 px; el aire de cada parte */
const BAR_PX = 15;
const PART_PAD = 3;
/** Las cajas se pisan un poco: así el link se lee de corrido y cada parte conserva su aire al elegirla */
const PART_OVERLAP = 3;
const PART_H = 26;

/** La caja de cada parte del link, una pegada a la otra */
export function partBoxes(x: number, y: number): Record<LinkPart, Box> {
  let at = x;
  const out = {} as Record<LinkPart, Box>;
  for (const part of PARTS) {
    const w = monoWidth(PART_TEXT[part].length, BAR_PX) + 2 * PART_PAD;
    out[part] = { x: at, y, w, h: PART_H };
    at += w - PART_OVERLAP;
  }
  return out;
}

function Scene({ G, s, step, part, label, onPick }: { G: Geo; s: LinkState; step: number; part: LinkPart; label: string; onPick: (p: LinkPart) => void }) {
  const { viewBox, vb } = frame(G.W, G.H, G.M);
  const { tab, bar, memory, server } = G;
  const boxes = partBoxes(G.linkX, bar.y + (bar.h - PART_H) / 2);
  const title = wrapWords(m.server, G.serverMax);

  function onKeyDown(e: KeyboardEvent<SVGGElement>, p: LinkPart) {
    if (e.key === "Enter" || e.key === " ") {
      onPick(p);
      e.preventDefault();
      return;
    }
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const next = PARTS[(PARTS.indexOf(p) + (e.key === "ArrowRight" ? 1 : PARTS.length - 1)) % PARTS.length];
    onPick(next);
    e.currentTarget.parentElement?.querySelector<SVGGElement>(`[data-part="${next}"]`)?.focus();
    e.preventDefault();
  }

  return (
    <svg className={`ink ${G.narrow ? "geo-n" : "geo-w"}`} viewBox={viewBox} role="group" aria-label={label}>
      <Paper vb={vb} step={20} />

      {/* la red y los dos pedidos */}
      <path d={path(...G.net)} className="s-guide" />
      <text x={G.netLab[0]} y={G.netLab[1]} textAnchor={G.netAnchor} className="s-lab">
        {m.net}
      </text>
      <Wire a={G.pageWire[0]} b={G.pageWire[1]} on={s.asked} />
      <Wire a={G.metaWire[0]} b={G.metaWire[1]} on={s.ready} both />

      {/* la pestaña: la barra, la memoria de la pestaña y lo que muestra la página */}
      <Tab b={tab} title={m.browser} seed={2911}>
        <rect x={bar.x} y={bar.y} width={bar.w} height={bar.h} rx={9} className="ss-bar" />
        <Glyph name="globe" x={bar.x + 12} y={bar.y + bar.h / 2 - 8} />
        <rect x={memory.x} y={memory.y} width={memory.w} height={memory.h} rx={5} className="sd-ghost" />
        <text x={memory.x + 12} y={memory.y + 19} className="s-lab">
          {m.memory}
        </text>
        <text x={memory.x + 12} y={G.keyHome[1] + 18} className="ss-val" style={shown(!s.keyInBar)}>
          {keySlot(ID)}
        </text>
        <text x={boxes.key.x + boxes.key.w + 10} y={bar.y + bar.h / 2 + 4} className="t-ink" style={shown(step === 1)}>
          {m.stays}
        </text>
        <text x={G.history[0]} y={G.history[1]} className="s-lab" style={shown(!s.keyInBar)}>
          {m.history}
          <tspan className="ss-val" dx={6}>
            {viewPath(ID)}
          </tspan>
        </text>
        <g style={shown(s.ready)}>
          <text x={G.title[0]} y={G.title[1]} className="s-title">
            {page.states.ready.title}
          </text>
          <InkButton b={G.button} text={page.reveal} />
          <Lines x={G.lede[0]} y={G.lede[1]} lines={wrapWords(page.states.ready.lede, G.ledeMax)} className="s-lab" />
        </g>

        {/* las tres partes del link: se eligen con el mouse, el dedo o las flechas */}
        <g role="radiogroup" aria-label={m.bar}>
          {PARTS.map((p) => {
            const b = boxes[p];
            const moved = p === "key" && !s.keyInBar;
            const shownText = moved ? KEY : PART_TEXT[p];
            return (
              <g
                key={p}
                className={`ss-seg ${p}${part === p ? " sel" : ""}`}
                role="radio"
                aria-checked={part === p}
                aria-label={m.partLabel(PART_TEXT[p], m.parts[p].name)}
                tabIndex={part === p ? 0 : -1}
                data-part={p}
                style={{ transform: moved ? tr(G.keyHome[0] - b.x, G.keyHome[1] - b.y) : "none" }}
                onClick={() => onPick(p)}
                onKeyDown={(e) => onKeyDown(e, p)}
              >
                <rect x={b.x} y={b.y} width={monoWidth(shownText.length, BAR_PX) + 2 * PART_PAD} height={b.h} rx={5} />
                <text x={b.x + PART_PAD} y={b.y + 18} textLength={monoWidth(shownText.length, BAR_PX)}>
                  {shownText}
                </text>
              </g>
            );
          })}
        </g>
      </Tab>

      {/* el servidor: la lista de lo que le llegó */}
      <Drawn pts={sheetPts(server.x, server.y, server.w, server.h, 14)} seed={2912} fold={14} />
      <Lines x={server.x + 12} y={server.y + 26} lines={title} lh={16} className="s-title" />
      <text x={G.rows[0][0]} y={G.rows[0][1]} className="s-lab" style={shown(!s.asked)}>
        {m.nothing}
      </text>
      <text x={G.rows[0][0]} y={G.rows[0][1]} className="ss-val" style={shown(s.asked)}>
        {s.requests[0] ?? viewRequest(ID)}
      </text>
      <g style={shown(s.ready)}>
        <text x={G.rows[1][0]} y={G.rows[1][1]} className="ss-val">
          {metaRequest(ID)}
        </text>
        <text x={G.rows[2][0]} y={G.rows[2][1]} className="ss-val ss-sub">
          {META_ANSWER}
        </text>
        <text x={G.note[0]} y={G.note[1]} textAnchor={G.noteAnchor} className="t-ink">
          {m.noKey}
        </text>
      </g>

      {step === 1 && <Run key="page" a={G.pageWire[0]} b={G.pageWire[1]} />}
      {step === 3 && <Run key="meta" a={G.metaWire[0]} b={G.metaWire[1]} />}
      {step === 3 && <Run key="alive" a={G.metaWire[1]} b={G.metaWire[0]} hollow delay={0.85} />}
    </svg>
  );
}

/** Figura: qué viaja cuando alguien abre el link, y dónde termina la clave */
export function SecretshareLink({ name, wide, label, caption }: FigureProps) {
  const [step, setStep] = useState(0);
  const [part, setPart] = useState<LinkPart>("key");
  const s = stateAt(step);
  return (
    <FigureFrame name={name} wide={wide}>
      <div className="fig-canvas">
        <Scene G={WIDE} s={s} step={step} part={part} label={label} onPick={setPart} />
        <Scene G={NARROW} s={s} step={step} part={part} label={label} onPick={setPart} />
        <div className="ss-out ss-part" aria-live="polite">
          <p className="ss-kicker">
            <code>{PART_TEXT[part]}</code>
            <span>{m.parts[part].name}</span>
          </p>
          <p className="ss-says">{m.parts[part].says}</p>
        </div>
        <Marks />
      </div>
      <div className="fig-foot">
        <Stepper count={STEPS} index={step} label={rich(m.steps[step])} onChange={setStep} />
        {caption && <figcaption className="fig-small">{caption}</figcaption>}
      </div>
    </FigureFrame>
  );
}
