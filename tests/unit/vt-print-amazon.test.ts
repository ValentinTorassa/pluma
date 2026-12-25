import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

// El país del visitante lo pone Vercel en un header; acá se cambia por prueba
const visitor = vi.hoisted(() => ({ country: "ES" as string | null }));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(visitor.country ? { "x-vercel-ip-country": visitor.country } : {}),
}));

import { BookAmazon } from "@/tenants/vt/components/BookAmazon";
import { visitorPrint, visitorPrintAmazon } from "@/tenants/vt/lib/ebook-visitor";
import { type AmazonOption, amazonForCountry, printAmazon } from "@/tenants/vt/lib/print-amazon";

const ENV = {
  BOOK_PRINT_AMAZON_ASIN: "1234567890",
  BOOK_PRINT_AMAZON_PRICE_USD: "20.5",
  BOOK_PRINT_AMAZON_PRICE_EUR: "21,50",
};
const COM = "https://www.amazon.com/dp/1234567890";
const ES = "https://www.amazon.es/dp/1234567890";
const SOLD_OUT = Date.parse("2026-12-24T12:00:00-03:00");

/** El HTML con los espacios normalizados: el precio lleva un espacio duro */
const html = (option: AmazonOption) => renderToStaticMarkup(createElement(BookAmazon, { option })).replace(/\s/g, " ");

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  visitor.country = "ES";
});

describe("printAmazon", () => {
  it("arma el link y el precio de cada tienda", () => {
    expect(printAmazon("com", ENV)).toEqual({ store: "com", name: "Amazon.com", url: COM, price: 20.5, currency: "USD" });
    expect(printAmazon("es", ENV)).toEqual({ store: "es", name: "Amazon.es", url: ES, price: 21.5, currency: "EUR" });
  });

  it("sin el código no hay tienda, y no es un error", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(printAmazon("com", {})).toBeNull();
    expect(printAmazon("com", { ...ENV, BOOK_PRINT_AMAZON_ASIN: " " })).toBeNull();
    expect(log).not.toHaveBeenCalled();
  });

  it("con un código o un precio que no es válido no se muestra, y queda en el log", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const asin of ["123456789", "978-1-234-56789-7", "1234567890/../x", "https://www.amazon.com/dp/1234567890"]) {
      expect(printAmazon("com", { ...ENV, BOOK_PRINT_AMAZON_ASIN: asin })).toBeNull();
    }
    expect(printAmazon("com", { ...ENV, BOOK_PRINT_AMAZON_PRICE_USD: "gratis" })).toBeNull();
    expect(log).toHaveBeenCalledTimes(5);
  });

  it("una tienda sin precio no tapa a la otra", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const env = { ...ENV, BOOK_PRINT_AMAZON_PRICE_EUR: undefined };
    expect(printAmazon("es", env)).toBeNull();
    expect(printAmazon("com", env)?.url).toBe(COM);
  });
});

describe("amazonForCountry", () => {
  it("España ve Amazon.es y el resto Amazon.com", () => {
    expect(amazonForCountry("ES", ENV)?.url).toBe(ES);
    for (const country of ["MX", "CO", "CL", "US", "FR"]) expect(amazonForCountry(country, ENV)?.url).toBe(COM);
  });

  it("desde la Argentina, o sin saber el país, no se ofrece", () => {
    expect(amazonForCountry("AR", ENV)).toBeNull();
    expect(amazonForCountry(null, ENV)).toBeNull();
  });
});

describe("en /libro", () => {
  it("nunca sale junto con otro recuadro del impreso", async () => {
    for (const [key, value] of Object.entries(ENV)) vi.stubEnv(key, value);
    for (const country of ["AR", "ES", "MX", null]) {
      visitor.country = country;
      const print = await visitorPrint(SOLD_OUT);
      const amazon = await visitorPrintAmazon();
      expect(Boolean(amazon) && Boolean(print.soldOut || print.sale || print.mercadoLibre || print.presale)).toBe(false);
      expect(Boolean(amazon)).toBe(country === "ES" || country === "MX");
    }
  });

  it("muestra la tienda, el precio en su moneda y qué pasa con el envío", () => {
    const spain = html(printAmazon("es", ENV)!);
    expect(spain).toContain(`href="${ES}"`);
    expect(spain).toContain("EUR 21,50");
    expect(spain).toContain("te llega a tu casa");
    const rest = html(printAmazon("com", ENV)!);
    expect(rest).toContain(`href="${COM}"`);
    expect(rest).toContain("USD 20,50");
    expect(rest).toContain("si lo envía a tu dirección");
  });
});
