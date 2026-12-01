import { headers } from "next/headers";
import { type EbookPurchase, countryCode, ebookPurchase, forCountry } from "./ebook-purchase";

/**
 * El país del visitante, del header que pone Vercel con la IP de cada pedido
 * (el del cliente no cuenta: la plataforma lo pisa). Fuera de Vercel no hay
 * header y da null.
 */
export async function visitorCountry(): Promise<string | null> {
  return countryCode((await headers()).get("x-vercel-ip-country"));
}

/**
 * Las opciones de compra del e-book que ve este visitante (ver `forCountry`).
 * Es lo que usan las páginas y los componentes; `ebookPurchase` solo dice qué
 * hay configurado.
 */
export async function visitorEbookPurchase(): Promise<EbookPurchase | null> {
  return forCountry(ebookPurchase(), await visitorCountry());
}
