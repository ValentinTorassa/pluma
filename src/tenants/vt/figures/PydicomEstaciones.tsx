"use client";

import { useEffect, useId, useState, type KeyboardEvent } from "react";
import { copy } from "../messages";
import { frame } from "./ink";
import { FigureFrame, Marks, Paper, tr, type FigureProps } from "./parts";
import {
  DATED,
  dateOfDay,
  dayOf,
  dmy,
  hasFix,
  NEXT_POINT,
  reached,
  READ_LABEL,
  SPAN,
  STATIONS,
  stepDay,
  versionAt,
  type Branch,
} from "./pydicom";
import { rich } from "./rich";
import { STILL, usePlayClock } from "./sim";

const m = copy.figures.pydicomEstaciones;

const BRANCH_ROWS: Branch[] = ["unstable", "testing", "stable"];
const LAST = DATED.length - 1;
const DAYS = DATED.map((s) => dayOf(s.date));

/* ---------- el recorrido: función pura del tiempo ---------- */

/** Lo que dura «Recorrer», en estaciones: un tramo por estación con fecha y uno más, de espera en la cola */
export const JOURNEY = LAST + 1;

/** Segundos por tramo */
const PER_STATION = 0.9;

/** El día que muestra el recorrido cuando lleva `u` tramos: parejo entre estaciones, como el dibujo */
export function journeyDay(u: number): number {
  if (u <= 0) return 0;
  if (u >= JOURNEY) return SPAN;
  const i = Math.floor(u);
  const from = DAYS[i];
  const to = i < LAST ? DAYS[i + 1] : SPAN;
  return Math.round(from + (to - from) * (u - i));
}

/** Dónde está el parche sobre la línea, en estaciones: entre dos, según los días que pasaron. No sigue después de la última con fecha. */
export function posOf(day: number): number {
  if (day >= DAYS[LAST]) return LAST;
  let i = 0;
  while (day >= DAYS[i + 1]) i++;
  return i + (day - DAYS[i]) / (DAYS[i + 1] - DAYS[i]);
}

/** La oración de abajo: la de la última estación alcanzada, o la del día de la lectura */
export function resultFor(day: number): string {
  if (day >= SPAN) return m.today(READ_LABEL, versionAt("stable", dateOfDay(day)));
  return m.results[DATED[reached(day) - 1].id as keyof typeof m.results];
}

/* ---------- dibujo ---------- */

type Geo = {
  narrow: boolean;
  M: number;
  W: number;
  H: number;
  /** La línea: dónde está la primera estación y cuánto hay hasta la siguiente */
  line: { x: number; y: number; step: number };
  /** Las tres filas de ramas */
  rows: { x: number; y: number; step: number; ver: number; tag: number; tagW: number; head: number };
};

const WIDE: Geo = {
  narrow: false,
  M: 20,
  W: 720,
  H: 304,
  line: { x: 44, y: 104, step: 63.2 },
  rows: { x: 44, y: 244, step: 24, ver: 300, tag: 440, tagW: 104, head: 214 },
};

const NARROW: Geo = {
  narrow: true,
  M: 12,
  W: 380,
  H: 478,
  line: { x: 20, y: 22, step: 28 },
  rows: { x: 12, y: 414, step: 26, ver: 186, tag: 268, tagW: 100, head: 372 },
};

/** Las dos geometrías, para comprobar que las once estaciones y los rótulos entran */
export const ESTACIONES_GEO = { wide: WIDE, narrow: NARROW };

/** En la angosta las estaciones sin fecha van separadas de las demás, y el point release lleva una nota debajo */
export function stationAt(G: Geo, i: number): number {
  const { x, y, step } = G.line;
  if (!G.narrow) return x + i * step;
  return y + i * step + (i > LAST ? 22 : 0) + (i > LAST + 2 ? 12 : 0);
}

function Branches({ G, day }: { G: Geo; day: number }) {
  const iso = dateOfDay(day);
  const { rows } = G;
  return (
    <g>
      <text x={rows.x} y={rows.head} className="s-title">
        {m.output(dmy(iso), day)}
      </text>
      {G.narrow ? (
        <text x={rows.x} y={rows.head + 16} className="s-lab">
          {m.branchesTitle}
        </text>
      ) : (
        <text x={G.W - rows.x} y={rows.head} textAnchor="end" className="s-lab">
          {m.branchesTitle}
        </text>
      )}
      {BRANCH_ROWS.map((branch, k) => {
        const y = rows.y + k * rows.step;
        const version = versionAt(branch, iso);
        const state = hasFix(version) ? "fixed" : "vulnerable";
        return (
          <g key={branch}>
            <text x={rows.x} y={y} className="pd-branch">
              {m.branches[branch]}
            </text>
            <text x={rows.ver} y={y} className="pd-ver snap">
              {version}
            </text>
            <rect x={rows.tag} y={y - 14} width={rows.tagW} height={20} rx={3} className={`pd-tag ${state}`} />
            <text x={rows.tag + rows.tagW / 2} y={y} textAnchor="middle" className={`pd-tagt ${state}`}>
              {m.states[state]}
            </text>
          </g>
        );
      })}
    </g>
  );
}

function WideScene({ G, day, moving, label }: { G: Geo; day: number; moving: boolean; label: string }) {
  const { viewBox, vb } = frame(G.W, G.H, G.M);
  const { y } = G.line;
  const n = reached(day);
  const x = (i: number) => stationAt(G, i);
  const pos = posOf(day);
  const still = moving ? STILL : undefined;
  const pendFrom = x(LAST + 1) - 26;
  const pendTo = x(STATIONS.length - 1) + 26;

  return (
    <svg className="ink geo-w" viewBox={viewBox} role="img" aria-label={label}>
      <Paper vb={vb} step={20} />

      {/* lo que falta: tres estaciones sin fecha */}
      <path d={`M${pendFrom} 44v-6H${pendTo}v6`} className="s-guide" />
      <text x={(pendFrom + pendTo) / 2} y={30} textAnchor="middle" className="s-lab">
        {m.pending(READ_LABEL)}
      </text>

      <path d={`M${x(0)} ${y}H${x(STATIONS.length - 1)}`} className="s-guide" />
      <path
        d={`M0 0H${x(LAST) - x(0)}`}
        className={`s-ruler${moving ? "" : " quick"}`}
        style={{ ...still, transform: `${tr(x(0), y)} scaleX(${pos / LAST})`, transformOrigin: "0 0" }}
      />

      {/* cuántos días pasaron entre una estación y la siguiente */}
      {DATED.slice(1).map((s, i) => (
        <text key={s.id} x={(x(i) + x(i + 1)) / 2} y={y - 10} textAnchor="middle" className="s-tick">
          {m.days(DAYS[i + 1] - DAYS[i])}
        </text>
      ))}

      {STATIONS.map((s, i) => {
        const up = i % 2 === 0;
        const on = i < n;
        const nameY = up ? y - 46 : y + 35;
        return (
          <g key={s.id} className={`pd-st${on ? " on" : ""}${s.date ? "" : " pend"}`}>
            <path d={up ? `M${x(i)} ${y - 26}V${y - 8}` : `M${x(i)} ${y + 8}V${y + 23}`} className="pd-lead" />
            <text x={x(i)} y={nameY} textAnchor="middle" className="pd-stn">
              {m.stations[s.id].short}
            </text>
            {s.date && (
              <text x={x(i)} y={nameY + 15} textAnchor="middle" className="s-tick">
                {dmy(s.date)}
              </text>
            )}
            {s.inferred && (
              <text x={x(i)} y={nameY + 29} textAnchor="middle" className="s-tick">
                {m.inferred}
              </text>
            )}
            {s.id === "point" &&
              m.point(NEXT_POINT.version, dmy(NEXT_POINT.date)).map((text, k) => (
                <text key={text} x={x(i)} y={nameY + 15 + k * 14} textAnchor="middle" className="s-tick">
                  {text}
                </text>
              ))}
            <circle cx={x(i)} cy={y} r={6} className="pd-stop" />
          </g>
        );
      })}

      {/* el parche */}
      <g className={moving ? undefined : "quick"} style={{ ...still, transform: tr(x(0) + pos * G.line.step, y) }}>
        <circle r={10} className="pd-ring" />
        <circle r={4.5} className="s-req" />
      </g>

      <Branches G={G} day={day} />
    </svg>
  );
}

function NarrowScene({ G, day, moving, label }: { G: Geo; day: number; moving: boolean; label: string }) {
  const { viewBox, vb } = frame(G.W, G.H, G.M);
  const { x } = G.line;
  const n = reached(day);
  const y = (i: number) => stationAt(G, i);
  const pos = posOf(day);
  const still = moving ? STILL : undefined;
  const right = G.W - 12;

  return (
    <svg className="ink geo-n" viewBox={viewBox} role="img" aria-label={label}>
      <Paper vb={vb} step={20} />
      <path d={`M${x} ${y(0)}V${y(STATIONS.length - 1)}`} className="s-guide" />
      <path
        d={`M0 0V${y(LAST) - y(0)}`}
        className={`s-ruler${moving ? "" : " quick"}`}
        style={{ ...still, transform: `${tr(x, y(0))} scaleY(${pos / LAST})`, transformOrigin: "0 0" }}
      />
      <text x={x + 18} y={y(LAST) + 30} className="s-lab">
        {m.pending(READ_LABEL)}
      </text>

      {STATIONS.map((s, i) => (
        <g key={s.id} className={`pd-st${i < n ? " on" : ""}${s.date ? "" : " pend"}`}>
          <text x={x + 18} y={y(i) + 4} className="pd-stn">
            {m.stations[s.id].name}
          </text>
          {s.date && (
            <text x={right} y={y(i) + 4} textAnchor="end" className="s-tick">
              {`${dmy(s.date)} · ${m.dayN(dayOf(s.date))}`}
            </text>
          )}
          {s.inferred && (
            <text x={right} y={y(i) + 17} textAnchor="end" className="s-tick">
              {m.inferred}
            </text>
          )}
          {s.id === "point" && (
            <text x={x + 18} y={y(i) + 18} className="s-tick">
              {m.pointLine(NEXT_POINT.version, dmy(NEXT_POINT.date))}
            </text>
          )}
          <circle cx={x} cy={y(i)} r={5.5} className="pd-stop" />
        </g>
      ))}

      <g className={moving ? undefined : "quick"} style={{ ...still, transform: tr(x, y(0) + pos * G.line.step) }}>
        <circle r={9.5} className="pd-ring" />
        <circle r={4.5} className="s-req" />
      </g>

      <Branches G={G} day={day} />
    </svg>
  );
}

/** Figura: las once estaciones del parche con sus fechas, y qué pydicom instala cada rama de Debian ese día */
export function PydicomEstaciones({ name, wide, label, caption }: FigureProps) {
  const [day, setDay] = useState(SPAN);
  const [played, setPlayed] = useState(false);
  const { t, playing, reduced, canvas, play, toggle, reset } = usePlayClock(0);
  const inputId = useId();
  // con reduced motion el reloj salta de a un segundo: una estación por salto
  const u = reduced ? t : t / PER_STATION;
  const shownDay = playing ? journeyDay(u) : day;
  const iso = dateOfDay(shownDay);

  // al llegar al día de la lectura el reloj se detiene (el control ya quedó en ese día)
  useEffect(() => {
    if (playing && u >= JOURNEY) toggle();
  }, [playing, u, toggle]);

  function run() {
    setPlayed(true);
    setDay(SPAN);
    reset(0);
    if (!playing) play();
  }

  function scrub(next: number) {
    if (playing) toggle();
    setDay(next);
  }

  /** Con el teclado, las flechas saltan de estación en estación */
  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    const dir = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0;
    if (!dir) return;
    scrub(stepDay(shownDay, dir));
    e.preventDefault();
  }

  return (
    <FigureFrame name={name} wide={wide}>
      <div className="fig-canvas" ref={canvas}>
        <WideScene G={WIDE} day={shownDay} moving={playing} label={label} />
        <NarrowScene G={NARROW} day={shownDay} moving={playing} label={label} />
        <Marks />
      </div>
      <div className="fig-foot">
        <div className="scrub">
          <label htmlFor={inputId}>{m.when}</label>
          <input
            type="range"
            id={inputId}
            min={0}
            max={SPAN}
            step={1}
            value={shownDay}
            aria-valuetext={m.valueText(dmy(iso), shownDay)}
            onChange={(e) => scrub(Number(e.target.value))}
            onKeyDown={onKey}
          />
          <output htmlFor={inputId}>{m.output(dmy(iso), shownDay)}</output>
        </div>
        <div className="sim-controls">
          <button type="button" className="plain" onClick={run}>
            {played ? `↺ ${m.again}` : `▶ ${m.play}`}
          </button>
        </div>
        <p className="fig-result" aria-live="polite">
          {rich(resultFor(shownDay))}
        </p>
        {caption && <figcaption className="fig-small">{caption}</figcaption>}
      </div>
    </FigureFrame>
  );
}
