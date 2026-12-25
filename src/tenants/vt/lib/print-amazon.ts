/**
 * El impreso en Amazon, para quien entra desde fuera de la Argentina: la tapa
 * blanda de KDP, impresa bajo demanda. Quien entra desde España ve Amazon.es,
 * en euros; el resto, Amazon.com, en dólares. En la Argentina no se ofrece.
 *
 * El código del libro en Amazon y los precios van en Vercel, como los demás
 * (`BOOK_PRINT_AMAZON_ASIN`, `BOOK_PRINT_AMAZON_PRICE_USD` y
 * `BOOK_PRINT_AMAZON_PRICE_EUR`). Sin el código no se muestra ninguna tienda, y
 * cada una sale solo si su precio es válido.
 */
import { usdPrice } from "./ebook-purchase";

const STORES = {
  com: { name: "Amazon.com", host: "www.amazon.com", currency: "USD" },
  es: { name: "Amazon.es", host: "www.amazon.es", currency: "EUR" },
} as const;

export type AmazonStore = keyof typeof STORES;
export type AmazonOption = {
  store: AmazonStore;
  name: (typeof STORES)[AmazonStore]["name"];
  url: string;
  price: number;
  currency: (typeof STORES)[AmazonStore]["currency"];
};

/** La tienda de Amazon configurada, o null si no hay nada o algo no es válido (y queda en el log) */
export function printAmazon(
  store: AmazonStore,
  env: Record<string, string | undefined> = process.env,
): AmazonOption | null {
  const rawAsin = env.BOOK_PRINT_AMAZON_ASIN?.trim();
  if (!rawAsin) return null;
  const rawPrice = store === "es" ? env.BOOK_PRINT_AMAZON_PRICE_EUR : env.BOOK_PRINT_AMAZON_PRICE_USD;
  const { name, host, currency } = STORES[store];
  // El ASIN de un libro impreso es su ISBN-10: diez letras o números
  const asin = /^[A-Z0-9]{10}$/i.test(rawAsin) ? rawAsin.toUpperCase() : null;
  const price = usdPrice(rawPrice);
  if (!asin || !price) {
    console.error(`[pluma] libro: las variables de ${name} no son válidas; esa opción no se muestra`);
    return null;
  }
  return { store, name, url: `https://${host}/dp/${asin}`, price, currency };
}

/**
 * La tienda para un visitante de ese país. Desde la Argentina, o sin saber de
 * dónde entra (fuera de Vercel no hay header), ninguna: el impreso de acá tiene
 * su propio recuadro en `/libro`, con el mismo ancla.
 */
export function amazonForCountry(
  country: string | null,
  env: Record<string, string | undefined> = process.env,
): AmazonOption | null {
  if (country === null || country === "AR") return null;
  return printAmazon(country === "ES" ? "es" : "com", env);
}
