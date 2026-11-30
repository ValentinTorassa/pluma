import { describe, expect, it, vi } from "vitest";
import { buyerEmail, deliveryConfig, payPalConfig, siteOrigin } from "@/tenants/vt/lib/ebook/config";
import { approvedPayment, notifiedPaymentId } from "@/tenants/vt/lib/ebook/mercadopago";
import { completedCapture } from "@/tenants/vt/lib/ebook/paypal";

describe("buyerEmail", () => {
  it("normaliza y valida", () => {
    expect(buyerEmail("  Ana@Ejemplo.COM ")).toBe("ana@ejemplo.com");
    expect(buyerEmail("sin-arroba")).toBeNull();
    expect(buyerEmail("a@b")).toBeNull();
    expect(buyerEmail("a b@c.com")).toBeNull();
    expect(buyerEmail("<a@b.com>")).toBeNull();
    expect(buyerEmail(42)).toBeNull();
    expect(buyerEmail(`${"a".repeat(250)}@b.com`)).toBeNull();
  });
});

describe("deliveryConfig", () => {
  it("sin variables, apagado y sin log", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(deliveryConfig({})).toBeNull();
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it("pide archivo https, SMTP y remitente", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const ok = { EBOOK_FILE_URL: "https://x.example/a.epub", EBOOK_SMTP_URL: "smtps://u:p@h:465", EBOOK_MAIL_FROM: "L <l@x.com>" };
    expect(deliveryConfig(ok)?.fileUrl).toBe("https://x.example/a.epub");
    expect(deliveryConfig({ ...ok, EBOOK_FILE_URL: "http://x.example/a.epub" })).toBeNull();
    expect(deliveryConfig({ ...ok, EBOOK_SMTP_URL: "https://h" })).toBeNull();
    expect(deliveryConfig({ ...ok, EBOOK_MAIL_FROM: "" })).toBeNull();
    expect(deliveryConfig({ ...ok, EBOOK_NOTIFY_EMAIL: "valen@x.com" })?.notify).toBe("valen@x.com");
    log.mockRestore();
  });
});

describe("payPalConfig y siteOrigin", () => {
  it("producción por defecto, sandbox a pedido", () => {
    expect(payPalConfig({ PAYPAL_CLIENT_ID: "a", PAYPAL_CLIENT_SECRET: "b" })?.apiBase).toBe("https://api-m.paypal.com");
    expect(payPalConfig({ PAYPAL_CLIENT_ID: "a", PAYPAL_CLIENT_SECRET: "b", PAYPAL_SANDBOX: "1" })?.apiBase).toBe(
      "https://api-m.sandbox.paypal.com",
    );
    expect(payPalConfig({ PAYPAL_CLIENT_ID: "a" })).toBeNull();
  });

  it("origen del sitio", () => {
    expect(siteOrigin({})).toBe("https://vtsecurity.com.ar");
    expect(siteOrigin({ EBOOK_SITE_URL: "https://preview.example.com/" })).toBe("https://preview.example.com");
    expect(siteOrigin({ EBOOK_SITE_URL: "http://inseguro.example" })).toBe("https://vtsecurity.com.ar");
  });
});

describe("notifiedPaymentId", () => {
  it("lee webhook, body e IPN viejo", () => {
    expect(notifiedPaymentId(new URLSearchParams("type=payment&data.id=123"), null)).toBe("123");
    expect(notifiedPaymentId(new URLSearchParams(""), { type: "payment", data: { id: 456 } })).toBe("456");
    expect(notifiedPaymentId(new URLSearchParams("topic=payment&id=789"), null)).toBe("789");
  });

  it("ignora otros temas e ids raros", () => {
    expect(notifiedPaymentId(new URLSearchParams("topic=merchant_order&id=1"), null)).toBeNull();
    expect(notifiedPaymentId(new URLSearchParams("type=payment&data.id=../x"), null)).toBeNull();
    expect(notifiedPaymentId(new URLSearchParams(""), "basura")).toBeNull();
  });
});

describe("approvedPayment", () => {
  const ok = { id: 1, status: "approved", currency_id: "ARS", transaction_amount: 8500, external_reference: "pedido" };
  it("solo aprobado, en pesos, por el precio y para el pedido", () => {
    expect(approvedPayment(ok, "pedido", 8500)).toBe(true);
    expect(approvedPayment({ ...ok, status: "pending" }, "pedido", 8500)).toBe(false);
    expect(approvedPayment({ ...ok, currency_id: "USD" }, "pedido", 8500)).toBe(false);
    expect(approvedPayment({ ...ok, transaction_amount: 100 }, "pedido", 8500)).toBe(false);
    expect(approvedPayment(ok, "otro", 8500)).toBe(false);
  });
});

describe("completedCapture", () => {
  it("solo completa, en dólares y por el precio", () => {
    const ok = { id: "c", status: "COMPLETED", amount: { currency_code: "USD", value: "5.61" } };
    expect(completedCapture(ok, 5.61)).toBe(true);
    expect(completedCapture({ ...ok, status: "PENDING" }, 5.61)).toBe(false);
    expect(completedCapture({ ...ok, amount: { currency_code: "USD", value: "1.00" } }, 5.61)).toBe(false);
    expect(completedCapture({ ...ok, amount: { currency_code: "BRL", value: "5.61" } }, 5.61)).toBe(false);
  });
});
