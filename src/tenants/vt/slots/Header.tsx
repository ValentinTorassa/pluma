import type { HeaderProps } from "../../types";
import { HeaderNav } from "../components/HeaderNav";
import { config } from "../config";
import { formatPrices } from "../lib/ebook-purchase";
import { visitorEbookPurchase, visitorPrintPresale } from "../lib/ebook-visitor";

/**
 * Slot del header: lee en el servidor si la compra del e-book y la preventa del
 * impreso están activas para este visitante (las variables de entorno no
 * llegan al cliente) y le pasa al nav solo los precios a mostrar en la franja:
 * el del e-book (pesos, o dólares) y el de la preventa si no se agotó.
 */
export async function Header(props: HeaderProps) {
  const purchase = config.features.book ? await visitorEbookPurchase() : null;
  const presale = config.features.book ? await visitorPrintPresale() : null;
  const prices = purchase ? formatPrices(purchase, config.locale) : null;
  const price = prices?.ars ?? prices?.usd ?? null;
  const presalePrice =
    presale && presale.left > 0
      ? new Intl.NumberFormat(config.locale, { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(
          presale.price,
        )
      : null;
  return <HeaderNav {...props} bookBar={price || presalePrice ? { price, presalePrice } : null} />;
}
