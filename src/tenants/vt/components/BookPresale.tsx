import { config } from "../config";
import type { PresaleAvailability, PrintPresale } from "../lib/print-presale";
import { copy } from "../messages";

const m = copy.book.presale;

/** "$ 30.000", igual en /libro y en la tarjeta de la home */
export function formatPresalePrice(price: number): string {
  return new Intl.NumberFormat(config.locale, {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  }).format(price);
}

function BookPresaleDelivery() {
  return (
    <ul className="bookbuy-delivery">
      <li><strong>{m.launchDate}</strong> · {m.launchDelivery}</li>
      <li><strong>{m.afterLaunch}</strong> · {m.localDelivery}</li>
    </ul>
  );
}

function BookPresaleOption({ presale, primary }: { presale: PrintPresale; primary: boolean }) {
  return (
    <a className={primary ? "bookbuy-opt bookbuy-opt-main" : "bookbuy-opt"} href={presale.url} rel="noopener noreferrer">
      <span>{m.label} · <strong>{m.location}</strong></span>
      <span className="bookbuy-price">{formatPresalePrice(presale.price)}</span>
      <span className="bookbuy-provider">
        {m.provider}
        <span aria-hidden="true">{" →"}</span>
      </span>
    </a>
  );
}

/**
 * La venta del impreso en /libro cuando ya no hay preventa: al precio de tapa,
 * un solo botón a Mercado Pago, solo Rosario y sin fecha de entrega. Mismos
 * estilos que la preventa y el e-book.
 */
export function BookPrint({ sale }: { sale: PrintPresale }) {
  return (
    <div className="bookbuy">
      <div className="bookbuy-head">
        <p className="bookbuy-title">{copy.book.print.title}</p>
        <p className="bookbuy-format">{copy.book.print.format}</p>
      </div>
      <div className="bookbuy-opts">
        <BookPresaleOption presale={sale} primary />
      </div>
      <p className="bookbuy-note">{m.note}</p>
    </div>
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
      </div>
      <BookPresaleDelivery />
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
