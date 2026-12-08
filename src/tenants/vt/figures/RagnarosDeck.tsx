import type { KeyboardEvent, ReactNode } from "react";
import { poly, rectPts, rng, sketch } from "./ink";
import { Drawn } from "./parts";
import { COLS, KEYS } from "./ragnaros";

/**
 * El dibujo del deck que comparten las figuras del driver: el cuerpo y las diez
 * teclas en dos filas (0 a 4 arriba, 5 a 9 abajo), como las cuenta el driver.
 */
export type DeckGeo = { x: number; y: number; key: number; gap: number; pad: number };

export const deckW = (g: DeckGeo) => 2 * g.pad + COLS * g.key + (COLS - 1) * g.gap;
/** Alto del cuerpo cuando solo lleva las teclas */
export const keysH = (g: DeckGeo) => 2 * g.pad + 2 * g.key + g.gap;

export type Box = { x: number; y: number; w: number; h: number };

export function keyBox(g: DeckGeo, k: number): Box {
  const col = k % COLS;
  const row = Math.floor(k / COLS);
  return { x: g.x + g.pad + col * (g.key + g.gap), y: g.y + g.pad + row * (g.key + g.gap), w: g.key, h: g.key };
}

export const center = (b: Box): readonly [number, number] => [b.x + b.w / 2, b.y + b.h / 2];

export function DeckBody({ g, h, seed }: { g: DeckGeo; h: number; seed: number }) {
  return <Drawn pts={rectPts(g.x, g.y, deckW(g), h)} seed={seed} />;
}

/** El contorno a mano de una tecla, con su relleno debajo */
export function KeyCap({ b, seed }: { b: Box; seed: number }) {
  const pts = rectPts(b.x, b.y, b.w, b.h);
  return (
    <>
      <path d={poly(pts)} className="rg-cap" />
      <path d={sketch(rng(seed), pts, true, 1.2, 0.6)} className="rg-capink" />
    </>
  );
}

/**
 * Las diez teclas como un grupo de opciones: una sola entra en el orden de
 * tabulación y las flechas mueven la elección por la grilla.
 */
export function KeyPicker({
  g,
  selected,
  label,
  keyLabel,
  seed,
  keyClass,
  onPick,
  children,
}: {
  g: DeckGeo;
  selected: number;
  label: string;
  keyLabel: (k: number) => string;
  seed: number;
  /** Clases de estado de cada tecla (prendida, pintada…) */
  keyClass?: (k: number) => string;
  onPick: (k: number) => void;
  /** Lo que se dibuja adentro de cada tecla */
  children: (k: number, b: Box) => ReactNode;
}) {
  function onKeyDown(e: KeyboardEvent<SVGGElement>, k: number) {
    const move: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: COLS, ArrowUp: -COLS };
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      onPick(k);
      return;
    }
    const d = move[e.key];
    if (d === undefined) return;
    e.preventDefault();
    const next = k + d;
    if (next < 0 || next >= KEYS) return;
    // de una punta de la fila no se salta a la otra fila
    if (Math.abs(d) === 1 && Math.floor(next / COLS) !== Math.floor(k / COLS)) return;
    onPick(next);
    e.currentTarget.ownerSVGElement?.querySelector<SVGGElement>(`[data-key="${next}"]`)?.focus();
  }

  return (
    <g role="radiogroup" aria-label={label}>
      {Array.from({ length: KEYS }, (_, k) => {
        const b = keyBox(g, k);
        return (
          <g
            key={k}
            className={`rg-key ${keyClass?.(k) ?? ""}`.trim()}
            role="radio"
            aria-checked={selected === k}
            aria-label={keyLabel(k)}
            tabIndex={selected === k ? 0 : -1}
            data-key={k}
            onClick={() => onPick(k)}
            onKeyDown={(e) => onKeyDown(e, k)}
          >
            <KeyCap b={b} seed={seed + k} />
            {children(k, b)}
          </g>
        );
      })}
    </g>
  );
}
