"use server";

import { randomBytes } from "node:crypto";
import { lt } from "drizzle-orm";
import { db } from "@/db";
import { bookOrders } from "@/db/schema";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getClientIpHash } from "@/lib/utils";
import { config } from "../config";
import { parseDelivery, type OrderState } from "./book-order";
import { formatPrices } from "./ebook-purchase";
import { visitorEbookPurchase } from "./ebook-visitor";

const RETENTION = 30 * 24 * 60 * 60 * 1000;

/** Solo guarda la solicitud. El pago se verifica aparte, antes de entregar el EPUB. */
export async function saveBookOrder(_previous: OrderState, form: FormData): Promise<OrderState> {
  const parsed = parseDelivery(form);
  if (parsed.error) return { error: parsed.error };
  const currency = form.get("currency");
  if (currency !== "ars" && currency !== "usd") return { error: "changed" };
  // Tanto el importe como el destino salen de la configuración vigente para este país.
  const purchase = await visitorEbookPurchase();
  const option = purchase?.[currency];
  if (!purchase || !option || form.get(currency) !== String(option.price)) return { error: "changed" };
  const price = formatPrices(purchase, config.locale)[currency]!;
  const ip = await getClientIpHash();
  if (!ip) return { error: "unavailable" };
  const limit = await consumeRateLimit(db, `book-order:${ip}`, { limit: 8, windowMs: 3600000 });
  if (!limit.allowed) return { error: "tooMany" };
  if (!limit.count) return { error: "unavailable" };

  const code = "VT-" + randomBytes(6).toString("hex").toUpperCase();
  const createdAt = new Date();
  try {
    await db.batch([
      db.delete(bookOrders).where(lt(bookOrders.createdAt, new Date(createdAt.getTime() - RETENTION))),
      db.insert(bookOrders).values({
        ...parsed.delivery, code, createdAt, currency, cents: Math.round(option.price * 100),
      }),
    ]);
  } catch {
    // El error de Drizzle puede incluir los parámetros de la consulta.
    console.error("[pluma] No se pudo guardar el pedido del e-book");
    return { error: "unavailable" };
  }
  return { delivery: parsed.delivery, price, currency, code, url: option.url };
}
