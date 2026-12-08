"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { copy } from "../messages";
import { frame, fx, type Pt } from "./ink";
import { FigureFrame, Marks, Paper, SelBox, type FigureProps } from "./parts";
import {
  DEBDIFF,
  debdiffLines,
  DEP3,
  ownerTotals,
  PATCH_PARTS,
  QUEUED,
  READ_LABEL,
  SNIPPETS,
  TESTS,
  TOTAL_LINES,
  type FileId,
} from "./pydicom";
import { rich } from "./rich";

const m = copy.figures.pydicomDebdiff;

export const FILES: FileId[] = DEBDIFF.map((f) => f.id);
export const DEFAULT_FILE: FileId = "patch";

const LINES = Object.fromEntries(DEBDIFF.map((f) => [f.id, f.lines])) as Record<FileId, number>;
const TOTALS = ownerTotals();

/** El tono de cada cuadrito: lo que va a mi nombre, el resto del archivo del parche, o el changelog y la lista de parches */
export type Tone = "mine" | "fix" | "rest";

const TONE = { torassa: "mine", parche: "fix", resto: "rest" } as const;
const OWNERS = debdiffLines();
const FIRST = Object.fromEntries(DEBDIFF.map((f, i) => [f.id, DEBDIFF.slice(0, i).reduce((n, x) => n + x.lines, 0)])) as Record<FileId, number>;

/** El tono de la línea `k` (desde 0) de un archivo */
export function toneOf(file: FileId, k: number): Tone {
  return TONE[OWNERS[FIRST[file] + k].owner];
}

/** De qué línea a qué línea del archivo del parche va una de sus partes (desde 0, la última incluida) */
export function partRange(id: string): [number, number] {
  let from = 0;
  for (const part of PATCH_PARTS) {
    if (part.id === id) return [from, from + part.lines - 1];
    from += part.lines;
  }
  return [0, 0];
}

/* ---------- dibujo ---------- */

type Geo = {
  narrow: boolean;
  M: number;
  W: number;
  H: number;
  /** De cuadrito a cuadrito, el lado, y cuántos entran por columna (ancha) o por fila (angosta) */
  pitch: number;
  size: number;
  per: number;
  /** Dónde empieza el bloque de cada archivo */
  at: Record<FileId, Pt>;
};

const WIDE: Geo = {
  narrow: false,
  M: 20,
  W: 720,
  H: 266,
  pitch: 10,
  size: 7,
  per: 13,
  at: { changelog: [24, 82], control: [94, 82], gbp: [152, 82], patch: [216, 82], series: [690, 82] },
};

const NARROW: Geo = {
  narrow: true,
  M: 12,
  W: 380,
  H: 474,
  pitch: 11.6,
  size: 8.4,
  per: 30,
  at: { changelog: [16, 70], control: [16, 116], gbp: [152, 116], patch: [16, 162], series: [16, 447] },
};

/** Las dos geometrías, para comprobar que los 593 cuadritos entran sin pisarse */
export const DEBDIFF_GEO = { wide: WIDE, narrow: NARROW };

/** La esquina del cuadrito `k` de un archivo: por columnas en la ancha, por filas en la angosta */
export function markAt(G: Geo, file: FileId, k: number): Pt {
  const [x, y] = G.at[file];
  const major = Math.floor(k / G.per);
  const minor = k % G.per;
  return G.narrow ? [x + minor * G.pitch, y + major * G.pitch] : [x + major * G.pitch, y + minor * G.pitch];
}

/** El recuadro que ocupa el bloque de un archivo */
export function blockBox(G: Geo, file: FileId): { x: number; y: number; w: number; h: number } {
  const [x, y] = G.at[file];
  const n = LINES[file];
  const long = (Math.min(n, G.per) - 1) * G.pitch + G.size;
  const short = (Math.ceil(n / G.per) - 1) * G.pitch + G.size;
  return G.narrow ? { x, y, w: long, h: short } : { x, y, w: short, h: long };
}

/** Todos los cuadritos de un archivo con un mismo tono, en un solo path */
function marks(G: Geo, file: FileId, tone: Tone): string {
  let d = "";
  for (let k = 0; k < LINES[file]; k++) {
    if (toneOf(file, k) !== tone) continue;
    const [x, y] = markAt(G, file, k);
    d += `M${fx(x)} ${fx(y)}h${G.size}v${G.size}h${-G.size}z`;
  }
  return d;
}

const TONES: Tone[] = ["rest", "fix", "mine"];

/** Lo que el recuadro de selección deja alrededor del bloque: que las × no tapen un bloque de un solo cuadrito */
const PAD = 7;

/** De qué x a qué x van las columnas enteras de una parte del parche (ancha): las de las puntas, compartidas, quedan afuera */
export function partSpan(G: Geo, id: string): [number, number] {
  const [from, to] = partRange(id);
  const first = Math.ceil(from / G.per);
  const last = Math.floor((to + 1) / G.per) - 1;
  return [markAt(G, "patch", first * G.per)[0], markAt(G, "patch", last * G.per)[0] + G.size];
}

function Scene({ G, file, label, onPick }: { G: Geo; file: FileId; label: string; onPick: (f: FileId) => void }) {
  const { viewBox, vb } = frame(G.W, G.H, G.M);
  const sel = blockBox(G, file);
  const patch = blockBox(G, "patch");
  const control = blockBox(G, "control");
  const gbp = blockBox(G, "gbp");
  const dep3 = markAt(G, "patch", DEP3.first);
  const base = patch.y + patch.h + (G.narrow ? 26 : 28);

  return (
    <svg className={`ink ${G.narrow ? "geo-n" : "geo-w"}`} viewBox={viewBox} role="img" aria-label={label}>
      <Paper vb={vb} step={20} />
      {G.narrow ? (
        m.titleLines(QUEUED, READ_LABEL, TOTAL_LINES).map((text, i) => (
          <text key={text} x={16} y={14 + i * 15} className={i ? "s-lab" : "s-title"}>
            {text}
          </text>
        ))
      ) : (
        <text x={24} y={14} className="s-lab">
          {m.title(QUEUED, READ_LABEL, TOTAL_LINES)}
        </text>
      )}

      {DEBDIFF.map((f) => {
        const box = blockBox(G, f.id);
        const end = !G.narrow && f.id === "series";
        const lx = end ? box.x + box.w : box.x;
        return (
          <g key={f.id} className={`pd-file${f.id === file ? " on" : ""}`} onClick={() => onPick(f.id)}>
            {/* el bloque entero se puede tocar, también entre cuadritos */}
            <rect x={box.x - 4} y={box.y - (G.narrow ? 28 : 42)} width={box.w + 8} height={box.h + (G.narrow ? 34 : 46)} className="pd-hit" />
            <text x={lx} y={box.y - (G.narrow ? 16 : 30)} textAnchor={end ? "end" : "start"} className="pd-filen">
              {G.narrow ? `${m.names[f.id]} · ${m.lines(f.lines)}` : f.id === "patch" ? f.path.split("/").pop() : m.names[f.id]}
            </text>
            {!G.narrow && (
              <text x={lx} y={box.y - 17} textAnchor={end ? "end" : "start"} className="s-tick">
                {m.lines(f.lines)}
              </text>
            )}
            <g className="pd-marks">
              {TONES.map((tone) => {
                const d = marks(G, f.id, tone);
                return d ? <path key={tone} d={d} className={`pd-mark ${tone}`} /> : null;
              })}
            </g>
          </g>
        );
      })}

      {/* lo que va a mi nombre y lo que es el arreglo, dicho sobre el dibujo */}
      {G.narrow ? (
        <g style={{ pointerEvents: "none" }}>
          <text x={gbp.x + gbp.w + 20} y={gbp.y + 8} className="pd-note-mine">
            {m.mineNarrow(TOTALS.torassa)}
          </text>
          <text x={16} y={base} className="s-lab">
            {m.fix(TOTALS.parche)}
          </text>
        </g>
      ) : (
        <g style={{ pointerEvents: "none" }}>
          <path
            d={`M${control.x + G.size / 2} ${control.y + control.h + 4}V${base}H${dep3[0] - 12}V${dep3[1] + G.size / 2}H${dep3[0] - 3}M${gbp.x + G.size / 2} ${gbp.y + gbp.h + 4}V${base}`}
            className="pd-lead"
          />
          <text x={control.x} y={base + 16} className="pd-note-mine">
            {m.mine(TOTALS.torassa)}
          </text>
          {(["fileset", "tests"] as const).map((id) => {
            const [a, z] = partSpan(G, id);
            return (
              <g key={id}>
                <path d={`M${a} ${patch.y + patch.h + PAD + 4}v4H${z}v-4`} className="pd-lead" />
                <text x={(a + z) / 2} y={base - 3} textAnchor="middle" className="s-tick">
                  {`${m.parts[id]} · ${m.lines(PATCH_PARTS.find((p) => p.id === id)!.lines)}`}
                </text>
              </g>
            );
          })}
          <text x={patch.x + patch.w / 2} y={base + 16} textAnchor="middle" className="s-lab">
            {m.fix(TOTALS.parche)}
          </text>
        </g>
      )}

      <g style={{ pointerEvents: "none" }}>
        <SelBox x={sel.x - PAD} y={sel.y - PAD} w={sel.w + 2 * PAD} h={sel.h + 2 * PAD} />
      </g>
    </svg>
  );
}

function result(file: FileId): string {
  if (file === "control") return m.results.control(TESTS.before, TESTS.after);
  if (file === "patch") return m.results.patch(LINES.patch, TOTAL_LINES);
  return m.results[file];
}

/** El panel: las líneas del archivo elegido, tal cual están en el debdiff */
function Detail({ file }: { file: FileId }) {
  const f = DEBDIFF.find((x) => x.id === file)!;
  return (
    <div className="pd-out">
      <p className="pd-kicker">
        <span>{f.path}</span>
        {` · ${m.lines(f.lines)}`}
      </p>
      <pre className="pd-pre" key={file}>
        {SNIPPETS[file].map((line, i) => (
          <span
            key={i}
            className="pd-ln"
            data-mine={line.mine ? "true" : undefined}
            data-gap={line.gap ? "true" : undefined}
            data-code={line.code ? "true" : undefined}
          >
            {line.text}
          </span>
        ))}
      </pre>
      {file === "patch" && (
        <>
          <p className="pd-kicker pd-partsk">{m.partsLabel}</p>
          <ul className="pd-parts">
            {PATCH_PARTS.map((part) => (
              <li key={part.id}>
                <span>{part.path ?? m.parts.header}</span>
                <b>{part.lines}</b>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** Figura: las 593 líneas que agrega la actualización, de a una, por archivo y por quién las firma en el changelog */
export function PydicomDebdiff({ name, wide, label, caption }: FigureProps) {
  const [file, setFile] = useState<FileId>(DEFAULT_FILE);
  const group = useRef<HTMLDivElement>(null);

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    const next = FILES[(FILES.indexOf(file) + step + FILES.length) % FILES.length];
    setFile(next);
    group.current?.querySelector<HTMLButtonElement>(`[data-file="${next}"]`)?.focus();
    e.preventDefault();
  }

  return (
    <FigureFrame name={name} wide={wide}>
      <div className="seg" role="radiogroup" aria-label={m.files} ref={group} onKeyDown={onKey}>
        <span aria-hidden="true">{m.filesLabel}</span>
        {FILES.map((o) => (
          <button key={o} type="button" role="radio" aria-checked={file === o} tabIndex={file === o ? 0 : -1} data-file={o} onClick={() => setFile(o)}>
            {m.names[o]}
          </button>
        ))}
      </div>
      <div className="fig-canvas">
        <Scene G={WIDE} file={file} label={label} onPick={setFile} />
        <Scene G={NARROW} file={file} label={label} onPick={setFile} />
        <Marks />
      </div>
      <Detail file={file} />
      <div className="fig-foot">
        <p className="fig-result" aria-live="polite">
          {rich(result(file))}
        </p>
        {caption && <figcaption className="fig-small">{caption}</figcaption>}
      </div>
    </FigureFrame>
  );
}
