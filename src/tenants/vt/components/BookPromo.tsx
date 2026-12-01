import Link from "next/link";
import { visitorEbookPurchase } from "../lib/ebook-visitor";
import { copy } from "../messages";
import { BookBuy } from "./BookBuy";
import { BookCover } from "./BookCover";

const m = copy.book;

/** Tarjeta del libro en la home, debajo de la presentación: solo con la compra del e-book activa */
export async function BookPromo() {
  const purchase = await visitorEbookPurchase();
  if (!purchase) return null;
  return (
    <section className="sec bookpromo" aria-labelledby="bookpromo-h">
      <Link className="bookpromo-cover" href="/libro" tabIndex={-1} aria-hidden="true">
        <BookCover sizes="(max-width: 640px) 110px, 150px" alt="" />
      </Link>
      <div className="bookpromo-body">
        <p className="eyebrow">{m.promo.eyebrow}</p>
        <h2 className="bookpromo-title" id="bookpromo-h">
          <Link href="/libro">{m.title}</Link>
        </h2>
        <p className="bookpromo-sub">{m.subtitle}</p>
        <BookBuy purchase={purchase} compact />
        <p className="bookpromo-more">
          <Link className="textlink" href="/libro">
            {m.promo.more}
          </Link>
          <span className="bookpromo-format">{` · ${m.buy.format}`}</span>
        </p>
      </div>
    </section>
  );
}
