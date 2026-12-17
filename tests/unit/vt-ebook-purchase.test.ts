import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BookBuy } from "@/tenants/vt/components/BookBuy";
import {
  type EbookPurchase,
  countryCode,
  ebookPrice,
  ebookPurchase,
  forCountry,
  formatPrices,
  grossForNet,
  paymentUrl,
  usdPrice,
} from "@/tenants/vt/lib/ebook-purchase";

afterEach(() => vi.restoreAllMocks());

const MP = "https://mpago.la/ejemplo";
const PP = "https://paypal.me/ejemplo/5.61USD";

describe("paymentUrl", () => {
  it("acepta links https de cada proveedor", () => {
    expect(paymentUrl(MP)).toBe(MP);
    expect(paymentUrl(" https://link.mercadopago.com.ar/ejemplo ")).toBe("https://link.mercadopago.com.ar/ejemplo");
    expect(paymentUrl(PP, "paypal")).toBe(PP);
    expect(paymentUrl("https://www.paypal.com/ncp/payment/EJEMPLO", "paypal")).toBe(
      "https://www.paypal.com/ncp/payment/EJEMPLO",
    );
  });

  it("no mezcla proveedores", () => {
    expect(paymentUrl(PP, "mercadopago")).toBeNull();
    expect(paymentUrl(MP, "paypal")).toBeNull();
  });

  it("rechaza otros esquemas, dominios parecidos, credenciales y puertos", () => {
    for (const bad of [
      undefined,
      "",
      "http://mpago.la/x",
      "javascript:alert(1)",
      "https://mpago.la.evil.example/x",
      "https://evil.example/?u=https://mpago.la/x",
      "https://user:pass@mpago.la/x",
      "https://mpago.la:8443/x",
      `https://mpago.la/${"a".repeat(300)}`,
    ]) {
      expect(paymentUrl(bad), String(bad)).toBeNull();
    }
    expect(paymentUrl("https://paypal.me.evil.example/x", "paypal")).toBeNull();
    expect(paymentUrl("https://paypal-me.example/x", "paypal")).toBeNull();
  });
});

describe("precios", () => {
  it("pesos enteros", () => {
    expect(ebookPrice("8000")).toBe(8_000);
    expect(ebookPrice("8.000")).toBe(8_000);
    expect(ebookPrice("0")).toBeNull();
    expect(ebookPrice("abc")).toBeNull();
    expect(ebookPrice(undefined)).toBeNull();
  });

  it("dólares con hasta dos decimales", () => {
    expect(usdPrice("5.61")).toBe(5.61);
    expect(usdPrice("5,61")).toBe(5.61);
    expect(usdPrice("USD 5.61")).toBe(5.61);
    expect(usdPrice("5.605")).toBeNull();
    expect(usdPrice("0")).toBeNull();
  });

  it("grossForNet: USD 5 netos con 5,4 % + 0,30 son USD 5,61", () => {
    const gross = grossForNet(5, 0.054, 0.3);
    expect(gross).toBe(5.61);
    expect(gross * (1 - 0.054) - 0.3).toBeGreaterThanOrEqual(5);
  });
});

describe("ebookPurchase", () => {
  it("sin variables no hay compra, y no avisa", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(ebookPurchase({})).toBeNull();
    expect(log).not.toHaveBeenCalled();
  });

  it("con las dos opciones válidas devuelve ambas", () => {
    expect(
      ebookPurchase({
        BOOK_EBOOK_PAYMENT_URL: MP,
        BOOK_EBOOK_PRICE: "8000",
        BOOK_EBOOK_PAYPAL_URL: PP,
        BOOK_EBOOK_PRICE_USD: "5.61",
      }),
    ).toEqual({ ars: { url: MP, price: 8_000 }, usd: { url: PP, price: 5.61 } });
  });

  it("cada opción es independiente", () => {
    expect(ebookPurchase({ BOOK_EBOOK_PAYPAL_URL: PP, BOOK_EBOOK_PRICE_USD: "5.61" })).toEqual({
      ars: null,
      usd: { url: PP, price: 5.61 },
    });
  });

  it("una opción inválida no se muestra y queda en el log", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(ebookPurchase({ BOOK_EBOOK_PAYMENT_URL: "https://evil.example/x", BOOK_EBOOK_PRICE: "8000" })).toBeNull();
    expect(
      ebookPurchase({ BOOK_EBOOK_PAYMENT_URL: MP, BOOK_EBOOK_PRICE: "8000", BOOK_EBOOK_PAYPAL_URL: PP }),
    ).toEqual({ ars: { url: MP, price: 8_000 }, usd: null });
    expect(log).toHaveBeenCalledTimes(2);
  });
});

describe("countryCode", () => {
  it("dos letras, en mayúsculas", () => {
    expect(countryCode("AR")).toBe("AR");
    expect(countryCode(" es ")).toBe("ES");
  });

  it("lo que no es un código de país da null", () => {
    for (const raw of [null, undefined, "", "ARG", "A", "A1", "AR,CL", "XX YY"]) expect(countryCode(raw)).toBeNull();
  });
});

describe("forCountry", () => {
  const ars = { url: MP, price: 8_500 };
  const usd = { url: PP, price: 5.61 };

  it("desde Argentina no se ofrece PayPal", () => {
    expect(forCountry({ ars, usd }, "AR")).toEqual({ ars, usd: null });
    expect(forCountry({ ars, usd: null }, "AR")).toEqual({ ars, usd: null });
  });

  it("desde Argentina, sin Mercado Pago no hay compra", () => {
    expect(forCountry({ ars: null, usd }, "AR")).toBeNull();
  });

  it("en otro país, o sin saber cuál es, quedan las opciones configuradas", () => {
    for (const country of ["ES", "CO", "US", null]) {
      expect(forCountry({ ars, usd }, country)).toEqual({ ars, usd });
      expect(forCountry({ ars: null, usd }, country)).toEqual({ ars: null, usd });
    }
  });

  it("sin compra configurada no hay nada que filtrar", () => {
    expect(forCountry(null, "AR")).toBeNull();
    expect(forCountry(null, "ES")).toBeNull();
  });
});

describe("formatPrices", () => {
  it("pesos sin decimales y dólares con código", () => {
    const prices = formatPrices({ ars: { url: MP, price: 8_500 }, usd: { url: PP, price: 5.61 } }, "es-AR");
    expect(prices.ars?.replace(/\s/g, " ")).toBe("$ 8.500");
    expect(prices.usd?.replace(/\s/g, " ")).toBe("USD 5,61");
    expect(formatPrices({ ars: null, usd: null }, "es-AR")).toEqual({ ars: null, usd: null });
  });
});

describe("BookBuy", () => {
  const html = (purchase: EbookPurchase) => renderToStaticMarkup(createElement(BookBuy, { purchase, saveAction: async () => null }));
  const ars = { url: MP, price: 8500 };
  const usd = { url: PP, price: 5.61 };

  it("pide nombre y mail antes de entregar un link de pago", () => {
    const markup = html({ ars, usd });
    expect(markup).toMatch(/<input[^>]+required[^>]+name="name"/);
    expect(markup).toMatch(/<input[^>]+type="email"[^>]+name="email"/);
    expect(markup).toContain('name="payer"');
    expect(markup).not.toContain(PP);
    expect(markup).not.toContain(MP);
    expect(markup).toContain("Mercado Pago");
    expect(markup).toContain("PayPal");
  });

  it("solo ofrece los medios habilitados", () => {
    expect(html({ ars: null, usd })).not.toContain("Mercado Pago");
    expect(html({ ars, usd: null })).not.toContain("PayPal");
  });
});
