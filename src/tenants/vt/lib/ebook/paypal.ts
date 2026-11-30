import type { PayPalConfig } from "./config";

/**
 * PayPal con la API de órdenes (v2), sin el SDK de JavaScript (la CSP no lo
 * deja y no hace falta): el servidor crea la orden y manda al comprador a
 * aprobarla en PayPal; al volver, el servidor la captura y, si la captura
 * queda COMPLETED por el monto y la moneda del pedido, manda el EPUB.
 * Requiere una app REST de PayPal (cuenta de tipo empresa).
 */

const TIMEOUT_MS = 10_000;

async function accessToken(cfg: PayPalConfig): Promise<string> {
  const res = await fetch(`${cfg.apiBase}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${cfg.clientId}:${cfg.secret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`paypal token ${res.status}`);
  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) throw new Error("paypal token vacío");
  return data.access_token;
}

export type PayPalOrderInput = {
  orderId: string;
  title: string;
  price: number;
  returnUrl: string;
  cancelUrl: string;
};

export async function createPayPalOrder(cfg: PayPalConfig, input: PayPalOrderInput): Promise<{ id: string; url: string }> {
  const token = await accessToken(cfg);
  const res = await fetch(`${cfg.apiBase}/v2/checkout/orders`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "PayPal-Request-Id": `create-${input.orderId}`,
    },
    body: JSON.stringify({
      intent: "CAPTURE",
      purchase_units: [
        {
          custom_id: input.orderId,
          description: input.title,
          amount: { currency_code: "USD", value: input.price.toFixed(2) },
        },
      ],
      payment_source: {
        paypal: {
          experience_context: {
            return_url: input.returnUrl,
            cancel_url: input.cancelUrl,
            user_action: "PAY_NOW",
            shipping_preference: "NO_SHIPPING",
            brand_name: "Valentín Torassa",
            locale: "es-AR",
          },
        },
      },
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`paypal orden ${res.status}`);
  const data = (await res.json()) as { id?: string; links?: { rel?: string; href?: string }[] };
  const url = data.links?.find((l) => l.rel === "payer-action" || l.rel === "approve")?.href;
  if (!data.id || !url) throw new Error("paypal orden sin link de aprobación");
  return { id: data.id, url };
}

type Capture = { id?: string; status?: string; amount?: { currency_code?: string; value?: string }; custom_id?: string };
type OrderBody = {
  id?: string;
  status?: string;
  purchase_units?: { custom_id?: string; payments?: { captures?: Capture[] } }[];
};

/**
 * Captura la orden (o la lee si ya estaba capturada: una recarga de la vuelta
 * no cobra dos veces, y `PayPal-Request-Id` hace la captura idempotente).
 * Devuelve la captura completada o null si no se pudo completar.
 */
export async function captureOrder(cfg: PayPalConfig, paypalOrderId: string, orderId: string): Promise<Capture | null> {
  const token = await accessToken(cfg);
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const base = `${cfg.apiBase}/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}`;
  let res = await fetch(`${base}/capture`, {
    method: "POST",
    headers: { ...headers, "PayPal-Request-Id": `capture-${orderId}` },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status === 422) {
    // ORDER_ALREADY_CAPTURED u otro estado: se lee la orden tal como está
    res = await fetch(base, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
  }
  if (!res.ok) throw new Error(`paypal captura ${res.status}`);
  const data = (await res.json()) as OrderBody;
  const unit = data.purchase_units?.[0];
  if (unit?.custom_id !== undefined && unit.custom_id !== orderId) return null;
  return unit?.payments?.captures?.find((c) => c.status === "COMPLETED") ?? null;
}

/** true si la captura está completa, en dólares y por al menos `price` */
export function completedCapture(c: Capture, price: number): boolean {
  return c.status === "COMPLETED" && c.amount?.currency_code === "USD" && Number(c.amount.value) + 0.005 >= price;
}
