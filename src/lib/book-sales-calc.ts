/**
 * Panel de ventas del libro (feature `bookSales`): canales, validación de lo
 * que llega de los formularios y el resumen (stock, neto, resultado). Puro, sin
 * base ni `server-only`, para testearlo (tests/unit/book-sales.test.ts). La
 * lectura y escritura están en `src/lib/book-sales.ts`.
 *
 * El repo es público: acá van solo reglas y valores por defecto que no son
 * secretos (comisiones publicadas de cada plataforma). Los datos del negocio
 * (ventas, clientes, el link de pago) viven en la base, detrás del login.
 */

export const BOOK_CHANNEL_KEYS = [
  "directa",
  "meli",
  "mano",
  "libreria",
  "marketplace",
  "empresas",
  "ebook",
  "leanpub",
  "kdp",
] as const;
export type BookChannelKey = (typeof BOOK_CHANNEL_KEYS)[number];

export type BookChannel = {
  key: BookChannelKey;
  /** Comisión por defecto, fracción del total de la venta (0,13 = 13 %) */
  commissionPct: number;
  /** Envío por defecto, por venta (no por libro) */
  shipping: number;
  /** Embalaje por defecto, por venta */
  packaging: number;
  /** Digital: no mueve stock */
  digital: boolean;
  /** Venta que hace una librería con un ejemplar en consignación: baja lo que está en la librería */
  consignment: boolean;
};

const ch = (
  key: BookChannelKey,
  commissionPct: number,
  shipping = 0,
  packaging = 0,
  opts: { digital?: boolean; consignment?: boolean } = {},
): BookChannel => ({
  key,
  commissionPct,
  shipping,
  packaging,
  digital: opts.digital ?? false,
  consignment: opts.consignment ?? false,
});

/** Valores por defecto para precargar; cada venta guarda lo que se cobró de verdad. Los nombres están en `messages.admin.bookSales.channels` */
export const BOOK_CHANNELS: readonly BookChannel[] = [
  ch("directa", 0.018, 7500, 800),
  ch("meli", 0.13, 6790, 800),
  ch("mano", 0),
  ch("libreria", 0.3, 0, 0, { consignment: true }),
  ch("marketplace", 0),
  ch("empresas", 0),
  ch("ebook", 0.018, 0, 0, { digital: true }),
  ch("leanpub", 0.2, 0, 0, { digital: true }),
  ch("kdp", 0.3, 0, 0, { digital: true }),
];

export const SALE_STATUSES = ["pendiente", "pagada", "enviada", "entregada", "cancelada"] as const;
export type SaleStatus = (typeof SALE_STATUSES)[number];

/** Signo sobre el stock en mano y sobre lo que está en librerías. Los nombres están en `messages.admin.bookSales.moveKinds` */
export const MOVE_KINDS = {
  tirada: { stock: 1, consigned: 0 },
  consignacion: { stock: -1, consigned: 1 },
  devolucion: { stock: 1, consigned: -1 },
  donacion: { stock: -1, consigned: 0 },
  regalo: { stock: -1, consigned: 0 },
  sorteo: { stock: -1, consigned: 0 },
  deposito: { stock: -1, consigned: 0 },
  danado: { stock: -1, consigned: 0 },
  ajuste: { stock: 1, consigned: 0 },
} as const;
export type MoveKind = keyof typeof MOVE_KINDS;

export const EXPENSE_STATUSES = ["previsto", "pagado"] as const;
export type ExpenseStatus = (typeof EXPENSE_STATUSES)[number];

export const DEFAULT_PRICE = 35_000;
export const DEFAULT_STOCK_ALERT = 20;
const MAX_MONEY = 100_000_000;
const MAX_QTY = 10_000;
const MAX_TEXT = 500;

/**
 * Hosts de Mercado Pago aceptados para el link de pago. Cualquier otro se
 * rechaza: el link se copia y se manda a compradores, y un dominio parecido
 * (o un `javascript:`) pegado por error no tiene que quedar guardado.
 */
export const PAYMENT_HOSTS = [
  "mpago.la",
  "mpago.li",
  "link.mercadopago.com.ar",
  "mercadopago.com.ar",
  "www.mercadopago.com.ar",
] as const;

export function channelByKey(key: string): BookChannel | undefined {
  return BOOK_CHANNELS.find((c) => c.key === key);
}

/** "" → null; si no, el link normalizado o un error */
export function parsePaymentLink(raw: string): { ok: true; value: string | null } | { ok: false } {
  const s = raw.trim();
  if (s === "") return { ok: true, value: null };
  if (s.length > 300) return { ok: false };
  let url: URL;
  try {
    url = new URL(s);
  } catch {
    return { ok: false };
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return { ok: false };
  if (!(PAYMENT_HOSTS as readonly string[]).includes(url.hostname.toLowerCase())) return { ok: false };
  return { ok: true, value: url.toString() };
}

/** Entero de pesos (acepta "35.000", "35000", "$ 35.000"); null si no es válido */
export function parseMoney(raw: unknown, { allowEmpty = false } = {}): number | null {
  const s = String(raw ?? "").replace(/[$\s.]/g, "").replace(",", ".");
  if (s === "") return allowEmpty ? 0 : null;
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Math.round(Number(s));
  return n <= MAX_MONEY ? n : null;
}

export function parseQuantity(raw: unknown, { allowNegative = false } = {}): number | null {
  const s = String(raw ?? "").trim();
  if (!/^-?\d+$/.test(s)) return null;
  const n = Number(s);
  if (n === 0 || Math.abs(n) > MAX_QTY) return null;
  if (n < 0 && !allowNegative) return null;
  return n;
}

export function parseDate(raw: unknown): string | null {
  const s = String(raw ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T12:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? null : s;
}

/** Texto libre opcional: recortado, sin controles, máximo 500 caracteres */
export function parseText(raw: unknown): string | null {
  const s = String(raw ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  return s === "" ? null : s.slice(0, MAX_TEXT);
}

/** Comisión por defecto: porcentaje del canal sobre el total, redondeado a pesos */
export function defaultCommission(channel: BookChannel, quantity: number, unitPrice: number): number {
  return Math.round(quantity * unitPrice * channel.commissionPct);
}

export type SaleRow = {
  channel: string;
  quantity: number;
  unitPrice: number;
  commission: number;
  shipping: number;
  packaging: number;
  status: string;
  invoiced: boolean;
};
export type MoveRow = { kind: string; quantity: number; cost: number };
export type ExpenseRow = { amount: number; status: string };

export function saleNet(s: SaleRow): number {
  return s.quantity * s.unitPrice - s.commission - s.shipping - s.packaging;
}

export type ChannelTotal = { key: string; books: number; net: number };

export type BookSummary = {
  printed: number;
  printCost: number;
  stock: number;
  consigned: number;
  soldPaper: number;
  soldDigital: number;
  givenAway: number;
  gross: number;
  net: number;
  expensesPaid: number;
  expensesPlanned: number;
  /** neto − gastos pagados − costo de las tiradas */
  result: number;
  /** Ventas en papel pagadas que falta despachar (no en mano) */
  toShip: number;
  /** Ventas no canceladas sin factura */
  toInvoice: number;
  byChannel: ChannelTotal[];
};

export function summarize(sales: SaleRow[], moves: MoveRow[], expenses: ExpenseRow[]): BookSummary {
  let printed = 0;
  let printCost = 0;
  let stock = 0;
  let consigned = 0;
  let givenAway = 0;
  for (const m of moves) {
    const kind = MOVE_KINDS[m.kind as MoveKind];
    if (!kind) continue;
    stock += kind.stock * m.quantity;
    consigned += kind.consigned * m.quantity;
    if (m.kind === "tirada") {
      printed += m.quantity;
      printCost += m.cost;
    }
    if (kind.stock < 0 && kind.consigned === 0) givenAway += m.quantity;
  }

  let soldPaper = 0;
  let soldDigital = 0;
  let gross = 0;
  let net = 0;
  let toShip = 0;
  let toInvoice = 0;
  const totals = new Map<string, ChannelTotal>();
  for (const s of sales) {
    if (s.status === "cancelada") continue;
    const channel = channelByKey(s.channel);
    const digital = channel?.digital ?? false;
    if (digital) soldDigital += s.quantity;
    else soldPaper += s.quantity;
    if (!digital) {
      if (channel?.consignment) consigned -= s.quantity;
      else stock -= s.quantity;
    }
    gross += s.quantity * s.unitPrice;
    net += saleNet(s);
    if (!digital && s.status === "pagada" && s.channel !== "mano" && !channel?.consignment) toShip += 1;
    if (!s.invoiced) toInvoice += 1;
    const t = totals.get(s.channel) ?? { key: s.channel, books: 0, net: 0 };
    t.books += s.quantity;
    t.net += saleNet(s);
    totals.set(s.channel, t);
  }

  let expensesPaid = 0;
  let expensesPlanned = 0;
  for (const e of expenses) {
    if (e.status === "pagado") expensesPaid += e.amount;
    else expensesPlanned += e.amount;
  }

  const order: string[] = BOOK_CHANNELS.map((c) => c.key);
  const byChannel = [...totals.values()].sort(
    (a, b) => (order.indexOf(a.key) + 1 || 99) - (order.indexOf(b.key) + 1 || 99),
  );

  return {
    printed,
    printCost,
    stock,
    consigned,
    soldPaper,
    soldDigital,
    givenAway,
    gross,
    net,
    expensesPaid,
    expensesPlanned,
    result: net - expensesPaid - printCost,
    toShip,
    toInvoice,
    byChannel,
  };
}
