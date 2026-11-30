import type { MercadoPagoConfig } from "./config";

/**
 * Mercado Pago con Checkout Pro: por cada pedido se crea una preferencia con
 * la referencia externa = id del pedido y la URL del webhook. Cuando MP avisa
 * un pago, no se confía en el aviso: se consulta el pago con el access token y
 * se revisa estado, moneda, monto y referencia (ver `approvedPayment`).
 */

const API = "https://api.mercadopago.com";
const TIMEOUT_MS = 10_000;

export type PreferenceInput = {
  orderId: string;
  email: string;
  title: string;
  price: number;
  successUrl: string;
  pendingUrl: string;
  failureUrl: string;
  notificationUrl: string;
};

export async function createPreference(cfg: MercadoPagoConfig, input: PreferenceInput): Promise<{ id: string; url: string }> {
  const res = await fetch(`${API}/checkout/preferences`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.accessToken}`,
      "Content-Type": "application/json",
      "X-Idempotency-Key": input.orderId,
    },
    body: JSON.stringify({
      items: [{ id: "ebook", title: input.title, quantity: 1, unit_price: input.price, currency_id: "ARS" }],
      payer: { email: input.email },
      external_reference: input.orderId,
      notification_url: input.notificationUrl,
      back_urls: { success: input.successUrl, pending: input.pendingUrl, failure: input.failureUrl },
      auto_return: "approved",
      statement_descriptor: "VT LIBRO",
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`mercadopago preferencia ${res.status}`);
  const data = (await res.json()) as { id?: string; init_point?: string };
  if (!data.id || !data.init_point) throw new Error("mercadopago preferencia sin init_point");
  return { id: data.id, url: data.init_point };
}

export type MpPayment = {
  id: number | string;
  status?: string;
  currency_id?: string;
  transaction_amount?: number;
  external_reference?: string | null;
};

/** El pago, o null si MP no lo encuentra (404). Otro error se tira: MP reintenta el webhook */
export async function getPayment(cfg: MercadoPagoConfig, paymentId: string): Promise<MpPayment | null> {
  const res = await fetch(`${API}/v1/payments/${encodeURIComponent(paymentId)}`, {
    headers: { Authorization: `Bearer ${cfg.accessToken}` },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`mercadopago pago ${res.status}`);
  return (await res.json()) as MpPayment;
}

/** true si el pago está aprobado, en pesos, por al menos `price` y para ese pedido */
export function approvedPayment(p: MpPayment, orderId: string, price: number): boolean {
  return (
    p.status === "approved" &&
    p.currency_id === "ARS" &&
    typeof p.transaction_amount === "number" &&
    p.transaction_amount + 0.005 >= price &&
    p.external_reference === orderId
  );
}

/**
 * El id del pago de un aviso de MP. Llega como webhook (`?type=payment&data.id=…`
 * o body `{ type, data: { id } }`) o como IPN viejo (`?topic=payment&id=…`).
 * Otros temas (merchant_order, etc.) devuelven null y se ignoran.
 */
export function notifiedPaymentId(params: URLSearchParams, body: unknown): string | null {
  const b = (body && typeof body === "object" ? body : {}) as { type?: unknown; action?: unknown; data?: { id?: unknown } };
  const type = params.get("type") ?? params.get("topic") ?? (typeof b.type === "string" ? b.type : null);
  if (type !== "payment") return null;
  const raw = params.get("data.id") ?? params.get("id") ?? b.data?.id;
  const id = typeof raw === "number" ? String(raw) : typeof raw === "string" ? raw : null;
  return id && /^\d{1,20}$/.test(id) ? id : null;
}
