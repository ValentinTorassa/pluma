/**
 * Lógica de las figuras de «Cambié el sistema operativo de una placa sin estar
 * ahí»: el arranque de prueba, los quince minutos para confirmar, los
 * cargadores y el disco.
 *
 * Funciones puras, sin React. Las variables, las unidades, los tiempos y los
 * tamaños salen de los scripts de la instalación y de sus comentarios, y los
 * tests los fijan. Acá no hay direcciones, nombres de máquina, sectores ni
 * identificadores: las figuras no los muestran.
 */

/* ---------- placa-intento: qué slot arranca en cada reinicio ---------- */

/** El entorno de GRUB que deja armado un solo arranque de prueba del slot B */
export const GRUB_ENV = { ORDER: "B A", B_OK: 1, B_TRY: 2 } as const;

/**
 * Con el contador en 3 GRUB ya no intenta el slot B. Lo dicen los comentarios
 * de la instalación («guarda 3 y el arranque siguiente vuelve a A»); el
 * archivo de GRUB que lo decide no está entre las fuentes, y por eso la figura
 * no escribe la comparación.
 */
export const INTENTOS = 3;

export type Slot = "A" | "B";

/** Qué slot elige GRUB y qué contador deja guardado antes de cargar el kernel */
export function grubArranca(bTry: number): { slot: Slot; bTry: number } {
  return bTry < INTENTOS ? { slot: "B", bTry: bTry + 1 } : { slot: "A", bTry };
}

/** Lo que puede pasar en el arranque de prueba */
export const CASOS = ["confirma", "panic", "emergencia", "sinRed"] as const;
export type Caso = (typeof CASOS)[number];
export type Falla = Exclude<Caso, "confirma">;

/** `panic=10`: segundos hasta que un kernel panic reinicia */
export const PANIC_S = 10;
/** `OnBootSec=15min`: minutos para confirmar antes de que el timer reinicie */
export const GUARDIA_MIN = 15;

export type Suceso =
  | "armado"
  | "sshContesta"
  | "confirmado"
  | "contado"
  | "enCero"
  | Falla
  | "vuelveA";

type MomentoBase = {
  /** Número de arranque; 0 = todavía no se reinició */
  arranque: number;
  /** En qué slot está la placa */
  slot: Slot;
  /** B_TRY como quedó guardado */
  bTry: number;
  /** B_TRY cambió en este momento */
  cambio: boolean;
  /** Lo que sigue pasa solo: la placa se reinicia, o alguien confirma */
  solo: boolean;
};

export type Momento = MomentoBase &
  ({ suceso: Exclude<Suceso, "vuelveA"> } | { suceso: "vuelveA"; /** Qué falló en el arranque anterior */ causa: Falla });

/**
 * Los momentos de un caso, en orden: armado, el arranque de prueba y lo que
 * viene después. Si confirmás, la placa queda en B y un segundo reinicio
 * muestra que el contador vuelve a 0 en cada arranque. Si no, el arranque
 * siguiente vuelve al slot A.
 */
export function momentos(caso: Caso): Momento[] {
  let bTry: number = GRUB_ENV.B_TRY;
  const out: Momento[] = [{ arranque: 0, slot: "A", bTry, cambio: false, solo: false, suceso: "armado" }];
  for (let n = 1; n <= 2; n++) {
    const g = grubArranca(bTry);
    const cambio = g.bTry !== bTry;
    bTry = g.bTry;
    if (g.slot === "A") {
      // solo se llega acá después de un intento fallido
      if (caso !== "confirma") out.push({ arranque: n, slot: "A", bTry, cambio, solo: false, suceso: "vuelveA", causa: caso });
      break;
    }
    if (caso === "confirma") {
      out.push({ arranque: n, slot: "B", bTry, cambio, solo: true, suceso: n === 1 ? "sshContesta" : "contado" });
      // la primera vez lo pone en 0 el script de confirmación; después, un servicio en cada arranque
      bTry = 0;
      out.push({ arranque: n, slot: "B", bTry, cambio: true, solo: false, suceso: n === 1 ? "confirmado" : "enCero" });
    } else {
      out.push({ arranque: n, slot: "B", bTry, cambio, solo: true, suceso: caso });
    }
  }
  return out;
}

/** El primer momento desde `i` en el que la figura se queda quieta (para reduced motion) */
export function descanso(caso: Caso, i: number): number {
  const list = momentos(caso);
  let k = Math.max(0, Math.min(list.length - 1, i));
  while (k < list.length - 1 && list[k].solo) k++;
  return k;
}

/* ---------- placa-guardia: un arranque de prueba, visto en el tiempo ---------- */

/** B_TRY durante el arranque de prueba: GRUB ya guardó el intento */
export const B_TRY_PRUEBA = grubArranca(GRUB_ENV.B_TRY).bTry;

export type Guardia = {
  /** Minuto del arranque, entre 0 y 15 */
  min: number;
  /** Existe /var/lib/boot-guard/confirmed */
  confirmado: boolean;
  /** boot-guard.timer: armado, desactivado al confirmar, o cumplido */
  timer: "armado" | "desactivado" | "cumplido";
  /** boot-guard.service corrió `systemctl reboot` */
  reinicia: boolean;
  bTry: number;
  /** En qué queda la placa */
  sistema: "prueba" | "arch" | "zimaos";
};

/**
 * El estado del arranque en el minuto `min`, si la confirmación llega en el
 * minuto `confirma` (o nunca, con null). Confirmar después de los quince
 * minutos no cuenta: el timer ya reinició.
 */
export function guardia(min: number, confirma: number | null): Guardia {
  const t = Math.max(0, Math.min(GUARDIA_MIN, min));
  const confirmado = confirma !== null && confirma < GUARDIA_MIN && t >= confirma;
  const cumplido = t >= GUARDIA_MIN;
  return {
    min: t,
    confirmado,
    timer: confirmado ? "desactivado" : cumplido ? "cumplido" : "armado",
    reinicia: cumplido && !confirmado,
    bTry: confirmado ? 0 : B_TRY_PRUEBA,
    sistema: confirmado ? "arch" : cumplido ? "zimaos" : "prueba",
  };
}

/** Minutos como reloj m:ss */
export function reloj(min: number): string {
  const s = Math.round(Math.max(0, min) * 60);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/* ---------- placa-cargadores: qué cargador usa el firmware en cada arranque ---------- */

/** Las dos entradas del firmware que la figura nombra. Van por nombre, sin número. */
export const ENTRADA_ARCH = "Arch Linux";
export const ENTRADA_RESPALDO = "UEFI OS";

export type Grub = "zimaos" | "arch";
export type Carpeta = "EFI/BOOT" | "EFI/arch";
export type Trazo = "lleno" | "puntos";

export type Camino = {
  /** De qué variable del firmware sale el arranque */
  desde: "BootOrder" | "BootNext";
  carpeta: Carpeta;
  grub: Grub;
  /** Pasa por la entrada «Slot B» del GRUB de ZimaOS */
  slotB: boolean;
  /** Lleno: el arranque de ese paso. Puntos: un camino que existe y no se usó. */
  trazo: Trazo;
};

export type Cargadores = {
  /** Entrada armada para un solo arranque */
  bootNext: string | null;
  /** Entradas de BootOrder por nombre; null = la fuente solo dice que lleva al GRUB de ZimaOS */
  orden: readonly string[] | null;
  /** Qué GRUB hay en cada carpeta de la partición de arranque */
  carpetas: { readonly "EFI/BOOT": Grub; readonly "EFI/arch": Grub | null };
  caminos: readonly Camino[];
};

const POR_ZIMAOS = { desde: "BootOrder", carpeta: "EFI/BOOT", grub: "zimaos", slotB: true } as const;

/** Antes, instalar al lado, un arranque por el GRUB de Arch, lo que pasaba sin hacer nada más, y después de borrar */
export const CARGADORES: readonly Cargadores[] = [
  {
    bootNext: null,
    orden: null,
    carpetas: { "EFI/BOOT": "zimaos", "EFI/arch": null },
    caminos: [{ ...POR_ZIMAOS, trazo: "lleno" }],
  },
  {
    // `grub-install --no-nvram`, `efibootmgr --create-only` y `efibootmgr --bootnext`: todavía no se reinició
    bootNext: ENTRADA_ARCH,
    orden: null,
    carpetas: { "EFI/BOOT": "zimaos", "EFI/arch": "arch" },
    caminos: [{ ...POR_ZIMAOS, trazo: "lleno" }],
  },
  {
    // BootNext vale para un arranque y se vacía
    bootNext: null,
    orden: null,
    carpetas: { "EFI/BOOT": "zimaos", "EFI/arch": "arch" },
    caminos: [{ desde: "BootNext", carpeta: "EFI/arch", grub: "arch", slotB: false, trazo: "lleno" }],
  },
  {
    // el arranque siguiente volvía a BootOrder; no hizo falta
    bootNext: null,
    orden: null,
    carpetas: { "EFI/BOOT": "zimaos", "EFI/arch": "arch" },
    caminos: [{ ...POR_ZIMAOS, trazo: "puntos" }],
  },
  {
    // el GRUB de Arch también en la ruta de respaldo, y BootOrder con las dos entradas
    bootNext: null,
    orden: [ENTRADA_ARCH, ENTRADA_RESPALDO],
    carpetas: { "EFI/BOOT": "arch", "EFI/arch": "arch" },
    caminos: [
      { desde: "BootOrder", carpeta: "EFI/arch", grub: "arch", slotB: false, trazo: "lleno" },
      { desde: "BootOrder", carpeta: "EFI/BOOT", grub: "arch", slotB: false, trazo: "puntos" },
    ],
  },
];

/** Los cinco tramos que la figura puede dibujar, del firmware a la carpeta y de la carpeta a la raíz */
export type Tramo = "nextArch" | "orderBoot" | "orderArch" | "archRoot" | "bootRoot";

/** Cómo va cada tramo en un paso: lleno, de puntos, o sin dibujar (null) */
export function tramos(paso: number): Record<Tramo, Trazo | null> {
  const { caminos } = CARGADORES[Math.max(0, Math.min(CARGADORES.length - 1, paso))];
  const de = (ok: (c: Camino) => boolean): Trazo | null => {
    const hits = caminos.filter(ok);
    if (!hits.length) return null;
    return hits.some((c) => c.trazo === "lleno") ? "lleno" : "puntos";
  };
  return {
    nextArch: de((c) => c.desde === "BootNext" && c.carpeta === "EFI/arch"),
    orderBoot: de((c) => c.desde === "BootOrder" && c.carpeta === "EFI/BOOT"),
    orderArch: de((c) => c.desde === "BootOrder" && c.carpeta === "EFI/arch"),
    archRoot: de((c) => c.carpeta === "EFI/arch"),
    bootRoot: de((c) => c.carpeta === "EFI/BOOT"),
  };
}

/* ---------- placa-disco: el disco antes y después ---------- */

/** La eMMC y la tabla final. Los tamaños son los de la tabla del disco, ya redondeados. */
export const DISCO = {
  dispositivo: "/dev/mmcblk0",
  gib: 29.1,
  final: [
    { n: 1, mib: 32, etiqueta: "ESP", fs: "vfat", monta: "/efi" },
    { n: 2, mib: 6 * 1024, etiqueta: "srv", fs: "ext4", monta: "/srv" },
    { n: 5, mib: 23 * 1024, etiqueta: "arch-root", fs: "ext4", monta: "/" },
  ],
  /** Lo que había antes: la partición de arranque, el slot B y las seis de ZimaOS que se borran */
  antes: { arranque: "casaos-boot", slotB: "casaos-system1", zimaos: [2, 3, 4, 6, 7, 8] },
} as const;

/** Antes, la tabla nueva, después, y por qué la raíz quedó en la 5 */
export const DISCO_PASOS = 4;

export type DiscoEstado = {
  /** Siguen las seis particiones de ZimaOS */
  zimaos: boolean;
  /** La entrada de la 5 ya llega hasta el final del disco */
  tabla5: boolean;
  /** El sistema de archivos de la 5 ya ocupa toda la partición (`resize2fs`) */
  fs5: boolean;
  /** Existe la partición 2 nueva, y tiene sistema de archivos */
  tabla2: boolean;
  fs2: boolean;
  /** Se resalta la numeración 1, 2, 5 */
  numeros: boolean;
};

export function discoEn(paso: number): DiscoEstado {
  const p = Math.max(0, Math.min(DISCO_PASOS - 1, paso));
  return { zimaos: p === 0, tabla5: p >= 1, fs5: p >= 2, tabla2: p >= 1, fs2: p >= 2, numeros: p === 3 };
}

/**
 * Del tamaño de la 5 antes de crecer no hay dato: se dibuja con esta parte de
 * su ancho final, y la figura lo dice.
 */
export const P5_ANTES = 0.36;

export type Tramos = { p1: readonly [number, number]; p2: readonly [number, number]; p5: readonly [number, number] };

/**
 * Reparto de una barra de ancho `W`, como [x, ancho]. La partición 1 (32 MiB
 * en 29,1 GiB) no se vería: lleva un ancho mínimo fijo y no va a escala. La 2
 * y la 5 se reparten el resto en proporción a sus tamaños.
 */
export function barra(W: number, min1: number): Tramos {
  const [, p2, p5] = DISCO.final;
  const resto = W - min1;
  const w2 = (resto * p2.mib) / (p2.mib + p5.mib);
  return { p1: [0, min1], p2: [min1, w2], p5: [min1 + w2, resto - w2] };
}
