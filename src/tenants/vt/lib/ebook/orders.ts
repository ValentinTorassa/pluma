import "server-only";
import { randomBytes } from "node:crypto";
import { and, eq, isNull, lt, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { ebookOrders } from "@/db/schema";

export type EbookProvider = "mercadopago" | "paypal";
export type EbookOrder = typeof ebookOrders.$inferSelect;

/** Cuánto dura la reserva de un envío: si el mail no salió en ese tiempo, se puede reintentar */
const SENDING_LEASE_MS = 5 * 60 * 1000;

/** Id al azar, apto para URL: 16 bytes en base64url */
export function newOrderId(): string {
  return randomBytes(16).toString("base64url");
}

export const ORDER_ID = /^[A-Za-z0-9_-]{22}$/;

export async function createOrder(input: {
  provider: EbookProvider;
  email: string;
  currency: "ARS" | "USD";
  amount: number;
  ref: string;
}): Promise<EbookOrder> {
  const [order] = await db
    .insert(ebookOrders)
    .values({
      id: newOrderId(),
      provider: input.provider,
      email: input.email,
      currency: input.currency,
      amount: input.amount.toFixed(2),
      ref: input.ref,
      createdAt: Date.now(),
    })
    .returning();
  return order;
}

export async function setProviderOrderId(id: string, providerOrderId: string): Promise<void> {
  await db.update(ebookOrders).set({ providerOrderId }).where(eq(ebookOrders.id, id));
}

export async function findOrder(id: string): Promise<EbookOrder | null> {
  if (!ORDER_ID.test(id)) return null;
  const [order] = await db.select().from(ebookOrders).where(eq(ebookOrders.id, id)).limit(1);
  return order ?? null;
}

/** Marca el pedido como pagado con el id del pago del proveedor (si ya estaba, no cambia nada) */
export async function markPaid(id: string, providerPaymentId: string): Promise<void> {
  await db
    .update(ebookOrders)
    .set({ status: "paid", providerPaymentId, paidAt: Date.now() })
    .where(and(eq(ebookOrders.id, id), eq(ebookOrders.status, "pending")));
}

/**
 * Reserva el envío: devuelve el pedido solo a quien lo reserva (pagado, sin
 * enviar y sin otra reserva vigente). Dos webhooks del mismo pago o una recarga
 * de la vuelta de PayPal no mandan dos mails.
 */
export async function claimSend(id: string, now = Date.now()): Promise<EbookOrder | null> {
  const [order] = await db
    .update(ebookOrders)
    .set({ sendingSince: now, attempts: sql`${ebookOrders.attempts} + 1` })
    .where(
      and(
        eq(ebookOrders.id, id),
        eq(ebookOrders.status, "paid"),
        isNull(ebookOrders.sentAt),
        or(isNull(ebookOrders.sendingSince), lt(ebookOrders.sendingSince, now - SENDING_LEASE_MS)),
      ),
    )
    .returning();
  return order ?? null;
}

export async function markSent(id: string): Promise<void> {
  await db
    .update(ebookOrders)
    .set({ sentAt: Date.now(), sendingSince: null, lastError: null })
    .where(eq(ebookOrders.id, id));
}

/** Libera la reserva para que el próximo intento (webhook o recarga) vuelva a probar */
export async function markSendFailed(id: string, error: string): Promise<void> {
  await db
    .update(ebookOrders)
    .set({ sendingSince: null, lastError: error.slice(0, 500) })
    .where(eq(ebookOrders.id, id));
}
