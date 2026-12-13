import Link from "next/link";
import { config } from "../config";
import { formatPrices } from "../lib/ebook-purchase";
import { visitorEbookPurchase, visitorPrint } from "../lib/ebook-visitor";
import type { PrintPresale } from "../lib/print-presale";
import { copy } from "../messages";
import { BookCover } from "./BookCover";
import { formatPresalePrice } from "./BookPresale";

const m = copy.book;

/**
 * El impreso que se ofrece y la sección de /libro donde está: `preventa` o
 * `impreso`. `nationwide`: es la publicación de Mercado Libre, con envío a todo
 * el país, y no la venta de Rosario.
 */
export type CardPrint = PrintPresale & { anchor: "preventa" | "impreso"; nationwide?: boolean };

/**
 * Aviso del libro al final de cada artículo: la tapa chica y una línea que
 * lleva a /libro. Con la compra del e-book activa, invita a comprarlo y
 * muestra el precio; sin e-book para este visitante (desde Argentina, hasta
 * febrero), el impreso: el de Mercado Libre si está la publicación y, si no, el
 * de Rosario. Sin formulario a propósito: el de Apuntes ya cierra la página, y
 * dos formularios seguidos compiten entre sí.
 */
export async function BookCard() {
  const [purchase, { presale, sale, mercadoLibre }] = await Promise.all([visitorEbookPurchase(), visitorPrint()]);
  const prices = purchase ? formatPrices(purchase, config.locale) : null;
  const open = presale && presale.left > 0 ? presale : null;
  const print: CardPrint | null = open
    ? { url: open.url, price: open.price, anchor: "preventa" }
    : mercadoLibre
      ? { ...mercadoLibre, anchor: "impreso", nationwide: true }
      : sale
        ? { ...sale, anchor: "impreso" }
        : null;
  return <BookCardLink ebookPrice={prices?.ars ?? prices?.usd ?? null} print={print} />;
}

/** La tarjeta en sí, sin leer el entorno: el e-book primero, después el impreso y, sin nada a la venta, el aviso del e-book */
export function BookCardLink({ ebookPrice, print }: { ebookPrice: string | null; print: CardPrint | null }) {
  const href = ebookPrice ? "/libro#comprar" : print ? `/libro#${print.anchor}` : "/libro";
  const cta = ebookPrice
    ? `${m.card.onSaleCta} · ${ebookPrice}`
    : print
      ? `${print.nationwide ? m.card.printNationwideCta : m.card.printCta} · ${formatPresalePrice(print.price)}`
      : m.card.cta;
  return (
    <aside className={ebookPrice || print ? "bookcard bookcard-sale" : "bookcard"} aria-label={m.card.label}>
      <Link href={href}>
        <BookCover className="bookcard-cover" sizes="56px" alt="" />
        <span>
          {m.card.before}
          <cite>{m.title}</cite>
          {m.card.after}
          <span className="bookcard-cta">
            {cta}
            <span aria-hidden="true">{" →"}</span>
          </span>
        </span>
      </Link>
    </aside>
  );
}
