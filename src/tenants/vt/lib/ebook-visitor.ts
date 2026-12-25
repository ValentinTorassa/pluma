import { headers } from "next/headers";
import { type Bookstore, bookstoresFor } from "./bookstores";
import { type EbookPurchase, countryCode, ebookPurchase, forCountry } from "./ebook-purchase";
import { presaleSold } from "./presale-sold";
import { type AmazonOption, amazonForCountry } from "./print-amazon";
import {
  type PresaleAvailability,
  type PrintPresale,
  availability,
  presaleForCountry,
  presaleOpen,
  presaleStock,
  printMercadoLibre,
  printPresale,
  printSale,
  printSoldOut,
} from "./print-presale";

export type VisitorPresale = PrintPresale & PresaleAvailability;

/**
 * Lo que se le ofrece del impreso a un visitante: la preventa, o la venta
 * (`sale`, por Mercado Pago y solo Rosario; `mercadoLibre`, con envío a todo
 * el país). Nunca la preventa junto con la venta. `soldOut`: la tirada está
 * agotada (`printSoldOut`) y no se ofrece nada; `/libro` muestra el aviso.
 */
export type VisitorPrint = {
  presale: VisitorPresale | null;
  sale: PrintPresale | null;
  mercadoLibre: PrintPresale | null;
  soldOut: boolean;
};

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

/**
 * Lo que se ofrece del impreso a este visitante, solo desde Argentina: la
 * preventa mientras está abierta y con cupo; si no, la venta, por Mercado
 * Libre con envío a todo el país y por Mercado Pago para Rosario (cada una si
 * está configurada). Agotada la preventa y sin ninguna venta configurada,
 * queda la preventa, que muestra el aviso de agotada. Agotada la tirada
 * (`printSoldOut`), ninguna venta: solo el aviso, a quien lo vería desde
 * Argentina (como `presaleForCountry`).
 */
export async function visitorPrint(now: number = Date.now()): Promise<VisitorPrint> {
  const presale = await visitorPrintPresale(now);
  if (presale && presale.left > 0) return { presale, sale: null, mercadoLibre: null, soldOut: false };
  const country = await visitorCountry();
  if (printSoldOut(now)) {
    return { presale: null, sale: null, mercadoLibre: null, soldOut: country === null || country === "AR" };
  }
  const sale = presaleForCountry(printSale(), country);
  const mercadoLibre = presaleForCountry(printMercadoLibre(), country);
  return sale || mercadoLibre
    ? { presale: null, sale, mercadoLibre, soldOut: false }
    : { presale, sale: null, mercadoLibre: null, soldOut: false };
}

/** El impreso en Amazon para este visitante, solo desde fuera de la Argentina (ver `amazonForCountry`) */
export async function visitorPrintAmazon(): Promise<AmazonOption | null> {
  return amazonForCountry(await visitorCountry());
}

/** Las librerías de Rosario que ve este visitante (ver `bookstoresFor`); vacío si no van */
export async function visitorBookstores(now: number = Date.now()): Promise<readonly Bookstore[]> {
  return bookstoresFor(await visitorCountry(), now);
}
