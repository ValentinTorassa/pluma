import type { HeaderProps } from "../../types";
import { HeaderNav } from "../components/HeaderNav";
import { config } from "../config";
import { formatPrices } from "../lib/ebook-purchase";
import { visitorEbookPurchase } from "../lib/ebook-visitor";

/**
 * Slot del header: lee en el servidor si la compra del e-book está activa para
 * este visitante (las variables de entorno no llegan al cliente) y le pasa al
 * nav solo el precio a mostrar en la franja: el de pesos, o el de dólares.
 */
export async function Header(props: HeaderProps) {
  const purchase = config.features.book ? await visitorEbookPurchase() : null;
  const prices = purchase ? formatPrices(purchase, config.locale) : null;
  const price = prices?.ars ?? prices?.usd ?? null;
  return <HeaderNav {...props} bookBar={price ? { price } : null} />;
}
