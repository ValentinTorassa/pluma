import Link from "next/link";
import { visitorEbookPurchase, visitorPrintPresale } from "../lib/ebook-visitor";
import { copy } from "../messages";
import { BookBuy } from "./BookBuy";
import { BookCover } from "./BookCover";

const m = copy.book;

/**
 * Tarjeta del libro en la home, debajo de la presentación: con la compra del
 * e-book activa, la preventa del impreso (solo Rosario, sin agotar) o las dos.
 */
export async function BookPromo() {
  const purchase = await visitorEbookPurchase();
  const found = await visitorPrintPresale();
  const presale = found && found.left > 0 ? found : null;
  if (!purchase && !presale) return null;
  const format = purchase && presale ? m.promo.formatBoth : purchase ? m.buy.format : m.presale.format;
  return (
    <section className="sec bookpromo" aria-labelledby="bookpromo-h">
      <Link className="bookpromo-cover" href="/libro" tabIndex={-1} aria-hidden="true">
        <BookCover sizes="(max-width: 640px) 110px, 150px" alt="" />
      </Link>
      <div className="bookpromo-body">
        <p className="eyebrow">{purchase ? m.promo.eyebrow : m.promo.eyebrowPresale}</p>
        <h2 className="bookpromo-title" id="bookpromo-h">
          <Link href="/libro">{m.title}</Link>
        </h2>
        <p className="bookpromo-sub">{m.subtitle}</p>
        <BookBuy purchase={purchase} presale={presale} compact />
        <p className="bookpromo-more">
          <Link className="textlink" href="/libro">
            {m.promo.more}
          </Link>
          <span className="bookpromo-format">{` · ${format}`}</span>
        </p>
      </div>
    </section>
  );
}
