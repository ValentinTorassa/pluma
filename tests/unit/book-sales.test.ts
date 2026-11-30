import { describe, expect, it } from "vitest";
import {
  BOOK_CHANNELS,
  BOOK_CHANNEL_KEYS,
  channelByKey,
  defaultCommission,
  parseDate,
  parseMoney,
  parsePaymentLink,
  parseQuantity,
  parseText,
  summarize,
  type SaleRow,
} from "@/lib/book-sales-calc";

const sale = (over: Partial<SaleRow> = {}): SaleRow => ({
  channel: "directa",
  quantity: 1,
  unitPrice: 35_000,
  commission: 630,
  shipping: 7_500,
  packaging: 800,
  status: "pagada",
  invoiced: false,
  ...over,
});

describe("parsePaymentLink", () => {
  it("acepta links https de Mercado Pago", () => {
    expect(parsePaymentLink("https://mpago.la/2abcDEF")).toEqual({ ok: true, value: "https://mpago.la/2abcDEF" });
    expect(parsePaymentLink(" https://link.mercadopago.com.ar/vtlibro ").ok).toBe(true);
    expect(parsePaymentLink("https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=1").ok).toBe(true);
  });

  it("vacío borra el link", () => {
    expect(parsePaymentLink("  ")).toEqual({ ok: true, value: null });
  });

  it("rechaza otros esquemas, dominios parecidos y credenciales en la URL", () => {
    for (const bad of [
      "http://mpago.la/x",
      "javascript:alert(1)",
      "https://mpago.la.evil.example/x",
      "https://mercadopago.com.ar.evil.example/x",
      "https://evil.example/?u=https://mpago.la/x",
      "https://user:pass@mpago.la/x",
      "https://mpago.la:8443/x",
      "mpago.la/x",
      `https://mpago.la/${"a".repeat(300)}`,
    ]) {
      expect(parsePaymentLink(bad).ok, bad).toBe(false);
    }
  });
});

describe("parsers", () => {
  it("montos en pesos", () => {
    expect(parseMoney("35.000")).toBe(35_000);
    expect(parseMoney("$ 35000")).toBe(35_000);
    expect(parseMoney("6790,5")).toBe(6_791);
    expect(parseMoney("")).toBeNull();
    expect(parseMoney("", { allowEmpty: true })).toBe(0);
    expect(parseMoney("-5")).toBeNull();
    expect(parseMoney("abc")).toBeNull();
  });

  it("cantidades", () => {
    expect(parseQuantity("3")).toBe(3);
    expect(parseQuantity("0")).toBeNull();
    expect(parseQuantity("-2")).toBeNull();
    expect(parseQuantity("-2", { allowNegative: true })).toBe(-2);
    expect(parseQuantity("1.5")).toBeNull();
  });

  it("fechas", () => {
    expect(parseDate("2026-12-16")).toBe("2026-12-16");
    expect(parseDate("2026-02-30")).toBeNull();
    expect(parseDate("16/12/2026")).toBeNull();
  });

  it("texto libre", () => {
    expect(parseText("  hola\nmundo ")).toBe("hola mundo");
    expect(parseText("   ")).toBeNull();
    expect(parseText("x".repeat(600))).toHaveLength(500);
  });
});

describe("canales", () => {
  it("cada clave tiene un canal y viceversa", () => {
    expect(BOOK_CHANNELS.map((c) => c.key)).toEqual([...BOOK_CHANNEL_KEYS]);
  });

  it("comisión por defecto: porcentaje del canal sobre el total", () => {
    expect(defaultCommission(channelByKey("meli")!, 2, 35_000)).toBe(9_100);
    expect(defaultCommission(channelByKey("mano")!, 5, 35_000)).toBe(0);
  });
});

describe("summarize", () => {
  it("stock, librerías, regalos y resultado", () => {
    const s = summarize(
      [
        sale(),
        sale({ channel: "meli", commission: 4_550, shipping: 6_790 }),
        sale({ channel: "mano", quantity: 3, commission: 0, shipping: 0, packaging: 0, invoiced: true }),
        sale({ channel: "libreria", commission: 10_500, shipping: 0, packaging: 0 }),
        sale({ channel: "ebook", unitPrice: 17_500, commission: 315, shipping: 0, packaging: 0 }),
        sale({ status: "cancelada" }),
      ],
      [
        { kind: "tirada", quantity: 200, cost: 0 },
        { kind: "consignacion", quantity: 15, cost: 0 },
        { kind: "devolucion", quantity: 2, cost: 0 },
        { kind: "donacion", quantity: 10, cost: 0 },
        { kind: "regalo", quantity: 15, cost: 0 },
        { kind: "deposito", quantity: 3, cost: 0 },
        { kind: "ajuste", quantity: -1, cost: 0 },
        { kind: "desconocido", quantity: 99, cost: 0 },
      ],
      [
        { amount: 100_000, status: "pagado" },
        { amount: 60_000, status: "previsto" },
      ],
    );
    expect(s.printed).toBe(200);
    // 200 − 15 + 2 − 10 − 15 − 3 − 1 = 158, menos 5 vendidos en papel fuera de librerías
    expect(s.stock).toBe(153);
    // 15 entregados − 2 devueltos − 1 vendido por la librería
    expect(s.consigned).toBe(12);
    expect(s.givenAway).toBe(28);
    expect(s.soldPaper).toBe(6);
    expect(s.soldDigital).toBe(1);
    expect(s.toShip).toBe(2);
    expect(s.toInvoice).toBe(4);
    expect(s.expensesPaid).toBe(100_000);
    expect(s.expensesPlanned).toBe(60_000);
    const net = 26_070 + 22_860 + 105_000 + 24_500 + 17_185;
    expect(s.net).toBe(net);
    expect(s.result).toBe(net - 100_000);
    expect(s.byChannel.map((c) => c.key)).toEqual(["directa", "meli", "mano", "libreria", "ebook"]);
  });

  it("el costo de las tiradas entra en el resultado", () => {
    const s = summarize([], [{ kind: "tirada", quantity: 200, cost: 1_000_000 }], []);
    expect(s.printCost).toBe(1_000_000);
    expect(s.result).toBe(-1_000_000);
  });
});
