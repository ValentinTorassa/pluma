import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// El país del visitante lo pone Vercel en un header; acá se cambia por prueba
const visitor = vi.hoisted(() => ({ country: "AR" as string | null }));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(visitor.country ? { "x-vercel-ip-country": visitor.country } : {}),
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/articulo/prueba" }));
// Las tarjetas usan Link y la tapa; acá alcanza con un <a> y sin imagen
vi.mock("next/link", async () => {
  const { createElement: h } = await import("react");
  return { default: ({ href, children, ...rest }: { href: string; children?: unknown }) => h("a", { href, ...rest }, children as never) };
});
vi.mock("@/tenants/vt/components/BookCover", () => ({ BookCover: () => null }));
vi.mock("@/tenants/vt/components/ThemeToggle", () => ({ ThemeToggle: () => null }));

import { BookCardLink } from "@/tenants/vt/components/BookCard";
import { BookPrint } from "@/tenants/vt/components/BookPresale";
import { BookPromoCard } from "@/tenants/vt/components/BookPromo";
import { HeaderNav } from "@/tenants/vt/components/HeaderNav";
import { visitorPrint } from "@/tenants/vt/lib/ebook-visitor";
import { resetPresaleSoldCache } from "@/tenants/vt/lib/presale-sold";
import { PRESALE_ENDS_AT, availability, presaleOpen, printSale } from "@/tenants/vt/lib/print-presale";

const PRESALE = "https://mpago.la/preventa";
const SALE = "https://mpago.la/impreso";
const CONCEPT = "Preventa impreso Rosario";
const BEFORE = Date.parse("2026-12-15T20:00:00-03:00");
const AFTER = Date.parse("2026-12-16T09:00:00-03:00");

/** El HTML con los espacios normalizados: el precio en pesos lleva un espacio duro */
const flat = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el).replace(/\s/g, " ");

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  visitor.country = "AR";
});

describe("cierre de la preventa", () => {
  it("cierra a la medianoche del 15 al 16 de diciembre, hora de Argentina", () => {
    expect(new Date(PRESALE_ENDS_AT).toISOString()).toBe("2026-12-16T03:00:00.000Z");
    expect(presaleOpen(PRESALE_ENDS_AT - 1)).toBe(true);
    expect(presaleOpen(PRESALE_ENDS_AT)).toBe(false);
  });
});

describe("printSale", () => {
  it("sale con link de Mercado Pago y precio válidos", () => {
    expect(printSale({ BOOK_PRINT_PAYMENT_URL: SALE, BOOK_PRINT_PRICE: "35.000" })).toEqual({ url: SALE, price: 35_000 });
  });

  it("sin variables no hay venta; con un link de otro proveedor tampoco, y queda en el log", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(printSale({})).toBeNull();
    expect(printSale({ BOOK_PRINT_PAYMENT_URL: "https://paypal.me/x", BOOK_PRINT_PRICE: "35000" })).toBeNull();
    expect(log).toHaveBeenCalledTimes(1);
  });
});

describe("visitorPrint: la preventa o la venta, nunca las dos", () => {
  /** Mercado Pago devuelve `n` preventas pagadas */
  const sold = (n: number) => {
    const fetch = vi.fn(async () =>
      Response.json({
        results: Array.from({ length: n }, () => ({
          status: "approved",
          currency_id: "ARS",
          transaction_amount: 30_000,
          description: CONCEPT,
        })),
        paging: { total: n },
      }),
    );
    vi.stubGlobal("fetch", fetch);
    return fetch;
  };

  beforeEach(() => {
    resetPresaleSoldCache();
    vi.stubEnv("BOOK_PRINT_PRESALE_URL", PRESALE);
    vi.stubEnv("BOOK_PRINT_PRESALE_PRICE", "30000");
    vi.stubEnv("BOOK_PRINT_PRESALE_CONCEPT", CONCEPT);
    vi.stubEnv("MERCADOPAGO_ACCESS_TOKEN", "APP_USR-prueba");
    vi.stubEnv("BOOK_PRINT_PAYMENT_URL", SALE);
    vi.stubEnv("BOOK_PRINT_PRICE", "35000");
  });

  it("antes del cierre y con cupo, la preventa", async () => {
    sold(3);
    const { presale, sale } = await visitorPrint(BEFORE);
    expect(presale?.url).toBe(PRESALE);
    expect(presale?.left).toBe(17);
    expect(sale).toBeNull();
  });

  it("agotada antes del cierre, la venta al precio de tapa", async () => {
    sold(20);
    expect(await visitorPrint(BEFORE)).toEqual({ presale: null, sale: { url: SALE, price: 35_000 } });
  });

  it("después del cierre, la venta, sin consultar Mercado Pago", async () => {
    const fetch = sold(3);
    expect(await visitorPrint(AFTER)).toEqual({ presale: null, sale: { url: SALE, price: 35_000 } });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("después del cierre y sin el link de la venta, nada", async () => {
    vi.stubEnv("BOOK_PRINT_PAYMENT_URL", "");
    vi.stubEnv("BOOK_PRINT_PRICE", "");
    expect(await visitorPrint(AFTER)).toEqual({ presale: null, sale: null });
  });

  it("agotada y sin el link de la venta, queda la preventa, que avisa que se agotó", async () => {
    sold(20);
    vi.stubEnv("BOOK_PRINT_PAYMENT_URL", "");
    vi.stubEnv("BOOK_PRINT_PRICE", "");
    const { presale, sale } = await visitorPrint(BEFORE);
    expect(presale?.left).toBe(0);
    expect(sale).toBeNull();
  });

  it("desde otro país, ninguna de las dos", async () => {
    visitor.country = "ES";
    sold(3);
    expect(await visitorPrint(BEFORE)).toEqual({ presale: null, sale: null });
    expect(await visitorPrint(AFTER)).toEqual({ presale: null, sale: null });
  });
});

describe("BookPrint (la venta en /libro)", () => {
  it("al precio de tapa, solo Rosario, cómo se entrega y el link, sin la fecha de la presentación", () => {
    const html = flat(createElement(BookPrint, { sale: { url: SALE, price: 35_000 } }));
    expect(html).toContain("El libro impreso");
    expect(html).toContain("Retiro en persona o envío dentro de Rosario");
    expect(html).toContain(`href="${SALE}"`);
    expect(html).toContain("$ 35.000");
    expect(html).toContain("<strong>Solo en Rosario</strong>");
    expect(html).toContain("para coordinar la entrega");
    expect(html).not.toContain("16 de diciembre");
    expect(html).not.toMatch(/preventa/i);
  });
});

describe("BookPromoCard con la venta del impreso", () => {
  const sale = { url: SALE, price: 35_000 };
  const buttons = (markup: string) => markup.match(/<a class="bookpromo-buy"[\s\S]*?<\/a>/g) ?? [];

  it("un botón al precio de tapa y la entrega sin fecha", () => {
    const markup = flat(createElement(BookPromoCard, { purchase: null, presale: null, sale }));
    expect(markup).toContain("Ya salió el libro");
    expect(markup).toContain("Solo en Rosario.");
    expect(markup).toContain("En mano o con envío dentro de la ciudad.");
    expect(markup).not.toContain("16 de diciembre");
    const [buy, ...others] = buttons(markup);
    expect(others).toHaveLength(0);
    expect(buy).toContain(`href="${SALE}"`);
    expect(buy).toContain("$ 35.000");
  });

  it("agotada la preventa, la venta toma su lugar", () => {
    const soldOut = { url: PRESALE, price: 30_000, ...availability(20, 20) };
    const markup = flat(createElement(BookPromoCard, { purchase: null, presale: soldOut, sale }));
    expect(markup).not.toContain(PRESALE);
    expect(buttons(markup)).toHaveLength(1);
    expect(markup).toContain(SALE);
  });
});

describe("BookCardLink (la tarjeta del final de cada artículo)", () => {
  it("con el e-book: lo invita a comprar, con su precio", () => {
    const markup = flat(createElement(BookCardLink, { ebookPrice: "USD 5,61", print: null }));
    expect(markup).toContain("Ya salió mi libro: ");
    expect(markup).toContain('href="/libro#comprar"');
    expect(markup).toContain("Comprá el e-book · USD 5,61");
  });

  it("sin e-book, el impreso de Rosario: la preventa lleva a #preventa y la venta a #impreso", () => {
    const presale = flat(createElement(BookCardLink, { ebookPrice: null, print: { url: PRESALE, price: 30_000, anchor: "preventa" } }));
    expect(presale).toContain('href="/libro#preventa"');
    expect(presale).toContain("El impreso, en Rosario · $ 30.000");
    const sale = flat(createElement(BookCardLink, { ebookPrice: null, print: { url: SALE, price: 35_000, anchor: "impreso" } }));
    expect(sale).toContain('href="/libro#impreso"');
    expect(sale).toContain("El impreso, en Rosario · $ 35.000");
  });

  it("sin nada a la venta, el aviso del e-book, y ya no dice que lo estoy escribiendo", () => {
    const markup = flat(createElement(BookCardLink, { ebookPrice: null, print: null }));
    expect(markup).toContain('href="/libro"');
    expect(markup).toContain("Ya salió mi libro: ");
    expect(markup).toContain("Te aviso cuando salga el e-book");
    expect(markup).not.toContain("Estoy escribiendo");
  });
});

describe("HeaderNav: la franja con la venta del impreso", () => {
  it("dice que salió, muestra el precio de tapa y lleva a #impreso", () => {
    const markup = flat(
      createElement(HeaderNav, {
        siteName: "VT Security",
        bookBar: { price: null, presalePrice: null, printPrice: "$ 35.000" },
      }),
    );
    const bar = markup.match(/<aside class="bookbar"[\s\S]*?<\/aside>/)?.[0] ?? "";
    expect(bar).toContain('href="/libro#impreso"');
    expect(bar).toContain("Salió mi libro");
    expect(bar).toContain("<strong>Solo en Rosario</strong>");
    expect(bar).toContain("$ 35.000");
    expect(bar).not.toContain("Preventa");
    expect(bar).not.toContain("16/12");
  });
});
