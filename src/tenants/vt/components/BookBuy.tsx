import { config } from "../config";
import { type EbookPurchase, formatPrices } from "../lib/ebook-purchase";
import type { PresaleAvailability, PrintPresale } from "../lib/print-presale";
import { copy } from "../messages";

const m = copy.book.buy;
const promo = copy.book.promo;

type Presale = PrintPresale & PresaleAvailability;

/**
 * Los botones de compra del e-book: uno por opción (Mercado Pago en pesos,
 * PayPal en dólares), con para quién es, el precio y el medio de pago.
 * `compact` deja afuera el título y la nota (la tarjeta de la home). La nota
 * nombra solo los medios que se muestran: desde afuera de Argentina, PayPal.
 * Con `presale` (la tarjeta de la home) suma el botón de la preventa del
 * impreso; agotada, no lo muestra. En /libro la preventa va en su propia
 * tarjeta (`BookPresale`).
 */
export function BookBuy({
  purchase,
  presale = null,
  compact = false,
}: {
  purchase: EbookPurchase | null;
  presale?: Presale | null;
  compact?: boolean;
}) {
  const prices = purchase ? formatPrices(purchase, config.locale) : { ars: null, usd: null };
  const withPresale = presale && presale.left > 0 ? presale : null;
  const ars = new Intl.NumberFormat(config.locale, { style: "currency", currency: "ARS", maximumFractionDigits: 0 });
  const options = [
    purchase?.ars && prices.ars
      ? {
          key: "ars",
          url: purchase.ars.url,
          label: withPresale ? promo.ebookLabel : m.arsLabel,
          price: prices.ars,
          provider: m.arsProvider,
        }
      : null,
    purchase?.usd && prices.usd
      ? { key: "usd", url: purchase.usd.url, label: m.usdLabel, price: prices.usd, provider: m.usdProvider }
      : null,
    withPresale
      ? {
          key: "preventa",
          url: withPresale.url,
          label: promo.presaleLabel,
          price: ars.format(withPresale.price),
          provider: copy.book.presale.provider,
        }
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
