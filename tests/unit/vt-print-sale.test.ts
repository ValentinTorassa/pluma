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
import { BookPrint, BookPrintSoldOut } from "@/tenants/vt/components/BookPresale";
import { BookPromoCard } from "@/tenants/vt/components/BookPromo";
import { HeaderNav } from "@/tenants/vt/components/HeaderNav";
import { visitorPrint } from "@/tenants/vt/lib/ebook-visitor";
import { resetPresaleSoldCache } from "@/tenants/vt/lib/presale-sold";
import {
  PRESALE_ENDS_AT,
  PRINT_SOLD_OUT_AT,
  availability,
  presaleOpen,
  printMercadoLibre,
  printSale,
  printSoldOut,
} from "@/tenants/vt/lib/print-presale";

const PRESALE = "https://mpago.la/preventa";
const SALE = "https://mpago.la/impreso";
const MELI = "https://articulo.mercadolibre.com.ar/MLA-1234567890-libro-impreso-_JM";
const CONCEPT = "Preventa impreso Rosario";
const BEFORE = Date.parse("2026-12-15T20:00:00-03:00");
const AFTER = Date.parse("2026-12-16T09:00:00-03:00");
const SOLD_OUT = Date.parse("2026-12-19T20:00:00-03:00");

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

describe("la tirada agotada", () => {
  it("se agotó el 19 de diciembre a las 16:39, hora de Argentina", () => {
    expect(new Date(PRINT_SOLD_OUT_AT).toISOString()).toBe("2026-12-19T19:39:00.000Z");
    expect(printSoldOut(PRINT_SOLD_OUT_AT - 1)).toBe(false);
    expect(printSoldOut(PRINT_SOLD_OUT_AT)).toBe(true);
    expect(printSoldOut(AFTER)).toBe(false);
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

describe("printMercadoLibre", () => {
  it("sale con el link de la publicación y su precio", () => {
    expect(printMercadoLibre({ BOOK_PRINT_MERCADOLIBRE_URL: MELI, BOOK_PRINT_MERCADOLIBRE_PRICE: "35.000" })).toEqual({
      url: MELI,
      price: 35_000,
    });
  });

  it("acepta la página del artículo, la del catálogo y el link corto de «Compartir»", () => {
    for (const url of [
      MELI,
      "https://www.mercadolibre.com.ar/libro-impreso/p/MLA12345678",
      "https://mercadolibre.com/sec/1AbCdEf",
      "https://meli.la/1AbCdEf",
    ]) {
      expect(printMercadoLibre({ BOOK_PRINT_MERCADOLIBRE_URL: url, BOOK_PRINT_MERCADOLIBRE_PRICE: "35000" })?.url).toBe(url);
    }
  });

  it("sin variables no hay opción; con un link que no es de Mercado Libre o sin precio tampoco, y queda en el log", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(printMercadoLibre({})).toBeNull();
    expect(log).not.toHaveBeenCalled();
    expect(printMercadoLibre({ BOOK_PRINT_MERCADOLIBRE_URL: SALE, BOOK_PRINT_MERCADOLIBRE_PRICE: "35000" })).toBeNull();
    expect(printMercadoLibre({ BOOK_PRINT_MERCADOLIBRE_URL: MELI.replace("https:", "http:"), BOOK_PRINT_MERCADOLIBRE_PRICE: "35000" })).toBeNull();
    expect(printMercadoLibre({ BOOK_PRINT_MERCADOLIBRE_URL: "https://articulo.mercadolibre.com.ar.ejemplo.com/MLA-1", BOOK_PRINT_MERCADOLIBRE_PRICE: "35000" })).toBeNull();
    expect(printMercadoLibre({ BOOK_PRINT_MERCADOLIBRE_URL: MELI })).toBeNull();
    expect(log).toHaveBeenCalledTimes(4);
  });

  it("el link de Mercado Pago no acepta uno de Mercado Libre", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(printSale({ BOOK_PRINT_PAYMENT_URL: MELI, BOOK_PRINT_PRICE: "35000" })).toBeNull();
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
    expect(await visitorPrint(BEFORE)).toEqual({ presale: null, sale: { url: SALE, price: 35_000 }, mercadoLibre: null, soldOut: false });
  });

  it("después del cierre, la venta, sin consultar Mercado Pago", async () => {
    const fetch = sold(3);
    expect(await visitorPrint(AFTER)).toEqual({ presale: null, sale: { url: SALE, price: 35_000 }, mercadoLibre: null, soldOut: false });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("después del cierre y sin el link de la venta, nada", async () => {
    vi.stubEnv("BOOK_PRINT_PAYMENT_URL", "");
    vi.stubEnv("BOOK_PRINT_PRICE", "");
    expect(await visitorPrint(AFTER)).toEqual({ presale: null, sale: null, mercadoLibre: null, soldOut: false });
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
    expect(await visitorPrint(BEFORE)).toEqual({ presale: null, sale: null, mercadoLibre: null, soldOut: false });
    expect(await visitorPrint(AFTER)).toEqual({ presale: null, sale: null, mercadoLibre: null, soldOut: false });
  });

  describe("con la publicación de Mercado Libre", () => {
    const meli = { url: MELI, price: 35_000 };

    beforeEach(() => {
      vi.stubEnv("BOOK_PRINT_MERCADOLIBRE_URL", MELI);
      vi.stubEnv("BOOK_PRINT_MERCADOLIBRE_PRICE", "35000");
    });

    it("después del cierre, Mercado Libre y la venta de Rosario", async () => {
      expect(await visitorPrint(AFTER)).toEqual({ presale: null, sale: { url: SALE, price: 35_000 }, mercadoLibre: meli, soldOut: false });
    });

    it("sin el link de Mercado Pago, Mercado Libre solo", async () => {
      vi.stubEnv("BOOK_PRINT_PAYMENT_URL", "");
      vi.stubEnv("BOOK_PRINT_PRICE", "");
      expect(await visitorPrint(AFTER)).toEqual({ presale: null, sale: null, mercadoLibre: meli, soldOut: false });
    });

    it("con la preventa abierta y con cupo, solo la preventa", async () => {
      sold(3);
      const { presale, sale, mercadoLibre } = await visitorPrint(BEFORE);
      expect(presale?.left).toBe(17);
      expect(sale).toBeNull();
      expect(mercadoLibre).toBeNull();
    });

    it("agotada la preventa antes del cierre, la venta por los dos caminos", async () => {
      sold(20);
      expect(await visitorPrint(BEFORE)).toEqual({ presale: null, sale: { url: SALE, price: 35_000 }, mercadoLibre: meli, soldOut: false });
    });

    it("desde otro país, nada: Mercado Libre envía dentro de Argentina", async () => {
      visitor.country = "UY";
      expect(await visitorPrint(AFTER)).toEqual({ presale: null, sale: null, mercadoLibre: null, soldOut: false });
    });

    it("sin saber el país (fuera de Vercel), se muestra", async () => {
      visitor.country = null;
      expect((await visitorPrint(AFTER)).mercadoLibre).toEqual(meli);
    });

    it("agotada la tirada, ni Mercado Libre ni Mercado Pago aunque estén las variables: el aviso, sin consultar Mercado Pago", async () => {
      const fetch = sold(3);
      expect(await visitorPrint(SOLD_OUT)).toEqual({ presale: null, sale: null, mercadoLibre: null, soldOut: true });
      expect(await visitorPrint(PRINT_SOLD_OUT_AT - 1)).toEqual({
        presale: null,
        sale: { url: SALE, price: 35_000 },
        mercadoLibre: meli,
        soldOut: false,
      });
      expect(fetch).not.toHaveBeenCalled();
    });

    it("agotada la tirada, el aviso solo desde Argentina o sin saber el país", async () => {
      visitor.country = "UY";
      expect((await visitorPrint(SOLD_OUT)).soldOut).toBe(false);
      visitor.country = null;
      expect((await visitorPrint(SOLD_OUT)).soldOut).toBe(true);
    });
  });
});

describe("BookPrintSoldOut (el impreso agotado en /libro)", () => {
  it("dice que se agotó la primera tirada y cuándo llega la segunda, sin precio ni link", () => {
    const html = flat(createElement(BookPrintSoldOut));
    expect(html).toContain('id="segunda-tirada"');
    expect(html).toContain('<p class="bookbuy-title">Primera tirada agotada</p>');
    expect(html).toContain('<p class="bookbuy-format">El libro impreso</p>');
    expect(html).toContain("La segunda tirada llega antes de febrero.");
    expect(html).not.toContain("<a");
    expect(html).not.toMatch(/\$|Mercado|!/);
    // Sin la lista configurada, el aviso solo: ningún formulario deshabilitado
    expect(html).not.toContain("<form");
  });

  it("con la lista de la segunda tirada, el formulario para anotarse con el mail, sin precio ni link", () => {
    const html = flat(createElement(BookPrintSoldOut, { waitlist: true }));
    expect(html).toContain("Anotate y te aviso una sola vez, cuando llegue. Vas a recibir un mail para confirmar.");
    expect(html).toMatch(/<form class="nl-form"/);
    expect(html).toMatch(/<input class="input" id="nl-impreso" type="email"[^>]* required=""[^>]* name="email"\/>/);
    expect(html).toMatch(/<button class="btn" type="submit">Anotarme<\/button>/);
    expect(html).not.toMatch(/disabled/);
    expect(html).not.toContain("<a");
    expect(html).not.toMatch(/\$|Mercado|!/);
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

describe("BookPrint con Mercado Libre", () => {
  const sale = { url: SALE, price: 35_000 };
  const mercadoLibre = { url: MELI, price: 35_000 };
  const buttons = (markup: string) => markup.match(/<a class="bookbuy-opt[\s\S]*?<\/a>/g) ?? [];

  it("Mercado Libre va primero y lleno, con envío a todo el país; el de Rosario, al lado", () => {
    const html = flat(createElement(BookPrint, { sale, mercadoLibre }));
    expect(html).toContain("El libro impreso");
    expect(html).toContain('<p class="bookbuy-format">Envío a todo el país</p>');
    const [first, second, ...others] = buttons(html);
    expect(others).toHaveLength(0);
    expect(first).toContain('class="bookbuy-opt bookbuy-opt-main"');
    expect(first).toContain(`href="${MELI}"`);
    expect(first).toContain("Todo el país");
    expect(first).toContain("$ 35.000");
    expect(first).toContain("Mercado Libre");
    expect(second).toContain('class="bookbuy-opt"');
    expect(second).toContain(`href="${SALE}"`);
    expect(second).toContain("En Rosario");
    expect(second).toContain("Mercado Pago");
    expect(html).toContain("Por Mercado Libre te llega a tu casa.");
    expect(html).toContain("para coordinar la entrega");
    expect(html).not.toContain("Solo en Rosario");
    expect(html).not.toContain("Retiro en persona o envío dentro de Rosario");
  });

  it("sin la venta de Rosario, un solo botón a Mercado Libre y no habla de Mercado Pago", () => {
    const html = flat(createElement(BookPrint, { sale: null, mercadoLibre }));
    const [only, ...others] = buttons(html);
    expect(others).toHaveLength(0);
    expect(only).toContain(`href="${MELI}"`);
    expect(html).toContain("Lo comprás en Mercado Libre y te llega a tu casa.");
    expect(html).not.toContain("Mercado Pago");
    expect(html).not.toContain("Rosario");
  });

  it("cada precio es el de su link", () => {
    const html = flat(createElement(BookPrint, { sale, mercadoLibre: { url: MELI, price: 38_500 } }));
    const [first, second] = buttons(html);
    expect(first).toContain("$ 38.500");
    expect(second).toContain("$ 35.000");
  });

  it("sin ninguna de las dos, nada", () => {
    expect(renderToStaticMarkup(createElement(BookPrint, { sale: null, mercadoLibre: null }))).toBe("");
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

  it("con Mercado Libre, un solo botón: el de Mercado Libre, con envío a todo el país", () => {
    const mercadoLibre = { url: MELI, price: 35_000 };
    const markup = flat(createElement(BookPromoCard, { purchase: null, presale: null, sale, mercadoLibre }));
    expect(markup).toContain("<strong>Envío a todo el país.</strong> Lo comprás en Mercado Libre y te llega a tu casa.");
    expect(markup).not.toContain("Solo en Rosario");
    const [buy, ...others] = buttons(markup);
    expect(others).toHaveLength(0);
    expect(buy).toContain(`href="${MELI}"`);
    expect(buy).toContain("$ 35.000");
    expect(buy).toContain("Mercado Libre");
    expect(markup).not.toContain(SALE);
  });

  it("con Mercado Libre y el e-book, la línea ya no dice que el impreso es solo de Rosario", () => {
    const purchase = { ars: { url: "https://mpago.la/ebook", price: 8_500 }, usd: null };
    const markup = flat(
      createElement(BookPromoCard, { purchase, presale: null, sale, mercadoLibre: { url: MELI, price: 35_000 } }),
    );
    expect(markup).toContain("E-book en EPUB sin DRM · impreso con envío a todo el país");
    expect(markup).not.toContain("solo en Rosario");
    expect(buttons(markup)).toHaveLength(2);
  });

  it("con la preventa abierta, Mercado Libre no pisa a la preventa", () => {
    const open = { url: PRESALE, price: 30_000, ...availability(20, 3) };
    const markup = flat(
      createElement(BookPromoCard, { purchase: null, presale: open, sale: null, mercadoLibre: { url: MELI, price: 35_000 } }),
    );
    expect(markup).toContain(PRESALE);
    expect(markup).not.toContain(MELI);
    expect(markup).toContain("Solo en Rosario.");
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

  it("con Mercado Libre: el impreso con envío a todo el país, a #impreso", () => {
    const markup = flat(
      createElement(BookCardLink, { ebookPrice: null, print: { url: MELI, price: 35_000, anchor: "impreso", nationwide: true } }),
    );
    expect(markup).toContain('href="/libro#impreso"');
    expect(markup).toContain("El impreso, con envío a todo el país · $ 35.000");
    expect(markup).not.toContain("en Rosario");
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

  it("con Mercado Libre dice «Envío a todo el país» en lugar de «Solo en Rosario»", () => {
    const markup = flat(
      createElement(HeaderNav, {
        siteName: "VT Security",
        bookBar: { price: null, presalePrice: null, printPrice: "$ 35.000", printNationwide: true },
      }),
    );
    const bar = markup.match(/<aside class="bookbar"[\s\S]*?<\/aside>/)?.[0] ?? "";
    expect(bar).toContain('href="/libro#impreso"');
    expect(bar).toContain("<strong>Envío a todo el país</strong>");
    expect(bar).toContain("$ 35.000");
    expect(bar).not.toContain("Solo en Rosario");
  });
});
