"use client";

import { useEffect, useRef, useState } from "react";
import { copy } from "../messages";
import { frame, type Pt } from "./ink";
import { prefersReducedMotion } from "./motion";
import { FigureFrame, Glyph, Marks, Paper, type FigureProps } from "./parts";
import { rich } from "./rich";
import {
  abbr,
  BURN_SCRIPT,
  CREATED,
  DAMAGES,
  decisive,
  EXAMPLE,
  fragmentOf,
  GONE_ERROR,
  metaRequest,
  openLink,
  redisKey,
  REVEAL_HEADER,
  revealRequest,
  verifierFor,
  viewPath,
  WRONG_KEY_CODE,
  WRONG_KEY_ERROR,
  type Created,
  type Damage,
  type PageState,
  type Reveal,
} from "./secretshare";
import { monoWidth, PageBody, path, Run, Seg, shown, Tab, Wire, type Box } from "./SecretshareParts";

const m = copy.figures.secretshareClave;
const page = copy.figures.secretsharePagina;

/* ---------- el modelo ---------- */

/** El id abreviado como en el ejemplo de la propia página */
const ID = abbr(EXAMPLE.id, 4);
/** Lo que tarda el pedido en llegar a Redis */
const TRAVEL_MS = 650;

/** Cómo se ve la clave en la barra: lo de antes del carácter cambiado, ese carácter, lo de después, y si está cortada */
export function linkPieces(damage: Damage): { pre: string; bad: string; post: string; cut: boolean } {
  const key = fragmentOf(damage);
  if (damage === "cortado") return { pre: key, bad: "", post: "", cut: true };
  if (damage === "entero") return { pre: abbr(key, 8, 4), bad: "", post: "", cut: false };
  const at = EXAMPLE.changedAt;
  return { pre: key.slice(0, at), bad: key[at], post: abbr(key.slice(at + 1), 7 - at, 4), cut: false };
}

/** Cómo quedó la fila de Redis, para su rótulo */
export type RowKind = keyof typeof m.row;

export function rowKind(state: PageState, alive: boolean): RowKind {
  if (state === "revealed") return "read";
  if (state === "undecryptable") return "burned";
  if (state === "wrongkey" || (state === "badlink" && alive)) return "intact";
  return alive ? "alive" : "gone";
}

/** El color del código HTTP: verde si se leyó, rojo si se borró sin leerse, tinta en los demás */
export const codeKind = (state: PageState) => (state === "revealed" ? "ok" : state === "undecryptable" ? "bad" : "no");

/** Lo que se guardó en Redis, abreviado: con verificador lleva su hash adelante */
export const storedShort = (created: Created) =>
  created === "verificador" ? `v1:${abbr(EXAMPLE.verifierHash, 6)}:${abbr(EXAMPLE.ciphertext, 6)}` : abbr(EXAMPLE.ciphertext, 12);

/** Las tres filas del recuadro: el pedido, las líneas del script que decidieron y la respuesta */
export function panelRows(damage: Damage, state: PageState, last: Reveal | null): { request: string[]; script: number[]; answer: string[] } | null {
  if (last) {
    const answer =
      last.http === 200
        ? [`${last.http}`, `{ "ciphertext": "${abbr(last.burn.value, 12)}" }`]
        : last.http === 403
          ? [`${last.http}`, `{ "error": "${WRONG_KEY_ERROR}", "code": "${WRONG_KEY_CODE}" }`]
          : [`${last.http}`, `{ "error": "${GONE_ERROR}" }`];
    return {
      request: [revealRequest(ID), REVEAL_HEADER, `{ "verifier": "${abbr(verifierFor(damage), 8)}" }`],
      script: decisive(last.burn),
      answer,
    };
  }
  if (state === "badlink") return { request: [], script: [], answer: [] };
  if (state === "gone") return { request: [metaRequest(ID)], script: [], answer: ["404", '{ "error": "gone" }'] };
  return null;
}

/* ---------- dibujo ---------- */

type Geo = {
  narrow: boolean;
  M: number;
  W: number;
  H: number;
  tab: Box;
  bar: Box;
  linkX: number;
  body: Box;
  wire: readonly [Pt, Pt];
  code: Pt;
  codeAnchor: "middle" | "start";
  redis: Box;
  row: Box;
  expires: Pt;
  status: Pt;
};

const WIDE: Geo = {
  narrow: false,
  M: 20,
  W: 720,
  H: 216,
  tab: { x: 0, y: 0, w: 436, h: 216 },
  bar: { x: 14, y: 42, w: 408, h: 36 },
  linkX: 50,
  body: { x: 26, y: 86, w: 396, h: 122 },
  wire: [
    [436, 108],
    [500, 108],
  ],
  code: [468, 96],
  codeAnchor: "middle",
  redis: { x: 500, y: 22, w: 220, h: 172 },
  row: { x: 512, y: 56, w: 196, h: 48 },
  expires: [512, 128],
  status: [512, 152],
};

const NARROW: Geo = {
  narrow: true,
  M: 12,
  W: 380,
  H: 354,
  tab: { x: 0, y: 0, w: 380, h: 208 },
  bar: { x: 12, y: 42, w: 356, h: 36 },
  linkX: 46,
  body: { x: 24, y: 86, w: 332, h: 114 },
  wire: [
    [190, 208],
    [190, 252],
  ],
  code: [202, 235],
  codeAnchor: "start",
  redis: { x: 0, y: 252, w: 380, h: 102 },
  row: { x: 12, y: 286, w: 220, h: 48 },
  expires: [246, 306],
  status: [246, 326],
};

/** Las dos geometrías, para comprobar que los textos de la página entran en la pestaña */
export const CLAVE_GEO = { wide: WIDE, narrow: NARROW };

/** Ancho de un carácter de la barra (mono de 13 px) */
const BAR_PX = 13;
const BAR_CH = monoWidth(1, BAR_PX);

function Scene({
  G,
  damage,
  created,
  state,
  kind,
  last,
  pending,
  shot,
  label,
  onReveal,
}: {
  G: Geo;
  damage: Damage;
  created: Created;
  state: PageState;
  kind: RowKind;
  last: Reveal | null;
  pending: boolean;
  shot: number;
  label: string;
  onReveal: () => void;
}) {
  const { viewBox, vb } = frame(G.W, G.H, G.M);
  const { tab, bar, redis, row } = G;
  const link = linkPieces(damage);
  const head = `${viewPath(ID)}#`;
  const baseline = bar.y + bar.h / 2 + 4.5;
  const badX = G.linkX + (head.length + link.pre.length) * BAR_CH;
  const endX = G.linkX + (head.length + link.pre.length + link.bad.length + link.post.length) * BAR_CH;
  const there = kind === "alive" || kind === "intact";

  return (
    <svg className={`ink ${G.narrow ? "geo-n" : "geo-w"}`} viewBox={viewBox} role="group" aria-label={label}>
      <Paper vb={vb} step={20} />

      <Wire a={G.wire[0]} b={G.wire[1]} on={last !== null || pending} both={last !== null} />
      <text x={G.code[0]} y={G.code[1]} textAnchor={G.codeAnchor} className={`ss-code ${codeKind(state)}`} style={shown(last !== null)}>
        {last?.http ?? 200}
      </text>

      {/* la pestaña: el link que llegó y lo que dice la página */}
      <Tab b={tab} title={m.browser} seed={2931}>
        <rect x={bar.x} y={bar.y} width={bar.w} height={bar.h} rx={9} className="ss-bar" />
        <Glyph name="globe" x={bar.x + 12} y={bar.y + bar.h / 2 - 8} />
        <text x={G.linkX} y={baseline} className="ss-url" textLength={endX - G.linkX}>
          {head}
          {link.pre}
          <tspan className="bad">{link.bad}</tspan>
          {link.post}
        </text>
        {link.bad && <path d={path([badX, baseline + 5], [badX + BAR_CH, baseline + 5])} className="s-x-bad" />}
        {link.cut && <path d={path([endX + 5, bar.y + 7], [endX + 9, bar.y + 13], [endX + 3, bar.y + 18], [endX + 9, bar.y + 23], [endX + 5, bar.y + 29])} className="s-x-bad" />}
        <PageBody b={G.body} state={state} secret={EXAMPLE.secret} busy={pending} onReveal={onReveal} />
      </Tab>

      {/* Redis: la fila del secreto, que sigue o se borra */}
      <rect x={redis.x} y={redis.y} width={redis.w} height={redis.h} rx={5} className="sd-ghost" />
      <text x={redis.x + 12} y={redis.y + 22} className="s-title">
        {m.redis}
      </text>
      <g className={`ss-row${there ? "" : kind === "burned" ? " gone burned" : " gone"}`}>
        <rect x={row.x} y={row.y} width={row.w} height={row.h} rx={5} />
        <text x={row.x + 10} y={row.y + 19} className="ss-val">
          {abbr(redisKey(EXAMPLE.id), 11)}
        </text>
        <text x={row.x + 10} y={row.y + 37} className="ss-val ss-sub">
          {storedShort(created)}
        </text>
      </g>
      <text x={G.expires[0]} y={G.expires[1]} className="s-lab" style={shown(there)}>
        {page.expires(page.ttls[86400])}
      </text>
      <text x={G.status[0]} y={G.status[1]} className={`ss-status ${kind}`}>
        {m.row[kind]}
      </text>

      {pending && <Run key={`go-${shot}`} a={G.wire[0]} b={G.wire[1]} />}
      {last && <Run key={`back-${shot}`} a={G.wire[1]} b={G.wire[0]} hollow />}
    </svg>
  );
}

function Panel({ damage, state, last }: { damage: Damage; state: PageState; last: Reveal | null }) {
  const rows = panelRows(damage, state, last);
  return (
    <div className="ss-out ss-rows">
      <div className="ss-rowline" data-empty={!rows?.request.length}>
        <p className="ss-kicker">{m.panel.request}</p>
        <p className="ss-value">{rows ? rows.request.length ? rows.request.map((l) => <code key={l}>{l}</code>) : m.panel.noRequest : m.panel.waiting}</p>
      </div>
      <div className="ss-rowline" data-empty={!rows?.script.length}>
        <p className="ss-kicker">{m.panel.script}</p>
        <p className="ss-value">
          {rows
            ? rows.script.length
              ? rows.script.map((n) => (
                  <code key={n} aria-label={`${m.panel.lineLabel(n)}: ${BURN_SCRIPT[n - 1].trim()}`}>
                    <span className="ss-n">{n}</span>
                    {BURN_SCRIPT[n - 1].trim()}
                  </code>
                ))
              : m.panel.noScript
            : m.panel.dash}
        </p>
      </div>
      <div className="ss-rowline" data-empty={!rows?.answer.length}>
        <p className="ss-kicker">{m.panel.answer}</p>
        <p className="ss-value">{rows ? rows.answer.length ? rows.answer.map((l) => <code key={l}>{l}</code>) : m.panel.noAnswer : m.panel.dash}</p>
      </div>
    </div>
  );
}

/** La frase de abajo: qué pasó con el secreto en este caso */
export function resultText(state: PageState, created: Created): string {
  if (state === "revealed") return created === "verificador" ? m.results.revealed : m.results.revealedLegacy;
  if (state === "badlink") return created === "verificador" ? m.results.badlink : m.results.badlinkLegacy;
  return m.results[state];
}

/** Figura: el link roto de tres formas, contra un secreto creado con verificador o sin él */
export function SecretshareClave({ name, wide, label, caption }: FigureProps) {
  const [damage, setDamage] = useState<Damage>("cambiado");
  const [created, setCreated] = useState<Created>("verificador");
  const [alive, setAlive] = useState(true);
  const [last, setLast] = useState<Reveal | null>(null);
  const [pending, setPending] = useState(false);
  const [shot, setShot] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const opened = openLink(damage, created, alive);
  const state = last ? last.state : opened.load.state;
  const kind = rowKind(state, alive);

  /** Otro link u otro secreto: es abrir la página de nuevo */
  function reload() {
    if (timer.current) clearTimeout(timer.current);
    setPending(false);
    setLast(null);
  }

  function settle(r: Reveal) {
    setPending(false);
    setLast(r);
    if (r.burn.deleted) setAlive(false);
  }

  function press() {
    const r = opened.reveal;
    if (pending || last || !r) return;
    setShot((n) => n + 1);
    // con reduced motion no viaja nada: queda el resultado
    if (prefersReducedMotion()) return settle(r);
    setPending(true);
    timer.current = setTimeout(() => settle(r), TRAVEL_MS);
  }

  const scene = { damage, created, state, kind, last, pending, shot, label, onReveal: press };

  return (
    <FigureFrame name={name} wide={wide}>
      <Seg
        label={m.link.label}
        legend={m.link.legend}
        options={DAMAGES.map((id) => ({ id, text: m.link.options[id] }))}
        value={damage}
        onChange={(d) => {
          reload();
          setDamage(d);
        }}
      />
      <Seg
        label={m.made.label}
        legend={m.made.legend}
        options={CREATED.map((id) => ({ id, text: m.made.options[id] }))}
        value={created}
        onChange={(c) => {
          // cambia cómo se creó: es otro secreto, recién guardado
          reload();
          setAlive(true);
          setCreated(c);
        }}
      />
      <div className="fig-canvas">
        <Scene G={WIDE} {...scene} />
        <Scene G={NARROW} {...scene} />
        <Panel damage={damage} state={state} last={last} />
        <Marks />
      </div>
      <div className="fig-foot">
        <div className="sim-controls">
          <button
            type="button"
            className="plain"
            disabled={alive && !last && !pending}
            onClick={() => {
              reload();
              setAlive(true);
            }}
          >
            {`↺ ${m.reset}`}
          </button>
        </div>
        <p className="fig-result" aria-live="polite">
          {rich(resultText(state, created))}
        </p>
        {caption && <figcaption className="fig-small">{caption}</figcaption>}
      </div>
    </FigureFrame>
  );
}
