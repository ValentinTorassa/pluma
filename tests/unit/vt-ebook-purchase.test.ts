import { afterEach, describe, expect, it, vi } from "vitest";
import { ebookPrice, ebookPurchase, formatPrices, grossForNet, paymentUrl, usdPrice } from "@/tenants/vt/lib/ebook-purchase";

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
    ).toEqual({ ars: { url: MP, price: 8_000, auto: false }, usd: { url: PP, price: 5.61, auto: false } });
  });

  it("cada opción es independiente", () => {
    expect(ebookPurchase({ BOOK_EBOOK_PAYPAL_URL: PP, BOOK_EBOOK_PRICE_USD: "5.61" })).toEqual({
      ars: null,
      usd: { url: PP, price: 5.61, auto: false },
    });
  });

  it("una opción inválida no se muestra y queda en el log", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(ebookPurchase({ BOOK_EBOOK_PAYMENT_URL: "https://evil.example/x", BOOK_EBOOK_PRICE: "8000" })).toBeNull();
    expect(
      ebookPurchase({ BOOK_EBOOK_PAYMENT_URL: MP, BOOK_EBOOK_PRICE: "8000", BOOK_EBOOK_PAYPAL_URL: PP }),
    ).toEqual({ ars: { url: MP, price: 8_000, auto: false }, usd: null });
    expect(log).toHaveBeenCalledTimes(2);
  });
});

describe("formatPrices", () => {
  it("pesos sin decimales y dólares con código", () => {
    const prices = formatPrices({ ars: { url: MP, price: 8_500, auto: false }, usd: { url: PP, price: 5.61, auto: false } }, "es-AR");
    expect(prices.ars?.replace(/\s/g, " ")).toBe("$ 8.500");
    expect(prices.usd?.replace(/\s/g, " ")).toBe("USD 5,61");
    expect(formatPrices({ ars: null, usd: null }, "es-AR")).toEqual({ ars: null, usd: null });
  });
});

describe("ebookPurchase con envío automático", () => {
  const DELIVERY = {
    EBOOK_FILE_URL: "https://example.public.blob.vercel-storage.com/libro-abc.epub",
    EBOOK_SMTP_URL: "smtps://usuario:clave@smtp.example.com:465",
    EBOOK_MAIL_FROM: "Libro <libro@example.com>",
  };

  it("con credenciales y entrega, la opción es automática y no necesita link fijo", () => {
    expect(
      ebookPurchase({
        ...DELIVERY,
        MERCADOPAGO_ACCESS_TOKEN: "APP_USR-x",
        PAYPAL_CLIENT_ID: "id",
        PAYPAL_CLIENT_SECRET: "secreto",
        BOOK_EBOOK_PRICE: "8500",
        BOOK_EBOOK_PRICE_USD: "5.61",
      }),
    ).toEqual({ ars: { url: null, price: 8_500, auto: true }, usd: { url: null, price: 5.61, auto: true } });
  });

  it("sin la entrega completa, vuelve al link fijo", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(
      ebookPurchase({
        EBOOK_FILE_URL: DELIVERY.EBOOK_FILE_URL,
        MERCADOPAGO_ACCESS_TOKEN: "APP_USR-x",
        BOOK_EBOOK_PAYMENT_URL: MP,
        BOOK_EBOOK_PRICE: "8500",
      }),
    ).toEqual({ ars: { url: MP, price: 8_500, auto: false }, usd: null });
    expect(log).toHaveBeenCalled();
  });

  it("solo el proveedor con credenciales es automático", () => {
    expect(
      ebookPurchase({
        ...DELIVERY,
        MERCADOPAGO_ACCESS_TOKEN: "APP_USR-x",
        BOOK_EBOOK_PRICE: "8500",
        BOOK_EBOOK_PAYPAL_URL: PP,
        BOOK_EBOOK_PRICE_USD: "5.61",
      }),
    ).toEqual({ ars: { url: null, price: 8_500, auto: true }, usd: { url: PP, price: 5.61, auto: false } });
  });
});
