import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { BookPresale } from "@/tenants/vt/components/BookPresale";
import { BookBuy } from "@/tenants/vt/components/BookBuy";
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
    for (const card of [
      createElement(BookPresale, { presale: available }),
      createElement(BookBuy, { purchase: null, presale: available, compact: true }),
    ]) {
      const html = renderToStaticMarkup(card);
      expect(html).toContain(`href="${MP}"`);
      const beforeLink = html.slice(0, html.indexOf(`href="${MP}"`));
      expect(beforeLink).toContain("16 de diciembre");
      expect(beforeLink).toContain("presentación en la Tecnoteca");
      expect(beforeLink).toContain("Después del 16");
      expect(beforeLink).toContain("punto de retiro");
      expect(beforeLink).toContain("envío a domicilio dentro de Rosario");
    }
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
