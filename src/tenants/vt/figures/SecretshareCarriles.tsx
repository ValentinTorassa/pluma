"use client";

import { useEffect, useId, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { copy } from "../messages";
import { frame, rectPts, type Pt } from "./ink";
import { prefersReducedMotion } from "./motion";
import { Drawn, FigureFrame, Glyph, Marks, Paper, type FigureProps } from "./parts";
import { rich } from "./rich";
import {
  abbr,
  blobBytes,
  CREATE,
  DEFAULT_TTL,
  EXAMPLE,
  EXAMPLE_MADE,
  hasWebCrypto,
  IV_CHARS,
  makeSecret,
  redisKey,
  setCommand,
  storedValue,
  TTLS,
  utf8Length,
  viewPath,
  type Made,
  type Ttl,
} from "./secretshare";
import { monoWidth, path, Run, Seg, shown, tip, Token, Wire, type Box } from "./SecretshareParts";
import { Stepper } from "./Stepper";

const m = copy.figures.secretshareCarriles;
const page = copy.figures.secretsharePagina;

/* ---------- el modelo ---------- */

/** La clave, el texto cifrado, el hash, el pedido, el comando a Redis y el link */
export const STEPS = m.steps.length;
const LAST = STEPS - 1;
/** Cuánto se queda en cada paso cuando avanza solo, después de «Crear link» */
const STEP_MS = 1500;
/** Hasta dónde se escribe en el campo */
export const MAX_SECRET = 60;

export type CarrilesState = {
  /** Las fichas que ya existen en el navegador */
  cipher: boolean;
  hash: boolean;
  /** El pedido ya salió: el servidor tiene el texto cifrado, el hash y el vencimiento */
  sent: boolean;
  /** Go ya le puso un id y lo guardó en Redis */
  stored: boolean;
  /** Volvió el 201 y el navegador armó el link */
  linked: boolean;
};

export function stateAt(step: number): CarrilesState {
  const s = Math.max(0, Math.min(LAST, step));
  return { cipher: s >= 1, hash: s >= 2, sent: s >= 3, stored: s >= 4, linked: s >= 5 };
}

/** Lo que el servidor tiene en cada paso, de la lista de `has` */
export function serverHas(s: CarrilesState): Record<keyof typeof m.has.items, boolean> {
  return { cipher: s.sent, hash: s.sent, ttl: s.sent, id: s.stored };
}

/** El texto cifrado, partido en lo que es el IV y lo demás; `room` son los caracteres que entran */
export function cipherParts(ciphertext: string, room: number): { iv: string; rest: string } {
  const rest = ciphertext.slice(IV_CHARS);
  return { iv: ciphertext.slice(0, IV_CHARS), rest: abbr(rest, Math.max(4, room - IV_CHARS - 1)) };
}

/* ---------- dibujo ---------- */

type Geo = {
  narrow: boolean;
  M: number;
  W: number;
  H: number;
  browser: Box;
  key: Box;
  keySub: Pt;
  stays: Pt;
  /** De la clave al texto cifrado y de la clave al hash */
  toCipher: readonly Pt[];
  toHash: readonly Pt[];
  encrypts: Pt | null;
  derive: Pt;
  deriveAnchor: "middle" | "start";
  cipher: Box;
  /** Caracteres del texto cifrado que entran en su ficha */
  cipherRoom: number;
  bytes: Pt;
  ivLab: Pt;
  sealedLab: Pt;
  hash: Box;
  net: number;
  /** El pedido baja y la respuesta sube */
  down: readonly [Pt, Pt];
  up: readonly [Pt, Pt];
  post: Pt;
  status: Pt;
  server: Box;
  go: Box;
  set: readonly [Pt, Pt];
  setLab: Pt;
  redis: Box;
  expires: Pt;
  expiresAnchor: "start" | "end";
};

const WIDE: Geo = {
  narrow: false,
  M: 20,
  W: 720,
  H: 318,
  browser: { x: 0, y: 0, w: 720, h: 174 },
  key: { x: 14, y: 52, w: 160, h: 32 },
  keySub: [14, 102],
  stays: [14, 152],
  toCipher: [
    [174, 68],
    [300, 68],
  ],
  toHash: [
    [166, 84],
    [166, 144],
    [554, 144],
  ],
  encrypts: [237, 61],
  derive: [362, 137],
  deriveAnchor: "middle",
  cipher: { x: 300, y: 52, w: 404, h: 32 },
  cipherRoom: 56,
  bytes: [704, 44],
  ivLab: [310, 106],
  sealedLab: [430, 106],
  hash: { x: 554, y: 128, w: 150, h: 32 },
  net: 196,
  down: [
    [384, 174],
    [384, 218],
  ],
  up: [
    [340, 218],
    [340, 174],
  ],
  post: [394, 191],
  status: [330, 191],
  server: { x: 0, y: 218, w: 720, h: 100 },
  go: { x: 200, y: 230, w: 330, h: 76 },
  set: [
    [530, 268],
    [566, 268],
  ],
  setLab: [548, 260],
  redis: { x: 566, y: 230, w: 140, h: 76 },
  expires: [578, 294],
  expiresAnchor: "start",
};

const NARROW: Geo = {
  narrow: true,
  M: 12,
  W: 380,
  H: 474,
  browser: { x: 0, y: 0, w: 380, h: 258 },
  key: { x: 24, y: 50, w: 156, h: 30 },
  keySub: [190, 69],
  stays: [24, 100],
  toCipher: [
    [24, 65],
    [10, 65],
    [10, 147],
    [24, 147],
  ],
  toHash: [
    [10, 147],
    [10, 231],
    [24, 231],
  ],
  encrypts: null,
  derive: [186, 235],
  deriveAnchor: "start",
  cipher: { x: 24, y: 132, w: 344, h: 30 },
  cipherRoom: 48,
  bytes: [368, 124],
  ivLab: [32, 182],
  sealedLab: [152, 182],
  hash: { x: 24, y: 216, w: 150, h: 30 },
  net: 280,
  down: [
    [230, 258],
    [230, 302],
  ],
  up: [
    [200, 302],
    [200, 258],
  ],
  post: [240, 275],
  status: [192, 275],
  server: { x: 0, y: 302, w: 380, h: 172 },
  go: { x: 12, y: 334, w: 356, h: 62 },
  set: [
    [190, 396],
    [190, 414],
  ],
  setLab: [200, 409],
  redis: { x: 12, y: 414, w: 356, h: 50 },
  expires: [356, 450],
  expiresAnchor: "end",
};

/** Las dos geometrías, para comprobar que los rótulos entran en sus cajas */
export const CARRILES_GEO = { wide: WIDE, narrow: NARROW };

/** Los valores van en mono de 11 px; las fichas de los campos del pedido, con su aire */
export const VAL_PX = 11;
const CHIP_PAD = 8;
const CHIP_GAP = 8;
export const chipWidth = (text: string) => Math.ceil(monoWidth(text.length, VAL_PX)) + 2 * CHIP_PAD;

/** Las fichas de los tres campos del pedido, una al lado de la otra desde `x` */
export function chips(x: number): { field: string; x: number; w: number }[] {
  let at = x;
  return CREATE.fields.map((field) => {
    const w = chipWidth(field);
    const chip = { field, x: at, w };
    at += w + CHIP_GAP;
    return chip;
  });
}

const ttlText = (ttl: Ttl) => page.expires(page.ttls[ttl]);

function Scene({ G, s, step, v, ttl, label }: { G: Geo; s: CarrilesState; step: number; v: Made; ttl: Ttl; label: string }) {
  const { viewBox, vb } = frame(G.W, G.H, G.M);
  const { browser, key, cipher, hash, server, go, redis } = G;
  const parts = cipherParts(v.ciphertext, G.cipherRoom);
  const textY = (b: Box) => b.y + b.h / 2 + 4;
  const ivEnd = cipher.x + 10 + monoWidth(IV_CHARS, VAL_PX);
  const restEnd = ivEnd + monoWidth(parts.rest.length, VAL_PX);
  const bracketY = cipher.y + cipher.h + 6;

  return (
    <svg className={`ink ${G.narrow ? "geo-n" : "geo-w"}`} viewBox={viewBox} role="img" aria-label={label}>
      <Paper vb={vb} step={20} />

      {/* tu navegador: la clave, el texto cifrado y el hash del verificador */}
      <Drawn pts={rectPts(browser.x, browser.y, browser.w, browser.h)} seed={2901} />
      <text x={browser.x + 14} y={browser.y + 24} className="s-title">
        {m.browser}
      </text>

      <path d={path(...G.toCipher)} className={s.cipher ? "s-link" : "s-guide"} />
      <path d={tip(G.toCipher[G.toCipher.length - 2], G.toCipher[G.toCipher.length - 1])} className="s-link" style={shown(s.cipher)} />
      {G.encrypts && (
        <text x={G.encrypts[0]} y={G.encrypts[1]} textAnchor="middle" className="s-lab">
          {m.encrypts}
        </text>
      )}
      <path d={path(...G.toHash)} className={s.hash ? "s-link" : "s-guide"} />
      <path d={tip(G.toHash[G.toHash.length - 2], G.toHash[G.toHash.length - 1])} className="s-link" style={shown(s.hash)} />
      <text x={G.derive[0]} y={G.derive[1]} textAnchor={G.deriveAnchor} className="s-lab">
        {m.derive}
      </text>

      <text x={key.x} y={key.y - 8} className="s-lab">
        {m.key}
      </text>
      <Token b={key} on kind="key">
        <g className="ss-inv">
          <Glyph name="key" x={key.x + 9} y={key.y + key.h / 2 - 8} />
        </g>
        <text x={key.x + 32} y={textY(key)} className="ss-val">
          {abbr(v.key, 6, 4)}
        </text>
      </Token>
      <text x={G.keySub[0]} y={G.keySub[1]} className="s-lab">
        {m.keySub}
      </text>
      <text x={G.stays[0]} y={G.stays[1]} className="t-ink" style={shown(s.sent)}>
        {m.stays}
      </text>

      <text x={cipher.x} y={cipher.y - 8} className="s-lab">
        {m.cipher}
      </text>
      <text x={G.bytes[0]} y={G.bytes[1]} textAnchor="end" className="s-lab s-mono" style={shown(s.cipher)}>
        {m.bytes(utf8Length(v.secret), blobBytes(v.secret))}
      </text>
      <Token b={cipher} on={s.cipher}>
        <text x={cipher.x + 10} y={textY(cipher)} className="ss-val" textLength={monoWidth(parts.iv.length + parts.rest.length, VAL_PX)}>
          <tspan className="ss-iv">{parts.iv}</tspan>
          {parts.rest}
        </text>
      </Token>
      <g style={shown(s.cipher)}>
        <path d={path([cipher.x + 10, bracketY], [cipher.x + 10, bracketY + 4], [ivEnd - 2, bracketY + 4], [ivEnd - 2, bracketY])} className="s-bracket" />
        <path d={path([ivEnd + 2, bracketY], [ivEnd + 2, bracketY + 4], [restEnd, bracketY + 4], [restEnd, bracketY])} className="s-bracket" />
        <text x={G.ivLab[0]} y={G.ivLab[1]} className="s-lab">
          {m.iv}
        </text>
        <text x={ivEnd + 4} y={G.sealedLab[1]} className="s-lab">
          {m.sealed}
        </text>
      </g>

      <text x={hash.x} y={hash.y - 8} className="s-lab">
        {m.hash}
      </text>
      <Token b={hash} on={s.hash}>
        <text x={hash.x + 10} y={textY(hash)} className="ss-val">
          {abbr(v.verifierHash, 6, 4)}
        </text>
      </Token>

      {/* la red: baja el pedido y sube la respuesta */}
      <path d={path([0, G.net], [G.W, G.net])} className="s-guide" />
      <text x={14} y={G.net - 5} className="s-lab">
        {m.net}
      </text>
      <Wire a={G.down[0]} b={G.down[1]} on={s.sent} />
      <text x={G.post[0]} y={G.post[1]} className="ss-val" style={shown(s.sent)}>
        {CREATE.request}
      </text>
      <Wire a={G.up[0]} b={G.up[1]} on={s.linked} />
      <text x={G.status[0]} y={G.status[1]} textAnchor="end" className="ss-code ok" style={shown(s.linked)}>
        {CREATE.status}
      </text>

      {/* el servidor: Go recibe los tres campos y Redis guarda una fila */}
      <Drawn pts={rectPts(server.x, server.y, server.w, server.h)} seed={2902} />
      <text x={server.x + 14} y={server.y + 24} className="s-title">
        {m.server}
      </text>
      <rect x={go.x} y={go.y} width={go.w} height={go.h} rx={5} className="sd-ghost" />
      <text x={go.x + 12} y={go.y + 21} className="s-title">
        {m.go}
      </text>
      {chips(go.x + 12).map(({ field, x, w }) => (
        <g key={field} className={`ss-tok${s.sent ? " on" : ""}`}>
          <rect x={x} y={go.y + 30} width={w} height={24} rx={4} />
          <text x={x + CHIP_PAD} y={go.y + 46} className="ss-val" textLength={monoWidth(field.length, VAL_PX)} style={shown(s.sent)}>
            {field}
          </text>
        </g>
      ))}
      <Wire a={G.set[0]} b={G.set[1]} on={s.stored} />
      <text x={G.setLab[0]} y={G.setLab[1]} textAnchor={G.narrow ? "start" : "middle"} className="ss-val" style={shown(s.stored)}>
        {m.set}
      </text>
      <rect x={redis.x} y={redis.y} width={redis.w} height={redis.h} rx={5} className="sd-ghost" />
      <text x={redis.x + 12} y={redis.y + 21} className="s-title">
        {m.redis}
      </text>
      <text x={redis.x + 12} y={redis.y + (G.narrow ? 38 : 43)} className="ss-val" style={shown(s.stored)}>
        {abbr(redisKey(v.id), 11)}
      </text>
      <text x={G.expires[0]} y={G.expires[1]} textAnchor={G.expiresAnchor} className="s-lab" style={shown(s.stored)}>
        {ttlText(ttl)}
      </text>

      {step === 3 && <Run key="post" a={G.down[0]} b={G.down[1]} />}
      {step === 4 && <Run key="set" a={G.set[0]} b={G.set[1]} />}
      {step === 5 && <Run key="answer" a={G.up[0]} b={G.up[1]} hollow />}
    </svg>
  );
}

/** Lo que se ve entero en cada paso, y la cuenta de qué tiene el servidor */
function Panel({ step, s, v, ttl }: { step: number; s: CarrilesState; v: Made; ttl: Ttl }) {
  const has = serverHas(s);
  const ct = abbr(v.ciphertext, 12);
  const vh = abbr(v.verifierHash, 8);
  return (
    <div className="ss-out">
      <p className="ss-kicker">{m.panel[step]}</p>
      <p className="ss-value" key={step}>
        {step === 0 && <code>{v.key}</code>}
        {step === 1 && (
          <code>
            <span className="ss-iv">{v.ciphertext.slice(0, IV_CHARS)}</span>
            {v.ciphertext.slice(IV_CHARS)}
          </code>
        )}
        {step === 2 && <code>{v.verifierHash}</code>}
        {step === 3 && (
          <>
            <code>{CREATE.request}</code>
            <code>{`{ "${CREATE.fields[0]}": "${ct}", "${CREATE.fields[1]}": ${ttl}, "${CREATE.fields[2]}": "${vh}" }`}</code>
          </>
        )}
        {step === 4 && <code>{setCommand(v.id, storedValue(ct, vh), ttl)}</code>}
        {step === 5 && (
          <code>
            {viewPath(v.id)}
            <b className="ss-frag">{`#${v.key}`}</b>
          </code>
        )}
      </p>
      <div className="ss-tally">
        <div>
          <p className="ss-kicker">{m.has.title}</p>
          <ul>
            {(Object.keys(m.has.items) as (keyof typeof m.has.items)[]).map((id) => (
              <li key={id} data-on={has[id]}>
                {m.has.items[id]}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="ss-kicker">{m.hasNot.title}</p>
          <ul>
            {m.hasNot.items.map((item) => (
              <li key={item} data-never="true">
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

const noop = () => () => {};

/** Figura: crear un secreto, con lo que se queda en el navegador y lo que viaja al servidor */
export function SecretshareCarriles({ name, wide, label, caption }: FigureProps) {
  const [text, setText] = useState<string>(EXAMPLE.secret);
  const [ttl, setTtl] = useState<Ttl>(DEFAULT_TTL);
  const [made, setMade] = useState<Made | null>(null);
  const [step, setStep] = useState(0);
  const [auto, setAuto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [empty, setEmpty] = useState(false);
  // WebCrypto no existe en el servidor ni en una página sin HTTPS: ahí queda el ejemplo fijo
  const can = useSyncExternalStore(noop, () => hasWebCrypto(), () => true);
  const field = useId();
  const v = made ?? EXAMPLE_MADE;
  const s = stateAt(step);

  // después de «Crear link» los pasos avanzan solos; cualquier toque en las flechas los frena
  useEffect(() => {
    if (!auto || step >= LAST) return;
    const id = setTimeout(() => setStep((k) => Math.min(LAST, k + 1)), STEP_MS);
    return () => clearTimeout(id);
  }, [auto, step]);

  async function create() {
    if (made) {
      // «Crear otro»: lo que se escribió se descarta y vuelve el ejemplo
      setMade(null);
      setText(EXAMPLE.secret);
      setStep(0);
      setAuto(false);
      return;
    }
    if (!text.trim()) {
      setEmpty(true);
      return;
    }
    setBusy(true);
    try {
      const next = await makeSecret(text);
      const reduced = prefersReducedMotion();
      setMade(next);
      // con reduced motion queda armado el link, que es el último paso
      setStep(reduced ? LAST : 0);
      setAuto(!reduced);
    } finally {
      setBusy(false);
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" && can && !busy) void create();
  }

  return (
    <FigureFrame name={name} wide={wide}>
      <div className="ss-form">
        <label htmlFor={field}>{m.field}</label>
        <input
          id={field}
          type="text"
          value={text}
          maxLength={MAX_SECRET}
          readOnly={!can || made !== null}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          onChange={(e) => {
            setText(e.target.value);
            setEmpty(false);
          }}
          onKeyDown={onKeyDown}
        />
        <button type="button" className="plain" disabled={!can || busy} onClick={() => void create()}>
          {busy ? page.creating : made ? page.again : page.create}
        </button>
        <p className="fig-small" role="status">
          {!can ? m.noCrypto : empty ? page.empty : m.warn}
        </p>
      </div>
      <Seg label={page.ttlLegend} legend={page.ttlLegend} options={TTLS.map((id) => ({ id, text: page.ttls[id] }))} value={ttl} onChange={setTtl} />
      <div className="fig-canvas">
        <Scene G={WIDE} s={s} step={step} v={v} ttl={ttl} label={label} />
        <Scene G={NARROW} s={s} step={step} v={v} ttl={ttl} label={label} />
        <Panel step={step} s={s} v={v} ttl={ttl} />
        <Marks />
      </div>
      <div className="fig-foot">
        <Stepper
          count={STEPS}
          index={step}
          label={rich(m.steps[step])}
          onChange={(i) => {
            setAuto(false);
            setStep(i);
          }}
        />
        {caption && <figcaption className="fig-small">{caption}</figcaption>}
      </div>
    </FigureFrame>
  );
}
