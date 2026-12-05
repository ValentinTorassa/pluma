import type { Metadata } from "next";
import { ogLocale } from "@/lib/open-graph";
import type { TenantPage } from "../../types";
import ogImage from "../assets/libro/og.png";
import { BookBuy } from "../components/BookBuy";
import { BookCover } from "../components/BookCover";
import { BookPresale } from "../components/BookPresale";
import { NewsletterForm } from "../components/NewsletterForm";
import { config } from "../config";
import { links } from "../links";
import { visitorEbookPurchase, visitorPrintPresale } from "../lib/ebook-visitor";
import { alternates } from "../lib/seo";
import { copy } from "../messages";

const m = copy.book;

/**
 * /libro: el libro, la compra del e-book (si están las variables de
 * `../lib/ebook-purchase.ts`), la preventa del impreso para Rosario (si están
 * las de `../lib/print-presale.ts`) y la lista de espera (feature `book`).
 * La página completa, con el índice, vive en valentorassa.com/libro: esta es
 * la versión corta para quien llega desde el blog, con canonical hacia allá.
 */
async function BookPage() {
  // Del entorno de Vercel, no del repo: sin las variables, la sección no sale.
  // Y según el país: desde Argentina no se ofrece PayPal.
  const ebook = await visitorEbookPurchase();
  // La preventa del impreso: solo Rosario, se ofrece a quien entra desde Argentina
  const presale = await visitorPrintPresale();
  return (
    <div className="site">
      <div className="col page book">
        <div className="book-head">
          <div className="book-titles">
            <p className="eyebrow">{ebook ? m.eyebrowOnSale : presale ? m.eyebrowPresale : m.eyebrow}</p>
            <h1 className="t-display">{m.title}</h1>
            <p className="book-sub">{m.subtitle}</p>
          </div>
          <BookCover className="book-cover" sizes="(max-width: 640px) 150px, 200px" alt={m.coverAlt} priority />
          {/* E-book y preventa del impreso, uno al lado del otro (en el celular, uno abajo del otro) */}
          {(ebook || presale) && (
            <div className="book-buys">
              {ebook && (
                <section className="book-buy" id="comprar" aria-label={m.buy.title}>
                  <BookBuy purchase={ebook} />
                </section>
              )}
              {presale && (
                <section className="book-buy" id="preventa" aria-label={m.presale.title}>
                  <BookPresale presale={presale} />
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
