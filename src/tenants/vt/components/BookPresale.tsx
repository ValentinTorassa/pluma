import { config } from "../config";
import type { PresaleAvailability, PrintPresale } from "../lib/print-presale";
import { copy } from "../messages";

const m = copy.book.presale;

/** La misma opción de compra en la portada y en /libro. */
export function BookPresaleOption({ presale, primary }: { presale: PrintPresale; primary: boolean }) {
  const price = new Intl.NumberFormat(config.locale, {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  }).format(presale.price);

  return (
    <a className={primary ? "bookbuy-opt bookbuy-opt-main" : "bookbuy-opt"} href={presale.url} rel="noopener noreferrer">
      <span>{m.label} · <strong>{m.location}</strong></span>
      <span className="bookbuy-price">{price}</span>
      <span className="bookbuy-provider">
        {m.provider}
        <span aria-hidden="true">{" →"}</span>
      </span>
    </a>
  );
}

/**
 * La preventa del libro impreso en /libro: un solo botón a Mercado Pago, con
 * el aviso de que es solo para Rosario y cómo se entrega. No dice cuántos
 * quedan; agotado el cupo, queda el aviso sin el botón. Usa los mismos
 * estilos que la compra del e-book (`BookBuy`).
 */
export function BookPresale({ presale }: { presale: PrintPresale & PresaleAvailability }) {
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
            <BookPresaleOption presale={presale} primary />
          </div>
          <p className="bookbuy-note">{m.note}</p>
        </>
      )}
    </div>
  );
}
