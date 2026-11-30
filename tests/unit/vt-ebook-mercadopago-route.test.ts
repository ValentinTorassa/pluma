import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const venta = vi.hoisted(() => ({ importe: 0, markPaid: vi.fn(), deliver: vi.fn() }));
vi.mock("@tenant/config", () => ({ config: { features: { book: true } } }));
vi.mock("@/tenants/vt/lib/ebook/config", () => ({
  mercadoPagoConfig: () => ({}),
  deliveryConfig: () => ({}),
}));
vi.mock("@/tenants/vt/lib/ebook/orders", () => ({
  findOrder: async () => ({ id: "pedido", provider: "mercadopago", amount: "8500" }),
  markPaid: venta.markPaid,
}));
vi.mock("@/tenants/vt/lib/ebook/delivery", () => ({ deliver: venta.deliver }));
vi.mock("@/tenants/vt/lib/ebook/mercadopago", async (original) => ({
  ...(await original<typeof import("@/tenants/vt/lib/ebook/mercadopago")>()),
  getPayment: async () => ({
    id: 42, status: "approved", currency_id: "ARS",
    external_reference: "pedido", transaction_amount: venta.importe,
  }),
}));

const { POST } = await import("@/feature-routes/api/ebook/mercadopago/route");

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe("aviso de Mercado Pago con un precio de catálogo nuevo", () => {
  it.each([[5000, false], [8500, true]] as const)("pago de %i para un pedido de 8500", async (importe, completo) => {
    vi.stubEnv("BOOK_EBOOK_PRICE", "5000");
    vi.stubEnv("BOOK_EBOOK_PAYMENT_URL", "https://mpago.la/ejemplo");
    venta.importe = importe;

    const request = new NextRequest("https://example.com/api/ebook/mercadopago?type=payment&data.id=42", { method: "POST" });
    expect((await POST(request)).status).toBe(200);
    expect(venta.markPaid).toHaveBeenCalledTimes(completo ? 1 : 0);
    expect(venta.deliver).toHaveBeenCalledTimes(completo ? 1 : 0);
  });
});
