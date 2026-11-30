"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { HeaderProps } from "../../types";
import { ThemeToggle } from "./ThemeToggle";
import { config } from "../config";
import { copy } from "../messages";

const m = copy.nav;

export type BookBarInfo = { price: string };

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
          <Link href="/libro#comprar">
            <span className="bookbar-lead">{copy.book.bar.lead}</span>
            <cite className="bookbar-title">{copy.book.title}</cite>
            <span className="bookbar-cta">
              {`${copy.book.bar.cta} · ${bookBar.price}`}
              <span aria-hidden="true">{" →"}</span>
            </span>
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
