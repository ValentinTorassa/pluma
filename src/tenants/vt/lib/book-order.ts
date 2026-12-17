import type { EbookPurchase } from "./ebook-purchase";

export type Delivery = { name: string; email: string; payer: string | null };
export type OrderState =
  | { error: "invalidName" | "invalidEmail" | "invalidPayer" | "unavailable" | "tooMany" | "changed" }
  | { delivery: Delivery; code: string; url: string; currency: keyof EbookPurchase; price: string }
  | null;

export const NAME_LIMIT = 100;
export const EMAIL_LIMIT = 254;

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
