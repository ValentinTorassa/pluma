import { config } from "../config";
import type { AmazonOption } from "../lib/print-amazon";
import { copy } from "../messages";

const p = copy.book.print;

/** "USD 20,50" o "EUR 21,50", como el precio del e-book en dólares */
function formatAmazonPrice({ price, currency }: AmazonOption): string {
  return new Intl.NumberFormat(config.locale, { style: "currency", currency, currencyDisplay: "code" }).format(price);
}

/**
 * El impreso en /libro para quien entra desde fuera de la Argentina: un botón a
 * su tienda de Amazon (`amazonForCountry`). Mismos estilos que las demás
 * opciones de compra.
 */
export function BookAmazon({ option }: { option: AmazonOption }) {
  return (
    <div className="bookbuy">
      <div className="bookbuy-head">
        <p className="bookbuy-title">{p.title}</p>
        <p className="bookbuy-format">{p.amazonFormat}</p>
      </div>
      <div className="bookbuy-opts">
        <a className="bookbuy-opt bookbuy-opt-main" href={option.url} rel="noopener noreferrer">
          <span className="bookbuy-label">{p.amazonLabel}</span>
          <span className="bookbuy-price">{formatAmazonPrice(option)}</span>
          <span className="bookbuy-provider">
            {option.name}
            <span aria-hidden="true">{" →"}</span>
          </span>
        </a>
      </div>
      <p className="bookbuy-note">{option.store === "es" ? p.amazonNoteSpain : p.amazonNote}</p>
    </div>
  );
}
