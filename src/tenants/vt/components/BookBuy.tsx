import { config } from "../config";
import { type EbookPurchase, formatPrices } from "../lib/ebook-purchase";
import { copy } from "../messages";

const m = copy.book.buy;

/**
 * Los botones de compra del e-book en /libro: uno por opción (Mercado Pago en
 * pesos, PayPal en dólares), con para quién es, el precio y el medio de pago.
 * La nota nombra solo los medios que se muestran: desde afuera de Argentina,
 * PayPal. La preventa del impreso va en su propia tarjeta (`BookPresale`); en
 * la home, e-book y preventa van juntos en la tarjeta corta (`BookPromo`).
 */
export function BookBuy({ purchase }: { purchase: EbookPurchase | null }) {
  const prices = purchase ? formatPrices(purchase, config.locale) : { ars: null, usd: null };
  const options = [
    purchase?.ars && prices.ars
      ? { key: "ars", url: purchase.ars.url, label: m.arsLabel, price: prices.ars, provider: m.arsProvider }
      : null,
    purchase?.usd && prices.usd
      ? { key: "usd", url: purchase.usd.url, label: m.usdLabel, price: prices.usd, provider: m.usdProvider }
      : null,
  ].filter((o) => o !== null);

  return (
    <div className="bookbuy">
      <div className="bookbuy-head">
        <p className="bookbuy-title">{m.title}</p>
        <p className="bookbuy-format">{m.format}</p>
      </div>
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
      <p className="bookbuy-note">{m.note(options.map((o) => o.provider).join(" o "))}</p>
    </div>
  );
}
