/**
 * El protocolo del deck Redragon SS552 «Ragnaros» tal como lo habla el driver
 * VT-Ragnaros (ragnaros/protocol.py e inputmap.py). Funciones puras: las usan
 * las cuatro figuras del artículo y sus tests.
 *
 * Nada de esto sale de una captura del cable: son los bytes que arma y que
 * lee el código del driver.
 */

/** Todo lo que sale por el endpoint 0x03 va en paquetes de este tamaño (PACKET_SIZE) */
export const PACKET = 1024;
export const COLS = 5;
export const KEYS = 10;
export const KNOBS = 4;
export const PANELS = 4;

/** KEY_TO_SLOT: las teclas 0 a 4 son la fila de arriba; las 5 a 9, la de abajo */
export const KEY_TO_SLOT: readonly number[] = [10, 11, 12, 13, 14, 5, 6, 7, 8, 9];

export const slotOf = (key: number) => KEY_TO_SLOT[key];
/** En el paquete BAT va el slot más uno */
export const wireOf = (key: number) => KEY_TO_SLOT[key] + 1;
/** La tecla que muestra ese slot */
export const keyOfSlot = (slot: number) => KEY_TO_SLOT.indexOf(slot);
/** Los diez slots de las teclas, en orden: 5 a 14 */
export const KEY_SLOTS: readonly number[] = [...KEY_TO_SLOT].sort((a, b) => a - b);

export const hex = (n: number) => n.toString(16).toUpperCase().padStart(2, "0");
const bytes = (...ns: number[]) => ns.map(hex);

/* ---------- salida: una imagen son BAT, el JPEG en pedazos y STP ---------- */

/**
 * El ícono de ejemplo del artículo: assets/icons/sys_top.png a 112×112, girado
 * 180° y guardado como JPEG con calidad 90 pesa 2525 bytes (07/12/2026, con el
 * código del repo y Pillow 11.1.0). Empieza con FF D8.
 */
export const IMAGE_BYTES = 2525;

/** `CRT` y dos ceros: así empieza cada comando (command() en protocol.py) */
const CRT = bytes(0x43, 0x52, 0x54, 0x00, 0x00);

export type GroupId = "crt" | "bat" | "size" | "slot" | "soi" | "stp";
/** Un tramo del paquete que la figura muestra byte por byte */
export type Group = { id: GroupId; bytes: string[] };
export type Packet = {
  kind: "bat" | "jpeg" | "stp";
  groups: Group[];
  /** Bytes de la imagen que lleva este paquete */
  image: number;
  /** Ceros de relleno hasta completar los 1024 */
  zeros: number;
  /** Para los pedazos del JPEG: cuál es (desde 1) y cuántos son */
  part?: number;
  parts?: number;
};

const shown = (groups: Group[]) => groups.reduce((n, g) => n + g.bytes.length, 0);

/** Los paquetes que manda send_image() y después flush() para dibujar una tecla */
export function packets(key: number, size = IMAGE_BYTES): Packet[] {
  const head: Group[] = [
    { id: "crt", bytes: CRT },
    { id: "bat", bytes: bytes(0x42, 0x41, 0x54, 0x00, 0x00) },
    { id: "size", bytes: bytes(size >> 8, size & 0xff) },
    { id: "slot", bytes: bytes(wireOf(key)) },
  ];
  const out: Packet[] = [{ kind: "bat", groups: head, image: 0, zeros: PACKET - shown(head) }];
  const parts = Math.ceil(size / PACKET);
  for (let part = 1; part <= parts; part++) {
    const image = Math.min(PACKET, size - (part - 1) * PACKET);
    // el JPEG empieza con FF D8; de los demás bytes la figura no dice nada
    const groups: Group[] = part === 1 ? [{ id: "soi", bytes: bytes(0xff, 0xd8) }] : [];
    out.push({ kind: "jpeg", groups, image, zeros: PACKET - image, part, parts });
  }
  const tail: Group[] = [
    { id: "crt", bytes: CRT },
    { id: "stp", bytes: bytes(0x53, 0x54, 0x50) },
  ];
  out.push({ kind: "stp", groups: tail, image: 0, zeros: PACKET - shown(tail) });
  return out;
}

/* ---------- entrada: un reporte que empieza con ACK ---------- */

/** INPUT_CODES de inputmap.py */
export const KNOB_ROTATE: Readonly<Record<number, readonly [number, 1 | -1]>> = {
  0xa0: [0, -1],
  0xa1: [0, 1],
  0x50: [1, -1],
  0x51: [1, 1],
  0x90: [2, -1],
  0x91: [2, 1],
  0x70: [3, -1],
  0x71: [3, 1],
};
export const KNOB_PRESS: Readonly<Record<number, number>> = { 0x37: 0, 0x35: 1, 0x33: 2, 0x36: 3 };
export const STRIP_SWIPE: Readonly<Record<number, 1 | -1>> = { 0x38: -1, 0x39: 1 };
export const STRIP_TOUCH: Readonly<Record<number, number>> = { 0x40: 0, 0x41: 1, 0x42: 2, 0x43: 3 };

export type DeckEvent =
  | readonly ["key", number, boolean]
  | readonly ["knob", number, 1 | -1]
  | readonly ["knob_press", number, boolean]
  | readonly ["strip_swipe", 1 | -1, null]
  | readonly ["strip_touch", number, boolean]
  | readonly ["unknown", number, number];

/** parse_input() de inputmap.py, línea por línea */
export function parseInput(data: readonly number[]): DeckEvent | null {
  if (data.length < 11 || data[0] !== 0x41 || data[1] !== 0x43 || data[2] !== 0x4b) return null;
  const code = data[9];
  const state = data[10];
  if (code in KNOB_ROTATE) return ["knob", KNOB_ROTATE[code][0], KNOB_ROTATE[code][1]];
  if (code in KNOB_PRESS) return ["knob_press", KNOB_PRESS[code], Boolean(state)];
  if (code in STRIP_SWIPE) return ["strip_swipe", STRIP_SWIPE[code], null];
  if (code in STRIP_TOUCH) return ["strip_touch", STRIP_TOUCH[code], Boolean(state)];
  if (code >= 1 && code <= 10) return ["key", code - 1, Boolean(state)];
  return ["unknown", code, state];
}

/** Lo que el lector puede hacer sobre el dibujo */
export type Touch =
  | { kind: "key"; i: number; down: boolean }
  | { kind: "knob"; i: number; dir: 1 | -1 }
  | { kind: "knobPress"; i: number; down: boolean }
  | { kind: "panel"; i: number; down: boolean }
  | { kind: "swipe"; dir: 1 | -1 }
  | { kind: "noAck" }
  | { kind: "unknown" };

const codeFor = <T,>(table: Readonly<Record<number, T>>, match: (v: T) => boolean): number =>
  Number(Object.keys(table).find((k) => match(table[Number(k)])));

/** El código que el driver no conoce, el de test_garbage_is_ignored */
export const UNKNOWN_CODE = 0x77;

export type Report = {
  /** Empieza con «ACK» */
  ack: boolean;
  /** Byte 9 */
  code: number;
  /** Byte 10; null si el driver no lo mira para ese código */
  state: number | null;
};

export function reportOf(touch: Touch): Report {
  switch (touch.kind) {
    case "key":
      return { ack: true, code: touch.i + 1, state: touch.down ? 1 : 0 };
    case "knob":
      return { ack: true, code: codeFor(KNOB_ROTATE, ([i, d]) => i === touch.i && d === touch.dir), state: null };
    case "knobPress":
      return { ack: true, code: codeFor(KNOB_PRESS, (i) => i === touch.i), state: touch.down ? 1 : 0 };
    case "panel":
      return { ack: true, code: codeFor(STRIP_TOUCH, (i) => i === touch.i), state: touch.down ? 1 : 0 };
    case "swipe":
      return { ack: true, code: codeFor(STRIP_SWIPE, (d) => d === touch.dir), state: null };
    case "unknown":
      return { ack: true, code: UNKNOWN_CODE, state: 1 };
    case "noAck":
      return { ack: false, code: 0, state: 0 };
  }
}

/** Los 11 bytes que lee parse_input(). Lo que no mira va en cero, como en los tests del driver */
export function reportBytes(r: Report): number[] {
  if (!r.ack) return Array.from({ length: 11 }, () => 0);
  return [0x41, 0x43, 0x4b, 0, 0, 0, 0, 0, 0, r.code, r.state ?? 0];
}

/** El evento escrito como la tupla de Python que devuelve parse_input() */
export function eventText(e: DeckEvent | null): string {
  if (e === null) return "None";
  const [name, a, b] = e;
  const third = b === null ? "None" : typeof b === "boolean" ? (b ? "True" : "False") : String(b);
  const second = name === "unknown" ? `0x${hex(a)}` : String(a);
  return `("${name}", ${second}, ${third})`;
}
