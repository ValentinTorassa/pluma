import { headers } from "next/headers";
import { type EbookPurchase, countryCode, ebookPurchase, forCountry } from "./ebook-purchase";
import { presaleSold } from "./presale-sold";
import {
  type PresaleAvailability,
  type PrintPresale,
  availability,
  presaleForCountry,
  presaleStock,
  printPresale,
} from "./print-presale";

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

/**
 * La preventa del impreso que ve este visitante: solo desde Argentina (ver
 * `presaleForCountry`), con cuántas quedan del cupo. Si no se pueden contar
 * las vendidas, null: sin saber cuántas quedan no se ofrece.
 */
export async function visitorPrintPresale(): Promise<(PrintPresale & PresaleAvailability) | null> {
  const presale = presaleForCountry(printPresale(), await visitorCountry());
  if (!presale) return null;
  const sold = await presaleSold(presale.price);
  if (sold === null) return null;
  return {
    ...presale,
    ...availability(presaleStock(process.env.BOOK_PRINT_PRESALE_STOCK), sold),
  };
}
