"use client";

import { useEffect, useState } from "react";
import { copy } from "../messages";
import { frame, type Pt } from "./ink";
import { prefersReducedMotion } from "./motion";
import { FigureFrame, Marks, Node, Paper, tr, type FigureProps } from "./parts";
import { rich } from "./rich";
import { abbr, EXAMPLE, race, redisKey, storedValue, type HttpStatus, type PageState } from "./secretshare";
import { PageBody, Script, shown, Tab, Wire, type Box, type ScriptRun } from "./SecretshareParts";
import { lerp, STILL, usePlayClock } from "./sim";

const m = copy.figures.secretshareCarrera;
const page = copy.figures.secretsharePagina;

/* ---------- el modelo ---------- */

export type Mode = "idle" | "two" | "many";
/** Las lecturas a la vez de los tests del repo (store_test.go) */
export const MANY = 32;

/** Lo que hay en Redis y el hash que presentan todos: tienen el link entero */
const STORED = storedValue(EXAMPLE.ciphertext, EXAMPLE.verifierHash);
const HASH = EXAMPLE.verifierHash;

/** Los dos pedidos llegan juntos y quedan en fila */
const ARRIVE = 0.9;
const RUN_1 = 1.2;
/** Lo que dura cada línea del script */
const LINE = 0.3;
const PAUSE = 0.3;
/** Lo que tarda una respuesta en volver */
const BACK = 0.7;

/** La carrera de dos: `first` es el navegador cuyo pedido quedó adelante en la fila */
export function twoRuns(first: 0 | 1) {
  const second = first === 0 ? 1 : 0;
  const { runs } = race(STORED, HASH, [first, second]);
  const end1 = RUN_1 + runs[0].burn.ran.length * LINE;
  const run2 = end1 + PAUSE;
  const end2 = run2 + runs[1].burn.ran.length * LINE;
  return { first, second, runs, end1, run2, end2, end: end2 + BACK + 0.2 } as const;
}

/** Cuando ya volvió la segunda respuesta; no depende de quién ganó */
export const TWO_END = twoRuns(0).end;

export type RaceFrame = {
  /** Avance de los dos pedidos hacia Redis, de 0 a 1 */
  out: number;
  queued: boolean;
  /** Las líneas que ya corrieron en la primera corrida y en la segunda */
  ran: readonly [number[], number[]];
  done: readonly [boolean, boolean];
  /** La corrida y la línea que están corriendo, o nada */
  running: 0 | 1 | null;
  current: number | null;
  /** La fila sigue en Redis */
  alive: boolean;
  /** Avance de la respuesta de vuelta a cada navegador (A y B), o null si no está en viaje */
  back: readonly [number | null, number | null];
  /** Lo que muestra cada pestaña y el código que recibió */
  tabs: readonly [PageState, PageState];
  http: readonly [HttpStatus | null, HttpStatus | null];
};

const linesAt = (ran: readonly number[], start: number, t: number) => ran.slice(0, Math.max(0, Math.min(ran.length, Math.floor((t - start) / LINE) + 1)));

export function simulateTwo(t: number, first: 0 | 1): RaceFrame {
  const r = twoRuns(first);
  const ran1 = t >= RUN_1 ? linesAt(r.runs[0].burn.ran, RUN_1, t) : [];
  const ran2 = t >= r.run2 ? linesAt(r.runs[1].burn.ran, r.run2, t) : [];
  const running = t >= RUN_1 && t < r.end1 ? 0 : t >= r.run2 && t < r.end2 ? 1 : null;
  const tabs: [PageState, PageState] = ["ready", "ready"];
  const http: [HttpStatus | null, HttpStatus | null] = [null, null];
  const back: [number | null, number | null] = [null, null];
  const answer = (who: 0 | 1, from: number, state: PageState, code: HttpStatus) => {
    if (t >= from + BACK) {
      tabs[who] = state;
      http[who] = code;
    } else if (t >= from) {
      back[who] = (t - from) / BACK;
    }
  };
  answer(r.first, r.end1, "revealed", r.runs[0].http);
  answer(r.second, r.end2, "gone", r.runs[1].http);
  return {
    out: Math.max(0, Math.min(1, t / ARRIVE)),
    queued: t >= ARRIVE,
    ran: [ran1, ran2],
    done: [t >= r.end1, t >= r.end2],
    running,
    current: running === 0 ? ran1[ran1.length - 1] : running === 1 ? ran2[ran2.length - 1] : null,
    // el DEL es la línea 7 de la corrida que gana
    alive: !ran1.includes(7),
    back,
    tabs,
    http,
  };
}

/** Los 32: salen, corre el script del que gana y después los otros 31 reciben su 404 */
const SEND = 0.8;
const MANY_RUN = 1;
const MANY_LINE = 0.16;
const REST = 0.9;

export function manyRuns(winner: number) {
  const order = [winner, ...Array.from({ length: MANY }, (_, i) => i).filter((i) => i !== winner)];
  const r = race(STORED, HASH, order);
  const end1 = MANY_RUN + r.runs[0].burn.ran.length * MANY_LINE;
  return { ...r, end1, rest: end1 + 0.2, end: end1 + 0.2 + REST } as const;
}

export const MANY_END = manyRuns(0).end;

export type ManyFrame = {
  /** Cuántos pedidos ya salieron */
  sent: number;
  ran: readonly [number[], number[]];
  done: readonly [boolean, boolean];
  current: number | null;
  alive: boolean;
  /** Cuántos recibieron 200 y cuántos 404 hasta ahora */
  winners: number;
  lost: number;
};

export function simulateMany(t: number, winner: number): ManyFrame {
  const r = manyRuns(winner);
  const ran1 = t >= MANY_RUN ? r.runs[0].burn.ran.slice(0, Math.min(r.runs[0].burn.ran.length, Math.floor((t - MANY_RUN) / MANY_LINE) + 1)) : [];
  const losers = r.runs.length - r.winners.length;
  const lost = t >= r.end ? losers : t >= r.rest ? Math.floor(((t - r.rest) / REST) * losers) : 0;
  return {
    sent: Math.min(MANY, Math.floor((t / SEND) * MANY)),
    ran: [ran1, lost > 0 ? r.runs[1].burn.ran : []],
    done: [t >= r.end1, t >= r.end],
    current: t >= MANY_RUN && t < r.end1 ? ran1[ran1.length - 1] : null,
    alive: !ran1.includes(7),
    winners: t >= r.end1 ? r.winners.length : 0,
    lost,
  };
}

export type Dots = { sent: number; winner: number | null; lost: number };
export type DotKind = "" | "sent" | "win" | "lost";

/** Cómo va cada uno de los 32 puntos: sin salir, en camino, el que ganó o uno de los que recibieron 404 */
export function dotKinds({ sent, winner, lost }: Dots): DotKind[] {
  let left = lost;
  return Array.from({ length: MANY }, (_, i) => {
    if (winner === i) return "win";
    if (winner !== null && left > 0) {
      left--;
      return "lost";
    }
    return i < sent ? "sent" : "";
  });
}

/* ---------- dibujo ---------- */

type Geo = {
  narrow: boolean;
  M: number;
  W: number;
  H: number;
  tabs: readonly [Box, Box];
  /** De cada pestaña a Redis */
  wires: readonly [readonly [Pt, Pt], readonly [Pt, Pt]];
  codes: readonly [Pt, Pt];
  codeAnchor: "middle" | "start";
  redis: Box;
  row: Box;
  expires: Pt;
  manyLab: Pt;
  count: Pt;
  dot: (i: number) => Pt;
};

const WIDE: Geo = {
  narrow: false,
  M: 20,
  W: 720,
  H: 240,
  tabs: [
    { x: 0, y: 0, w: 222, h: 172 },
    { x: 498, y: 0, w: 222, h: 172 },
  ],
  wires: [
    [
      [222, 86],
      [270, 86],
    ],
    [
      [498, 86],
      [450, 86],
    ],
  ],
  codes: [
    [246, 74],
    [474, 74],
  ],
  codeAnchor: "middle",
  redis: { x: 270, y: 30, w: 180, h: 112 },
  row: { x: 282, y: 64, w: 156, h: 28 },
  expires: [282, 114],
  manyLab: [0, 206],
  count: [720, 206],
  dot: (i) => [50 + i * 20, 228],
};

const NARROW: Geo = {
  narrow: true,
  M: 12,
  W: 380,
  H: 396,
  tabs: [
    { x: 0, y: 0, w: 184, h: 190 },
    { x: 196, y: 0, w: 184, h: 190 },
  ],
  wires: [
    [
      [92, 190],
      [92, 232],
    ],
    [
      [288, 190],
      [288, 232],
    ],
  ],
  codes: [
    [104, 216],
    [300, 216],
  ],
  codeAnchor: "start",
  redis: { x: 40, y: 232, w: 300, h: 78 },
  row: { x: 52, y: 266, w: 160, h: 28 },
  expires: [224, 285],
  manyLab: [0, 338],
  count: [380, 338],
  dot: (i) => [25 + (i % 16) * 22, 360 + Math.floor(i / 16) * 22],
};

/** Las dos geometrías, para comprobar que los textos de la página entran en las pestañas */
export const CARRERA_GEO = { wide: WIDE, narrow: NARROW };

/** El lugar libre de una pestaña para lo que muestra la página */
export const pageBox = (b: Box): Box => ({ x: b.x + 12, y: b.y + 32, w: b.w - 24, h: b.h - 40 });

const codeClass = (code: HttpStatus | null) => (code === 200 ? "ss-code ok" : "ss-code no");

function Scene({ G, f, dim, queue, dots, count, label }: { G: Geo; f: RaceFrame; dim: boolean; queue: string | null; dots: Dots; count: string; label: string }) {
  const { viewBox, vb } = frame(G.W, G.H, G.M);
  const { redis, row } = G;
  const kinds = dotKinds(dots);

  return (
    <svg className={`ink ${G.narrow ? "geo-n" : "geo-w"}`} viewBox={viewBox} role="img" aria-label={label}>
      <Paper vb={vb} step={20} />

      {/* los dos navegadores y sus pedidos */}
      {([0, 1] as const).map((who) => {
        const [a, b] = G.wires[who];
        const going = lerp(a, b, f.out);
        const coming = f.back[who] === null ? null : lerp(b, a, f.back[who] ?? 0);
        return (
          <g key={who}>
            <Wire a={a} b={b} on={f.out > 0} both={f.http[who] !== null} />
            <Tab b={G.tabs[who]} title={m.browsers[who]} seed={2921 + who} dim={dim}>
              <PageBody b={pageBox(G.tabs[who])} state={f.tabs[who]} secret={EXAMPLE.secret} />
            </Tab>
            <text x={G.codes[who][0]} y={G.codes[who][1]} textAnchor={G.codeAnchor} className={codeClass(f.http[who])} style={shown(f.http[who] !== null)}>
              {f.http[who] ?? 200}
            </text>
            <circle r={4.5} className="s-req" style={{ ...STILL, transform: tr(going[0], going[1]), opacity: f.out > 0 && f.out < 1 ? 1 : 0 }} />
            {coming && <circle r={4.5} className="s-res" style={{ ...STILL, transform: tr(coming[0], coming[1]) }} />}
          </g>
        );
      })}

      {/* Redis: una fila, y los pedidos en el orden en que llegaron */}
      <rect x={redis.x} y={redis.y} width={redis.w} height={redis.h} rx={5} className="sd-ghost" />
      <text x={redis.x + 12} y={redis.y + 22} className="s-title">
        {m.redis}
      </text>
      <text x={redis.x + redis.w - 12} y={redis.y + 22} textAnchor="end" className="s-lab" style={shown(queue !== null)}>
        {queue ?? m.queue}
      </text>
      <g className={`ss-row${f.alive ? "" : " gone"}`}>
        <rect x={row.x} y={row.y} width={row.w} height={row.h} rx={5} />
        <text x={row.x + 10} y={row.y + 18} className="ss-val">
          {abbr(redisKey(EXAMPLE.id), 11)}
        </text>
      </g>
      <text x={G.expires[0]} y={G.expires[1]} className="s-lab" style={shown(f.alive)}>
        {page.expires(page.ttls[86400])}
      </text>

      {/* los 32 del test: uno gana y los demás reciben 404 */}
      <text x={G.manyLab[0]} y={G.manyLab[1]} className="s-lab">
        {m.many}
      </text>
      <text x={G.count[0]} y={G.count[1]} textAnchor="end" className="s-lab s-mono">
        {count}
      </text>
      {kinds.map((kind, i) => {
        const [cx, cy] = G.dot(i);
        return <Node key={i} cx={cx} cy={cy} r={5.5} className={kind ? `ss-dot ${kind}` : "ss-dot"} />;
      })}
    </svg>
  );
}

/** Figura: dos navegadores piden el mismo secreto a la vez, y el script corre de a uno */
export function SecretshareCarrera({ name, wide, label, caption }: FigureProps) {
  const [mode, setMode] = useState<Mode>("idle");
  const [first, setFirst] = useState<0 | 1>(0);
  const [winner, setWinner] = useState(0);
  const { t, playing, canvas, play, toggle, reset } = usePlayClock(0);
  const end = mode === "many" ? MANY_END : TWO_END;
  const at = Math.min(t, end);

  // el reloj se detiene cuando ya volvieron todas las respuestas
  useEffect(() => {
    if (playing && t >= end) toggle();
  }, [playing, t, end, toggle]);

  function start(next: "two" | "many") {
    setMode(next);
    // quién llega primero lo sortea la figura, acá y no al dibujar
    if (next === "two") setFirst(Math.random() < 0.5 ? 0 : 1);
    else setWinner(Math.floor(Math.random() * MANY));
    // con reduced motion queda el final: quién se lo llevó y qué recibió el otro
    if (prefersReducedMotion()) {
      if (playing) toggle();
      reset(next === "many" ? MANY_END : TWO_END);
      return;
    }
    reset(0);
    if (!playing) play();
  }

  function restart() {
    if (playing) toggle();
    setMode("idle");
    reset(0);
  }

  const two = simulateTwo(mode === "two" ? at : 0, first);
  const many = mode === "many" ? simulateMany(at, winner) : null;
  const f: RaceFrame = many ? { ...two, alive: many.alive } : two;
  const who = [m.letters[first], m.letters[first === 0 ? 1 : 0]] as const;
  const tags = [m.tags.first, many ? m.tags.rest(MANY - 1) : m.tags.second];
  const src = many ?? two;
  const runs: ScriptRun[] = tags.map((tag, i) => ({ tag, ran: src.ran[i], done: src.done[i] }));
  const dots: Dots = many ? { sent: many.sent, winner: many.winners ? winner : null, lost: many.lost } : { sent: 0, winner: null, lost: 0 };
  const count = `${m.winners} ${many?.winners ?? 0} · ${m.lost} ${many?.lost ?? 0}`;
  const queue = mode === "two" && two.queued ? `${m.queue}: ${who[0]}, ${who[1]}` : null;

  const result =
    mode === "idle"
      ? m.results.idle
      : many
        ? at >= MANY_END
          ? m.results.manyDone
          : m.results.manyRunning
        : at >= TWO_END
          ? m.results.done(m.browsers[first], m.browsers[first === 0 ? 1 : 0])
          : two.running === 1 || two.done[0]
            ? m.results.second(who[1])
            : two.queued
              ? m.results.first(who[0])
              : m.results.sent;

  return (
    <FigureFrame name={name} wide={wide}>
      <div className="fig-canvas" ref={canvas}>
        <Scene G={WIDE} f={f} dim={mode === "many"} queue={queue} dots={dots} count={count} label={label} />
        <Scene G={NARROW} f={f} dim={mode === "many"} queue={queue} dots={dots} count={count} label={label} />
        <Script title={m.script} runs={runs} current={src.current} />
        <Marks />
      </div>
      <div className="fig-foot">
        <div className="sim-controls">
          <button type="button" className="plain" data-run="two" onClick={() => start("two")}>
            {`▶ ${m.play}`}
          </button>
          <button type="button" className="plain" data-run="many" onClick={() => start("many")}>
            {`▶ ${m.playMany}`}
          </button>
          <button type="button" className="plain" data-run="reset" disabled={mode === "idle"} onClick={restart}>
            {`↺ ${m.reset}`}
          </button>
        </div>
        <p className="fig-result" aria-live="polite">
          {rich(result)}
        </p>
        {caption && <figcaption className="fig-small">{caption}</figcaption>}
      </div>
    </FigureFrame>
  );
}
