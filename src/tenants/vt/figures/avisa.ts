/**
 * Modelo de las cuatro figuras de «Tu monitor no puede vivir en el servidor que
 * vigila». Todo sale de homelab-blueprint (público): los nombres, la hora y los
 * mensajes son los de sus ejemplos, y las líneas de log se arman igual que en
 * monitoring/jobs/report-job.sh. Funciones puras: lo mismo en el servidor y en
 * el navegador.
 *
 *   backups/examples/cron.d-backups     la línea de las 02:30 y la clave backup-app-a
 *   monitoring/jobs/run-and-report.sh   corre el comando y conserva su código de salida
 *   monitoring/jobs/report-job.sh       el POST y las cuatro líneas de log
 *   monitoring/gatus/config.example.yaml  30h de plazo, chequeos cada 2m, tres fallas seguidas
 *   docs/diagrams/render.py             los siete pasos de la falla, el mapa y los estados del relay
 */

/* ---------- los nombres del ejemplo ---------- */

/** La clave del trabajo en la línea de cron y el grupo que le antepone report-job.sh */
export const JOB_KEY = "backup-app-a";
export const GATUS_GROUP = "jobs";
/** Gatus nombra el endpoint como «<grupo>_<nombre>» */
export const FULL_KEY = `${GATUS_GROUP}_${JOB_KEY}`;
/** La hora de la línea de cron, «30 2 * * *» */
export const JOB_TIME = "02:30";
/** Lo que escribe backup_snapshot.sh cuando falla el volcado de la base */
export const JOB_ERROR = "DUMP_CMD failed";
/** El ejemplo de uso de report-job.sh: «report-job.sh backup-app-a ok "" 42» */
export const EXAMPLE_DURATION = 42;
/** Plazos de los endpoints de trabajos, en horas (Gatus no tiene días) */
export const HEARTBEAT_HOURS = { daily: 30, weekly: 192 } as const;
/** Los chequeos del monitor: uno cada dos minutos, alerta a la tercera falla seguida */
export const PROBE_MINUTES = 2;
export const FAILURE_THRESHOLD = 3;
/** El texto con que queda en rojo un trabajo que dejó de avisar */
export const HEARTBEAT_MISSED = "no update received";

/* ---------- avisa-recorrido: una falla, del cron al mensaje ---------- */

export const LANES = ["cron", "wrapper", "backup", "gatus", "relay", "vos"] as const;
export type Lane = (typeof LANES)[number];

export const OUTCOMES = ["falla", "bien"] as const;
export type Outcome = (typeof OUTCOMES)[number];

export type Tone = "ink" | "bad" | "ok" | "muted";

export type Hop = {
  from: Lane;
  to: Lane;
  /** Vuelve hacia quien lo llamó: punteada */
  back: boolean;
  tone: Tone;
};

/** El código con que termina el backup, y con el que termina también el script que lo envuelve */
export const exitCode = (outcome: Outcome): 0 | 1 => (outcome === "falla" ? 1 : 0);

/** Los siete tramos del diagrama failure-path del repo, en orden */
export function hops(outcome: Outcome): Hop[] {
  const result: Tone = outcome === "falla" ? "bad" : "ok";
  const alert: Tone = outcome === "falla" ? "ink" : "muted";
  return [
    { from: "cron", to: "wrapper", back: false, tone: "ink" },
    { from: "wrapper", to: "backup", back: false, tone: "ink" },
    { from: "backup", to: "wrapper", back: true, tone: result },
    { from: "wrapper", to: "gatus", back: false, tone: "ink" },
    { from: "wrapper", to: "cron", back: true, tone: result },
    { from: "gatus", to: "relay", back: false, tone: alert },
    { from: "relay", to: "vos", back: false, tone: alert },
  ];
}

export const HOPS = 7;

/** Lo que recibe Gatus: las dos líneas del diagrama (el «…» es del diagrama) */
export function pushLines(outcome: Outcome): string[] {
  const post = `POST …/endpoints/${FULL_KEY}/external`;
  return outcome === "falla" ? [post, `success=false  error="exit 1: … ${JOB_ERROR}"`] : [post, "success=true"];
}

/** Lo que llega al chat cuando el trabajo falla. Si sale bien no hay alerta ni mensaje. */
export function chatCard(outcome: Outcome): { check: string; state: string; error: string } | null {
  return outcome === "falla" ? { check: `Jobs / ${JOB_KEY}`, state: "TRIGGERED", error: `exit 1: … ${JOB_ERROR}` } : null;
}

export type RecorridoState = {
  /** Paso actual, de 0 a 6 */
  step: number;
  /** Gatus ya recibió el resultado (desde el paso 4) */
  pushed: boolean;
  /** El mensaje ya llegó al chat (paso 7, solo si falló) */
  delivered: boolean;
};

export function recorridoAt(outcome: Outcome, step: number): RecorridoState {
  const s = Math.max(0, Math.min(HOPS - 1, step));
  return { step: s, pushed: s >= 3, delivered: outcome === "falla" && s === HOPS - 1 };
}

/* ---------- avisa-respuestas: qué contesta el monitor y qué queda escrito ---------- */

export const REPLIES = ["ok", "404", "auth", "none"] as const;
export type Reply = (typeof REPLIES)[number];

/** El código HTTP que ve report-job.sh en cada caso; «000» es lo que da curl cuando no conecta */
export const REPLY_CODE: Record<Reply, string> = { ok: "200", "404": "404", auth: "401", none: "000" };

/**
 * La línea que report-job.sh deja en el log según el código (líneas 118 a 132).
 * Las reales empiezan con la fecha entre corchetes; acá van desde «report-job: ».
 */
export function reportLog(code: string, { key = JOB_KEY, success = true, duration = EXAMPLE_DURATION } = {}): string {
  const full = `${GATUS_GROUP}_${key}`;
  let line: string;
  if (code.startsWith("2")) line = `${key} -> success=${success} duration=${duration}s`;
  else if (code === "404") line = `ERROR 404: Gatus does not know '${full}' (missing external endpoint, or group is not '${GATUS_GROUP}')`;
  else if (code === "401" || code === "403") line = `ERROR ${code}: token rejected for '${full}'`;
  else line = `COULD NOT PUSH ${full} (success=${success}): Gatus unreachable (http=${code})`;
  return `report-job: ${line}`;
}

export type Board = {
  /** El monitor contesta */
  up: boolean;
  /** El trabajo figura en el tablero */
  listed: boolean;
  /** Le llegó el aviso: verde y con el plazo cubierto */
  fresh: boolean;
};

/** Lo que muestra el tablero después de cada respuesta */
export function boardAfter(reply: Reply): Board {
  return { up: reply !== "none", listed: reply === "ok" || reply === "auth", fresh: reply === "ok" };
}

/** report-job.sh termina siempre con 0: mira, no participa */
export const REPORTER_EXIT = 0;

/* ---------- avisa-mapa: quién vigila a quién ---------- */

export const PIECES = ["nada", "servidor", "monitor", "casa", "relay"] as const;
export type Piece = (typeof PIECES)[number];

/** Las cinco flechas de monitoreo del diagrama de arquitectura */
export const EDGES = ["resultados", "chequeos", "alertas", "latido", "mensaje"] as const;
export type Edge = (typeof EDGES)[number];

export type Box = "servidor" | "monitor" | "relay";

export type MapState = {
  /** Cajas que dejaron de andar */
  gone: Box[];
  /** Flechas por las que ya no pasa nada */
  dead: Edge[];
  /** Flechas que llevan la noticia */
  news: Edge[];
  /** La casa quedó sin internet o sin luz: nada de adentro llega afuera */
  house: boolean;
};

export function mapAfter(piece: Piece): MapState {
  switch (piece) {
    case "servidor":
      return { gone: ["servidor"], dead: ["resultados", "chequeos"], news: ["alertas", "mensaje"], house: false };
    case "monitor":
      return { gone: ["monitor"], dead: ["resultados", "chequeos", "alertas", "latido"], news: ["mensaje"], house: false };
    case "casa":
      // adentro todo puede seguir andando; lo que no hay es salida
      return { gone: [], dead: ["alertas", "latido"], news: ["mensaje"], house: true };
    case "relay":
      return { gone: ["relay"], dead: ["alertas", "latido", "mensaje"], news: [], house: false };
    default:
      return { gone: [], dead: [], news: [], house: false };
  }
}

/* ---------- avisa-tablero: qué rompés y cuándo se entera cada vigía ---------- */

export const BREAKS = ["falla", "nocorre", "servidor", "monitor", "casa"] as const;
export type Break = (typeof BREAKS)[number];

export const LAMPS = ["aviso", "plazo", "chequeos", "latido"] as const;
export type Lamp = (typeof LAMPS)[number];

/**
 * off: no se enteró · red: se enteró · warn: el primer mensaje del relay ·
 * ok: la recuperación · down: vive en el monitor, que está caído ·
 * blind: anda, pero no tiene cómo avisar
 */
export type LampLight = "off" | "red" | "warn" | "ok" | "down" | "blind";

export type BoardState = {
  lamps: Record<Lamp, LampLight>;
  /** El trabajo tenía que avisar y no avisó nadie */
  silent: boolean;
  /** Chequeos del monitor fallados seguidos, de 0 a 3 */
  probes: number;
  /** La luz que acaba de cambiar en este momento, si alguna */
  changed: Lamp | null;
  /** Ya se enteró alguien */
  seen: boolean;
};

/** Cuántos momentos tiene cada rotura, contando el de antes de romper nada */
export const MOMENTS: Record<Break, number> = { falla: 2, nocorre: 3, servidor: 5, monitor: 5, casa: 5 };

const QUIET: Record<Lamp, LampLight> = { aviso: "off", plazo: "off", chequeos: "off", latido: "off" };

export function boardAt(what: Break, moment: number): BoardState {
  const t = Math.max(0, Math.min(MOMENTS[what] - 1, moment));
  const lamps = { ...QUIET };
  let probes = 0;
  let changed: Lamp | null = null;
  if (t === 0) return { lamps, silent: false, probes, changed, seen: false };

  if (what === "falla") {
    lamps.aviso = "red";
    changed = "aviso";
  } else if (what === "nocorre") {
    if (t >= 2) {
      lamps.plazo = "red";
      changed = "plazo";
    }
  } else if (what === "servidor") {
    probes = Math.min(FAILURE_THRESHOLD, t);
    changed = "chequeos";
    if (t >= FAILURE_THRESHOLD) lamps.chequeos = "red";
    if (t >= 4) {
      lamps.plazo = "red";
      changed = "plazo";
    }
  } else {
    // el monitor caído, o toda la casa sin internet o sin luz: solo queda el relay
    const inside: LampLight = what === "monitor" ? "down" : "blind";
    const back = t >= 4;
    lamps.aviso = lamps.plazo = lamps.chequeos = back ? "off" : inside;
    lamps.latido = t === 1 ? "off" : t === 2 ? "warn" : t === 3 ? "red" : "ok";
    changed = t === 1 ? null : "latido";
  }
  const seen = LAMPS.some((l) => lamps[l] === "red" || lamps[l] === "warn" || lamps[l] === "ok");
  // si el servidor sigue apagado a las 02:30, ese backup tampoco avisa
  const silent = what === "nocorre" || (what === "servidor" && t >= 4);
  return { lamps, silent, probes, changed, seen };
}
