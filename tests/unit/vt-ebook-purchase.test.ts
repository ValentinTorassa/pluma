import { afterEach, describe, expect, it, vi } from "vitest";
import { ebookPrice, ebookPurchase, paymentUrl } from "@/tenants/vt/lib/ebook-purchase";

afterEach(() => vi.restoreAllMocks());

describe("paymentUrl", () => {
  it("acepta links https de Mercado Pago", () => {
    expect(paymentUrl("https://mpago.la/ejemplo")).toBe("https://mpago.la/ejemplo");
    expect(paymentUrl(" https://link.mercadopago.com.ar/ejemplo ")).toBe("https://link.mercadopago.com.ar/ejemplo");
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
  });
});

describe("ebookPrice", () => {
  it("pesos enteros", () => {
    expect(ebookPrice("17500")).toBe(17_500);
    expect(ebookPrice("17.500")).toBe(17_500);
    expect(ebookPrice("0")).toBeNull();
    expect(ebookPrice("abc")).toBeNull();
    expect(ebookPrice(undefined)).toBeNull();
  });
});

describe("ebookPurchase", () => {
  it("sin variables no hay compra, y no avisa", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(ebookPurchase({})).toBeNull();
    expect(log).not.toHaveBeenCalled();
  });

  it("con las dos variables válidas devuelve link y precio", () => {
    expect(ebookPurchase({ BOOK_EBOOK_PAYMENT_URL: "https://mpago.la/ejemplo", BOOK_EBOOK_PRICE: "10.000" })).toEqual({
      url: "https://mpago.la/ejemplo",
      price: 10_000,
    });
  });

  it("si una falta o no es válida, no muestra nada y lo deja en el log", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(ebookPurchase({ BOOK_EBOOK_PAYMENT_URL: "https://evil.example/x", BOOK_EBOOK_PRICE: "10000" })).toBeNull();
    expect(ebookPurchase({ BOOK_EBOOK_PAYMENT_URL: "https://mpago.la/ejemplo" })).toBeNull();
    expect(log).toHaveBeenCalledTimes(2);
  });
});
