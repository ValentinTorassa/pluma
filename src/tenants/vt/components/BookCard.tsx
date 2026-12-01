import Link from "next/link";
import { config } from "../config";
import { formatPrices } from "../lib/ebook-purchase";
import { visitorEbookPurchase } from "../lib/ebook-visitor";
import { copy } from "../messages";
import { BookCover } from "./BookCover";

const m = copy.book;

/**
 * Aviso del libro al final de cada artículo: la tapa chica y una línea que
 * lleva a /libro. Con la compra del e-book activa, invita a comprarlo y
 * muestra el precio. Sin formulario a propósito: el de Apuntes ya cierra la
 * página, y dos formularios seguidos compiten entre sí.
 */
export async function BookCard() {
  const purchase = await visitorEbookPurchase();
  const prices = purchase ? formatPrices(purchase, config.locale) : null;
  const price = prices?.ars ?? prices?.usd ?? null;
  return (
    <aside className={price ? "bookcard bookcard-sale" : "bookcard"} aria-label={m.card.label}>
      <Link href={price ? "/libro#comprar" : "/libro"}>
        <BookCover className="bookcard-cover" sizes="56px" alt="" />
        <span>
          {price ? m.card.onSaleBefore : m.card.before}
          <cite>{m.title}</cite>
          {m.card.after}
          <span className="bookcard-cta">
            {price ? `${m.card.onSaleCta} · ${price}` : m.card.cta}
            <span aria-hidden="true">{" →"}</span>
          </span>
        </span>
      </Link>
    </aside>
  );
}
