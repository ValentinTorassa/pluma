import type { EbookPurchase } from "./ebook-purchase";

export type Delivery = { name: string; email: string; payer: string | null };
export type OrderState =
  | { error: "invalidName" | "invalidEmail" | "invalidPayer" | "unavailable" | "tooMany" | "changed" }
  | { delivery: Delivery; code: string; url: string; currency: keyof EbookPurchase; price: string }
  | null;

export const NAME_LIMIT = 100;
export const EMAIL_LIMIT = 254;
/** Cuánto dura una solicitud: en la base y, el código solo, en el navegador de quien la hizo */
export const ORDER_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

const ORDER_CODE = /^VT-[A-F0-9]{12}$/;

/** Lo que el navegador guarda de un pedido: el código y cuándo se hizo. Ni el nombre ni el mail. */
export function rememberOrder(code: string, now: number): string {
  return JSON.stringify({ code, at: now });
}

/** El código guardado, si tiene forma de código y el pedido no venció; si no, null */
export function rememberedOrder(raw: string | null, now: number): string | null {
  let saved: unknown;
  try {
    saved = JSON.parse(raw ?? "");
  } catch {
    return null;
  }
  if (typeof saved !== "object" || saved === null) return null;
  const { code, at } = saved as { code?: unknown; at?: unknown };
  if (typeof code !== "string" || !ORDER_CODE.test(code)) return null;
  if (typeof at !== "number" || !(at <= now) || now - at >= ORDER_RETENTION_MS) return null;
  return code;
}

// Un solo destinatario. No se admiten listas, direcciones con nombre ni controles.
const MAIL = /^[a-z0-9_][a-z0-9_+'%-]*(?:\.[a-z0-9_+'%-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
function person(value: FormDataEntryValue | null): string | null {
  if (typeof value !== "string" || value.length > NAME_LIMIT) return null;
  const name = value.normalize("NFC").trim().replace(/ +/g, " ");
  return /^\p{L}[\p{L}\p{M}\p{N} .,'’·-]*$/u.test(name) ? name : null;
}

export function parseDelivery(form: FormData) {
  const name = person(form.get("name"));
  if (!name) return { error: "invalidName" } as const;
  const raw = form.get("email");
  const email = typeof raw === "string" ? raw.trim() : "";
  if (email.length > EMAIL_LIMIT || email.split("@")[0].length > 64 || !MAIL.test(email)) {
    return { error: "invalidEmail" } as const;
  }
  const payerRaw = form.get("payer");
  const payer = person(payerRaw);
  if (payerRaw && !payer) return { error: "invalidPayer" } as const;
  return { delivery: { name, email, payer } };
}
