"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { HeaderProps } from "../../types";
import { ThemeToggle } from "./ThemeToggle";
import { config } from "../config";
import { copy } from "../messages";

const m = copy.nav;

/** La lupa, a mano como el sol y la luna del tema: es un control, no un ícono de artículo */
function SearchGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10.4 4.4Q14.1 4.3 15.9 7.4Q17.6 10.6 15.8 13.6Q13.9 16.6 10.4 16.5Q6.8 16.4 5 13.3Q3.3 10.1 5.2 7.1Q7 4.4 10.4 4.4Z" strokeWidth="1.7" />
        <path d="M15.1 15.2Q17.7 17.6 20.1 20.2" strokeWidth="1.9" />
      </g>
    </svg>
  );
}

/**
 * Precios armados en el servidor: e-book, preventa del impreso y venta del
 * impreso (nunca preventa y venta juntas); al menos uno no es null.
 * `printNationwide`: la venta es por Mercado Libre, con envío a todo el país.
 */
export type BookBarInfo = {
  price: string | null;
  presalePrice: string | null;
  printPrice: string | null;
  printNationwide?: boolean;
};

/**
 * El header de VT (cliente, por `usePathname`). Con el e-book o el impreso a
 * la venta suma la franja de anuncio (menos en /libro) y una marca «nuevo» en
 * Libro; los precios llegan armados desde `../slots/Header.tsx`, que lee el entorno.
 */
export function HeaderNav({
  siteName,
  hasSeries = false,
  bookBar,
}: HeaderProps & { bookBar: BookBarInfo | null }) {
  const pathname = usePathname() ?? "/";
  const current = (active: boolean) => (active ? ("page" as const) : undefined);

  return (
    <>
      {bookBar && pathname !== "/libro" && (
        <aside className="bookbar" aria-label={copy.book.bar.label}>
          <Link href={bookBar.price ? "/libro#comprar" : bookBar.presalePrice ? "/libro#preventa" : "/libro#impreso"}>
            <span className="bookbar-lead">
              {bookBar.presalePrice && !bookBar.price ? copy.book.bar.presaleLead : copy.book.bar.lead}
            </span>
            <cite className="bookbar-title">{copy.book.title}</cite>
            {bookBar.price && (
              <span className="bookbar-cta">
                {`${copy.book.bar.cta} · ${bookBar.price}`}
                {!bookBar.presalePrice && !bookBar.printPrice && (
                  <span className="bookbar-arrow" aria-hidden="true">{" →"}</span>
                )}
              </span>
            )}
            {bookBar.printPrice && (
              <span className="bookbar-cta">
                <span className="bookbar-nw">
                  {copy.book.presale.label} · <strong>{bookBar.printNationwide ? copy.book.print.nationwide : copy.book.presale.location}</strong>
                  {" ·"}
                </span>{" "}
                <span className="bookbar-nw">
                  {bookBar.printPrice}
                  <span className="bookbar-arrow" aria-hidden="true">{" →"}</span>
                </span>
              </span>
            )}
            {bookBar.presalePrice && (
              <span className="bookbar-cta">
                {/* Cada tramo entero, con su punto al final: en el celular la franja corta entre tramos */}
                <span className="bookbar-nw">
                  {copy.book.presale.label} · <strong>{copy.book.presale.location}</strong>
                  {" ·"}
                </span>{" "}
                <span className="bookbar-nw">{`${bookBar.presalePrice} ·`}</span>{" "}
                <span className="bookbar-nw">
                  {copy.book.bar.presaleDelivery}
                  <span className="bookbar-arrow" aria-hidden="true">{" →"}</span>
                </span>
              </span>
            )}
          </Link>
        </aside>
      )}
      <div className="site">
        <header className="hdr">
          <Link className="brand" href="/">
            {siteName} <span>{copy.brandSuffix}</span>
          </Link>
          <div className="hdr-end">
            <nav aria-label={m.main}>
              <Link
                href="/"
                aria-current={current(pathname === "/" || pathname.startsWith("/articulo/"))}
              >
                {m.articles}
              </Link>
              {config.features.series && hasSeries && (
                <Link
                  href="/series"
                  aria-current={current(pathname.startsWith("/serie"))}
                >
                  {m.series}
                </Link>
              )}
              {config.features.apuntes && (
                <Link
                  href="/apuntes"
                  aria-current={current(pathname.startsWith("/apuntes"))}
                >
                  {m.apuntes}
                </Link>
              )}
              {config.features.book && (
                <Link
                  href="/libro"
                  aria-current={current(pathname === "/libro")}
                >
                  {m.book}
                  {bookBar && (
                    <span className="navbadge">{copy.book.navBadge}</span>
                  )}
                </Link>
              )}
              <Link
                href="/acerca"
                aria-current={current(pathname === "/acerca")}
              >
                {m.about}
              </Link>
            </nav>
            <div className="hdr-tools">
              <Link
                className="searchbtn"
                href="/buscar"
                aria-label={m.search}
                title={m.search}
                aria-current={current(pathname === "/buscar")}
              >
                <SearchGlyph />
              </Link>
              <ThemeToggle />
            </div>
          </div>
        </header>
      </div>
    </>
  );
}
