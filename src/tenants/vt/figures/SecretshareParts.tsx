"use client";

import { useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { copy } from "../messages";
import { rectPts, type Pt } from "./ink";
import { Drawn } from "./parts";
import { BURN_SCRIPT, wrapWords, type PageState } from "./secretshare";

const page = copy.figures.secretsharePagina;

/* Piezas que comparten las cuatro figuras de la nota de VT-SecretShare. */

export type Box = { x: number; y: number; w: number; h: number };

export const shown = (on: boolean): CSSProperties => ({ opacity: on ? 1 : 0 });

export const path = (...pts: Pt[]) => `M${pts.map((p) => `${p[0]} ${p[1]}`).join("L")}`;

/**
 * Ancho de `chars` caracteres de IBM Plex Mono a `size` px: cada uno avanza 0,6 del cuerpo.
 * Con `textLength` el texto ocupa justo eso en cualquier pantalla, y lo que se dibuja
 * debajo de una letra (un corchete, un subrayado) queda debajo de esa letra.
 */
export const monoWidth = (chars: number, size: number) => Math.round(chars * size * 6) / 10;

/** Punta de flecha en `b`, viniendo de `a` */
export function tip(a: Pt, b: Pt, s = 7): string {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const ux = (b[0] - a[0]) / L;
  const uy = (b[1] - a[1]) / L;
  const back: Pt = [b[0] - ux * s, b[1] - uy * s];
  const w = s * 0.62;
  return `M${back[0] - uy * w} ${back[1] + ux * w}L${b[0]} ${b[1]}L${back[0] + uy * w} ${back[1] - ux * w}`;
}

/** Un tramo con su flecha: punteado hasta que algo lo recorre */
export function Wire({ a, b, on, both }: { a: Pt; b: Pt; on: boolean; both?: boolean }) {
  return (
    <g>
      <path d={path(a, b)} className={on ? "s-link" : "s-guide"} />
      <path d={tip(a, b)} className="s-link" style={shown(on)} />
      {both && <path d={tip(b, a)} className="s-link" style={shown(on)} />}
    </g>
  );
}

/**
 * El punto que recorre un tramo una sola vez. Se monta al entrar al paso (con
 * su `key`), así la animación arranca ahí. Con reduced motion no se dibuja.
 */
export function Run({ a, b, hollow, delay = 0 }: { a: Pt; b: Pt; hollow?: boolean; delay?: number }) {
  return (
    <circle
      cx={a[0]}
      cy={a[1]}
      r={4.5}
      className={`${hollow ? "s-res" : "s-req"} ss-run`}
      style={{ "--ss-dx": `${b[0] - a[0]}px`, "--ss-dy": `${b[1] - a[1]}px`, animationDelay: `${delay}s` } as CSSProperties}
    />
  );
}

/** Renglones de texto, uno debajo del otro */
export function Lines({ x, y, lines, lh = 15, className, anchor }: { x: number; y: number; lines: readonly string[]; lh?: number; className: string; anchor?: "start" | "end" }) {
  return (
    <text x={x} y={y} className={className} textAnchor={anchor}>
      {lines.map((l, i) => (
        <tspan key={i} x={x} dy={i === 0 ? 0 : lh}>
          {l}
        </tspan>
      ))}
    </text>
  );
}

/** La pestaña de un navegador: el marco, su título y la raya de abajo del título */
export function Tab({ b, title, seed, dim, children }: { b: Box; title: string; seed: number; dim?: boolean; children?: ReactNode }) {
  return (
    <g className={dim ? "ss-dim" : undefined}>
      <Drawn pts={rectPts(b.x, b.y, b.w, b.h)} seed={seed} />
      <text x={b.x + 12} y={b.y + 21} className="s-lab">
        {title}
      </text>
      <path d={path([b.x + 2, b.y + 31], [b.x + b.w - 2, b.y + 31])} className="ss-rule" />
      {children}
    </g>
  );
}

/** Una ficha con un valor: vacía (punteada) hasta que el valor existe */
export function Token({ b, on, kind, children }: { b: Box; on: boolean; kind?: "key"; children?: ReactNode }) {
  return (
    <g className={`ss-tok${on ? " on" : ""}${kind ? ` ${kind}` : ""}`}>
      <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={5} />
      <g style={shown(on)}>{children}</g>
    </g>
  );
}

/** Un botón dibujado. Con `onPress` se puede tocar, enfocar y apretar con Enter o Espacio; sin él es parte del dibujo. */
export function InkButton({ b, text, disabled, onPress }: { b: Box; text: string; disabled?: boolean; onPress?: () => void }) {
  function onKeyDown(e: KeyboardEvent<SVGGElement>) {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    if (!disabled) onPress?.();
  }
  const shape = (
    <>
      <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={7} />
      <text x={b.x + b.w / 2} y={b.y + b.h / 2 + 4.5} textAnchor="middle">
        {text}
      </text>
    </>
  );
  if (!onPress) return <g className={`ss-btn${disabled ? " off" : ""}`}>{shape}</g>;
  return (
    <g
      className={`ss-btn live${disabled ? " off" : ""}`}
      role="button"
      aria-disabled={disabled || undefined}
      aria-label={text}
      tabIndex={disabled ? -1 : 0}
      onClick={disabled ? undefined : onPress}
      onKeyDown={onKeyDown}
    >
      {shape}
    </g>
  );
}

/** Cuántos caracteres entran en un renglón de `w` de ancho: el título (13 px) y el texto (12 px) */
export const titleRoom = (w: number) => Math.floor(w / 7.2);
export const ledeRoom = (w: number) => Math.floor(w / 6.5);

/** Dónde va cada cosa de lo que muestra la página, para un ancho dado */
export function pageLayout(state: PageState, w: number) {
  const text = page.states[state];
  const title = wrapWords(text.title, titleRoom(w));
  const lede = wrapWords(text.lede, ledeRoom(w));
  const block = 22 + (title.length - 1) * 16 + 10;
  const box = state === "ready" || state === "revealed" ? 28 : 0;
  const ledeY = block + (box ? box + 18 : 8);
  return { title, lede, box, boxY: block, ledeY, height: ledeY + (lede.length - 1) * 15 + 8 };
}

/**
 * Lo que muestra la página que abre el link, con sus propios textos: el título
 * del estado, el botón o el secreto y la explicación. `b` es el lugar libre
 * adentro de la pestaña, debajo de la raya del título.
 */
export function PageBody({ b, state, secret, busy, onReveal }: { b: Box; state: PageState; secret: string; busy?: boolean; onReveal?: () => void }) {
  const L = pageLayout(state, b.w);
  return (
    <g>
      <Lines x={b.x} y={b.y + 22} lines={L.title} lh={16} className={`s-title ss-state ${state}`} />
      {state === "ready" && <InkButton b={{ x: b.x, y: b.y + L.boxY, w: Math.min(132, b.w), h: L.box }} text={busy ? page.revealing : page.reveal} disabled={busy} onPress={onReveal} />}
      {state === "revealed" && (
        <g className="ss-tok on">
          <rect x={b.x} y={b.y + L.boxY} width={16 + monoWidth(secret.length, 11)} height={L.box - 2} rx={5} />
          <text x={b.x + 8} y={b.y + L.boxY + 17} className="ss-val" textLength={monoWidth(secret.length, 11)}>
            {secret}
          </text>
        </g>
      )}
      <Lines x={b.x} y={b.y + L.ledeY} lines={L.lede} className="s-lab" />
    </g>
  );
}

/** Selector de una opción (como los de las otras figuras): ← y → cambian la elegida */
export function Seg<T extends string | number>({
  label,
  legend,
  options,
  value,
  onChange,
}: {
  label: string;
  legend: string;
  options: readonly { id: T; text: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const el = useRef<HTMLDivElement>(null);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const at = options.findIndex((o) => o.id === value);
    const next = options[(at + (e.key === "ArrowRight" ? 1 : options.length - 1)) % options.length];
    onChange(next.id);
    el.current?.querySelector<HTMLButtonElement>(`[data-opt="${next.id}"]`)?.focus();
    e.preventDefault();
  }

  return (
    <div className="seg" role="radiogroup" aria-label={label} ref={el} onKeyDown={onKeyDown}>
      <span aria-hidden="true">{legend}</span>
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} tabIndex={value === o.id ? 0 : -1} data-opt={o.id} onClick={() => onChange(o.id)}>
          {o.text}
        </button>
      ))}
    </div>
  );
}

export type ScriptRun = {
  /** El rótulo de la columna de esta corrida */
  tag: string;
  /** Las líneas que ya corrieron, contadas desde 1 */
  ran: readonly number[];
  /** La corrida terminó: la última línea es la que devolvió */
  done: boolean;
};

/** El script de Lua con una columna por corrida: un punto en cada línea que corrió y una flecha en la que devolvió */
export function Script({ title, runs, current }: { title: string; runs: readonly ScriptRun[]; current: number | null }) {
  return (
    <div className="ss-out ss-script">
      <p className="ss-kicker">{title}</p>
      <div className="ss-lua" style={{ "--ss-runs": runs.length } as CSSProperties}>
        <div className="ss-ln ss-head" aria-hidden="true">
          {runs.map((r) => (
            <span key={r.tag} className="ss-mark">
              {r.tag}
            </span>
          ))}
          <span />
          <span />
        </div>
        {BURN_SCRIPT.map((code, i) => {
          const n = i + 1;
          return (
            <div key={n} className="ss-ln" data-cur={current === n || undefined} data-ran={runs.some((r) => r.ran.includes(n)) || undefined}>
              {runs.map((r) => {
                const last = r.done && r.ran[r.ran.length - 1] === n;
                return (
                  <span key={r.tag} className="ss-mark" data-on={r.ran.includes(n) || undefined} data-ret={last || undefined}>
                    {r.ran.includes(n) ? (last ? "↩" : "●") : ""}
                  </span>
                );
              })}
              <span className="ss-n">{n}</span>
              <code>{code}</code>
            </div>
          );
        })}
      </div>
    </div>
  );
}
