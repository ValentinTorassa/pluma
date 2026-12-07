"use client";

import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type SVGProps } from "react";
import { copy } from "../messages";
import { frame, rectPts, rng, sketch } from "./ink";
import { FigureFrame, Marks, Paper, type FigureProps } from "./parts";
import { DeckBody, deckW, keyBox, KeyCap, type DeckGeo } from "./RagnarosDeck";
import { COLS, eventText, hex, KEYS, KNOBS, PANELS, parseInput, reportBytes, reportOf, type Touch } from "./ragnaros";
import { rich } from "./rich";

const m = copy.figures.ragnarosBytes;

/** El cuadro inicial es la primera fila de la tabla del artículo: la tecla 0, apretada */
export const FIRST_TOUCH: Touch = { kind: "key", i: 0, down: true };

/** Lo que el lector puede mantener apretado */
type Holdable = "key" | "panel" | "knobPress";

/* ---------- el reporte, celda por celda ---------- */

export type Cell = {
  text: string;
  part: "ack" | "skip" | "code" | "state";
  /** El driver no lo lee */
  dim: boolean;
  /** Tendría que ser «ACK» y no lo es */
  bad: boolean;
};

/**
 * Los 11 bytes que mira parse_input(). Los bytes 3 a 8 no los lee, y el 10
 * tampoco cuando se gira una perilla o se desliza la tira: ahí la figura no
 * muestra un valor, porque las fuentes no dicen qué traen. El reporte sin
 * «ACK» es el del test del driver, once bytes en cero: el driver corta en los
 * tres primeros y no llega a leer el resto.
 */
export function cells(touch: Touch): Cell[] {
  const r = reportOf(touch);
  const data = reportBytes(r);
  return data.map((b, i) => {
    const part = i < 3 ? "ack" : i < 9 ? "skip" : i === 9 ? "code" : "state";
    if (!r.ack) return { text: hex(b), part, dim: part !== "ack", bad: part === "ack" };
    const unread = part === "skip" || (part === "state" && r.state === null);
    return { text: unread ? "··" : hex(b), part, dim: unread, bad: false };
  });
}

export const eventOf = (touch: Touch) => parseInput(reportBytes(reportOf(touch)));

/* ---------- dibujo ---------- */

const DECK: DeckGeo = { x: 0, y: 36, key: 58, gap: 10, pad: 16 };
const W = deckW(DECK);
const KEYS_BOTTOM = DECK.y + DECK.pad + 2 * DECK.key + DECK.gap;
const STRIP = { x: DECK.x + DECK.pad, y: KEYS_BOTTOM + 12, w: W - 2 * DECK.pad, h: 34 };
const PANEL_W = STRIP.w / PANELS;
const KNOB = { y: STRIP.y + STRIP.h + 16 + 14, r: 13 };
const BODY_H = KNOB.y + KNOB.r + DECK.pad - DECK.y;
const H = DECK.y + BODY_H;
const knobX = (i: number) => STRIP.x + PANEL_W * (i + 0.5);
/** El cable de entrada: sale del deck y va hacia tu programa */
const CABLE = { x0: 40, x1: W - 10, y: 10 };
/** Cuánto hay que arrastrar sobre la tira para que cuente como deslizar */
const DRAG = 24;

function Report({ touch }: { touch: Touch }) {
  const row = cells(touch);
  const r = reportOf(touch);
  const legend = [
    { range: m.legend.ack.range, text: r.ack ? m.legend.ack.yes : m.legend.ack.no },
    { range: m.legend.skip.range, text: m.legend.skip.text },
    { range: m.legend.code.range, text: m.legend.code.text },
    { range: m.legend.state.range, text: r.ack && r.state === null ? m.legend.state.unread : m.legend.state.text },
  ];
  return (
    <div className="rg-out rg-report">
      <p className="rg-kicker">{m.report}</p>
      <p className="rg-cells" role="img" aria-label={`${m.reportLabel} ${row.map((c) => c.text).join(" ")}`}>
        {row.map((c, i) => (
          <span key={i} className="rg-b" data-part={c.part} data-dim={c.dim} data-bad={c.bad}>
            <code>{c.text}</code>
            <small>{String(i)}</small>
          </span>
        ))}
      </p>
      <ul className="rg-legend">
        {legend.map((l) => (
          <li key={l.range}>
            <span className="tnum">{l.range}</span>
            {l.text}
          </li>
        ))}
      </ul>
      <p className="rg-kicker">{m.event}</p>
      <p className="rg-event" aria-live="polite">
        <code>{eventText(eventOf(touch))}</code>
      </p>
    </div>
  );
}

function result(t: Touch): string {
  const r = m.results;
  switch (t.kind) {
    case "key":
      return t.down ? r.keyDown(t.i) : r.keyUp(t.i);
    case "knob":
      return r.knob(t.i, m.sides[t.dir > 0 ? "right" : "left"]);
    case "knobPress":
      return t.down ? r.knobDown(t.i) : r.knobUp(t.i);
    case "panel":
      return t.down ? r.panelDown(t.i) : r.panelUp(t.i);
    case "swipe":
      return r.swipe(m.sides[t.dir > 0 ? "right" : "left"]);
    case "noAck":
      return r.noAck;
    case "unknown":
      return r.unknown;
  }
}

/** Figura: se toca el dibujo del deck y se ve el reporte que llega por el endpoint 0x82 y el evento del driver */
export function RagnarosBytes({ name, wide, label, caption }: FigureProps) {
  const [touch, setTouch] = useState<Touch>(FIRST_TOUCH);
  /** Cada reporte nuevo hace correr un punto por el cable */
  const [seq, setSeq] = useState(0);
  const [angles, setAngles] = useState<number[]>(() => Array.from({ length: KNOBS }, () => 0));
  /** La tecla que está en el orden de tabulación */
  const [focusKey, setFocusKey] = useState(0);
  const dragFrom = useRef<number | null>(null);
  const { viewBox, vb } = frame(W, H, 12);

  function send(next: Touch) {
    setTouch(next);
    setSeq((s) => s + 1);
    if (next.kind === "knob") setAngles((a) => a.map((v, i) => (i === next.i ? v + next.dir * 30 : v)));
  }

  const held = (kind: Holdable, i: number) => touch.kind === kind && touch.i === i && touch.down;

  function release(kind: Holdable, i: number) {
    if (held(kind, i)) send({ kind, i, down: false });
  }

  /** Apretar y soltar, con el mouse, el dedo o el teclado */
  function hold(kind: Holdable, i: number): SVGProps<SVGGElement> {
    return {
      onPointerDown: (e: PointerEvent<SVGGElement>) => {
        e.currentTarget.setPointerCapture?.(e.pointerId);
        dragFrom.current = e.clientX;
        send({ kind, i, down: true });
      },
      onPointerUp: (e: PointerEvent<SVGGElement>) => {
        const from = dragFrom.current;
        dragFrom.current = null;
        // sobre la tira, arrastrar es deslizar
        if (kind === "panel" && from !== null && Math.abs(e.clientX - from) > DRAG) {
          send({ kind: "swipe", dir: e.clientX > from ? 1 : -1 });
          return;
        }
        release(kind, i);
      },
      onPointerCancel: () => release(kind, i),
      onBlur: () => release(kind, i),
      onKeyUp: (e: KeyboardEvent<SVGGElement>) => {
        if (e.key === " " || e.key === "Enter") release(kind, i);
      },
      // un clic sin puntero (lector de pantalla): aprieta y suelta
      onClick: (e) => {
        if (e.detail !== 0) return;
        send({ kind, i, down: true });
        setTimeout(() => send({ kind, i, down: false }), 350);
      },
    };
  }

  function press(e: KeyboardEvent<SVGGElement>, kind: Holdable, i: number): boolean {
    if (e.key !== " " && e.key !== "Enter") return false;
    e.preventDefault();
    if (!e.repeat) send({ kind, i, down: true });
    return true;
  }

  function onKeyKey(e: KeyboardEvent<SVGGElement>, k: number) {
    if (press(e, "key", k)) return;
    const move: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: COLS, ArrowUp: -COLS };
    const d = move[e.key];
    if (d === undefined) return;
    e.preventDefault();
    const next = k + d;
    if (next < 0 || next >= KEYS) return;
    if (Math.abs(d) === 1 && Math.floor(next / COLS) !== Math.floor(k / COLS)) return;
    setFocusKey(next);
    e.currentTarget.ownerSVGElement?.querySelector<SVGGElement>(`[data-key="${next}"]`)?.focus();
  }

  function onTurnKey(e: KeyboardEvent<SVGGElement>, kind: "knobPress" | "panel", i: number) {
    if (press(e, kind, i)) return;
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const dir = e.key === "ArrowRight" ? 1 : -1;
    send(kind === "panel" ? { kind: "swipe", dir } : { kind: "knob", i, dir });
  }

  return (
    <FigureFrame name={name} wide={wide}>
      <div className="fig-canvas rg-io">
        <svg className="ink" viewBox={viewBox} role="group" aria-label={label}>
          <Paper vb={vb} step={20} />

          {/* el cable de entrada */}
          <path d={`M${CABLE.x0} ${DECK.y}V${CABLE.y}H${CABLE.x1}`} className="s-link" />
          <path d={`M${CABLE.x1 - 7} ${CABLE.y - 5}l7 5l-7 5`} className="s-link" />
          <text x={(CABLE.x0 + CABLE.x1) / 2} y={CABLE.y + 16} textAnchor="middle" className="s-lab s-mono">
            {m.cable}
          </text>
          {seq > 0 && (
            <circle
              key={seq}
              cx={CABLE.x0}
              cy={CABLE.y}
              r={5}
              className="s-req rg-run"
              style={{ "--rg-dx": `${CABLE.x1 - CABLE.x0}px` } as CSSProperties}
            />
          )}

          <DeckBody g={DECK} h={BODY_H} seed={1641} />

          {/* las diez teclas */}
          <g role="group" aria-label={m.keys}>
            {Array.from({ length: KEYS }, (_, k) => {
              const b = keyBox(DECK, k);
              const down = held("key", k);
              return (
                <g
                  key={k}
                  className={`rg-key${down ? " down" : ""}`}
                  role="button"
                  aria-label={m.keyLabel(k)}
                  aria-pressed={down}
                  tabIndex={focusKey === k ? 0 : -1}
                  data-key={k}
                  onFocus={() => setFocusKey(k)}
                  onKeyDown={(e) => onKeyKey(e, k)}
                  {...hold("key", k)}
                >
                  <KeyCap b={b} seed={1650 + k} />
                  <text x={b.x + b.w / 2} y={b.y + b.h / 2 + 5} textAnchor="middle" className="rg-keyn">
                    {String(k)}
                  </text>
                </g>
              );
            })}
          </g>

          {/* la tira táctil, en cuatro paneles */}
          <g role="group" aria-label={m.strip}>
            {Array.from({ length: PANELS }, (_, i) => {
              const x = STRIP.x + i * PANEL_W;
              const down = held("panel", i);
              return (
                <g
                  key={i}
                  className={`rg-panel${down ? " down" : ""}`}
                  role="button"
                  aria-label={m.panelLabel(i)}
                  aria-pressed={down}
                  tabIndex={0}
                  onKeyDown={(e) => onTurnKey(e, "panel", i)}
                  {...hold("panel", i)}
                >
                  <rect x={x} y={STRIP.y} width={PANEL_W} height={STRIP.h} className="rg-cap" />
                  <text x={x + PANEL_W / 2} y={STRIP.y + STRIP.h / 2 + 4} textAnchor="middle" className="s-tick">
                    {`${m.panel} ${i}`}
                  </text>
                </g>
              );
            })}
            <g style={{ pointerEvents: "none" }}>
              <path d={sketch(rng(1671), rectPts(STRIP.x, STRIP.y, STRIP.w, STRIP.h), true, 1.2, 0.6)} className="rg-capink" />
              {[1, 2, 3].map((i) => (
                <path key={i} d={`M${STRIP.x + i * PANEL_W} ${STRIP.y + 5}V${STRIP.y + STRIP.h - 5}`} className="s-guide" />
              ))}
            </g>
          </g>

          {/* las cuatro perillas: se aprietan y se giran */}
          <g role="group" aria-label={m.knobs}>
            {Array.from({ length: KNOBS }, (_, i) => {
              const cx = knobX(i);
              const down = held("knobPress", i);
              return (
                <g key={i}>
                  <g
                    className={`rg-knob${down ? " down" : ""}`}
                    role="button"
                    aria-label={m.knobLabel(i)}
                    aria-pressed={down}
                    tabIndex={0}
                    onKeyDown={(e) => onTurnKey(e, "knobPress", i)}
                    {...hold("knobPress", i)}
                  >
                    <circle cx={cx} cy={KNOB.y} r={KNOB.r} className="rg-cap" />
                    <circle cx={cx} cy={KNOB.y} r={KNOB.r} className="rg-capink" />
                    <path
                      d={`M${cx} ${KNOB.y - KNOB.r + 3}V${KNOB.y - 3}`}
                      className="rg-mark quick"
                      style={{ transform: `rotate(${angles[i]}deg)`, transformOrigin: `${cx}px ${KNOB.y}px` }}
                    />
                  </g>
                  {([-1, 1] as const).map((dir) => {
                    const ax = cx + dir * 28;
                    return (
                      <g key={dir} className="rg-turn" aria-hidden="true" onClick={() => send({ kind: "knob", i, dir })}>
                        <rect x={ax - 12} y={KNOB.y - 14} width={24} height={28} rx={4} />
                        <path d={`M${ax - dir * 3} ${KNOB.y - 5}l${dir * 5} 5l${-dir * 5} 5`} />
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </g>
        </svg>
        <Report touch={touch} />
        <Marks />
      </div>
      <div className="fig-foot">
        <div className="presets" role="group" aria-label={m.presetsLabel}>
          <span className="muted" aria-hidden="true">
            {m.presetsHint}
          </span>
          <button type="button" onClick={() => send({ kind: "swipe", dir: -1 })}>
            {m.presets.swipeLeft}
          </button>
          <button type="button" onClick={() => send({ kind: "swipe", dir: 1 })}>
            {m.presets.swipeRight}
          </button>
          <button type="button" onClick={() => send({ kind: "noAck" })}>
            {m.presets.noAck}
          </button>
          <button type="button" onClick={() => send({ kind: "unknown" })}>
            {m.presets.unknown}
          </button>
        </div>
        <p className="fig-result" aria-live="polite">
          {rich(seq === 0 ? m.hint : result(touch))}
        </p>
        {caption && <figcaption className="fig-small">{caption}</figcaption>}
      </div>
    </FigureFrame>
  );
}
