import type { HeaderProps } from "../../types";
import { HeaderNav } from "../components/HeaderNav";
import { config } from "../config";
import { formatPrices } from "../lib/ebook-purchase";
import { visitorEbookPurchase, visitorPrint } from "../lib/ebook-visitor";

/**
 * Slot del header: lee en el servidor si la compra del e-book y el impreso
 * están activos para este visitante (las variables de entorno no llegan al
 * cliente) y le pasa al nav solo los precios a mostrar en la franja: el del
 * e-book (pesos, o dólares), el de la preventa si no se agotó y el de la venta
 * del impreso cuando ya no hay preventa: el de Mercado Libre si está la
 * publicación (y la franja dice «Envío a todo el país»), si no el de Rosario.
 */
export async function Header(props: HeaderProps) {
  const purchase = config.features.book ? await visitorEbookPurchase() : null;
  const { presale, sale, mercadoLibre } = config.features.book
    ? await visitorPrint()
    : { presale: null, sale: null, mercadoLibre: null };
  const prices = purchase ? formatPrices(purchase, config.locale) : null;
  const price = prices?.ars ?? prices?.usd ?? null;
  const pesos = (n: number) =>
    new Intl.NumberFormat(config.locale, { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(n);
  const presalePrice = presale && presale.left > 0 ? pesos(presale.price) : null;
  const print = mercadoLibre ?? sale;
  const printPrice = print ? pesos(print.price) : null;
  return (
    <HeaderNav
      {...props}
      bookBar={
        price || presalePrice || printPrice
          ? { price, presalePrice, printPrice, printNationwide: mercadoLibre !== null }
          : null
      }
    />
  );
}
