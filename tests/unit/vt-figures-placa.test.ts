import { describe, expect, it } from "vitest";

/** Ancho aproximado de un texto del dibujo: sans de 12 px, título de 13 px y monoespaciado de 11,5 y 10,5 px */
const sans = (s: string) => s.length * 6.2;
const title = (s: string) => s.length * 7.1;
const mono = (s: string) => s.length * 6.95;
const small = (s: string) => s.length * 6.35;

/** Todos los textos de un objeto de messages.ts, con las funciones evaluadas con valores de ejemplo */
function texts(node: unknown): string[] {
  if (typeof node === "string") return [node];
  if (typeof node === "function") return [String((node as (...a: unknown[]) => unknown)(3, "B"))];
  if (Array.isArray(node)) return node.flatMap(texts);
  if (node && typeof node === "object") return Object.values(node).flatMap(texts);
  return [];
}

/** El texto de un rótulo sin sus etiquetas: se repite hasta que no queda ninguna, para que sacar una no arme otra */
function sinEtiquetas(s: string): string {
  let antes: string;
  do {
    antes = s;
    s = s.replace(/<\/?\w+>/g, "");
  } while (s !== antes);
  return s;
}

describe("vt: figuras de «Cambié el sistema operativo de una placa sin estar ahí»", () => {
  const NAMES = ["placa-intento", "placa-guardia", "placa-cargadores", "placa-disco"] as const;

  it("las cuatro figuras están registradas, anchas, con su descripción y un pie que dice de dónde salen", async () => {
    const { FIGURES, isFigureName } = await import("@/tenants/vt/figures/registry");
    for (const name of NAMES) {
      expect(isFigureName(name)).toBe(true);
      expect(FIGURES[name]).toMatchObject({ wide: true });
      expect(FIGURES[name].label.length).toBeGreaterThan(200);
    }
    // ninguna es una captura, y lo que va acelerado o sin escala lo dice el pie
    expect(FIGURES["placa-intento"].caption).toMatch(/No es una captura de la placa, y las esperas van aceleradas/);
    expect(FIGURES["placa-guardia"].caption).toMatch(/El reloj va acelerado/);
    expect(FIGURES["placa-cargadores"].caption).toMatch(/No es una salida de efibootmgr/);
    expect(FIGURES["placa-disco"].caption).toMatch(/van sin medida\. La partición 1 no está a escala/);
  });

  it("ningún texto lleva direcciones, MAC, identificadores, números de entrada ni sectores", async () => {
    const { FIGURES } = await import("@/tenants/vt/figures/registry");
    const { copy } = await import("@/tenants/vt/messages");
    const f = copy.figures;
    const all = [
      ...texts([f.placaIntento, f.placaGuardia, f.placaCargadores, f.placaDisco]),
      ...NAMES.flatMap((n) => [FIGURES[n].label, FIGURES[n].caption ?? ""]),
    ];
    expect(all.length).toBeGreaterThan(120);
    for (const t of all) {
      // IPv4, MAC, GUID
      expect(t).not.toMatch(/\b\d{1,3}(\.\d{1,3}){3}\b/);
      expect(t).not.toMatch(/\b[0-9a-f]{2}(:[0-9a-f]{2}){5}\b/i);
      expect(t).not.toMatch(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i);
      // entradas de arranque por número, y sectores (cinco dígitos o más)
      expect(t).not.toMatch(/Boot[0-9A-F]{4}/);
      expect(t).not.toMatch(/\b0\d{3}\b/);
      expect(t).not.toMatch(/\d{5,}/);
    }
    // las entradas del firmware van por nombre
    expect(f.placaCargadores.steps[4]).toMatch(/«Arch Linux».*«UEFI OS»/);
  });

  it("placa-intento: el entorno armado deja un solo intento para el slot B", async () => {
    const { GRUB_ENV, grubArranca, INTENTOS, B_TRY_PRUEBA } = await import("@/tenants/vt/figures/placa");
    // grub-editenv … set ORDER="B A" B_OK=1 B_TRY=2
    expect(GRUB_ENV).toEqual({ ORDER: "B A", B_OK: 1, B_TRY: 2 });
    expect(INTENTOS).toBe(3);
    // con 2, GRUB arranca B una vez y guarda 3; con 3 ya no lo intenta y vuelve a A
    expect(grubArranca(2)).toEqual({ slot: "B", bTry: 3 });
    expect(grubArranca(3)).toEqual({ slot: "A", bTry: 3 });
    // confirmado, el contador queda en 0 y cada arranque lo sube a 1
    expect(grubArranca(0)).toEqual({ slot: "B", bTry: 1 });
    expect(B_TRY_PRUEBA).toBe(3);
  });

  it("placa-intento: si confirmás la placa queda en Arch, y el contador vuelve a 0 en cada arranque", async () => {
    const { momentos } = await import("@/tenants/vt/figures/placa");
    const seen = momentos("confirma").map((x) => [x.arranque, x.slot, x.bTry, x.suceso, x.solo]);
    expect(seen).toEqual([
      [0, "A", 2, "armado", false],
      [1, "B", 3, "sshContesta", true],
      [1, "B", 0, "confirmado", false],
      [2, "B", 1, "contado", true],
      [2, "B", 0, "enCero", false],
    ]);
  });

  it("placa-intento: un kernel panic, el shell de emergencia o nadie confirmando devuelven la placa a ZimaOS", async () => {
    const { CASOS, descanso, GUARDIA_MIN, momentos, PANIC_S } = await import("@/tenants/vt/figures/placa");
    expect(CASOS).toEqual(["confirma", "panic", "emergencia", "sinRed"]);
    // panic=10 y OnBootSec=15min
    expect(PANIC_S).toBe(10);
    expect(GUARDIA_MIN).toBe(15);
    for (const caso of ["panic", "emergencia", "sinRed"] as const) {
      const list = momentos(caso);
      expect(list.map((x) => [x.arranque, x.slot, x.bTry, x.suceso, x.solo])).toEqual([
        [0, "A", 2, "armado", false],
        // GRUB ya guardó el intento antes de que algo falle
        [1, "B", 3, caso, true],
        [2, "A", 3, "vuelveA", false],
      ]);
      expect(list[2]).toMatchObject({ causa: caso, cambio: false });
      // con reduced motion, un toque deja la placa donde termina
      expect(descanso(caso, 1)).toBe(2);
    }
    expect(descanso("confirma", 1)).toBe(2);
    expect(descanso("confirma", 3)).toBe(4);
    expect(descanso("confirma", 0)).toBe(0);
  });

  it("placa-intento: cada momento tiene su línea, su oración y, si pasa solo, su espera", async () => {
    const { CASOS, momentos } = await import("@/tenants/vt/figures/placa");
    const { ESPERA } = await import("@/tenants/vt/figures/PlacaIntento");
    const { copy } = await import("@/tenants/vt/messages");
    const m = copy.figures.placaIntento;
    for (const caso of CASOS) {
      expect(m.cases[caso]).toBeTruthy();
      for (const mo of momentos(caso)) {
        const key = mo.suceso === "vuelveA" ? mo.causa : mo.suceso;
        expect(m.log[key].line).toBeTruthy();
        expect(mo.suceso === "vuelveA" ? m.back[mo.causa] : m.result[mo.suceso]).toBeTruthy();
        if (mo.solo) expect(ESPERA[mo.suceso]).toBeGreaterThan(900);
      }
    }
    // las líneas son las de los scripts
    expect(m.log.armado.line).toBe('grub-editenv /mnt/boot/EFI/BOOT/grubenv set ORDER="B A" B_OK=1 B_TRY=2');
    expect(m.log.confirmado.line).toBe('grub-editenv /efi/EFI/BOOT/grubenv set B_TRY=0 B_OK=1 ORDER="B A"');
    expect(m.log.enCero.line).toBe("grub-editenv /efi/EFI/BOOT/grubenv set B_TRY=0 B_OK=1");
    expect(m.log.panic.line).toBe("panic=10");
    expect(m.log.emergencia.line).toBe("ExecStart=/usr/bin/systemctl --force reboot");
    expect(m.log.sinRed.line).toBe("ExecStart=/usr/bin/systemctl reboot");
    // la figura no escribe la comparación del contador ni dice qué pasa con B_OK al volver a A
    for (const t of texts(m).map(sinEtiquetas)) {
      expect(t).not.toMatch(/B_TRY\s*[<>]/);
      expect(t).not.toMatch(/B_OK=0/);
    }
  });

  it("placa-intento: los rótulos entran en sus cajas", async () => {
    const { INTENTO_GEO } = await import("@/tenants/vt/figures/PlacaIntento");
    const { copy } = await import("@/tenants/vt/messages");
    const m = copy.figures.placaIntento;
    for (const G of Object.values(INTENTO_GEO)) {
      expect(G.slotA.x + G.slotA.w).toBeLessThanOrEqual(G.W);
      expect(G.slotB.x + G.slotB.w).toBeLessThanOrEqual(G.W);
      expect(G.slotB.y + G.slotB.h).toBeLessThanOrEqual(G.H);
      for (const line of [m.env.order, m.env.ok, m.env.attempt(3)]) expect(mono(line)).toBeLessThanOrEqual(G.env.w - 28);
      expect(title(m.env.title)).toBeLessThanOrEqual(G.env.w - 26);
      for (const line of [m.grub.idle, m.grub.pick(2, "B")]) expect(sans(line)).toBeLessThanOrEqual(G.grub.w - 24);
      expect(title(m.grub.title)).toBeLessThanOrEqual(G.grub.w - 24);
      expect(title(m.slotA.title)).toBeLessThanOrEqual(G.slotA.w - 24);
      for (const line of [m.slotB.trial, m.slotB.ok, m.slotB.was, ...Object.values(m.notes)]) {
        expect(sans(line)).toBeLessThanOrEqual(G.slotB.w - 24);
      }
    }
  });

  it("placa-guardia: confirmar antes de los quince minutos desactiva el timer y pone el contador en 0", async () => {
    const { guardia, reloj } = await import("@/tenants/vt/figures/placa");
    // arranque de prueba, todavía sin confirmar
    expect(guardia(4, 6)).toEqual({ min: 4, confirmado: false, timer: "armado", reinicia: false, bTry: 3, sistema: "prueba" });
    // desde el minuto en que confirmás
    expect(guardia(6, 6)).toEqual({ min: 6, confirmado: true, timer: "desactivado", reinicia: false, bTry: 0, sistema: "arch" });
    // llegan los quince minutos y no pasa nada
    expect(guardia(15, 6)).toMatchObject({ confirmado: true, timer: "desactivado", reinicia: false, sistema: "arch" });
    expect(guardia(15, 14)).toMatchObject({ confirmado: true, reinicia: false, bTry: 0 });
    expect(reloj(0)).toBe("0:00");
    expect(reloj(6)).toBe("6:00");
    expect(reloj(7.5)).toBe("7:30");
    expect(reloj(15)).toBe("15:00");
  });

  it("placa-guardia: si nadie confirma, a los quince minutos reinicia y GRUB ya contó el arranque", async () => {
    const { guardia } = await import("@/tenants/vt/figures/placa");
    expect(guardia(14.9, null)).toMatchObject({ timer: "armado", reinicia: false, bTry: 3, sistema: "prueba" });
    expect(guardia(15, null)).toEqual({ min: 15, confirmado: false, timer: "cumplido", reinicia: true, bTry: 3, sistema: "zimaos" });
    // confirmar a los quince ya es tarde
    expect(guardia(15, 15)).toMatchObject({ confirmado: false, reinicia: true });
    // fuera de rango, el minuto se queda en los bordes
    expect(guardia(-2, null).min).toBe(0);
    expect(guardia(40, null).min).toBe(15);
  });

  it("placa-guardia: las unidades y los comandos son los de la instalación, y los rótulos entran", async () => {
    const { GUARDIA_GEO } = await import("@/tenants/vt/figures/PlacaGuardia");
    const { copy } = await import("@/tenants/vt/messages");
    const m = copy.figures.placaGuardia;
    expect(m.units.lines).toEqual([
      "OnBootSec=15min",
      "ConditionPathExists=!/var/lib/boot-guard/confirmed",
      "ExecStart=/usr/bin/systemctl reboot",
    ]);
    expect(m.confirm.lines).toEqual([
      "touch /var/lib/boot-guard/confirmed",
      "systemctl disable --now boot-guard.timer",
      'grub-editenv /efi/EFI/BOOT/grubenv set B_TRY=0 B_OK=1 ORDER="B A"',
    ]);
    expect(m.unit(15)).toBe("nunca");
    expect(m.unit(1)).toBe("al minuto");
    expect(m.unit(6)).toBe("a los 6 min");
    expect(m.ticks).toEqual(["0:00", "5:00", "10:00", "15:00"]);
    for (const G of Object.values(GUARDIA_GEO)) {
      expect(G.board.x + G.board.w).toBeLessThanOrEqual(G.W);
      expect(G.board.y + G.board.h).toBeLessThanOrEqual(G.H);
      for (const t of Object.values(m.board)) expect(title(t)).toBeLessThanOrEqual(G.board.w - 24);
      for (const t of [m.me.wait, m.me.never, m.me.done("14:00")]) expect(sans(t)).toBeLessThanOrEqual(G.me.w - 24);
      // en la ancha, tres columnas adentro de la placa; en la angosta, un renglón por dato
      if (!G.narrow) {
        expect(G.file.at[0] + 20 + mono(m.file.name)).toBeLessThanOrEqual(G.timer.at[0] - 8);
        expect(G.timer.at[0] + mono(m.timer.name)).toBeLessThanOrEqual(G.counter.at[0] - 8);
        expect(G.counter.at[0] + sans(m.counter.counted)).toBeLessThanOrEqual(G.W - 8);
      }
    }
  });

  it("placa-cargadores: BootNext vale para un arranque y las entradas van por nombre", async () => {
    const { CARGADORES, ENTRADA_ARCH, ENTRADA_RESPALDO } = await import("@/tenants/vt/figures/placa");
    const { STEPS } = await import("@/tenants/vt/figures/PlacaCargadores");
    expect(CARGADORES).toHaveLength(5);
    expect(STEPS).toBe(5);
    expect([ENTRADA_ARCH, ENTRADA_RESPALDO]).toEqual(["Arch Linux", "UEFI OS"]);
    // armado en el paso 2, usado en el 3, vacío desde ahí
    expect(CARGADORES.map((s) => s.bootNext)).toEqual([null, "Arch Linux", null, null, null]);
    // de BootOrder la fuente solo da el estado final
    expect(CARGADORES.map((s) => s.orden)).toEqual([null, null, null, null, ["Arch Linux", "UEFI OS"]]);
    // el GRUB de Arch aparece al lado en el paso 2 y llega a la ruta de respaldo recién al final
    expect(CARGADORES.map((s) => s.carpetas["EFI/arch"])).toEqual([null, "arch", "arch", "arch", "arch"]);
    expect(CARGADORES.map((s) => s.carpetas["EFI/BOOT"])).toEqual(["zimaos", "zimaos", "zimaos", "zimaos", "arch"]);
  });

  it("placa-cargadores: el camino de cada paso", async () => {
    const { CARGADORES, tramos } = await import("@/tenants/vt/figures/placa");
    const zimaos = { nextArch: null, orderBoot: "lleno", orderArch: null, archRoot: null, bootRoot: "lleno" };
    // antes y recién instalado: por el GRUB de ZimaOS y su entrada «Slot B»
    expect(tramos(0)).toEqual(zimaos);
    expect(tramos(1)).toEqual(zimaos);
    expect(CARGADORES[1].caminos).toEqual(CARGADORES[0].caminos);
    expect(CARGADORES[0].caminos[0]).toMatchObject({ grub: "zimaos", slotB: true });
    // un arranque por BootNext y el GRUB de Arch
    expect(tramos(2)).toEqual({ nextArch: "lleno", orderBoot: null, orderArch: null, archRoot: "lleno", bootRoot: null });
    expect(CARGADORES[2].caminos[0]).toMatchObject({ desde: "BootNext", grub: "arch", slotB: false });
    // lo que pasaba sin hacer nada más: de puntos, porque no hizo falta
    expect(tramos(3)).toEqual({ ...zimaos, orderBoot: "puntos", bootRoot: "puntos" });
    // después de borrar, los dos caminos son del GRUB de Arch
    expect(tramos(4)).toEqual({ nextArch: null, orderBoot: "puntos", orderArch: "lleno", archRoot: "lleno", bootRoot: "puntos" });
    expect(CARGADORES[4].caminos.every((c) => c.grub === "arch" && !c.slotB)).toBe(true);
    // fuera de rango no rompe
    expect(tramos(9)).toEqual(tramos(4));
  });

  it("placa-cargadores: los rótulos entran en casillas y carpetas", async () => {
    const { CARGADORES_GEO } = await import("@/tenants/vt/figures/PlacaCargadores");
    const { copy } = await import("@/tenants/vt/messages");
    const m = copy.figures.placaCargadores;
    for (const G of Object.values(CARGADORES_GEO)) {
      for (const cell of [G.next, G.order]) {
        expect(cell.x).toBeGreaterThanOrEqual(G.fw.x + 10);
        expect(cell.x + cell.w).toBeLessThanOrEqual(G.fw.x + G.fw.w - 10);
        for (const t of [m.firmware.zimaos, m.firmware.empty, "Arch Linux, UEFI OS"]) expect(sans(t)).toBeLessThanOrEqual(cell.w - 20);
        expect(small(m.firmware.cmd)).toBeLessThanOrEqual(cell.w - 20);
      }
      for (const dir of [G.arch, G.boot]) {
        expect(dir.x).toBeGreaterThanOrEqual(G.esp.x + 10);
        expect(dir.x + dir.w).toBeLessThanOrEqual(G.esp.x + G.esp.w - 10);
        // cuatro renglones adentro de la carpeta
        expect(22 + 3 * G.row).toBeLessThanOrEqual(dir.h - 6);
        for (const t of [m.grubs.zimaos, m.grubs.arch, m.grubs.copy, m.dirs.missing]) expect(sans(t)).toBeLessThanOrEqual(dir.w - 20);
        for (const t of [m.cmds.install, m.cmds.removable, m.files.arch, m.files.boot, m.files.zimaos]) {
          expect(small(t)).toBeLessThanOrEqual(dir.w - 18);
        }
      }
      expect(G.root.x + G.root.w).toBeLessThanOrEqual(G.W);
      expect(G.root.y + G.root.h).toBeLessThanOrEqual(G.H);
    }
    expect(m.steps).toHaveLength(5);
    expect(m.cmds).toEqual({ install: "grub-install --no-nvram", removable: "grub-install --removable" });
  });

  it("placa-disco: los tamaños son los de la tabla final y la numeración quedó 1, 2, 5", async () => {
    const { DISCO, DISCO_PASOS, discoEn } = await import("@/tenants/vt/figures/placa");
    expect(DISCO.dispositivo).toBe("/dev/mmcblk0");
    expect(DISCO.gib).toBe(29.1);
    expect(DISCO.final.map((p) => [p.n, p.mib, p.fs, p.monta])).toEqual([
      [1, 32, "vfat", "/efi"],
      [2, 6 * 1024, "ext4", "/srv"],
      [5, 23 * 1024, "ext4", "/"],
    ]);
    // las tres entran en el disco
    expect(DISCO.final.reduce((a, p) => a + p.mib, 0) / 1024).toBeLessThanOrEqual(DISCO.gib);
    expect(DISCO.antes).toEqual({ arranque: "casaos-boot", slotB: "casaos-system1", zimaos: [2, 3, 4, 6, 7, 8] });
    expect(DISCO_PASOS).toBe(4);
    // antes
    expect(discoEn(0)).toEqual({ zimaos: true, tabla5: false, fs5: false, tabla2: false, fs2: false, numeros: false });
    // la tabla nueva: la entrada de la 5 llega al final, pero el sistema de archivos todavía no
    expect(discoEn(1)).toEqual({ zimaos: false, tabla5: true, fs5: false, tabla2: true, fs2: false, numeros: false });
    // resize2fs y el ext4 de /srv
    expect(discoEn(2)).toEqual({ zimaos: false, tabla5: true, fs5: true, tabla2: true, fs2: true, numeros: false });
    expect(discoEn(3)).toEqual({ ...discoEn(2), numeros: true });
  });

  it("placa-disco: la 2 y la 5 van a escala entre sí, y la 1 lleva un ancho mínimo", async () => {
    const { barra, P5_ANTES } = await import("@/tenants/vt/figures/placa");
    const { DISCO_GEO, NUMEROS_X } = await import("@/tenants/vt/figures/PlacaDisco");
    const { copy } = await import("@/tenants/vt/messages");
    const m = copy.figures.placaDisco;
    for (const G of Object.values(DISCO_GEO)) {
      const { p1, p2, p5 } = barra(G.W, G.min1);
      expect(p1).toEqual([0, G.min1]);
      expect(p2[0]).toBe(G.min1);
      expect(p5[0]).toBeCloseTo(p2[0] + p2[1], 6);
      expect(p5[0] + p5[1]).toBeCloseTo(G.W, 6);
      // 6 GiB y 23 GiB
      expect(p2[1] / p5[1]).toBeCloseTo(6 / 23, 6);
      // el número de cada partición entra en su tramo, y «Arch» en la 5 de antes
      expect(p1[1]).toBeGreaterThanOrEqual(22);
      expect(p2[1]).toBeGreaterThanOrEqual(40);
      expect(36 + sans(m.arch)).toBeLessThanOrEqual(p5[1] * P5_ANTES - 6);
      // «sin usar todavía» entra en lo que la tabla le agregó a la 5
      expect(sans(m.unused)).toBeLessThanOrEqual(p5[1] * (1 - P5_ANTES) - 12);
      // arriba y abajo de la barra, los rótulos no se salen ni se pisan
      expect(p5[0] + sans(m.same)).toBeLessThanOrEqual(G.W);
      expect(p5[0] + sans(m.grow)).toBeLessThanOrEqual(G.W);
      expect(sans(m.notToScale) + 12 + sans(m.toEnd)).toBeLessThanOrEqual(G.W);
      expect(sans(m.numbers) + 8).toBeLessThanOrEqual(NUMEROS_X - 8);
      expect(NUMEROS_X + 7 * 22 + 8).toBeLessThanOrEqual(G.W);
    }
    expect(P5_ANTES).toBeGreaterThan(0.2);
    expect(P5_ANTES).toBeLessThan(0.6);
    // tres tablas de texto (antes, tabla nueva, después) para cuatro pasos
    expect(m.rows).toHaveLength(3);
    expect(m.steps).toHaveLength(4);
    expect(m.rows[2].map((r) => [r.n, r.name, r.size])).toEqual([
      ["1", "ESP", "32 MiB"],
      ["2", "srv", "6 GiB"],
      ["5", "arch-root", "23 GiB"],
    ]);
    // del disco de antes no hay medidas, salvo la partición de arranque
    expect(m.rows[0].map((r) => r.size)).toEqual(["32 MiB", "sin medida", "sin medida"]);
  });
});
