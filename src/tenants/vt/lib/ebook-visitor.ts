import { headers } from "next/headers";
import { type EbookPurchase, countryCode, ebookPurchase, forCountry } from "./ebook-purchase";
import { presaleSold } from "./presale-sold";
import {
  type PresaleAvailability,
  type PrintPresale,
  availability,
  presaleForCountry,
  presaleOpen,
  presaleStock,
  printPresale,
  printSale,
} from "./print-presale";

export type VisitorPresale = PrintPresale & PresaleAvailability;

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
 * las vendidas, null: sin saber cuántas quedan no se ofrece. Cerrada (ver
 * `PRESALE_ENDS_AT`), null sin consultar Mercado Pago.
 */
export async function visitorPrintPresale(now: number = Date.now()): Promise<VisitorPresale | null> {
  if (!presaleOpen(now)) return null;
  const presale = presaleForCountry(printPresale(), await visitorCountry());
  if (!presale) return null;
  const sold = await presaleSold(presale.price);
  if (sold === null) return null;
  return {
    ...presale,
    ...availability(presaleStock(process.env.BOOK_PRINT_PRESALE_STOCK), sold),
  };
}

/** La venta del impreso al precio de tapa que ve este visitante: solo desde Argentina, como la preventa */
export async function visitorPrintSale(): Promise<PrintPresale | null> {
  return presaleForCountry(printSale(), await visitorCountry());
}

/**
 * Lo que se ofrece del impreso a este visitante, una cosa o la otra: la
 * preventa mientras está abierta y con cupo; si no, la venta al precio de tapa.
 * Agotada la preventa y sin venta configurada, queda la preventa, que muestra
 * el aviso de agotada.
 */
export async function visitorPrint(
  now: number = Date.now(),
): Promise<{ presale: VisitorPresale | null; sale: PrintPresale | null }> {
  const presale = await visitorPrintPresale(now);
  if (presale && presale.left > 0) return { presale, sale: null };
  const sale = await visitorPrintSale();
  return sale ? { presale: null, sale } : { presale, sale: null };
}
