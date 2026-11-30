import type { HeaderProps } from "../../types";
import { HeaderNav } from "../components/HeaderNav";
import { config } from "../config";
import { ebookPurchase, formatPrices } from "../lib/ebook-purchase";

/**
 * Slot del header: lee en el servidor si la compra del e-book está activa (las
 * variables de entorno no llegan al cliente) y le pasa al nav solo el precio a
 * mostrar en la franja: el más barato en la moneda local, o el de dólares.
 */
export function Header(props: HeaderProps) {
  const purchase = config.features.book ? ebookPurchase() : null;
  const prices = purchase ? formatPrices(purchase, config.locale) : null;
  const price = prices?.ars ?? prices?.usd ?? null;
  return <HeaderNav {...props} bookBar={price ? { price } : null} />;
}
