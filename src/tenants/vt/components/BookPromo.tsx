import Link from "next/link";
import { config } from "../config";
import { type EbookPurchase, formatPrices } from "../lib/ebook-purchase";
import { type VisitorPresale, visitorEbookPurchase, visitorPrint } from "../lib/ebook-visitor";
import type { PrintPresale } from "../lib/print-presale";
import { copy } from "../messages";
import { BookCover } from "./BookCover";
import { formatPresalePrice } from "./BookPresale";

const m = copy.book;

type Option = { key: string; url: string; label: string; price: string; provider: string };

/**
 * Tarjeta del libro en la home, debajo de lo último: con la compra del e-book
 * activa, el impreso (la preventa de Rosario sin agotar o la venta al precio
 * de tapa, por Mercado Libre si está la publicación) o los dos.
 */
export async function BookPromo() {
  const [purchase, print] = await Promise.all([visitorEbookPurchase(), visitorPrint()]);
  return (
    <BookPromoCard purchase={purchase} presale={print.presale} sale={print.sale} mercadoLibre={print.mercadoLibre} />
  );
}

/** Los botones que entran en la tarjeta, en el orden de /libro: e-book en pesos, en dólares, impreso */
function buyOptions(purchase: EbookPurchase | null, print: PrintPresale | null, printProvider: string): Option[] {
  const prices = purchase ? formatPrices(purchase, config.locale) : { ars: null, usd: null };
  const options: Option[] = [];
  if (purchase?.ars && prices.ars) {
    const label = print ? m.promo.ebookLabel : m.buy.arsLabel;
    options.push({ key: "ars", url: purchase.ars.url, label, price: prices.ars, provider: m.buy.arsProvider });
  }
  if (purchase?.usd && prices.usd) {
    options.push({ key: "usd", url: purchase.usd.url, label: m.buy.usdLabel, price: prices.usd, provider: m.buy.usdProvider });
  }
  if (print) {
    const price = formatPresalePrice(print.price);
    options.push({ key: "print", url: print.url, label: m.presale.label, price, provider: printProvider });
  }
  return options;
}

/**
 * La tarjeta en corto: la tapa al costado (también en el celular), el título,
 * una línea con qué se compra y cómo se entrega, y un renglón con los botones
 * y el link a /libro. Con un solo botón, el precio y el medio de pago alcanzan
 * (para quién es queda en el nombre accesible); con más, cada uno dice cuál
 * es. Lo de la entrega va antes que el botón de la preventa.
 *
 * Del impreso va un solo botón: con la publicación de Mercado Libre, ese (el
 * envío a todo el país es el camino de la mayoría); el de Mercado Pago para
 * Rosario queda en /libro.
 */
export function BookPromoCard({
  purchase,
  presale,
  sale = null,
  mercadoLibre = null,
}: {
  purchase: EbookPurchase | null;
  presale: VisitorPresale | null;
  sale?: PrintPresale | null;
  mercadoLibre?: PrintPresale | null;
}) {
  const open = presale && presale.left > 0 ? presale : null;
  const nationwide = !open && mercadoLibre !== null;
  const print = open ?? mercadoLibre ?? sale;
  const options = buyOptions(purchase, print, nationwide ? m.print.mercadoLibreProvider : m.presale.provider);
  if (options.length === 0) return null;
  const ebook = options.some((o) => o.key !== "print");
  const labelled = options.length > 1;

  return (
    <section className="sec bookpromo" aria-labelledby="bookpromo-h">
      <Link className="bookpromo-cover" href="/libro" tabIndex={-1} aria-hidden="true">
        <BookCover sizes="(max-width: 640px) 60px, 92px" alt="" />
      </Link>
      <div className="bookpromo-head">
        <p className="eyebrow">{open && !ebook ? m.promo.eyebrowPresale : m.promo.eyebrow}</p>
        <h2 className="bookpromo-title" id="bookpromo-h">
          <Link href="/libro">{m.title}</Link>
        </h2>
      </div>
      <p className="bookpromo-line">
        {ebook && print ? (
          nationwide ? m.promo.formatBothNationwide : m.promo.formatBoth
        ) : ebook ? (
          m.buy.format
        ) : (
          <>
            <strong>{nationwide ? m.promo.nationwideWhere : m.promo.presaleWhere}</strong>
            {` ${open ? m.promo.presaleDelivery : nationwide ? m.promo.nationwideDelivery : m.promo.printDelivery}`}
          </>
        )}
      </p>
      <div className="bookpromo-row">
        {options.map((o) => (
          <a key={o.key} className="bookpromo-buy" href={o.url} rel="noopener noreferrer">
            <span className={labelled ? "bookpromo-label" : "vh"}>{labelled ? o.label : `${o.label} · `}</span>
            <span className="bookpromo-price">{o.price}</span>
            <span className="bookpromo-provider">
              {o.provider}
              <span aria-hidden="true">{" →"}</span>
            </span>
          </a>
        ))}
        <Link className="textlink bookpromo-more" href="/libro">
          {m.promo.more}
        </Link>
      </div>
    </section>
  );
}
