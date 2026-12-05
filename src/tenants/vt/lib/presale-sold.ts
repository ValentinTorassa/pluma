import "server-only";
import { type MercadoPagoPayment, isPresalePayment } from "./print-presale";

/**
 * Cuántas preventas del impreso se pagaron, contadas en Mercado Pago con
 * `MERCADOPAGO_ACCESS_TOKEN` (la búsqueda de pagos de la cuenta) y el concepto
 * del link, `BOOK_PRINT_PRESALE_CONCEPT`. El concepto no puede contener el
 * título del libro: el despacho del e-book (VT-Book) toma como venta del
 * e-book todo pago con el título, y le mandaría el EPUB a quien compró el
 * impreso.
 *
 * Se guarda un minuto por instancia, para no consultar en cada visita. Si
 * falta algo o Mercado Pago no contesta, da null y la preventa no se ofrece:
 * mejor no vender un rato que pasarse del cupo.
 */
const TTL_MS = 60_000;
const WINDOW_DAYS = 90;
const PAGE = 50;
const MAX_PAGES = 10;

let cached: { key: string; at: number; sold: number } | null = null;

export async function presaleSold(
  price: number,
  env: Record<string, string | undefined> = process.env,
  now = Date.now(),
): Promise<number | null> {
  const token = env.MERCADOPAGO_ACCESS_TOKEN?.trim();
  const concept = env.BOOK_PRINT_PRESALE_CONCEPT?.trim();
  if (!token || !concept || concept.length < 4) {
    console.error(
      "[pluma] libro: falta MERCADOPAGO_ACCESS_TOKEN o BOOK_PRINT_PRESALE_CONCEPT; la preventa no se muestra",
    );
    return null;
  }
  const key = `${concept}|${price}`;
  if (cached && cached.key === key && now - cached.at < TTL_MS) return cached.sold;

  const begin = new Date(now - WINDOW_DAYS * 86_400_000).toISOString();
  let sold = 0;
  try {
    for (let page = 0; page < MAX_PAGES; page++) {
      const q = new URLSearchParams({
        sort: "date_created",
        criteria: "desc",
        range: "date_created",
        begin_date: begin,
        end_date: "NOW",
        limit: String(PAGE),
        offset: String(page * PAGE),
      });
      const res = await fetch(`https://api.mercadopago.com/v1/payments/search?${q}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = (await res.json()) as {
        results?: MercadoPagoPayment[];
        paging?: { total?: number };
      };
      const results = body.results ?? [];
      sold += results.filter((p) => isPresalePayment(p, concept, price)).length;
      if (results.length < PAGE || (page + 1) * PAGE >= (body.paging?.total ?? 0)) break;
    }
  } catch (err) {
    console.error("[pluma] libro: no se pudieron contar las preventas en Mercado Pago; la preventa no se muestra", err);
    return null;
  }
  cached = { key, at: now, sold };
  return sold;
}

/** Para las pruebas */
export function resetPresaleSoldCache() {
  cached = null;
}
