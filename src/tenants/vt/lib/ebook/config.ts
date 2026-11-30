/**
 * Envío automático del e-book: qué está configurado en el entorno de Vercel.
 * Nada de esto va en el repo (es público): credenciales, archivo y SMTP viven
 * en variables del proyecto.
 *
 * Una opción de compra es automática si tiene su precio, las credenciales de
 * su proveedor y la entrega configurada (archivo + SMTP). Si falta algo, la
 * opción vuelve al link fijo de siempre (`BOOK_EBOOK_PAYMENT_URL` /
 * `BOOK_EBOOK_PAYPAL_URL`) y el EPUB se manda a mano.
 */

export type DeliveryConfig = {
  /** https del EPUB (p. ej. Vercel Blob con nombre al azar); se adjunta al mail */
  fileUrl: string;
  /** smtps://usuario:clave@host:465 o smtp://… */
  smtpUrl: string;
  /** Remitente: "Valentín Torassa <libro@vtsecurity.com.ar>" */
  from: string;
  /** Copia oculta de cada envío (opcional), para enterarse de las ventas */
  notify: string | null;
  /** A dónde responder si algo falla (opcional; si no, el remitente) */
  replyTo: string | null;
};

export type MercadoPagoConfig = { accessToken: string };
export type PayPalConfig = { clientId: string; secret: string; apiBase: string };

const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/;

/** Mail del comprador: recortado y en minúsculas; null si no parece un mail */
export function buyerEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const s = raw.trim().toLowerCase();
  if (s.length > 254 || !EMAIL.test(s)) return null;
  return s;
}

function httpsUrl(raw: string | undefined): string | null {
  const s = (raw ?? "").trim();
  if (!s) return null;
  try {
    const url = new URL(s);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function smtpUrl(raw: string | undefined): string | null {
  const s = (raw ?? "").trim();
  if (!s) return null;
  try {
    const url = new URL(s);
    return url.protocol === "smtps:" || url.protocol === "smtp:" ? s : null;
  } catch {
    return null;
  }
}

/** La entrega por mail, o null si falta algo (y queda en el log si está a medias) */
export function deliveryConfig(env: Record<string, string | undefined> = process.env): DeliveryConfig | null {
  const raw = [env.EBOOK_FILE_URL, env.EBOOK_SMTP_URL, env.EBOOK_MAIL_FROM];
  if (raw.every((v) => !v?.trim())) return null;
  const fileUrl = httpsUrl(env.EBOOK_FILE_URL);
  const smtp = smtpUrl(env.EBOOK_SMTP_URL);
  const from = (env.EBOOK_MAIL_FROM ?? "").trim();
  if (!fileUrl || !smtp || !from) {
    console.error("[pluma] libro: EBOOK_FILE_URL, EBOOK_SMTP_URL y EBOOK_MAIL_FROM tienen que estar las tres y ser válidas; el envío automático queda apagado");
    return null;
  }
  return {
    fileUrl,
    smtpUrl: smtp,
    from,
    notify: buyerEmail(env.EBOOK_NOTIFY_EMAIL),
    replyTo: buyerEmail(env.EBOOK_REPLY_TO),
  };
}

export function mercadoPagoConfig(env: Record<string, string | undefined> = process.env): MercadoPagoConfig | null {
  const accessToken = (env.MERCADOPAGO_ACCESS_TOKEN ?? "").trim();
  return accessToken ? { accessToken } : null;
}

export function payPalConfig(env: Record<string, string | undefined> = process.env): PayPalConfig | null {
  const clientId = (env.PAYPAL_CLIENT_ID ?? "").trim();
  const secret = (env.PAYPAL_CLIENT_SECRET ?? "").trim();
  if (!clientId || !secret) return null;
  // PAYPAL_SANDBOX=1 para probar con cuentas de prueba de PayPal
  const apiBase = env.PAYPAL_SANDBOX === "1" ? "https://api-m.sandbox.paypal.com" : "https://api-m.paypal.com";
  return { clientId, secret, apiBase };
}

/** El origen público del sitio para las URLs de vuelta y del webhook */
export function siteOrigin(env: Record<string, string | undefined> = process.env): string {
  return httpsUrl(env.EBOOK_SITE_URL)?.replace(/\/$/, "") ?? "https://vtsecurity.com.ar";
}
