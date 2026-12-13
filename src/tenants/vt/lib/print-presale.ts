/**
 * Preventa del libro impreso en /libro (VT), solo para Rosario: se entrega en
 * mano o dentro de la ciudad. Como el e-book, el link de Mercado Pago y el
 * precio van en variables de Vercel (`BOOK_PRINT_PRESALE_URL`,
 * `BOOK_PRINT_PRESALE_PRICE`), nunca en el repo, que es público. Sin las dos
 * variables válidas no hay preventa; para cerrarla basta con sacarlas.
 *
 * La ciudad de la IP no sirve para filtrar Rosario (con datos del celular
 * suele salir otra), así que la preventa se le ofrece a todo el que entra
 * desde Argentina y el texto aclara que es solo para Rosario.
 *
 * La preventa cierra sola en `PRESALE_ENDS_AT`. Después, o si se agota antes,
 * se ofrece la venta del impreso al precio de tapa (`printSale`), con su propio
 * link: `BOOK_PRINT_PAYMENT_URL` y `BOOK_PRINT_PRICE`, también en Vercel.
 */
import { type PaymentOption, ebookPrice, paymentUrl } from "./ebook-purchase";

export type PrintPresale = PaymentOption;

/** Link de Mercado Pago y precio en pesos, o null si faltan los dos; si alguno no es válido, null y queda en el log */
function mercadoPagoOption(rawUrl: string | undefined, rawPrice: string | undefined, invalid: string): PrintPresale | null {
  if (!rawUrl?.trim() && !rawPrice?.trim()) return null;
  const url = paymentUrl(rawUrl, "mercadopago");
  const price = ebookPrice(rawPrice);
  if (!url || !price) {
    console.error(`[pluma] libro: ${invalid}`);
    return null;
  }
  return { url, price };
}

/** La preventa configurada, o null si falta alguna variable o no es válida */
export function printPresale(env: Record<string, string | undefined> = process.env): PrintPresale | null {
  return mercadoPagoOption(
    env.BOOK_PRINT_PRESALE_URL,
    env.BOOK_PRINT_PRESALE_PRICE,
    "las variables de la preventa del impreso no son válidas; la preventa no se muestra",
  );
}

/**
 * La preventa cierra a la medianoche del 15 al 16 de diciembre de 2026, hora de
 * Argentina (Valen, 13/12): el día de la presentación el QR ya muestra el
 * precio de tapa, el mismo que se dice en la sala. Quien pagó antes la retira
 * igual en la presentación.
 */
export const PRESALE_ENDS_AT = Date.parse("2026-12-16T00:00:00-03:00");

export function presaleOpen(now: number = Date.now()): boolean {
  return now < PRESALE_ENDS_AT;
}

/**
 * La venta del impreso cuando ya no hay preventa: al precio de tapa, solo
 * Rosario como la preventa y sin cupo. Link y precio en Vercel
 * (`BOOK_PRINT_PAYMENT_URL`, `BOOK_PRINT_PRICE`), nunca en el repo. El concepto
 * del link tampoco puede llevar el título del libro (ver `presale-sold.ts`).
 */
export function printSale(env: Record<string, string | undefined> = process.env): PrintPresale | null {
  return mercadoPagoOption(
    env.BOOK_PRINT_PAYMENT_URL,
    env.BOOK_PRINT_PRICE,
    "las variables de la venta del impreso no son válidas; la venta no se muestra",
  );
}

/**
 * La preventa, o la venta del impreso, para un visitante de ese país: solo
 * desde Argentina (`AR`). Sin saber el país (fuera de Vercel no hay header) se
 * muestra, como el e-book.
 */
export function presaleForCountry(presale: PrintPresale | null, country: string | null): PrintPresale | null {
  return country === null || country === "AR" ? presale : null;
}

/**
 * Cupo de la preventa. Cada ejemplar en preventa se vende $5.000 por debajo
 * del precio de tapa ($35.000), y Valen fijó la pérdida máxima en $100.000:
 * 20 ejemplares. `BOOK_PRINT_PRESALE_STOCK` lo cambia sin tocar el código.
 */
export const DEFAULT_PRESALE_STOCK = 20;

export function presaleStock(raw: string | undefined): number {
  const s = (raw ?? "").trim();
  return /^\d{1,4}$/.test(s) ? Number(s) : DEFAULT_PRESALE_STOCK;
}

/** Un pago de la búsqueda de Mercado Pago, con lo que se mira para contarlo */
export type MercadoPagoPayment = {
  status?: string;
  currency_id?: string;
  transaction_amount?: number;
  description?: string | null;
  additional_info?: {
    items?: ({ title?: string | null } | null)[] | null;
  } | null;
};

/** Estados que ocupan un ejemplar: aprobado o en camino de serlo. Rechazados, cancelados y devueltos no. */
const TAKES_STOCK = new Set(["approved", "authorized", "in_process"]);

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/**
 * ¿Este pago es una preventa? En pesos, por el precio de la preventa y con el
 * concepto del link (`BOOK_PRINT_PRESALE_CONCEPT`) en la descripción o en un
 * ítem, sin importar mayúsculas ni acentos.
 */
export function isPresalePayment(p: MercadoPagoPayment, concept: string, price: number): boolean {
  if (!TAKES_STOCK.has(p.status ?? "") || p.currency_id !== "ARS" || p.transaction_amount !== price) return false;
  const text = [p.description, ...(p.additional_info?.items ?? []).map((i) => i?.title)].filter(Boolean).join(" ");
  return plain(text).includes(plain(concept));
}

export type PresaleAvailability = { stock: number; sold: number; left: number };

/** Cuántos quedan; nunca menos de cero */
export function availability(stock: number, sold: number): PresaleAvailability {
  return { stock, sold, left: Math.max(0, stock - sold) };
}
