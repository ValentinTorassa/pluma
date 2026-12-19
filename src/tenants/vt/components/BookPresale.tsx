import { config } from "../config";
import type { PresaleAvailability, PrintPresale } from "../lib/print-presale";
import { copy } from "../messages";
import { NewsletterFields } from "./NewsletterFields";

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

/** Un botón de la venta cuando está Mercado Libre: para quién es, el precio y dónde se compra */
function BookPrintOption({
  option,
  label,
  provider,
  primary,
}: {
  option: PrintPresale;
  label: string;
  provider: string;
  primary: boolean;
}) {
  return (
    <a className={primary ? "bookbuy-opt bookbuy-opt-main" : "bookbuy-opt"} href={option.url} rel="noopener noreferrer">
      <span className="bookbuy-label">{label}</span>
      <span className="bookbuy-price">{formatPresalePrice(option.price)}</span>
      <span className="bookbuy-provider">
        {provider}
        <span aria-hidden="true">{" →"}</span>
      </span>
    </a>
  );
}

/**
 * La venta del impreso en /libro cuando ya no hay preventa, al precio de tapa
 * y sin fecha de entrega. Con la publicación de Mercado Libre, ese botón va
 * primero (envío a todo el país) y el de Mercado Pago queda al lado, para
 * Rosario. Sin Mercado Libre, un solo botón a Mercado Pago, solo Rosario.
 * Mismos estilos que la preventa y el e-book.
 */
export function BookPrint({
  sale,
  mercadoLibre = null,
}: {
  sale: PrintPresale | null;
  mercadoLibre?: PrintPresale | null;
}) {
  const p = copy.book.print;
  if (mercadoLibre) {
    return (
      <div className="bookbuy">
        <div className="bookbuy-head">
          <p className="bookbuy-title">{p.title}</p>
          <p className="bookbuy-format">{p.nationwide}</p>
        </div>
        <div className="bookbuy-opts">
          <BookPrintOption option={mercadoLibre} label={p.mercadoLibreLabel} provider={p.mercadoLibreProvider} primary />
          {sale && <BookPrintOption option={sale} label={p.rosarioLabel} provider={m.provider} primary={false} />}
        </div>
        <p className="bookbuy-note">{sale ? p.noteBoth : p.noteMercadoLibre}</p>
      </div>
    );
  }
  if (!sale) return null;
  return (
    <div className="bookbuy">
      <div className="bookbuy-head">
        <p className="bookbuy-title">{p.title}</p>
        <p className="bookbuy-format">{p.format}</p>
      </div>
      <div className="bookbuy-opts">
        <BookPresaleOption presale={sale} primary />
      </div>
      <p className="bookbuy-note">{m.note}</p>
    </div>
  );
}

/**
 * El impreso en /libro con la tirada agotada (`printSoldOut`): en lugar de
 * los botones, el aviso y cuándo llega la próxima. Sin precio ni link. Con
 * `waitlist` (la lista `impreso` configurada, ver `listEnabled`), abajo el
 * formulario para anotarse y recibir un solo mail cuando llegue; sin ella, el
 * aviso solo, sin un formulario deshabilitado. `#segunda-tirada` es el ancla
 * a la que llevan los links de afuera (valentorassa.com/libro).
 */
export function BookPrintSoldOut({ waitlist = false }: { waitlist?: boolean }) {
  const p = copy.book.print;
  return (
    <div className="bookbuy" id="segunda-tirada">
      <div className="bookbuy-head">
        <p className="bookbuy-title">{p.soldOut}</p>
        <p className="bookbuy-format">{p.title}</p>
      </div>
      <p className="bookbuy-note">{p.nextRun}</p>
      {waitlist && (
        <div className="nl bookbuy-wait">
          <p>{p.waitlistLead}</p>
          <NewsletterFields id="nl-impreso" enabled list="impreso" submitLabel={p.waitlistSubmit} />
        </div>
      )}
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
