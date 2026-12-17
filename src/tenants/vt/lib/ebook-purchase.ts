/**
 * Compra del e-book en /libro: dos opciones, cada una con su link y su precio
 * en variables de entorno del proyecto de Vercel, nunca en el repo (es público).
 * Así los links se cambian o se dan de baja sin un commit.
 *
 * - Argentina: Mercado Pago en pesos (`BOOK_EBOOK_PAYMENT_URL`, `BOOK_EBOOK_PRICE`).
 * - Resto de Latinoamérica: PayPal en dólares (`BOOK_EBOOK_PAYPAL_URL`,
 *   `BOOK_EBOOK_PRICE_USD`). El precio se calcula para que, después de la
 *   comisión de PayPal, quede el neto buscado (ver `grossForNet`).
 *
 * Cada opción sale solo si sus dos variables son válidas; sin ninguna, la
 * sección no aparece. El sitio guarda la dedicatoria y el mail de entrega antes de
 * ofrecer el enlace. Valen confirma el pago y manda el EPUB aparte.
 *
 * A quien entra desde Argentina no se le ofrece PayPal (`forCountry`): ve solo
 * Mercado Pago, y si esa opción no está configurada, el sitio se le muestra
 * como sin venta, con la lista de espera. El país sale de `./ebook-visitor.ts`.
 */

/**
 * Hosts aceptados por opción: un link de otro dominio (o mal pegado) no se
 * muestra. `mercadolibre` es la publicación del impreso (`./print-presale.ts`):
 * la página del artículo, la del catálogo o el link corto que da «Compartir».
 */
export const PAYMENT_HOSTS = {
  mercadopago: ["mpago.la", "mpago.li", "link.mercadopago.com.ar", "mercadopago.com.ar", "www.mercadopago.com.ar"],
  paypal: ["paypal.me", "www.paypal.me", "paypal.com", "www.paypal.com"],
  mercadolibre: [
    "articulo.mercadolibre.com.ar",
    "www.mercadolibre.com.ar",
    "mercadolibre.com.ar",
    "mercadolibre.com",
    "www.mercadolibre.com",
    "meli.la",
  ],
} as const;

export type PaymentProvider = keyof typeof PAYMENT_HOSTS;
export type PaymentOption = { url: string; price: number };
export type EbookPurchase = { ars: PaymentOption | null; usd: PaymentOption | null };

/** El link si es https, de un host del proveedor y sin usuario, contraseña ni puerto; si no, null */
export function paymentUrl(raw: string | undefined, provider: PaymentProvider = "mercadopago"): string | null {
  const s = (raw ?? "").trim();
  if (s === "" || s.length > 300) return null;
  let url: URL;
  try {
    url = new URL(s);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  if (!(PAYMENT_HOSTS[provider] as readonly string[]).includes(url.hostname.toLowerCase())) return null;
  return url.toString();
}

/** Precio en pesos enteros ("8000" o "8.000"); null si no es un número positivo razonable */
export function ebookPrice(raw: string | undefined): number | null {
  const s = (raw ?? "").replace(/[$\s.]/g, "");
  if (!/^\d{1,7}$/.test(s)) return null;
  const n = Number(s);
  return n > 0 ? n : null;
}

/** Precio en dólares con hasta dos decimales ("5.60" o "5,60"); null si no es válido */
export function usdPrice(raw: string | undefined): number | null {
  const s = (raw ?? "").replace(/[$\sUSD]/gi, "").replace(",", ".");
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(s)) return null;
  const n = Number(s);
  return n > 0 ? n : null;
}

/**
 * Cuánto cobrar para que, después de una comisión de `rate` (0.054 = 5,4 %)
 * más un fijo `fixed`, quede `net`. Redondea hacia arriba al centavo.
 * Con la comisión internacional de PayPal Argentina (5,4 % + USD 0,30),
 * un neto de USD 5 da USD 5,61 (5,60 deja 4,9976).
 */
export function grossForNet(net: number, rate: number, fixed: number): number {
  return Math.ceil(((net + fixed) / (1 - rate)) * 100 - 1e-9) / 100;
}

function option(
  name: string,
  rawUrl: string | undefined,
  rawPrice: string | undefined,
  provider: PaymentProvider,
  parsePrice: (raw: string | undefined) => number | null,
): PaymentOption | null {
  if (!rawUrl?.trim() && !rawPrice?.trim()) return null;
  const url = paymentUrl(rawUrl, provider);
  const price = parsePrice(rawPrice);
  if (!url || !price) {
    console.error(`[pluma] libro: las variables de ${name} no son válidas; esa opción de compra no se muestra`);
    return null;
  }
  return { url, price };
}

/** Las opciones de compra válidas, o null si no hay ninguna (y la sección no se muestra) */
export function ebookPurchase(env: Record<string, string | undefined> = process.env): EbookPurchase | null {
  const ars = option("Mercado Pago", env.BOOK_EBOOK_PAYMENT_URL, env.BOOK_EBOOK_PRICE, "mercadopago", ebookPrice);
  const usd = option("PayPal", env.BOOK_EBOOK_PAYPAL_URL, env.BOOK_EBOOK_PRICE_USD, "paypal", usdPrice);
  return ars || usd ? { ars, usd } : null;
}

/** El código de país de un header (dos letras, en mayúsculas), o null si no es uno */
export function countryCode(raw: string | null | undefined): string | null {
  const code = (raw ?? "").trim().toUpperCase();
  return /^[A-Z]{2}$/.test(code) ? code : null;
}

/**
 * Las opciones para un visitante de ese país: en Argentina (`AR`) PayPal no se
 * ofrece, así que queda Mercado Pago o nada. En otro país, o sin saber cuál
 * es, quedan todas las configuradas.
 */
export function forCountry(purchase: EbookPurchase | null, country: string | null): EbookPurchase | null {
  if (!purchase || country !== "AR") return purchase;
  return purchase.ars ? { ars: purchase.ars, usd: null } : null;
}

/** "$ 8.500" y "USD 5,61", en el formato del sitio */
export function formatPrices(purchase: EbookPurchase, locale: string): { ars: string | null; usd: string | null } {
  const ars = new Intl.NumberFormat(locale, { style: "currency", currency: "ARS", maximumFractionDigits: 0 });
  const usd = new Intl.NumberFormat(locale, { style: "currency", currency: "USD", currencyDisplay: "code" });
  return {
    ars: purchase.ars ? ars.format(purchase.ars.price) : null,
    usd: purchase.usd ? usd.format(purchase.usd.price) : null,
  };
}
