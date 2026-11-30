import { notFound } from "next/navigation";
import type { NextRequest } from "next/server";
import { config } from "@tenant/config";
import { db } from "@/db";
import { signupRef } from "@/lib/newsletter-origin";
import { consumeRateLimit, type RateLimitRule } from "@/lib/rate-limit";
import { getClientIpHash } from "@/lib/utils";
import { ebookPurchase } from "@/tenants/vt/lib/ebook-purchase";
import { buyerEmail, mercadoPagoConfig, payPalConfig, siteOrigin } from "@/tenants/vt/lib/ebook/config";
import { createPreference } from "@/tenants/vt/lib/ebook/mercadopago";
import { createOrder, setProviderOrderId } from "@/tenants/vt/lib/ebook/orders";
import { createPayPalOrder } from "@/tenants/vt/lib/ebook/paypal";
import { copy } from "@/tenants/vt/messages";

export const dynamic = "force-dynamic";

const m = copy.book.buy;
const TITLE = `E-book: ${copy.book.title}`;

/** Pagos iniciados por IP: alcanza para equivocarse varias veces, no para llenar la tabla */
const RULE = { limit: 10, windowMs: 60 * 60 * 1000 } satisfies RateLimitRule;

function fail(status: number, message: string) {
  return Response.json({ ok: false, message }, { status, headers: { "Cache-Control": "no-store" } });
}

/**
 * POST /api/ebook/checkout - { provider: "mercadopago" | "paypal", email, ref }
 * crea el pedido y el pago en el proveedor y devuelve { url } para ir a pagar.
 * Solo para opciones automáticas (`ebookPurchase().<opción>.auto`); el mail
 * queda en el pedido y a ese mail va el EPUB cuando el pago se confirma.
 */
export async function POST(request: NextRequest) {
  if (!config.features.book) notFound();
  const purchase = ebookPurchase();

  let body: { provider?: unknown; email?: unknown; ref?: unknown };
  try {
    body = await request.json();
  } catch {
    return fail(400, m.failed);
  }
  const email = buyerEmail(body.email);
  if (!email) return fail(400, m.invalidEmail);

  const ipHash = await getClientIpHash();
  if (ipHash) {
    const { allowed } = await consumeRateLimit(db, `ebook:${ipHash}`, RULE);
    if (!allowed) return fail(429, m.failed);
  }

  const ref = signupRef(body.ref);
  const origin = siteOrigin();
  try {
    if (body.provider === "mercadopago") {
      const mp = mercadoPagoConfig();
      if (!purchase?.ars?.auto || !mp) return fail(404, m.failed);
      const order = await createOrder({ provider: "mercadopago", email, currency: "ARS", amount: purchase.ars.price, ref });
      const pref = await createPreference(mp, {
        orderId: order.id,
        email,
        title: TITLE,
        price: purchase.ars.price,
        successUrl: `${origin}/libro?compra=ok#comprar`,
        pendingUrl: `${origin}/libro?compra=pendiente#comprar`,
        failureUrl: `${origin}/libro?compra=cancelada#comprar`,
        notificationUrl: `${origin}/api/ebook/mercadopago?source_news=webhooks`,
      });
      await setProviderOrderId(order.id, pref.id);
      return Response.json({ ok: true, url: pref.url }, { headers: { "Cache-Control": "no-store" } });
    }
    if (body.provider === "paypal") {
      const pp = payPalConfig();
      if (!purchase?.usd?.auto || !pp) return fail(404, m.failed);
      const order = await createOrder({ provider: "paypal", email, currency: "USD", amount: purchase.usd.price, ref });
      const ppOrder = await createPayPalOrder(pp, {
        orderId: order.id,
        title: TITLE,
        price: purchase.usd.price,
        returnUrl: `${origin}/api/ebook/paypal?pedido=${order.id}`,
        cancelUrl: `${origin}/libro?compra=cancelada#comprar`,
      });
      await setProviderOrderId(order.id, ppOrder.id);
      return Response.json({ ok: true, url: ppOrder.url }, { headers: { "Cache-Control": "no-store" } });
    }
  } catch (err) {
    console.error(`[pluma] libro: no se pudo crear el pago (${String(body.provider)}):`, err instanceof Error ? err.message : err);
    return fail(502, m.failed);
  }
  return fail(400, m.failed);
}
