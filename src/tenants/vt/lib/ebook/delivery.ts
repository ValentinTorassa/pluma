import "server-only";
import nodemailer from "nodemailer";
import type { DeliveryConfig } from "./config";
import { claimSend, markSendFailed, markSent, type EbookOrder } from "./orders";

const FILE_NAME = "No-podes-defender-lo-que-no-entendes.epub";
const MAX_FILE_BYTES = 20 * 1024 * 1024;

/** El texto del mail. Simple a propósito: texto plano se lee bien en cualquier cliente */
export function deliveryText(order: Pick<EbookOrder, "id">): { subject: string; text: string } {
  return {
    subject: "Tu e-book: No podés defender lo que no entendés",
    text: [
      "¡Gracias por comprar el libro!",
      "",
      "Te adjunto el EPUB. Se abre en el celular (Apple Books, Google Play Libros o Lithium),",
      "en la compu (Calibre o Thorium) y en la mayoría de los lectores de libros electrónicos.",
      "En Kindle, mandalo con «Send to Kindle» desde la app o la web de Amazon.",
      "",
      "Si algo no anda o no te llegó el adjunto, respondé este mail y lo resolvemos.",
      "",
      "Valentín Torassa",
      "https://vtsecurity.com.ar",
      "",
      `Pedido ${order.id}`,
    ].join("\n"),
  };
}

async function fetchFile(url: string): Promise<Buffer> {
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000), cache: "no-store" });
  if (!res.ok) throw new Error(`archivo ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length === 0 || buf.length > MAX_FILE_BYTES) throw new Error(`archivo de ${buf.length} bytes`);
  return buf;
}

/**
 * Manda el EPUB del pedido si está pagado y todavía no salió. Devuelve
 * "sent" (salió ahora), "skip" (ya salió, no está pagado o lo está mandando
 * otro pedido en curso) o "failed" (quedó para reintentar; el error va al log
 * y a `last_error`).
 */
export async function deliver(cfg: DeliveryConfig, orderId: string): Promise<"sent" | "skip" | "failed"> {
  const order = await claimSend(orderId);
  if (!order) return "skip";
  try {
    const file = await fetchFile(cfg.fileUrl);
    const transport = nodemailer.createTransport(cfg.smtpUrl);
    const { subject, text } = deliveryText(order);
    await transport.sendMail({
      from: cfg.from,
      to: order.email,
      bcc: cfg.notify ?? undefined,
      replyTo: cfg.replyTo ?? undefined,
      subject,
      text,
      attachments: [{ filename: FILE_NAME, content: file, contentType: "application/epub+zip" }],
    });
    await markSent(order.id);
    console.log(`[pluma] libro: EPUB enviado (pedido ${order.id}, ${order.provider})`);
    return "sent";
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[pluma] libro: no salió el EPUB del pedido ${order.id}: ${message}`);
    await markSendFailed(order.id, message);
    return "failed";
  }
}
