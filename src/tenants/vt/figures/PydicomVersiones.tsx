"use client";

import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { copy } from "../messages";
import { drawn, frame, rectPts } from "./ink";
import { FigureFrame, Marks, Paper, tr, type FigureProps } from "./parts";
import { CASES, caseView, DEFAULT_CASE, PATCHED, QUEUED, READ_LABEL, RULER, SYSTEMS, type Case } from "./pydicom";
import { rich } from "./rich";

const m = copy.figures.pydicomVersiones;

const FIXED_LIST = PATCHED.join(" y la ");
/** La primera versión de Debian con el arreglo, según su tracker de seguridad */
export const DEBIAN_FIXED_SINCE = "3.0.2-1";

const isPatched = (version: string) => (PATCHED as readonly string[]).includes(version);

/** Dónde cae en la regla una versión de pydicom (-1 si no está) */
export const rulerIndex = (version: string | null) => (version ? (RULER as readonly string[]).indexOf(version) : -1);

/* ---------- dibujo ---------- */

type Geo = {
  narrow: boolean;
  M: number;
  W: number;
  H: number;
  /** La regla: dónde empieza, a qué altura y cuánto hay entre versiones */
  x: number;
  y: number;
  step: number;
  /** La etiqueta que cuelga sobre tu versión */
  tag: { w: number; h: number; y: number };
};

const WIDE: Geo = { narrow: false, M: 20, W: 720, H: 206, x: 80, y: 138, step: 80, tag: { w: 148, h: 46, y: 46 } };
const NARROW: Geo = { narrow: true, M: 12, W: 380, H: 216, x: 22, y: 136, step: 46.4, tag: { w: 140, h: 46, y: 46 } };

/** Las dos geometrías, para comprobar que la etiqueta no se sale en ninguna versión */
export const VERSIONES_GEO = { wide: WIDE, narrow: NARROW };

/** El centro de la etiqueta: sobre la versión, sin salirse del dibujo */
export function tagCenter(G: Geo, i: number): number {
  const x = G.x + i * G.step;
  return Math.max(G.tag.w / 2 + 2, Math.min(G.W - G.tag.w / 2 - 2, x));
}

function Scene({ G, c, label }: { G: Geo; c: Case; label: string }) {
  const { viewBox, vb } = frame(G.W, G.H, G.M);
  const v = caseView(c);
  const i = rulerIndex(v.version);
  const on = i >= 0;
  // sin marca (pip), la etiqueta se queda donde estaba la de Debian 13
  const at = on ? i : rulerIndex(caseView(DEFAULT_CASE).version);
  const x = G.x + at * G.step;
  const cx = tagCenter(G, at);
  const { tag } = G;
  const shape = drawn(rectPts(-tag.w / 2, 0, tag.w, tag.h), 4127, { o: 1, b: 0.5 });
  const tone = v.fixed ? "fixed" : "vulnerable";

  return (
    <svg className={`ink ${G.narrow ? "geo-n" : "geo-w"}`} viewBox={viewBox} role="img" aria-label={label}>
      <Paper vb={vb} step={20} />
      <text x={G.narrow ? 12 : 24} y={12} className="s-lab">
        {m.ruler}
      </text>

      <path d={`M${G.x - 14} ${G.y}H${G.x + (RULER.length - 1) * G.step + 14}`} className="s-ruler" />
      {RULER.map((version, k) => {
        const tx = G.x + k * G.step;
        const ok = isPatched(version);
        return (
          <g key={version} className={`pd-tick${ok ? " ok" : ""}`}>
            <path d={`M${tx} ${G.y - 6}V${G.y + 6}`} className="s-ticks" />
            <text x={tx} y={G.y + 24} textAnchor="middle" className="pd-vern">
              {version}
            </text>
            {ok ? (
              <>
                <path d={`M${tx - 5} ${G.y + 38}l3.5 3.5l6.5 -7`} className="pd-check" />
                <text x={tx} y={G.y + 56} textAnchor="middle" className="pd-fixt">
                  {m.withFix}
                </text>
              </>
            ) : (
              !G.narrow && (
                <text x={tx} y={G.y + 40} textAnchor="middle" className="s-tick">
                  {m.withoutFix}
                </text>
              )
            )}
          </g>
        );
      })}

      {/* con pip no hay una versión que te dé apt */}
      <text x={G.W / 2} y={tag.y + tag.h / 2 + 4} textAnchor="middle" className="s-lab" style={{ opacity: on ? 0 : 1 }}>
        {m.markerPip}
      </text>

      {/* lo que te instala apt: la etiqueta se corre hasta tu versión */}
      <g style={{ opacity: on ? 1 : 0 }}>
        <path d={`M0 ${tag.y + tag.h}V${G.y - 9}`} className="pd-stem" style={{ transform: tr(x, 0) }} />
        <circle cx={0} cy={G.y} r={6} className={`pd-pin ${tone}`} style={{ transform: tr(x, 0) }} />
        <g className={`pd-flag ${tone}${v.hypothetical ? " hyp" : ""}`} style={{ transform: tr(cx, tag.y) }}>
          <path d={shape.fill} className="s-fill" />
          <path d={shape.ink} className="pd-ink" />
          <text x={0} y={-7} textAnchor="middle" className="s-tick">
            {v.hypothetical ? m.notYet(READ_LABEL) : `${m.marker}, ${m.asOf(READ_LABEL)}`}
          </text>
          <text x={0} y={19} textAnchor="middle" className="pd-pkg snap">
            {v.pkg ?? ""}
          </text>
          <text x={0} y={36} textAnchor="middle" className="pd-state snap">
            {v.state ?? ""}
          </text>
        </g>
      </g>
    </svg>
  );
}

function result(c: Case): string {
  const v = caseView(c);
  const pkg = v.pkg ?? "";
  if (c === "pip") return m.results.pip(FIXED_LIST);
  if (c === "trixie-update") return m.results["trixie-update"](pkg, v.version ?? "");
  if (c === "forky") return m.results.forky(pkg, DEBIAN_FIXED_SINCE);
  return m.results[c](pkg, READ_LABEL);
}

type Row = { label: ReactNode; value: ReactNode; note?: string; tone?: "bad" | "safe" };

/** Los cuatro renglones de la tarjeta para un caso */
function rowsFor(c: Case): Row[] {
  const v = caseView(c);
  const code = (text: string | null) => <code>{text}</code>;
  const upgradeLabel = (
    <>
      <code>apt upgrade</code>
      {`, ${v.hypothetical ? m.rows.upgradeThen : m.rows.upgradeToday}`}
    </>
  );
  const versionLabel = <code>pydicom.__version__</code>;
  if (c === "pip") {
    return [
      { label: m.rows.repo, value: m.repoPip },
      { label: m.rows.tracker, value: m.tracker.pip },
      { label: upgradeLabel, value: m.upgrade.pip },
      { label: versionLabel, value: m.versionPip(FIXED_LIST) },
    ];
  }
  const system = SYSTEMS.find((s) => s.id === c);
  const tracker: Row =
    c === "trixie-update"
      ? { label: m.rows.tracker, value: <>{`${m.tracker.would} `}{code(v.state)}</>, tone: "safe" }
      : v.state === "fixed"
        ? { label: m.rows.tracker, value: code(v.state), note: m.tracker.fixedSince(DEBIAN_FIXED_SINCE), tone: "safe" }
        : { label: m.rows.tracker, value: code(v.state), note: v.noDsa ? m.tracker.noDsa : m.tracker.needed, tone: "bad" };
  const upgrade =
    c === "trixie-update"
      ? m.upgrade.brings(QUEUED)
      : v.fixed
        ? m.upgrade.have
        : system?.id === "trixie"
          ? m.upgrade.queued(QUEUED)
          : m.upgrade.nothing;
  return [
    { label: m.rows.repo, value: code(v.pkg) },
    tracker,
    { label: upgradeLabel, value: upgrade },
    { label: versionLabel, value: code(v.version), note: v.hypothetical ? m.versionSame : undefined },
  ];
}

function Card({ c }: { c: Case }) {
  const v = caseView(c);
  return (
    <div className="pd-out pd-card" data-hyp={v.hypothetical ? "true" : undefined}>
      <p className="pd-kicker">
        <span>{m.titles[c]}</span>
        {c === "pip" ? "" : ` · ${v.hypothetical ? m.notYet(READ_LABEL) : m.asOf(READ_LABEL)}`}
      </p>
      <dl className="pd-rows">
        {rowsFor(c).map((row, i) => (
          <div key={i} data-tone={row.tone}>
            <dt>{row.label}</dt>
            <dd>
              {row.value}
              {row.note && <small>{row.note}</small>}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Figura: qué pydicom te da cada sistema, qué dice su tracker y por qué el número de versión solo no alcanza */
export function PydicomVersiones({ name, wide, label, caption }: FigureProps) {
  const [c, setC] = useState<Case>(DEFAULT_CASE);
  const group = useRef<HTMLDivElement>(null);

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    const next = CASES[(CASES.indexOf(c) + step + CASES.length) % CASES.length];
    setC(next);
    group.current?.querySelector<HTMLButtonElement>(`[data-case="${next}"]`)?.focus();
    e.preventDefault();
  }

  return (
    <FigureFrame name={name} wide={wide}>
      <div className="seg" role="radiogroup" aria-label={m.cases} ref={group} onKeyDown={onKey}>
        <span aria-hidden="true">{m.casesLabel}</span>
        {CASES.map((o) => (
          <button key={o} type="button" role="radio" aria-checked={c === o} tabIndex={c === o ? 0 : -1} data-case={o} onClick={() => setC(o)}>
            {m.names[o]}
          </button>
        ))}
      </div>
      <div className="fig-canvas">
        <Scene G={WIDE} c={c} label={label} />
        <Scene G={NARROW} c={c} label={label} />
        <Marks />
      </div>
      <Card c={c} />
      <div className="fig-foot">
        <p className="fig-result" aria-live="polite">
          {rich(result(c))}
        </p>
        {caption && <figcaption className="fig-small">{caption}</figcaption>}
      </div>
    </FigureFrame>
  );
}
