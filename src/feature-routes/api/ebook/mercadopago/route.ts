import { notFound } from "next/navigation";
import type { NextRequest } from "next/server";
import { config } from "@tenant/config";
import { ebookPurchase } from "@/tenants/vt/lib/ebook-purchase";
import { deliveryConfig, mercadoPagoConfig } from "@/tenants/vt/lib/ebook/config";
import { deliver } from "@/tenants/vt/lib/ebook/delivery";
import { approvedPayment, getPayment, notifiedPaymentId } from "@/tenants/vt/lib/ebook/mercadopago";
import { findOrder, markPaid } from "@/tenants/vt/lib/ebook/orders";

export const dynamic = "force-dynamic";

/**
 * POST /api/ebook/mercadopago - webhook de Mercado Pago (la `notification_url`
 * de cada preferencia). No se confía en el aviso: con el id se consulta el pago
 * a la API de MP y solo si está aprobado, en pesos, por el precio y con la
 * referencia de un pedido nuestro, se marca pagado y se manda el EPUB.
 *
 * Responde 200 a todo lo que no hay que reintentar (otros temas, pagos ajenos o
 * no aprobados todavía: MP vuelve a avisar cuando cambia el estado) y 500 si
 * falló algo nuestro (MP reintenta el aviso, y con él el envío del mail).
 */
export async function POST(request: NextRequest) {
  if (!config.features.book) notFound();
  const mp = mercadoPagoConfig();
  const delivery = deliveryConfig();
  if (!mp || !delivery) return new Response(null, { status: 404 });

  const body: unknown = await request.json().catch(() => null);
  const paymentId = notifiedPaymentId(request.nextUrl.searchParams, body);
  if (!paymentId) return new Response(null, { status: 200 });

  try {
    const payment = await getPayment(mp, paymentId);
    const orderId = payment?.external_reference ?? "";
    const order = payment && orderId ? await findOrder(orderId) : null;
    if (!payment || !order || order.provider !== "mercadopago") return new Response(null, { status: 200 });

    const price = ebookPurchase()?.ars?.price ?? Number(order.amount);
    if (!approvedPayment(payment, order.id, Math.min(price, Number(order.amount)))) {
      return new Response(null, { status: 200 });
    }
    await markPaid(order.id, String(payment.id));
    const result = await deliver(delivery, order.id);
    return new Response(null, { status: result === "failed" ? 500 : 200 });
  } catch (err) {
    console.error(`[pluma] libro: webhook de Mercado Pago (pago ${paymentId}):`, err instanceof Error ? err.message : err);
    return new Response(null, { status: 500 });
  }
}
