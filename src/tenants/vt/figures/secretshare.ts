/**
 * Lo que hace VT-SecretShare, en funciones puras. Los nombres, los tamaños, los
 * códigos, los mensajes y el script son los del repo en el commit 6f23803
 * (web/crypto.js, web/index.js, web/view.js, web/index.html, store.go y main.go):
 * las figuras de la nota dibujan lo que devuelven estas funciones.
 *
 * Nada de este archivo toca WebCrypto al importarse. `makeSecret` es la única
 * función que cifra, y las figuras la llaman desde un clic, nunca al dibujar.
 */

/* ---------- base64, como bytesToB64 y bytesToB64url de web/crypto.js ---------- */

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function toBase64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = bytes[i + 1];
    const c = bytes[i + 2];
    out += B64[a >> 2] + B64[((a & 3) << 4) | ((b ?? 0) >> 4)];
    out += b === undefined ? "=" : B64[((b & 15) << 2) | ((c ?? 0) >> 6)];
    out += c === undefined ? "=" : B64[c & 63];
  }
  return out;
}

export const toBase64Url = (bytes: Uint8Array) => toBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** Acepta los dos alfabetos, con relleno o sin él. Con un carácter de otro alfabeto, tira un error. */
export function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const clean = text.replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
  const out = new Uint8Array(Math.floor((clean.length * 6) / 8));
  let bits = 0;
  let acc = 0;
  let n = 0;
  for (const ch of clean) {
    const v = B64.indexOf(ch);
    if (v < 0) throw new Error("base64");
    acc = (acc << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[n++] = (acc >> bits) & 255;
    }
  }
  return out;
}

/* ---------- tamaños y formas ---------- */

/** La clave de AES-256-GCM, cruda (web/crypto.js, vtEncrypt) */
export const KEY_BYTES = 32;
/** La clave en base64url sin relleno: lo que va después del # */
export const KEY_CHARS = 43;
export const IV_BYTES = 12;
/** La etiqueta de AES-GCM, que va pegada al final del texto cifrado */
export const TAG_BYTES = 16;
/** Los 12 bytes del IV son justo los primeros 16 caracteres del base64 */
export const IV_CHARS = 16;
/** newID() en main.go: 16 bytes al azar, 22 caracteres en base64url */
export const ID_BYTES = 16;
export const ID_CHARS = 22;
/** El `info` de HKDF (web/crypto.js línea 12; el cliente de terminal usa el mismo) */
export const VERIFIER_INFO = "vt-secretshare/reveal-verifier/v1";

/** vtValidKeyFragment: 43 caracteres de base64url que son 32 bytes */
export function validKeyFragment(fragment: string): boolean {
  if (!/^[A-Za-z0-9_-]{43}$/.test(fragment)) return false;
  try {
    return fromBase64(fragment).length === KEY_BYTES;
  } catch {
    return false;
  }
}

export const utf8Length = (text: string) => new TextEncoder().encode(text).length;
/** Lo que mide el blob: el IV, el secreto en UTF-8 y la etiqueta */
export const blobBytes = (text: string) => IV_BYTES + utf8Length(text) + TAG_BYTES;

/** Los vencimientos del formulario, en segundos (web/index.html); viene marcado un día */
export const TTLS = [600, 3600, 86400, 604800] as const;
export type Ttl = (typeof TTLS)[number];
export const DEFAULT_TTL: Ttl = 86400;

/* ---------- los pedidos ---------- */

export const CREATE = {
  request: "POST /api/secret",
  /** El cuerpo, en el orden de web/index.js */
  fields: ["ciphertext", "ttl_seconds", "verifier_hash"],
  status: 201,
  /** createResponse en main.go */
  answer: ["id", "share_url", "ttl_seconds", "expires_at"],
} as const;

export const viewPath = (id: string) => `/s/${id}`;
export const viewRequest = (id: string) => `GET ${viewPath(id)}`;
export const metaRequest = (id: string) => `GET /api/secret/${id}/meta`;
/** handleMeta en main.go */
export const META = { status: 200, answer: ["alive", "ttl_seconds", "expires_at"] } as const;
export const revealRequest = (id: string) => `POST /api/secret/${id}/reveal`;
/** Sin este encabezado el servidor contesta 403 sin leer nada */
export const REVEAL_HEADER = "X-VT-Reveal: 1";
/** Donde la página guarda la clave al sacarla de la barra (web/view.js, KEY_SLOT) */
export const keySlot = (id: string) => `vt_key:${id}`;

/* ---------- lo que queda en Redis ---------- */

export const redisKey = (id: string) => `secret:${id}`;
/** Save en store.go: con verificador el valor lleva su hash adelante; sin él, queda el texto cifrado solo */
export const storedValue = (ciphertext: string, verifierHash: string) => (verifierHash ? `v1:${verifierHash}:${ciphertext}` : ciphertext);
export const setCommand = (id: string, value: string, ttl: number) => `SET ${redisKey(id)} ${value} NX EX ${ttl}`;

/** El script de Lua de store.go (líneas 103 a 113), tal cual */
export const BURN_SCRIPT = [
  "local v = redis.call('GET', KEYS[1])",
  "if not v then return {0, ''} end",
  "if string.sub(v, 1, 3) == 'v1:' then",
  "  local sep = string.find(v, ':', 4, true)",
  "  if not sep then return {3, ''} end",
  "  if string.sub(v, 4, sep - 1) ~= ARGV[1] then return {2, ''} end",
  "  redis.call('DEL', KEYS[1])",
  "  return {1, string.sub(v, sep + 1)}",
  "end",
  "redis.call('DEL', KEYS[1])",
  "return {1, v}",
] as const;

/** 0 no está, 1 leído y borrado, 2 la clave no coincide, 3 valor mal formado */
export type BurnStatus = 0 | 1 | 2 | 3;

export type Burn = {
  status: BurnStatus;
  /** El texto cifrado que devuelve, o nada */
  value: string;
  /** Las líneas del script que corrieron, contadas desde 1; la última es la que devuelve */
  ran: number[];
  /** Si corrió el DEL */
  deleted: boolean;
};

/**
 * Una corrida del script. `stored` es lo que hay bajo la clave de Redis (null
 * si no hay nada) y `argv1`, el hash del verificador que presentó el pedido.
 */
export function burn(stored: string | null, argv1: string): Burn {
  const ran = [1, 2];
  if (stored === null) return { status: 0, value: "", ran, deleted: false };
  ran.push(3);
  if (stored.slice(0, 3) !== "v1:") {
    ran.push(10, 11);
    return { status: 1, value: stored, ran, deleted: true };
  }
  ran.push(4, 5);
  const sep = stored.indexOf(":", 3);
  if (sep < 0) return { status: 3, value: "", ran, deleted: false };
  ran.push(6);
  if (stored.slice(3, sep) !== argv1) return { status: 2, value: "", ran, deleted: false };
  ran.push(7, 8);
  return { status: 1, value: stored.slice(sep + 1), ran, deleted: true };
}

/* ---------- lo que contesta el servidor (handleBurn en main.go) ---------- */

export const GONE_ERROR = "this secret is gone - wrong link, expired, or already viewed";
export const WRONG_KEY_ERROR = "the key in this link does not match the secret; it was not opened and is still there";
export const WRONG_KEY_CODE = "wrong_key";

export type HttpStatus = 200 | 403 | 404 | 502;

export function httpOf(status: BurnStatus): HttpStatus {
  if (status === 1) return 200;
  if (status === 0) return 404;
  if (status === 2) return 403;
  return 502;
}

/* ---------- la página que abre el link (web/view.js) ---------- */

export type PageState = "ready" | "revealed" | "gone" | "badlink" | "wrongkey" | "undecryptable";

/**
 * Al cargar: si a la clave le falta algo, la página lo dice y no pide nada.
 * Si la clave tiene forma, pregunta por /meta y un 404 es «ya no existe».
 */
export function pageOnLoad(fragment: string, alive: boolean): { state: PageState; asked: boolean } {
  if (!fragment || !validKeyFragment(fragment)) return { state: "badlink", asked: false };
  return { state: alive ? "ready" : "gone", asked: true };
}

export type Reveal = { burn: Burn; http: HttpStatus; state: PageState };

/**
 * «Mostrar secreto»: un pedido, una corrida del script y lo que queda en
 * pantalla. `canDecrypt` dice si la clave del link es la que cifró el secreto.
 */
export function reveal(stored: string | null, presentedHash: string, canDecrypt: boolean): Reveal {
  const b = burn(stored, presentedHash);
  const http = httpOf(b.status);
  if (b.status === 2) return { burn: b, http, state: "wrongkey" };
  if (b.status === 0) return { burn: b, http, state: "gone" };
  if (b.status === 3) return { burn: b, http, state: "ready" };
  return { burn: b, http, state: canDecrypt ? "revealed" : "undecryptable" };
}

/**
 * Varios pedidos a la vez sobre el mismo secreto. Redis corre el script de a
 * uno, en el orden en que llegaron: cada corrida ve lo que dejó la anterior.
 */
export function race(stored: string, presentedHash: string, order: readonly number[]): { runs: { who: number; burn: Burn; http: HttpStatus }[]; winners: number[] } {
  let value: string | null = stored;
  const runs = order.map((who) => {
    const b = burn(value, presentedHash);
    if (b.deleted) value = null;
    return { who, burn: b, http: httpOf(b.status) };
  });
  return { runs, winners: runs.filter((r) => r.burn.status === 1).map((r) => r.who) };
}

/* ---------- el ejemplo fijo ---------- */

/**
 * Lo que las figuras muestran antes de que el lector cree nada, y lo que dibuja
 * el servidor. El id y la clave empiezan como el ejemplo de la propia página
 * (`/s/k2Lq…` y `#Xa9f…`, web/i18n.js); el resto de sus bytes y el IV salen de
 * un SHA-256 de un rótulo, y lo demás se calculó con las mismas llamadas que
 * usa la página. Los tests lo vuelven a calcular con WebCrypto.
 */
export const EXAMPLE = {
  secret: "s3cr3t",
  id: "k2Lqsq_2lnmK1fd06ci-cw",
  key: "Xa9feTanO1YNV6zTu5XjXbssrSpiIgP70SK97-5nUsg",
  ciphertext: "CjowN+EASE6NBaZZ2RoPZmp5eBluNA6gJN/+1P1eE0Rovg==",
  verifier: "xL0mKPUktMkURnVI1qcqL22dnFGDcQInS-67Etdq4Sg",
  verifierHash: "Uas5Hb_GEVBFI9_iCep3L0Um8lZ-kUgi_Xw9SH9XVro",
  /** La misma clave con el sexto carácter cambiado, y lo que la página deriva de ella */
  changedAt: 5,
  changedKey: "Xa9feUanO1YNV6zTu5XjXbssrSpiIgP70SK97-5nUsg",
  changedVerifier: "1upT4kK6zQi3gz7-dGP9TU3D0KJpjKq5Aft6q37Fy28",
  changedVerifierHash: "oTNEaY7ekQtxMtz38WGjXcRSisdn9kX5Mknm43yWVTs",
  /** Cuántos caracteres de la clave quedan en el link cortado */
  cutAt: 20,
} as const;

export type Made = {
  secret: string;
  id: string;
  key: string;
  ciphertext: string;
  verifierHash: string;
};

export const EXAMPLE_MADE: Made = EXAMPLE;

/* ---------- el link roto de tres formas ---------- */

/** Lo que le pasó al link: llegó entero, con un carácter cambiado o cortado */
export type Damage = "entero" | "cambiado" | "cortado";
export const DAMAGES: readonly Damage[] = ["entero", "cambiado", "cortado"];
/** Cómo se creó el secreto: con verificador (la página y vtss) o sin él (curl, clientes viejos) */
export type Created = "verificador" | "sin";
export const CREATED: readonly Created[] = ["verificador", "sin"];

/** La clave que trae el link del ejemplo, según lo que le pasó */
export function fragmentOf(damage: Damage): string {
  if (damage === "cambiado") return EXAMPLE.changedKey;
  if (damage === "cortado") return EXAMPLE.key.slice(0, EXAMPLE.cutAt);
  return EXAMPLE.key;
}

/** El verificador que la página deriva de esa clave; del link cortado no deriva nada */
export const verifierFor = (damage: Damage) => (damage === "entero" ? EXAMPLE.verifier : EXAMPLE.changedVerifier);

/** Lo que hay en Redis para el secreto del ejemplo, o null si ya se borró */
export const storedFor = (created: Created, alive: boolean) => (alive ? storedValue(EXAMPLE.ciphertext, created === "verificador" ? EXAMPLE.verifierHash : "") : null);

/**
 * Abrir el link y, si la página ofrece el botón, tocar «Mostrar secreto».
 * `reveal` es null cuando no sale ningún pedido de lectura.
 */
export function openLink(damage: Damage, created: Created, alive: boolean): { load: ReturnType<typeof pageOnLoad>; reveal: Reveal | null } {
  const load = pageOnLoad(fragmentOf(damage), alive);
  if (load.state !== "ready") return { load, reveal: null };
  const presented = damage === "entero" ? EXAMPLE.verifierHash : EXAMPLE.changedVerifierHash;
  return { load, reveal: reveal(storedFor(created, alive), presented, damage === "entero") };
}

/** Las líneas del script que deciden: la que devuelve y, si borró, el DEL de antes */
export const decisive = (b: Burn) => b.ran.slice(b.deleted ? -2 : -1);

/* ---------- cifrar de verdad, en el navegador del lector ---------- */

export function hasWebCrypto(c: Crypto | undefined = globalThis.crypto): boolean {
  return Boolean(c && c.subtle && typeof c.getRandomValues === "function");
}

/** vtVerifier: HKDF-SHA256 sobre la clave cruda, sin sal, 32 bytes */
export async function verifierOf(keyFragment: string, c: Crypto = globalThis.crypto): Promise<string> {
  const ikm = await c.subtle.importKey("raw", fromBase64(keyFragment), "HKDF", false, ["deriveBits"]);
  const bits = await c.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(0), info: new TextEncoder().encode(VERIFIER_INFO) }, ikm, 256);
  return toBase64Url(new Uint8Array(bits));
}

/** vtVerifierHash: el SHA-256 del verificador, que es lo único que se manda al crear */
export async function verifierHashOf(keyFragment: string, c: Crypto = globalThis.crypto): Promise<string> {
  const digest = await c.subtle.digest("SHA-256", fromBase64(await verifierOf(keyFragment, c)));
  return toBase64Url(new Uint8Array(digest));
}

/**
 * Lo que hace la página al tocar «Crear link» (vtEncrypt y vtVerifierHash), más
 * el id, que en la vida real lo pone el servidor con 16 bytes al azar. No hay
 * ningún pedido: lo que devuelve se queda en la memoria de la figura.
 */
export async function makeSecret(text: string, c: Crypto = globalThis.crypto): Promise<Made> {
  const key = await c.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  const iv = c.getRandomValues(new Uint8Array(IV_BYTES));
  const sealed = new Uint8Array(await c.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(text)));
  const blob = new Uint8Array(iv.length + sealed.length);
  blob.set(iv, 0);
  blob.set(sealed, iv.length);
  const keyFragment = toBase64Url(new Uint8Array(await c.subtle.exportKey("raw", key)));
  return {
    secret: text,
    id: toBase64Url(c.getRandomValues(new Uint8Array(ID_BYTES))),
    key: keyFragment,
    ciphertext: toBase64(blob),
    verifierHash: await verifierHashOf(keyFragment, c),
  };
}

/* ---------- para dibujar ---------- */

/** Los primeros `head` caracteres, puntos suspensivos y, si se pide, los últimos `tail` */
export function abbr(text: string, head: number, tail = 0): string {
  return text.length <= head + tail + 1 ? text : `${text.slice(0, head)}…${tail ? text.slice(-tail) : ""}`;
}

/** Parte un texto en renglones de hasta `max` caracteres, sin cortar palabras */
export function wrapWords(text: string, max: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    if (line && line.length + 1 + word.length > max) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  return lines;
}
