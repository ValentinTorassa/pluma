import { config } from "../config";
import { type EbookPurchase, formatPrices } from "../lib/ebook-purchase";
import { copy } from "../messages";
import { BookCheckout, type CheckoutOption } from "./BookCheckout";

const m = copy.book.buy;

/** Adónde lleva una opción en la tarjeta compacta: el link fijo o, si es automática, /libro (ahí se deja el mail) */
const BUY_PAGE = "/libro#comprar";

/**
 * Los botones de compra del e-book: uno por opción (Mercado Pago en pesos,
 * PayPal en dólares), con para quién es, el precio y el medio de pago.
 * En /libro van en `BookCheckout` (con el mail si hay envío automático).
 * `compact` deja afuera el título y la nota (la tarjeta de la home), y una
 * opción automática ahí lleva a /libro.
 */
export function BookBuy({ purchase, compact = false }: { purchase: EbookPurchase; compact?: boolean }) {
  const prices = formatPrices(purchase, config.locale);
  const options: CheckoutOption[] = [
    purchase.ars && prices.ars
      ? { key: "ars" as const, provider: "mercadopago" as const, url: purchase.ars.url, label: m.arsLabel, price: prices.ars, providerName: m.arsProvider }
      : null,
    purchase.usd && prices.usd
      ? { key: "usd" as const, provider: "paypal" as const, url: purchase.usd.url, label: m.usdLabel, price: prices.usd, providerName: m.usdProvider }
      : null,
  ].filter((o) => o !== null);

  if (!compact) {
    return (
      <div className="bookbuy">
        <div className="bookbuy-head">
          <p className="bookbuy-title">{m.title}</p>
          <p className="bookbuy-format">{m.format}</p>
        </div>
        <BookCheckout options={options} />
      </div>
    );
  }

  return (
    <div className="bookbuy bookbuy-compact">
      <div className="bookbuy-opts">
        {options.map((o, i) => (
          <a
            key={o.key}
            className={i === 0 ? "bookbuy-opt bookbuy-opt-main" : "bookbuy-opt"}
            href={o.url ?? BUY_PAGE}
            rel={o.url ? "noopener noreferrer" : undefined}
          >
            <span className="bookbuy-label">{o.label}</span>
            <span className="bookbuy-price">{o.price}</span>
            <span className="bookbuy-provider">
              {o.providerName}
              <span aria-hidden="true">{" →"}</span>
            </span>
          </a>
        ))}
      </div>
    </div>
  );
}
