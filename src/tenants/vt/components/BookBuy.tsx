import { config } from "../config";
import { type EbookPurchase, formatPrices } from "../lib/ebook-purchase";
import { copy } from "../messages";

const m = copy.book.buy;

/**
 * Los botones de compra del e-book: uno por opción (Mercado Pago en pesos,
 * PayPal en dólares), con para quién es, el precio y el medio de pago.
 * `compact` deja afuera el título y la nota (la tarjeta de la home). La nota
 * nombra solo los medios que se muestran: desde afuera de Argentina, PayPal.
 */
export function BookBuy({ purchase, compact = false }: { purchase: EbookPurchase; compact?: boolean }) {
  const prices = formatPrices(purchase, config.locale);
  const options = [
    purchase.ars && prices.ars
      ? { key: "ars", url: purchase.ars.url, label: m.arsLabel, price: prices.ars, provider: m.arsProvider }
      : null,
    purchase.usd && prices.usd
      ? { key: "usd", url: purchase.usd.url, label: m.usdLabel, price: prices.usd, provider: m.usdProvider }
      : null,
  ].filter((o) => o !== null);

  return (
    <div className={compact ? "bookbuy bookbuy-compact" : "bookbuy"}>
      {!compact && (
        <div className="bookbuy-head">
          <p className="bookbuy-title">{m.title}</p>
          <p className="bookbuy-format">{m.format}</p>
        </div>
      )}
      <div className="bookbuy-opts">
        {options.map((o, i) => (
          <a
            key={o.key}
            className={i === 0 ? "bookbuy-opt bookbuy-opt-main" : "bookbuy-opt"}
            href={o.url}
            rel="noopener noreferrer"
          >
            <span className="bookbuy-label">{o.label}</span>
            <span className="bookbuy-price">{o.price}</span>
            <span className="bookbuy-provider">
              {o.provider}
              <span aria-hidden="true">{" →"}</span>
            </span>
          </a>
        ))}
      </div>
      {!compact && <p className="bookbuy-note">{m.note(options.map((o) => o.provider).join(" o "))}</p>}
    </div>
  );
}
