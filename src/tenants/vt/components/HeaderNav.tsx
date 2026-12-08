"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { HeaderProps } from "../../types";
import { ThemeToggle } from "./ThemeToggle";
import { config } from "../config";
import { copy } from "../messages";

const m = copy.nav;

/** Precios armados en el servidor: e-book y preventa del impreso; al menos uno no es null */
export type BookBarInfo = { price: string | null; presalePrice: string | null };

/**
 * El header de VT (cliente, por `usePathname`). Con la compra del e-book
 * activa suma la franja de anuncio (menos en /libro) y una marca «nuevo» en
 * Libro; el precio llega armado desde `../slots/Header.tsx`, que lee el entorno.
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
          <Link href={bookBar.price ? "/libro#comprar" : "/libro#preventa"}>
            <span className="bookbar-lead">
              {bookBar.price ? copy.book.bar.lead : copy.book.bar.presaleLead}
            </span>
            <cite className="bookbar-title">{copy.book.title}</cite>
            {bookBar.price && (
              <span className="bookbar-cta">
                {`${copy.book.bar.cta} · ${bookBar.price}`}
                {!bookBar.presalePrice && <span aria-hidden="true">{" →"}</span>}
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
                  <span aria-hidden="true">{" →"}</span>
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
                aria-current={current(pathname.startsWith("/articulo/"))}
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
            <ThemeToggle />
          </div>
        </header>
      </div>
    </>
  );
}
