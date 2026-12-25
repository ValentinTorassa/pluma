import type { Metadata } from "next";
import { listEnabled } from "@/lib/newsletter-lists";
import { ogLocale } from "@/lib/open-graph";
import type { TenantPage } from "../../types";
import ogImage from "../assets/libro/og.png";
import { BookAmazon } from "../components/BookAmazon";
import { BookBuy } from "../components/BookBuy";
import { BookCover } from "../components/BookCover";
import { BookPresale, BookPrint, BookPrintSoldOut } from "../components/BookPresale";
import { BookStores } from "../components/BookStores";
import { NewsletterForm } from "../components/NewsletterForm";
import { config } from "../config";
import { links } from "../links";
import { visitorBookstores, visitorEbookPurchase, visitorPrint, visitorPrintAmazon } from "../lib/ebook-visitor";
import { saveBookOrder } from "../lib/save-book-order";
import { alternates } from "../lib/seo";
import { copy } from "../messages";

const m = copy.book;

/**
 * /libro: el libro, la compra del e-book (si están las variables de
 * `../lib/ebook-purchase.ts`), el impreso (la preventa de Rosario o, cerrada o
 * agotada, la venta al precio de tapa: por Mercado Libre a todo el país y por
 * Mercado Pago en Rosario, `../lib/print-presale.ts`; agotada la tirada, el
 * aviso sin botones; desde fuera de la Argentina, Amazon,
 * `../lib/print-amazon.ts`), las librerías de Rosario
 * que lo tienen (`../lib/bookstores.ts`) y la lista de espera del e-book
 * (feature `book`).
 * La página completa, con el índice, vive en valentorassa.com/libro: esta es
 * la versión corta para quien llega desde el blog, con canonical hacia allá.
 */
async function BookPage() {
  // Del entorno de Vercel, no del repo: sin las variables, la sección no sale.
  // Y según el país: desde Argentina no se ofrece PayPal.
  const ebook = await visitorEbookPurchase();
  // El impreso se ofrece a quien entra desde Argentina. La preventa (solo
  // Rosario) hasta que cierra o se agota; después, la venta al precio de tapa,
  // por Mercado Libre si está la publicación y por Mercado Pago en Rosario.
  // Agotada la tirada, el aviso en lugar de la venta.
  const { presale, sale, mercadoLibre, soldOut } = await visitorPrint();
  // Desde fuera de la Argentina, el impreso es el de Amazon
  const amazon = await visitorPrintAmazon();
  // Las librerías de Rosario, desde que cierra la preventa
  const stores = await visitorBookstores();
  return (
    <div className="site">
      <div className="col page book">
        <div className="book-head">
          <div className="book-titles">
            <p className="eyebrow">{presale && !ebook ? m.eyebrowPresale : m.eyebrow}</p>
            <h1 className="t-display">{m.title}</h1>
            <p className="book-sub">{m.subtitle}</p>
          </div>
          <BookCover className="book-cover" sizes="(max-width: 640px) 150px, 200px" alt={m.coverAlt} priority />
          {/* E-book e impreso, uno al lado del otro (en el celular, uno abajo del otro) */}
          {(ebook || presale || sale || mercadoLibre || soldOut || amazon) && (
            <div className="book-buys">
              {ebook && (
                <section className="book-buy" id="comprar" aria-label={m.buy.title}>
                  <BookBuy purchase={ebook} saveAction={saveBookOrder} />
                </section>
              )}
              {presale && (
                <section className="book-buy" id="preventa" aria-label={m.presale.title}>
                  <BookPresale presale={presale} />
                </section>
              )}
              {(sale || mercadoLibre) && (
                <section className="book-buy" id="impreso" aria-label={m.print.title}>
                  <BookPrint sale={sale} mercadoLibre={mercadoLibre} />
                </section>
              )}
              {soldOut && (
                <section className="book-buy" id="impreso" aria-label={m.print.title}>
                  {/* Con la lista de la segunda tirada configurada, el formulario para anotarse */}
                  <BookPrintSoldOut waitlist={config.features.newsletter && listEnabled("impreso")} />
                </section>
              )}
              {amazon && (
                <section className="book-buy" id="impreso" aria-label={m.print.title}>
                  <BookAmazon option={amazon} />
                </section>
              )}
            </div>
          )}
        </div>

        <div className="book-pitch">
          {m.pitch.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </div>

        <section className="book-sec" aria-labelledby="book-points-h">
          <h2 className="t-h2" id="book-points-h">
            {m.pointsTitle}
          </h2>
          <ul className="book-points">
            {m.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </section>

        {stores.length > 0 && (
          <section className="book-sec" id="librerias" aria-labelledby="book-stores-h">
            <h2 className="t-h2" id="book-stores-h">
              {m.stores.title}
            </h2>
            <BookStores stores={stores} />
          </section>
        )}

        {/* Con el e-book a la venta, la lista de espera («te aviso cuando haya precio») ya no va */}
        {config.features.newsletter && !ebook && (
          <section className="book-sec book-wait" aria-labelledby="book-wait-h">
            <h2 className="t-h2" id="book-wait-h">
              {m.waitlistTitle}
            </h2>
            <NewsletterForm id="nl-libro" list="libro" lead={m.waitlistLead} />
          </section>
        )}

        <p className="book-more">
          <a className="textlink" href={links.book}>
            {m.more}
          </a>
        </p>
      </div>
    </div>
  );
}

export const bookPage: TenantPage<Record<string, never>> = {
  Page: BookPage,
  metadata: async (): Promise<Metadata> => {
    // Con el e-book a la venta, la descripción deja de decir «en preparación»
    const description = (await visitorEbookPurchase()) ? m.metaDescriptionOnSale : m.metaDescription;
    return {
      title: m.title,
      description,
      // La página canónica es la del sitio personal, que tiene el índice completo
      alternates: alternates(links.book),
      openGraph: {
        title: m.title,
        description,
        type: "website",
        siteName: config.siteName,
        locale: ogLocale(config.locale),
        url: links.book,
        images: [{ url: ogImage.src, width: ogImage.width, height: ogImage.height, alt: m.coverAlt }],
      },
    };
  },
};
