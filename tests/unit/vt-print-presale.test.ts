import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
// La tarjeta de la home usa Link y la tapa; acá alcanza con un <a> y sin imagen
vi.mock("next/link", async () => {
  const { createElement: h } = await import("react");
  return { default: ({ href, children, ...rest }: { href: string; children?: unknown }) => h("a", { href, ...rest }, children as never) };
});
vi.mock("@/tenants/vt/components/BookCover", () => ({ BookCover: () => null }));

import { BookPresale } from "@/tenants/vt/components/BookPresale";
import { BookPromoCard } from "@/tenants/vt/components/BookPromo";
import { presaleSold, resetPresaleSoldCache } from "@/tenants/vt/lib/presale-sold";
import {
  DEFAULT_PRESALE_STOCK,
  availability,
  isPresalePayment,
  presaleForCountry,
  presaleStock,
  printPresale,
} from "@/tenants/vt/lib/print-presale";

const MP = "https://mpago.la/preventa";
const CONCEPT = "Preventa impreso Rosario";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("printPresale", () => {
  it("sale con link de Mercado Pago y precio válidos", () => {
    expect(printPresale({ BOOK_PRINT_PRESALE_URL: MP, BOOK_PRINT_PRESALE_PRICE: "30.000" })).toEqual({
      url: MP,
      price: 30_000,
    });
  });

  it("sin variables no hay preventa", () => {
    expect(printPresale({})).toBeNull();
  });

  it("con un link de otro proveedor o precio roto no sale, y queda en el log", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(
      printPresale({ BOOK_PRINT_PRESALE_URL: "https://paypal.me/x", BOOK_PRINT_PRESALE_PRICE: "30000" }),
    ).toBeNull();
    expect(printPresale({ BOOK_PRINT_PRESALE_URL: MP, BOOK_PRINT_PRESALE_PRICE: "treinta" })).toBeNull();
    expect(log).toHaveBeenCalledTimes(2);
  });
});

describe("presaleForCountry", () => {
  const presale = { url: MP, price: 30_000 };

  it("solo desde Argentina, o sin saber el país", () => {
    expect(presaleForCountry(presale, "AR")).toBe(presale);
    expect(presaleForCountry(presale, null)).toBe(presale);
    expect(presaleForCountry(presale, "ES")).toBeNull();
    expect(presaleForCountry(presale, "UY")).toBeNull();
  });
});

describe("cupo", () => {
  it("20 por defecto: $5.000 por debajo del precio de tapa, hasta $100.000", () => {
    expect(DEFAULT_PRESALE_STOCK).toBe(20);
    expect(presaleStock(undefined)).toBe(20);
    expect(presaleStock("x")).toBe(20);
    expect(presaleStock("15")).toBe(15);
    expect(presaleStock("0")).toBe(0);
  });

  it("nunca quedan menos de cero", () => {
    expect(availability(20, 3)).toEqual({ stock: 20, sold: 3, left: 17 });
    expect(availability(20, 25)).toEqual({ stock: 20, sold: 25, left: 0 });
  });
});

describe("isPresalePayment", () => {
  const ok = {
    status: "approved",
    currency_id: "ARS",
    transaction_amount: 30_000,
    description: "Preventa impreso rosario",
  };

  it("cuenta aprobados y en curso, con el concepto en la descripción o en un ítem", () => {
    expect(isPresalePayment(ok, CONCEPT, 30_000)).toBe(true);
    expect(isPresalePayment({ ...ok, status: "in_process" }, CONCEPT, 30_000)).toBe(true);
    expect(
      isPresalePayment(
        { ...ok, description: null, additional_info: { items: [{ title: "PREVENTA IMPRESO ROSARIO" }] } },
        CONCEPT,
        30_000,
      ),
    ).toBe(true);
  });

  it("no cuenta rechazados, devueltos, otro monto, otra moneda ni otro concepto", () => {
    for (const status of ["rejected", "cancelled", "refunded", "charged_back", "pending"]) {
      expect(isPresalePayment({ ...ok, status }, CONCEPT, 30_000), status).toBe(false);
    }
    expect(isPresalePayment({ ...ok, transaction_amount: 8_500 }, CONCEPT, 30_000)).toBe(false);
    expect(isPresalePayment({ ...ok, currency_id: "USD" }, CONCEPT, 30_000)).toBe(false);
    expect(
      isPresalePayment({ ...ok, description: "E-book No podés defender lo que no entendés" }, CONCEPT, 30_000),
    ).toBe(false);
  });
});

describe("presaleSold", () => {
  const env = { MERCADOPAGO_ACCESS_TOKEN: "APP_USR-prueba", BOOK_PRINT_PRESALE_CONCEPT: CONCEPT };
  const pay = (status: string, amount = 30_000, description = CONCEPT) => ({
    status,
    currency_id: "ARS",
    transaction_amount: amount,
    description,
  });

  beforeEach(() => resetPresaleSoldCache());

  it("cuenta solo las preventas y guarda el número un minuto", async () => {
    const fetch = vi.fn<(url: string) => Promise<Response>>(async () =>
      Response.json({
        results: [pay("approved"), pay("approved"), pay("rejected"), pay("approved", 8_500, "E-book")],
        paging: { total: 4 },
      }),
    );
    vi.stubGlobal("fetch", fetch);
    expect(await presaleSold(30_000, env, 0)).toBe(2);
    expect(await presaleSold(30_000, env, 30_000)).toBe(2);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(String(fetch.mock.calls[0][0])).toContain("https://api.mercadopago.com/v1/payments/search?");
    expect(await presaleSold(30_000, env, 61_000)).toBe(2);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("recorre las páginas", async () => {
    const full = Array.from({ length: 50 }, () => pay("approved"));
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ results: full, paging: { total: 53 } }))
      .mockResolvedValueOnce(
        Response.json({ results: [pay("approved"), pay("approved"), pay("rejected")], paging: { total: 53 } }),
      );
    vi.stubGlobal("fetch", fetch);
    expect(await presaleSold(30_000, env, 0)).toBe(52);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("sin token, sin concepto o con Mercado Pago caído da null (y la preventa no se ofrece)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetch = vi.fn(async () => new Response("", { status: 500 }));
    vi.stubGlobal("fetch", fetch);
    expect(await presaleSold(30_000, {}, 0)).toBeNull();
    expect(await presaleSold(30_000, { MERCADOPAGO_ACCESS_TOKEN: "x" }, 0)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    expect(await presaleSold(30_000, env, 0)).toBeNull();
  });
});

describe("BookPresale", () => {
  const presale = { url: MP, price: 30_000 };

  it("explica las dos modalidades de entrega antes del enlace, en la ficha y en la portada", () => {
    const available = { ...presale, ...availability(20, 0) };
    const beforeLink = (card: Parameters<typeof renderToStaticMarkup>[0]) => {
      const html = renderToStaticMarkup(card);
      expect(html).toContain(`href="${MP}"`);
      return html.slice(0, html.indexOf(`href="${MP}"`));
    };
    // /libro: las dos, con detalle
    const ficha = beforeLink(createElement(BookPresale, { presale: available }));
    expect(ficha).toContain("16 de diciembre");
    expect(ficha).toContain("presentación en la Tecnoteca");
    expect(ficha).toContain("Después del 16");
    expect(ficha).toContain("punto de retiro");
    expect(ficha).toContain("envío a domicilio dentro de Rosario");
    // la home: las dos en una línea
    const portada = beforeLink(createElement(BookPromoCard, { purchase: null, presale: available }));
    expect(portada).toContain("Solo en Rosario.");
    expect(portada).toContain("16 de diciembre en la Tecnoteca");
    expect(portada).toContain("coordinamos la entrega en la ciudad");
  });

  it("muestra precio, solo Rosario y el link, sin decir cuántas quedan", () => {
    const html = renderToStaticMarkup(createElement(BookPresale, { presale: { ...presale, ...availability(20, 3) } }));
    expect(html).toContain(MP);
    expect(html).toContain("30.000");
    expect(html).not.toContain("Quedan");
    expect(html.match(/<a\b[^>]*>[\s\S]*?<\/a>/)?.[0]).toContain("<strong>Solo en Rosario</strong>");
  });

  it("agotada, sin botón de pago", () => {
    const html = renderToStaticMarkup(createElement(BookPresale, { presale: { ...presale, ...availability(20, 20) } }));
    expect(html).not.toContain(MP);
    expect(html).toContain("Se agotó la preventa");
  });
});

describe("BookPromoCard (la tarjeta de la home)", () => {
  const MP_EBOOK = "https://mpago.la/ebook";
  const PAYPAL = "https://www.paypal.com/ncp/payment/ebook";
  const ars = { url: MP_EBOOK, price: 8_500 };
  const usd = { url: PAYPAL, price: 5.61 };
  const open = { url: MP, price: 30_000, ...availability(20, 3) };
  const html = (purchase: { ars: typeof ars | null; usd: typeof usd | null } | null, presale: typeof open | null) =>
    renderToStaticMarkup(createElement(BookPromoCard, { purchase, presale })).replace(/\s/g, " ");
  const buttons = (markup: string) => markup.match(/<a class="bookpromo-buy"[\s\S]*?<\/a>/g) ?? [];

  it("sin nada que vender no se muestra", () => {
    expect(html(null, null)).toBe("");
    expect(html(null, { ...open, ...availability(20, 20) })).toBe("");
  });

  it("solo la preventa: un botón con precio y medio de pago, sin la bajada del libro", () => {
    const markup = html(null, open);
    expect(markup).toContain("Preventa del libro impreso");
    expect(markup).not.toContain("Linux, las abstracciones que fallan");
    const [buy, ...others] = buttons(markup);
    expect(others).toHaveLength(0);
    expect(buy).toContain(`href="${MP}"`);
    expect(buy).toContain("$ 30.000");
    expect(buy).toContain("Mercado Pago");
    // sin etiqueta a la vista, pero el nombre accesible dice qué se compra
    expect(buy).toContain('<span class="vh">Impreso · </span>');
    expect(markup).toContain('href="/libro"');
  });

  it("solo el e-book desde afuera: PayPal y el formato", () => {
    const markup = html({ ars: null, usd }, null);
    expect(markup).toContain("Ya salió el libro");
    expect(markup).toContain("EPUB sin DRM");
    const [buy, ...others] = buttons(markup);
    expect(others).toHaveLength(0);
    expect(buy).toContain('href="/libro#comprar"');
    expect(markup).not.toContain(PAYPAL);
    expect(buy).toContain("USD 5,61");
  });

  it("e-book y preventa: un botón por opción, cada uno con su nombre", () => {
    const markup = html({ ars, usd: null }, open);
    expect(markup).toContain("impreso solo en Rosario");
    const list = buttons(markup);
    expect(list).toHaveLength(2);
    expect(list[0]).toContain('<span class="bookpromo-label">E-book</span>');
    expect(list[0]).toContain("$ 8.500");
    expect(list[0]).toContain('href="/libro#comprar"');
    expect(markup).not.toContain(MP_EBOOK);
    expect(list[1]).toContain('<span class="bookpromo-label">Impreso</span>');
    expect(list[1]).toContain("$ 30.000");
  });

  it("agotada la preventa, queda solo el e-book", () => {
    const markup = html({ ars, usd: null }, { ...open, ...availability(20, 20) });
    expect(markup).not.toContain(MP);
    expect(buttons(markup)).toHaveLength(1);
    expect(markup).toContain("EPUB sin DRM");
  });
});
