"use client";

import { useRef, type KeyboardEvent } from "react";
import type { Pt } from "./ink";

export type Box = { x: number; y: number; w: number; h: number };
export type Span = readonly [Pt, Pt];

export const line = ([a, b]: Span) => `M${a[0]} ${a[1]}L${b[0]} ${b[1]}`;
export const mid = ([a, b]: Span): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

/** El punto que queda a la fracción `p` del tramo */
export const along = ([a, b]: Span, p: number): Pt => [a[0] + (b[0] - a[0]) * p, a[1] + (b[1] - a[1]) * p];

/** El mismo tramo, corrido `s` hacia adentro en el arranque y `e` en la punta */
export function inset([a, b]: Span, s: number, e: number): Span {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const ux = (b[0] - a[0]) / L;
  const uy = (b[1] - a[1]) / L;
  return [
    [a[0] + ux * s, a[1] + uy * s],
    [b[0] - ux * e, b[1] - uy * e],
  ];
}

/** Punta de flecha en el extremo `b` de un tramo recto */
export function tip([a, b]: Span): string {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const ux = (b[0] - a[0]) / L;
  const uy = (b[1] - a[1]) / L;
  const back: Pt = [b[0] - ux * 7, b[1] - uy * 7];
  return `M${back[0] - uy * 4.5} ${back[1] + ux * 4.5}L${b[0]} ${b[1]}L${back[0] + uy * 4.5} ${back[1] - ux * 4.5}`;
}

/** Selector de una sola opción. Las flechas del teclado cambian la elegida. */
export function Choice<T extends string>({
  name,
  label,
  options,
  value,
  text,
  onChange,
}: {
  /** Nombre del grupo para lectores de pantalla */
  name: string;
  /** Rótulo visible, a la izquierda */
  label: string;
  options: readonly T[];
  value: T;
  text: Record<T, string>;
  onChange: (v: T) => void;
}) {
  const root = useRef<HTMLDivElement>(null);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!d) return;
    const next = options[(options.indexOf(value) + d + options.length) % options.length];
    onChange(next);
    root.current?.querySelector<HTMLButtonElement>(`[data-value="${next}"]`)?.focus();
    e.preventDefault();
  }

  return (
    <div className="seg" role="radiogroup" aria-label={name} ref={root} onKeyDown={onKeyDown}>
      <span aria-hidden="true">{label}</span>
      {options.map((o) => (
        <button
          key={o}
          type="button"
          role="radio"
          aria-checked={value === o}
          tabIndex={value === o ? 0 : -1}
          data-value={o}
          onClick={() => onChange(o)}
        >
          {text[o]}
        </button>
      ))}
    </div>
  );
}
