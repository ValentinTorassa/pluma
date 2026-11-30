import { notFound, redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { config } from "@tenant/config";
import { deliveryConfig, payPalConfig } from "@/tenants/vt/lib/ebook/config";
import { deliver } from "@/tenants/vt/lib/ebook/delivery";
import { findOrder, markPaid } from "@/tenants/vt/lib/ebook/orders";
import { captureOrder, completedCapture } from "@/tenants/vt/lib/ebook/paypal";

export const dynamic = "force-dynamic";

/**
 * GET /api/ebook/paypal?pedido=… - la vuelta de PayPal (`return_url`). Captura
 * la orden guardada en el pedido (no la del query: el `token` de PayPal no se
 * usa), y si quedó completa por el precio del pedido, lo marca pagado y manda
 * el EPUB. Termina en /libro con `?compra=ok` o `?compra=error`.
 * Recargar es seguro: la captura y el envío no se repiten.
 */
export async function GET(request: NextRequest) {
  if (!config.features.book) notFound();
  const pp = payPalConfig();
  const delivery = deliveryConfig();
  if (!pp || !delivery) notFound();

  const order = await findOrder(request.nextUrl.searchParams.get("pedido") ?? "");
  if (!order || order.provider !== "paypal" || !order.providerOrderId) redirect("/libro?compra=error#comprar");

  let status: "ok" | "error" = "error";
  try {
    if (order.status !== "paid") {
      const capture = await captureOrder(pp, order.providerOrderId, order.id);
      if (capture?.id && completedCapture(capture, Number(order.amount))) await markPaid(order.id, capture.id);
    }
    const fresh = await findOrder(order.id);
    if (fresh?.status === "paid") {
      // Si el mail falla, el pago ya está: queda para reintentar (recarga o a mano) y se avisa que escriba
      status = (await deliver(delivery, order.id)) === "failed" ? "error" : "ok";
    }
  } catch (err) {
    console.error(`[pluma] libro: vuelta de PayPal (pedido ${order.id}):`, err instanceof Error ? err.message : err);
  }
  redirect(`/libro?compra=${status}#comprar`);
}
