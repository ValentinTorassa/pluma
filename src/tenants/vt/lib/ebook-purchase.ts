/**
 * Compra del e-book en /libro: el link de pago de Mercado Pago y el precio
 * salen de variables de entorno del proyecto de Vercel (`BOOK_EBOOK_PAYMENT_URL`
 * y `BOOK_EBOOK_PRICE`), no del repo, que es público. Así el link se cambia o
 * se da de baja sin un commit, y sin las dos variables la sección no aparece.
 *
 * Después del pago, Mercado Pago le avisa a Valen y él manda el EPUB por mail:
 * el archivo no está en el sitio.
 */

/** Hosts de Mercado Pago aceptados: un link de otro dominio (o mal pegado) no se muestra */
export const PAYMENT_HOSTS = [
  "mpago.la",
  "mpago.li",
  "link.mercadopago.com.ar",
  "mercadopago.com.ar",
  "www.mercadopago.com.ar",
] as const;

export type EbookPurchase = { url: string; price: number };

/** El link si es https, de un host de `PAYMENT_HOSTS` y sin usuario, contraseña ni puerto; si no, null */
export function paymentUrl(raw: string | undefined): string | null {
  const s = (raw ?? "").trim();
  if (s === "" || s.length > 300) return null;
  let url: URL;
  try {
    url = new URL(s);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  if (!(PAYMENT_HOSTS as readonly string[]).includes(url.hostname.toLowerCase())) return null;
  return url.toString();
}

/** Precio en pesos enteros ("17500" o "17.500"); null si no es un número positivo razonable */
export function ebookPrice(raw: string | undefined): number | null {
  const s = (raw ?? "").replace(/[$\s.]/g, "");
  if (!/^\d{1,7}$/.test(s)) return null;
  const n = Number(s);
  return n > 0 ? n : null;
}

/**
 * Lo que necesita la página para mostrar la compra, o null si falta o está mal
 * alguna de las dos variables (y entonces no se muestra nada). Si están pero no
 * son válidas, queda en el log para que se note en Vercel.
 */
export function ebookPurchase(env: Record<string, string | undefined> = process.env): EbookPurchase | null {
  const rawUrl = env.BOOK_EBOOK_PAYMENT_URL;
  const rawPrice = env.BOOK_EBOOK_PRICE;
  if (!rawUrl?.trim() && !rawPrice?.trim()) return null;
  const url = paymentUrl(rawUrl);
  const price = ebookPrice(rawPrice);
  if (!url || !price) {
    console.error(
      "[pluma] libro: BOOK_EBOOK_PAYMENT_URL o BOOK_EBOOK_PRICE no son válidos; la compra del e-book no se muestra",
    );
    return null;
  }
  return { url, price };
}
