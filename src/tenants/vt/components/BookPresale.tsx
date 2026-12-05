import { config } from "../config";
import type { PresaleAvailability, PrintPresale } from "../lib/print-presale";
import { copy } from "../messages";

const m = copy.book.presale;

/**
 * La preventa del libro impreso en /libro: un solo botón a Mercado Pago, con
 * el aviso de que es solo para Rosario y cómo se entrega. No dice cuántos
 * quedan; agotado el cupo, queda el aviso sin el botón. Usa los mismos
 * estilos que la compra del e-book (`BookBuy`).
 */
export function BookPresale({ presale }: { presale: PrintPresale & PresaleAvailability }) {
  const price = new Intl.NumberFormat(config.locale, {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  }).format(presale.price);

  return (
    <div className="bookbuy">
      <div className="bookbuy-head">
        <p className="bookbuy-title">{m.title}</p>
        <p className="bookbuy-format">{m.format}</p>
      </div>
      {presale.left === 0 ? (
        <p className="bookbuy-note">{m.soldOut}</p>
      ) : (
        <>
          <div className="bookbuy-opts">
            <a className="bookbuy-opt bookbuy-opt-main" href={presale.url} rel="noopener noreferrer">
              <span className="bookbuy-label">{m.label}</span>
              <span className="bookbuy-price">{price}</span>
              <span className="bookbuy-provider">
                {m.provider}
                <span aria-hidden="true">{" →"}</span>
              </span>
            </a>
          </div>
          <p className="bookbuy-note">{m.note}</p>
        </>
      )}
    </div>
  );
}
