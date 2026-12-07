#!/usr/bin/env node
/**
 * Íconos a mano del tenant vt que no vienen de la maqueta.
 *
 * Cada ícono se define abajo con primitivas (línea, polígono, círculo, arco,
 * curva, rayado, relleno de fondo) en un viewBox de 64×64, y este script les
 * pone el pulso: cada borde recto es un trazo propio que se pasa un poco de
 * las puntas y se comba apenas, los círculos son poligonales que cierran
 * pasándose del comienzo y el rayado son trazos finos en diagonal. El azar
 * sale del nombre del ícono, así que la salida es siempre la misma.
 *
 *   node scripts/vt-icons.mjs           reescribe icons.generated.ts
 *   node scripts/vt-icons.mjs --check   falla si el archivo quedó viejo
 *
 * Para sumar un ícono: agregarlo a DEFS, correr el script, mirarlo a 44 y
 * 56 px en claro y en oscuro, y darle una regla en src/tenants/vt/lib/icons.ts.
 * Los diez de la maqueta viven en components/icons.ts y no pasan por acá.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const OUT = new URL("../src/tenants/vt/components/icons.generated.ts", import.meta.url);

const MAIN = 2.1; // trazo principal
const THIN = 1.2; // rayado
const DASH = "3.5 4";

/* ---------- azar con semilla ---------- */

function seedOf(text) {
  let h = 2166136261;
  for (const c of text) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Un decimal como mucho, sin ceros de más */
function n(v) {
  const r = Math.round(v * 10) / 10;
  return String(Object.is(r, -0) ? 0 : r);
}

const rad = (deg) => (deg * Math.PI) / 180;

/* ---------- primitivas ---------- */

function pen(name) {
  const next = rng(seedOf(name));
  const r = (a, b) => a + (b - a) * next();

  /** Borde recto: se pasa de las puntas y se comba un poco */
  function line(x1, y1, x2, y2, opts = {}) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const ux = (x2 - x1) / len;
    const uy = (y2 - y1) / len;
    const px = -uy;
    const py = ux;
    const one = (o) => (o === 0 ? r(-0.15, 0.25) : o === undefined ? (len >= 12 ? r(0.1, 1.4) : r(-0.2, 0.6)) : o);
    const [o1, o2] = Array.isArray(opts.over) ? opts.over.map(one) : [one(opts.over), one(opts.over)];
    const j = () => r(-0.35, 0.35);
    const j1 = j();
    const j2 = j();
    const bow = r(-0.8, 0.8) * Math.min(1, len / 18);
    const sx = x1 - ux * o1 + px * j1;
    const sy = y1 - uy * o1 + py * j1;
    const ex = x2 + ux * o2 + px * j2;
    const ey = y2 + uy * o2 + py * j2;
    const mx = (x1 + x2) / 2 + px * bow;
    const my = (y1 + y2) / 2 + py * bow;
    return `M${n(sx)} ${n(sy)}Q${n(mx)} ${n(my)} ${n(ex)} ${n(ey)}`;
  }

  /** Polígono o quebrada: un trazo por lado */
  function poly(pts, opts = {}) {
    const out = [];
    const last = opts.close ? pts.length : pts.length - 1;
    for (let i = 0; i < last; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[(i + 1) % pts.length];
      out.push(line(x1, y1, x2, y2, opts));
    }
    return out.join("");
  }

  /** Círculo o elipse: poligonal temblorosa que cierra pasándose del comienzo */
  function ellipse(cx, cy, rx, ry) {
    const per = 2 * Math.PI * Math.sqrt((rx * rx + ry * ry) / 2);
    const k = Math.max(10, Math.min(26, Math.round(per / 1.8)));
    const a0 = r(0, 2 * Math.PI);
    const dir = next() < 0.5 ? 1 : -1;
    const extra = rx < 2 ? 0 : next() < 0.5 ? 1 : 2;
    const wob = rx < 2 ? 0.06 : 0.035;
    const pts = [];
    for (let i = 0; i <= k + extra; i++) {
      const a = a0 + (dir * i * 2 * Math.PI) / k;
      const f = 1 + r(-wob, wob);
      pts.push(`${n(cx + rx * f * Math.cos(a))} ${n(cy + ry * f * Math.sin(a))}`);
    }
    return `M${pts.join("L")}`;
  }

  /** Arco de elipse entre dos ángulos (grados, con el eje y hacia abajo) */
  function arc(cx, cy, rx, ry, deg0, deg1) {
    const span = rad(deg1 - deg0);
    const len = Math.abs(span) * ((rx + ry) / 2);
    const k = Math.max(3, Math.round(len / 1.9));
    const pts = [];
    for (let i = 0; i <= k; i++) {
      const a = rad(deg0) + (span * i) / k;
      const f = 1 + r(-0.03, 0.03) * (i === 0 || i === k ? 0.4 : 1);
      pts.push(`${n(cx + rx * f * Math.cos(a))} ${n(cy + ry * f * Math.sin(a))}`);
    }
    return `M${pts.join("L")}`;
  }

  /** Curva suave con un punto de control */
  function quad(x1, y1, cx, cy, x2, y2) {
    const j = (v, a) => v + r(-a, a);
    return `M${n(j(x1, 0.3))} ${n(j(y1, 0.3))}Q${n(j(cx, 0.6))} ${n(j(cy, 0.6))} ${n(j(x2, 0.3))} ${n(j(y2, 0.3))}`;
  }

  /** Rayado a 45° recortado al polígono */
  function hatch(pts, opts = {}) {
    const gap = opts.gap ?? 4.6;
    const sums = pts.map(([x, y]) => x + y);
    const out = [];
    for (let c = Math.max(...sums) - r(0.7, 1.5); c > Math.min(...sums) + 0.4; c -= gap + r(-0.2, 0.2)) {
      const hits = [];
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i];
        const [bx, by] = pts[(i + 1) % pts.length];
        const ca = ax + ay - c;
        const cb = bx + by - c;
        if (ca === cb || ca * cb > 0) continue;
        const t = ca / (ca - cb);
        hits.push([ax + (bx - ax) * t, ay + (by - ay) * t]);
      }
      hits.sort((p, q) => q[0] - p[0]);
      for (let i = 0; i + 1 < hits.length; i += 2) {
        const [x1, y1] = hits[i];
        const [x2, y2] = hits[i + 1];
        if (Math.hypot(x2 - x1, y2 - y1) < 0.9) continue;
        const j = () => r(-0.15, 0.15);
        out.push(
          `M${n(x1 + j())} ${n(y1 + j())}Q${n((x1 + x2) / 2 + j())} ${n((y1 + y2) / 2 + j())} ${n(x2 + j())} ${n(y2 + j())}`,
        );
      }
    }
    return out.join("");
  }

  return {
    line: (a) => line(...a),
    poly: (a) => poly(...a),
    circle: ([cx, cy, rr]) => ellipse(cx, cy, rr, rr),
    ellipse: (a) => ellipse(...a),
    arc: (a) => arc(...a),
    quad: (a) => quad(...a),
    hatch: (a) => hatch(...a),
  };
}

/** Rellenos del color del fondo: sin pulso, para que tapen justo */
function ground(part) {
  if (part.ground) return `M${part.ground.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}Z`;
  const [cx, cy, rx, ry = rx] = part.groundRound;
  return `M${n(cx - rx)} ${n(cy)}a${n(rx)} ${n(ry)} 0 1 0 ${n(2 * rx)} 0a${n(rx)} ${n(ry)} 0 1 0 ${n(-2 * rx)} 0Z`;
}

const rect = (x1, y1, x2, y2) => [
  [x1, y1],
  [x2, y1],
  [x2, y2],
  [x1, y2],
];

/* ---------- definiciones ---------- */

/**
 * Cada parte es un relleno (`ground` con un polígono, `groundRound` con
 * [cx, cy, rx, ry?]) o un grupo de trazos (`w`, y `dash`/`opacity` si hacen
 * falta) con sus operaciones: ["line", x1, y1, x2, y2, { over }],
 * ["poly", puntos, { close, over }], ["circle", cx, cy, r],
 * ["ellipse", cx, cy, rx, ry], ["arc", cx, cy, rx, ry, grados0, grados1],
 * ["quad", x1, y1, cx, cy, x2, y2] y ["hatch", polígono, { gap }].
 * `over: 0` deja la punta en su lugar (para trazos que mueren contra otro).
 */
export const DEFS = {
  // candado: oauth, tls, cifrado, login
  lock: {
    rotate: 4,
    parts: [
      { ops: [["line", 22, 29, 22, 20, { over: 0 }], ["arc", 32, 20, 10, 10, 180, 360], ["line", 42, 20, 42, 29, { over: 0 }]] },
      { ground: rect(14, 28, 50, 56) },
      { ops: [["poly", rect(14, 28, 50, 56), { close: true }], ["circle", 32, 39, 3.8], ["line", 32, 43, 32, 50, { over: 0 }]] },
    ],
  },
  // robot: agentes, IA
  robot: {
    rotate: 5,
    parts: [
      {
        ops: [
          ["line", 32, 20, 32, 12.5, { over: 0 }],
          ["circle", 32, 9.8, 2.7],
          ["line", 14, 31, 9, 31, { over: 0 }],
          ["line", 9, 28.5, 9, 41.5, { over: 0 }],
          ["line", 14, 39, 9, 39, { over: 0 }],
          ["line", 50, 31, 55, 31, { over: 0 }],
          ["line", 55, 28.5, 55, 41.5, { over: 0 }],
          ["line", 50, 39, 55, 39, { over: 0 }],
        ],
      },
      { ground: rect(14, 20, 50, 53) },
      {
        ops: [
          ["poly", rect(14, 20, 50, 53), { close: true }],
          ["circle", 24.5, 32, 3.6],
          ["circle", 39.5, 32, 3.6],
          ["line", 23.5, 44, 40.5, 44, { over: 0 }],
          ["line", 29.3, 41.6, 29.3, 46.4, { over: 0 }],
          ["line", 34.7, 41.6, 34.7, 46.4, { over: 0 }],
        ],
      },
    ],
  },
  // pared de ladrillos: firewall, ufw
  wall: {
    rotate: -3,
    parts: [
      { ground: rect(8, 15, 56, 51) },
      { w: THIN, ops: [["hatch", rect(33, 28, 47, 38)], ["hatch", rect(9, 40, 23, 50)]] },
      {
        ops: [
          ["poly", rect(8, 15, 56, 51), { close: true }],
          ["line", 8, 27, 56, 27],
          ["line", 8, 39, 56, 39],
          ["line", 24, 15, 24, 27, { over: 0 }],
          ["line", 40, 15, 40, 27, { over: 0 }],
          ["line", 16, 27, 16, 39, { over: 0 }],
          ["line", 32, 27, 32, 39, { over: 0 }],
          ["line", 48, 27, 48, 39, { over: 0 }],
          ["line", 24, 39, 24, 51, { over: 0 }],
          ["line", 40, 39, 40, 51, { over: 0 }],
        ],
      },
    ],
  },
  // ficha USB: drivers, dispositivos
  usb: {
    rotate: -8,
    parts: [
      { ground: rect(22, 7, 42, 25) },
      {
        ops: [
          ["poly", rect(22, 7, 42, 25), { close: true }],
          ["poly", rect(26, 12.5, 30.5, 18), { close: true, over: 0 }],
          ["poly", rect(33.5, 12.5, 38, 18), { close: true, over: 0 }],
        ],
      },
      { ground: rect(17, 25, 47, 57) },
      { w: THIN, ops: [["hatch", rect(18.5, 42, 45.5, 55.5), { gap: 5.6 }]] },
      { ops: [["poly", rect(17, 25, 47, 57), { close: true }], ["line", 17, 40.5, 47, 40.5, { over: 0 }]] },
    ],
  },
  // monitor con un pulso: monitoreo, healthchecks
  pulse: {
    rotate: -5,
    parts: [
      { ground: rect(8, 11, 56, 44) },
      {
        ops: [
          ["poly", rect(8, 11, 56, 44), { close: true }],
          ["line", 32, 44, 32, 52.5, { over: 0 }],
          ["line", 21, 53, 43, 53],
        ],
      },
      {
        ops: [
          [
            "poly",
            [
              [12.5, 29],
              [21.5, 29],
              [25.5, 19.5],
              [31, 37.5],
              [35.5, 24],
              [38.5, 29],
              [51.5, 29],
            ],
            { over: 0 },
          ],
        ],
      },
    ],
  },
  // chip con patas: placas, hardware, firmware
  chip: {
    rotate: -6,
    parts: [
      {
        ops: [
          ["line", 25, 19, 25, 9.5, { over: 0 }],
          ["line", 32, 19, 32, 9.5, { over: 0 }],
          ["line", 39, 19, 39, 9.5, { over: 0 }],
          ["line", 25, 45, 25, 54.5, { over: 0 }],
          ["line", 32, 45, 32, 54.5, { over: 0 }],
          ["line", 39, 45, 39, 54.5, { over: 0 }],
          ["line", 19, 25, 9.5, 25, { over: 0 }],
          ["line", 19, 32, 9.5, 32, { over: 0 }],
          ["line", 19, 39, 9.5, 39, { over: 0 }],
          ["line", 45, 25, 54.5, 25, { over: 0 }],
          ["line", 45, 32, 54.5, 32, { over: 0 }],
          ["line", 45, 39, 54.5, 39, { over: 0 }],
        ],
      },
      { ground: rect(18, 18, 46, 46) },
      { w: THIN, ops: [["hatch", rect(26, 26, 38, 38)]] },
      { ops: [["poly", rect(18, 18, 46, 46), { close: true }], ["poly", rect(25.5, 25.5, 38.5, 38.5), { close: true, over: 0 }]] },
    ],
  },
  // caja: paquetes, Debian
  box: {
    rotate: 4,
    parts: [
      {
        ground: [
          [32, 9],
          [54, 19],
          [54, 45],
          [32, 57],
          [10, 45],
          [10, 19],
        ],
      },
      {
        w: THIN,
        ops: [
          [
            "hatch",
            [
              [11.5, 22],
              [30.5, 31.5],
              [30.5, 54.5],
              [11.5, 44.5],
            ],
            { gap: 6 },
          ],
        ],
      },
      {
        ops: [
          ["line", 32, 9, 54, 19],
          ["line", 54, 19, 32, 30],
          ["line", 32, 30, 10, 19],
          ["line", 10, 19, 32, 9],
          ["line", 10, 19, 10, 45],
          ["line", 54, 19, 54, 45],
          ["line", 10, 45, 32, 57],
          ["line", 32, 57, 54, 45],
          ["line", 32, 30, 32, 57, { over: 0 }],
          ["line", 21, 14, 43, 24.5, { over: 0 }],
          ["line", 43, 24.5, 43, 34.5, { over: 0 }],
        ],
      },
    ],
  },
  // mando: juegos, comandle
  game: {
    rotate: -5,
    parts: [
      { ground: rect(19, 20, 45, 46) },
      { groundRound: [19, 33, 13] },
      { groundRound: [45, 33, 13] },
      {
        ops: [
          ["line", 19, 20, 45, 20, { over: 0 }],
          ["arc", 45, 33, 13, 13, 270, 450],
          ["line", 45, 46, 19, 46, { over: 0 }],
          ["arc", 19, 33, 13, 13, 90, 270],
          ["line", 13, 33, 25.5, 33, { over: 0 }],
          ["line", 19.2, 26.8, 19.2, 39.2, { over: 0 }],
          ["circle", 40.5, 37, 2.8],
          ["circle", 48, 30, 2.8],
        ],
      },
    ],
  },
  // anzuelo: webhooks
  hook: {
    rotate: -5,
    parts: [
      { dash: true, ops: [["line", 37, 10, 53, 6, { over: 0 }]] },
      {
        ops: [
          ["circle", 33, 12, 4.6],
          ["line", 33, 16.8, 33, 41, { over: 0 }],
          ["arc", 23.5, 41, 9.5, 11.5, 0, 180],
          ["line", 14, 41, 14, 30, { over: 0 }],
          ["line", 14, 30, 20.5, 37, { over: 0 }],
        ],
      },
    ],
  },
  // boleto: JWT, sesiones
  ticket: {
    rotate: -8,
    parts: [
      { ground: rect(8, 19, 56, 47) },
      {
        ops: [
          ["line", 8, 19, 56, 19],
          ["line", 8, 47, 56, 47],
          ["line", 8, 19, 8, 28.5, { over: [1, 0] }],
          ["arc", 8, 33, 4.5, 4.5, -90, 90],
          ["line", 8, 37.5, 8, 47, { over: [0, 1] }],
          ["line", 56, 19, 56, 28.5, { over: [1, 0] }],
          ["arc", 56, 33, 4.5, 4.5, 270, 90],
          ["line", 56, 37.5, 56, 47, { over: [0, 1] }],
          ["line", 16, 28, 32, 28, { over: 0 }],
          ["line", 16, 35.5, 27, 35.5, { over: 0 }],
          ["circle", 48, 33, 3.6],
        ],
      },
      { dash: true, ops: [["line", 39.5, 20.5, 39.5, 45.5, { over: 0 }]] },
    ],
  },
  // medalla: experiencia, certificaciones
  badge: {
    rotate: 4,
    parts: [
      {
        ops: [
          ["line", 22, 33, 16.5, 54.5, { over: 0 }],
          ["line", 16.5, 54.5, 24, 50, { over: 0 }],
          ["line", 24, 50, 28.5, 57, { over: 0 }],
          ["line", 28.5, 57, 31.5, 38, { over: 0 }],
          ["line", 42, 33, 47.5, 54.5, { over: 0 }],
          ["line", 47.5, 54.5, 40, 50, { over: 0 }],
          ["line", 40, 50, 35.5, 57, { over: 0 }],
          ["line", 35.5, 57, 32.5, 38, { over: 0 }],
        ],
      },
      { groundRound: [32, 23, 15] },
      {
        ops: [
          ["circle", 32, 23, 15],
          ["line", 25.5, 23.5, 30.5, 28.5, { over: 0 }],
          ["line", 30.5, 28.5, 39.5, 17.5, { over: 0 }],
        ],
      },
    ],
  },
  // nube: AWS, Terraform
  cloud: {
    rotate: 3,
    parts: [
      {
        ground: [
          [10, 41],
          [12, 33],
          [18, 29.5],
          [19.5, 21],
          [27.5, 15.5],
          [37, 17],
          [42, 25.5],
          [50, 27],
          [55.5, 35],
          [53, 44],
          [46, 48],
          [17, 48],
        ],
      },
      { w: THIN, ops: [["hatch", rect(20, 40.5, 44, 46.5)]] },
      {
        ops: [
          ["arc", 18.5, 39, 9, 9, 95, 255],
          ["arc", 30, 27.5, 12, 12, 172, 355],
          ["arc", 44.5, 37, 11, 11, 252, 445],
          ["line", 17, 48, 46, 48, { over: 0 }],
        ],
      },
    ],
  },
  // rack: servidores, proxies, un 502
  server: {
    rotate: 3,
    parts: [
      { ground: rect(10, 9, 54, 55) },
      { w: THIN, ops: [["hatch", rect(11.5, 41.2, 52.5, 53.5), { gap: 5.6 }]] },
      {
        ops: [
          ["poly", rect(10, 9, 54, 55), { close: true }],
          ["line", 10, 24.3, 54, 24.3, { over: 0 }],
          ["line", 10, 39.7, 54, 39.7, { over: 0 }],
          ["line", 27, 16.7, 47.5, 16.7, { over: 0 }],
          ["line", 27, 32, 47.5, 32, { over: 0 }],
        ],
      },
      { w: 1.4, ops: [["circle", 17.5, 16.7, 1.6], ["circle", 17.5, 32, 1.6]] },
    ],
  },
  // enchufe: puertos, sockets
  plug: {
    rotate: -6,
    parts: [
      {
        ops: [
          ["poly", rect(23.5, 7.5, 28.5, 22), { close: true, over: 0 }],
          ["poly", rect(35.5, 7.5, 40.5, 22), { close: true, over: 0 }],
          ["quad", 32, 44, 31, 54.5, 45, 57],
        ],
      },
      {
        ground: [
          [17, 22],
          [47, 22],
          [47, 35],
          [40, 44],
          [24, 44],
          [17, 35],
        ],
      },
      {
        ops: [
          [
            "poly",
            [
              [17, 22],
              [47, 22],
              [47, 35],
              [40, 44],
              [24, 44],
              [17, 35],
            ],
            { close: true },
          ],
          ["line", 17, 29, 47, 29, { over: 0 }],
        ],
      },
    ],
  },
  // bicho: CVE, vulnerabilidades
  bug: {
    rotate: -7,
    parts: [
      {
        ops: [
          ["line", 22, 31, 11, 25, { over: 0 }],
          ["line", 21, 39, 9.5, 39, { over: 0 }],
          ["line", 22, 47, 11.5, 53, { over: 0 }],
          ["line", 42, 31, 53, 25, { over: 0 }],
          ["line", 43, 39, 54.5, 39, { over: 0 }],
          ["line", 42, 47, 52.5, 53, { over: 0 }],
          ["line", 28.5, 16, 24, 8, { over: 0 }],
          ["line", 35.5, 16, 40, 8, { over: 0 }],
        ],
      },
      { groundRound: [32, 20.5, 6.5, 6] },
      { groundRound: [32, 39, 11.5, 15] },
      {
        w: THIN,
        ops: [
          [
            "hatch",
            [
              [33.5, 26],
              [39, 28.5],
              [42, 35],
              [42, 43],
              [39, 49.5],
              [33.5, 52],
            ],
          ],
        ],
      },
      {
        ops: [
          ["arc", 32, 22.5, 6.5, 7, 178, 362],
          ["ellipse", 32, 39, 11.5, 15],
          ["line", 32, 24.5, 32, 53.5, { over: 0 }],
        ],
      },
    ],
  },
  // campana: avisos, alarmas
  bell: {
    rotate: 6,
    parts: [
      {
        ground: [
          [16, 45],
          [20, 30],
          [24, 19],
          [32, 15],
          [40, 19],
          [44, 30],
          [48, 45],
        ],
      },
      {
        ops: [
          ["quad", 15, 45, 19.5, 41, 20, 30],
          ["quad", 20, 30, 20.5, 15.5, 32, 15],
          ["quad", 32, 15, 43.5, 15.5, 44, 30],
          ["quad", 44, 30, 44.5, 41, 49, 45],
          ["line", 12, 45, 52, 45],
          ["circle", 32, 11.6, 2.7],
          ["arc", 32, 46, 5, 6, 8, 172],
        ],
      },
    ],
  },
  // escudo: seguridad en general
  shield: {
    rotate: -4,
    parts: [
      {
        ground: [
          [32, 8],
          [50, 14],
          [50, 31],
          [45, 45],
          [32, 56],
          [19, 45],
          [14, 31],
          [14, 14],
        ],
      },
      {
        w: THIN,
        ops: [
          [
            "hatch",
            [
              [33.5, 11],
              [48.2, 16],
              [48.2, 31],
              [44, 43.5],
              [33.5, 52.5],
            ],
          ],
        ],
      },
      {
        ops: [
          ["line", 32, 8, 50, 14],
          ["line", 50, 14, 50, 31, { over: [1, 0] }],
          ["quad", 50, 31, 49, 46, 32, 56],
          ["quad", 32, 56, 15, 46, 14, 31],
          ["line", 14, 31, 14, 14, { over: [0, 1] }],
          ["line", 14, 14, 32, 8],
          ["line", 32, 8.5, 32, 55.5, { over: 0 }],
        ],
      },
    ],
  },
  // sobre: mail, phishing
  mail: {
    rotate: 4,
    parts: [
      { ground: rect(8, 15, 56, 49) },
      {
        ops: [
          ["poly", rect(8, 15, 56, 49), { close: true }],
          ["line", 8, 15, 32, 35, { over: [0, 0.5] }],
          ["line", 56, 15, 32, 35, { over: [0, 0.5] }],
          ["line", 8, 49, 24.5, 33.5, { over: 0 }],
          ["line", 56, 49, 39.5, 33.5, { over: 0 }],
        ],
      },
    ],
  },
  // cilindro: bases de datos
  db: {
    rotate: -3,
    parts: [
      {
        ground: [
          [13, 14],
          [51, 14],
          [51, 50],
          [45, 55],
          [32, 56.5],
          [19, 55],
          [13, 50],
        ],
      },
      { groundRound: [32, 14.5, 19, 6.5] },
      {
        ops: [
          ["ellipse", 32, 14.5, 19, 6.5],
          ["line", 13, 14.5, 13, 49.5, { over: 0 }],
          ["line", 51, 14.5, 51, 49.5, { over: 0 }],
          ["arc", 32, 49.5, 19, 6.5, 0, 180],
          ["arc", 32, 26.2, 19, 6.5, 0, 180],
          ["arc", 32, 37.8, 19, 6.5, 0, 180],
        ],
      },
    ],
  },
  // nodos: redes, VPN
  nodes: {
    rotate: 5,
    parts: [
      {
        ops: [
          ["line", 32, 34, 32, 13, { over: 0 }],
          ["line", 32, 34, 13.5, 48, { over: 0 }],
          ["line", 32, 34, 50.5, 48, { over: 0 }],
        ],
      },
      { dash: true, ops: [["line", 19, 48.5, 45, 48.5, { over: 0 }]] },
      { groundRound: [32, 12.5, 5.6] },
      { groundRound: [13, 48.5, 5.6] },
      { groundRound: [51, 48.5, 5.6] },
      { groundRound: [32, 34, 4.4] },
      { ops: [["circle", 32, 12.5, 5.6], ["circle", 13, 48.5, 5.6], ["circle", 51, 48.5, 5.6], ["circle", 32, 34, 4.4]] },
    ],
  },
  // disco rígido: discos, particiones, copias
  disk: {
    rotate: -4,
    parts: [
      { ground: rect(10, 9, 54, 55) },
      {
        ops: [
          ["poly", rect(10, 9, 54, 55), { close: true }],
          ["circle", 29, 29, 13.5],
          ["circle", 29, 29, 2.8],
          ["line", 47.5, 48, 36, 36.5, { over: 0 }],
          ["circle", 48, 48.5, 2.5],
        ],
      },
    ],
  },
  // globo: DNS, dominios, la web
  globe: {
    rotate: -6,
    parts: [
      {
        ops: [
          ["circle", 32, 32, 22],
          ["ellipse", 32, 32, 9.5, 22],
          ["line", 10, 32, 54, 32, { over: 0 }],
          ["line", 14.2, 20.5, 49.8, 20.5, { over: 0 }],
          ["line", 14.2, 43.5, 49.8, 43.5, { over: 0 }],
        ],
      },
    ],
  },
  // libro abierto: libros, lecturas
  book: {
    rotate: -5,
    parts: [
      {
        ground: [
          [8, 15],
          [32, 19],
          [56, 15],
          [56, 49],
          [32, 53],
          [8, 49],
        ],
      },
      {
        ops: [
          ["line", 8, 15, 32, 19, { over: [1, 0] }],
          ["line", 32, 19, 56, 15, { over: [0, 1] }],
          ["line", 8, 15, 8, 49],
          ["line", 56, 15, 56, 49],
          ["line", 8, 49, 32, 53, { over: [1, 0] }],
          ["line", 32, 53, 56, 49, { over: [0, 1] }],
          ["line", 32, 19, 32, 53, { over: 0 }],
          ["line", 13, 24.5, 27, 26.8, { over: 0 }],
          ["line", 13, 31.5, 27, 33.8, { over: 0 }],
          ["line", 13, 38.5, 22, 40, { over: 0 }],
          ["line", 37, 26.8, 51, 24.5, { over: 0 }],
          ["line", 37, 33.8, 51, 31.5, { over: 0 }],
          ["line", 37, 40.8, 51, 38.5, { over: 0 }],
        ],
      },
    ],
  },
  // lupa: búsquedas, diagnóstico
  lens: {
    rotate: 0,
    parts: [
      {
        ops: [
          ["line", 37.5, 40, 51, 53.5, { over: 0 }],
          ["line", 40, 37.5, 53.5, 51, { over: 0 }],
          ["line", 51, 53.5, 53.5, 51, { over: 0.4 }],
        ],
      },
      { groundRound: [26.5, 26.5, 16] },
      { ops: [["circle", 26.5, 26.5, 16], ["arc", 26.5, 26.5, 10.5, 10.5, 188, 258]] },
    ],
  },
};

/* ---------- salida ---------- */

export function buildIcons(defs = DEFS) {
  const icons = {};
  for (const [name, def] of Object.entries(defs)) {
    const p = pen(name);
    icons[name] = {
      rotate: def.rotate,
      parts: def.parts.map((part) => {
        if (part.ground || part.groundRound) return { d: ground(part), ground: true };
        const d = part.ops.map(([op, ...args]) => p[op](args)).join("");
        const out = { d, w: part.w ?? MAIN };
        if (part.dash) out.dash = part.dash === true ? DASH : part.dash;
        if (part.opacity) out.opacity = part.opacity;
        return out;
      }),
    };
  }
  return icons;
}

function partSource(part) {
  const fields = [`d: ${JSON.stringify(part.d)}`];
  if (part.ground) fields.push("ground: true");
  if (part.w !== undefined) fields.push(`w: ${part.w}`);
  if (part.dash) fields.push(`dash: ${JSON.stringify(part.dash)}`);
  if (part.opacity) fields.push(`opacity: ${part.opacity}`);
  return `      { ${fields.join(", ")} },`;
}

export function source(icons = buildIcons()) {
  const body = Object.entries(icons)
    .map(([name, icon]) =>
      [`  ${name}: {`, `    rotate: ${icon.rotate},`, "    parts: [", ...icon.parts.map(partSource), "    ],", "  },"].join(
        "\n",
      ),
    )
    .join("\n");
  return `/**
 * Íconos a mano que no vienen de la maqueta, en viewBox 64×64 y con las mismas
 * partes que los de icons.ts. Los genera scripts/vt-icons.mjs: no editar este
 * archivo; cambiar la definición ahí y volver a correrlo.
 */
export const GENERATED_ICONS = {
${body}
} as const;
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const text = source();
  if (process.argv.includes("--check")) {
    const current = readFileSync(OUT, "utf8");
    if (current !== text) {
      console.error("icons.generated.ts quedó viejo: correr node scripts/vt-icons.mjs");
      process.exit(1);
    }
    console.log(`icons.generated.ts al día (${Object.keys(DEFS).length} íconos)`);
  } else {
    writeFileSync(OUT, text);
    console.log(`icons.generated.ts: ${Object.keys(DEFS).length} íconos`);
  }
}
