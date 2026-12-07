"use client";

import { useState } from "react";
import { copy } from "../messages";
import { frame, rectPts, type Pt } from "./ink";
import { Drawn, FigureFrame, Marks, Paper, type FigureProps } from "./parts";
import { CARGADORES, tramos, type Cargadores, type Tramo, type Trazo } from "./placa";
import { Arrow, shown, type Box, type Seg } from "./PlacaParts";
import { rich } from "./rich";
import { Stepper } from "./Stepper";

const m = copy.figures.placaCargadores;

/** Antes, instalar al lado, un arranque por el GRUB de Arch, sin hacer nada más, y después de borrar */
export const STEPS = m.steps.length;

/* ---------- dibujo ---------- */

type Geo = {
  narrow: boolean;
  M: number;
  W: number;
  H: number;
  fw: Box;
  next: Box;
  order: Box;
  esp: Box;
  /** Dónde va el tamaño: al lado del título o debajo */
  espSize: Pt;
  arch: Box;
  boot: Box;
  root: Box;
  runs: Record<Tramo, Seg>;
  slotB: { at: Pt; anchor: "start" | "end" };
  /** Renglones adentro de una casilla o de una carpeta */
  row: number;
};

const WIDE: Geo = {
  narrow: false,
  M: 20,
  W: 720,
  H: 246,
  fw: { x: 0, y: 26, w: 190, h: 194 },
  next: { x: 12, y: 62, w: 166, h: 72 },
  order: { x: 12, y: 144, w: 166, h: 64 },
  esp: { x: 262, y: 0, w: 210, h: 246 },
  espSize: [274, 41],
  arch: { x: 274, y: 54, w: 186, h: 86 },
  boot: { x: 274, y: 150, w: 186, h: 86 },
  root: { x: 544, y: 62, w: 176, h: 124 },
  runs: {
    nextArch: [
      [190, 98],
      [262, 98],
    ],
    orderBoot: [
      [190, 186],
      [262, 186],
    ],
    orderArch: [
      [190, 164],
      [262, 120],
    ],
    archRoot: [
      [472, 100],
      [544, 100],
    ],
    bootRoot: [
      [472, 192],
      [544, 160],
    ],
  },
  slotB: { at: [482, 212], anchor: "start" },
  row: 18,
};

const NARROW: Geo = {
  narrow: true,
  M: 12,
  W: 380,
  H: 404,
  fw: { x: 0, y: 0, w: 380, h: 112 },
  next: { x: 12, y: 36, w: 172, h: 64 },
  order: { x: 196, y: 36, w: 172, h: 64 },
  esp: { x: 0, y: 158, w: 380, h: 140 },
  espSize: [368, 182],
  arch: { x: 12, y: 194, w: 172, h: 92 },
  boot: { x: 196, y: 194, w: 172, h: 92 },
  root: { x: 0, y: 344, w: 380, h: 60 },
  runs: {
    nextArch: [
      [98, 112],
      [98, 158],
    ],
    orderBoot: [
      [282, 112],
      [282, 158],
    ],
    orderArch: [
      [250, 112],
      [130, 158],
    ],
    archRoot: [
      [98, 298],
      [98, 344],
    ],
    bootRoot: [
      [282, 298],
      [282, 344],
    ],
  },
  slotB: { at: [272, 326], anchor: "end" },
  row: 17,
};

/** Las dos geometrías, para comprobar que los rótulos entran en sus cajas */
export const CARGADORES_GEO = { wide: WIDE, narrow: NARROW };

const arrow = (t: Trazo | null) => (t === "lleno" ? "on" : t === "puntos" ? "dots" : "off");

/** Una casilla del firmware o una carpeta: punteada si todavía no existe, en tinta si el arranque pasa por ella */
function Cell({ b, G, on, ghost, lines }: { b: Box; G: Geo; on: boolean; ghost?: boolean; lines: readonly { text: string; cls: string }[] }) {
  return (
    <g>
      <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={5} className={ghost ? "pl-cell ghost" : on ? "pl-cell on" : "pl-cell"} />
      {lines.map((l, k) => (
        <text key={k} x={b.x + 10} y={b.y + 22 + k * G.row} className={l.cls}>
          {l.text}
        </text>
      ))}
    </g>
  );
}

function Scene({ G, step, s, label }: { G: Geo; step: number; s: Cargadores; label: string }) {
  const { viewBox, vb } = frame(G.W, G.H, G.M);
  const { fw, esp, root } = G;
  const t = tramos(step);
  const grubIn = s.carpetas;
  const fromNext = t.nextArch === "lleno";
  const fromOrder = t.orderBoot === "lleno" || t.orderArch === "lleno";

  return (
    <svg className={`ink ${G.narrow ? "geo-n" : "geo-w"}`} viewBox={viewBox} role="img" aria-label={label}>
      <Paper vb={vb} step={20} />

      {/* el firmware: una entrada para un solo arranque y el orden de siempre */}
      <Drawn pts={rectPts(fw.x, fw.y, fw.w, fw.h)} seed={3301} />
      <text x={fw.x + 12} y={fw.y + 24} className="s-title">
        {m.firmware.title}
      </text>
      <Cell
        b={G.next}
        G={G}
        on={fromNext || s.bootNext !== null}
        lines={[
          { text: m.firmware.next, cls: "pl-mono strong" },
          s.bootNext ? { text: s.bootNext, cls: "pl-val" } : { text: m.firmware.empty, cls: "s-lab" },
          ...(s.bootNext ? [{ text: m.firmware.cmd, cls: "pl-mono dim small" }] : []),
        ]}
      />
      <Cell
        b={G.order}
        G={G}
        on={fromOrder}
        lines={[
          { text: m.firmware.order, cls: "pl-mono strong" },
          s.orden ? { text: s.orden.join(", "), cls: "pl-val" } : { text: m.firmware.zimaos, cls: "s-lab" },
        ]}
      />

      {/* la partición de arranque, con una carpeta por cargador */}
      <Drawn pts={rectPts(esp.x, esp.y, esp.w, esp.h)} seed={3302} />
      <text x={esp.x + 12} y={esp.y + 24} className="s-title">
        {m.esp.title}
      </text>
      <text x={G.espSize[0]} y={G.espSize[1]} textAnchor={G.narrow ? "end" : "start"} className="s-lab">
        {m.esp.size}
      </text>
      <Cell
        b={G.arch}
        G={G}
        on={t.archRoot === "lleno"}
        ghost={grubIn["EFI/arch"] === null}
        lines={
          grubIn["EFI/arch"] === null
            ? [
                { text: m.dirs.arch, cls: "pl-mono dim" },
                { text: m.dirs.missing, cls: "s-lab" },
              ]
            : [
                { text: m.dirs.arch, cls: "pl-mono strong" },
                { text: m.grubs.arch, cls: "pl-val" },
                { text: m.files.arch, cls: "pl-mono dim small" },
                ...(step === 1 ? [{ text: m.cmds.install, cls: "pl-mono dim small" }] : []),
              ]
        }
      />
      <Cell
        b={G.boot}
        G={G}
        on={t.bootRoot === "lleno"}
        lines={[
          { text: m.dirs.boot, cls: "pl-mono strong" },
          { text: grubIn["EFI/BOOT"] === "arch" ? m.grubs.copy : m.grubs.zimaos, cls: "pl-val" },
          { text: grubIn["EFI/BOOT"] === "arch" ? m.files.boot : m.files.zimaos, cls: "pl-mono dim small" },
          ...(grubIn["EFI/BOOT"] === "arch" ? [{ text: m.cmds.removable, cls: "pl-mono dim small" }] : []),
        ]}
      />

      {/* Arch, donde termina cualquiera de los caminos */}
      <Drawn pts={rectPts(root.x, root.y, root.w, root.h)} seed={3303} />
      <text x={root.x + 12} y={root.y + 24} className="s-title">
        {m.root.title}
      </text>
      <text x={root.x + 12} y={root.y + 42} className="s-lab">
        {m.root.sub}
      </text>

      {/* el camino del arranque de este paso */}
      {(Object.keys(G.runs) as Tramo[]).map((k) => (
        <Arrow key={k} pts={G.runs[k]} state={arrow(t[k])} />
      ))}
      <text
        x={G.slotB.at[0]}
        y={G.slotB.at[1]}
        textAnchor={G.slotB.anchor}
        className="s-lab"
        style={shown(s.caminos.some((c) => c.slotB))}
      >
        {m.slotB}
      </text>
    </svg>
  );
}

/** Figura: qué cargador usa el firmware en cada arranque, del GRUB de ZimaOS al de Arch */
export function PlacaCargadores({ name, wide, label, caption }: FigureProps) {
  const [step, setStep] = useState(0);
  const s = CARGADORES[step];
  return (
    <FigureFrame name={name} wide={wide}>
      <div className="fig-canvas">
        <Scene G={WIDE} step={step} s={s} label={label} />
        <Scene G={NARROW} step={step} s={s} label={label} />
        <Marks />
      </div>
      <div className="fig-foot">
        <Stepper count={STEPS} index={step} label={rich(m.steps[step])} onChange={setStep} />
        {caption && <figcaption className="fig-small">{caption}</figcaption>}
      </div>
    </FigureFrame>
  );
}
