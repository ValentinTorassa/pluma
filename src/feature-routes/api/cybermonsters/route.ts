import { notFound } from "next/navigation";
import type { NextRequest } from "next/server";
import { config } from "@tenant/config";
import { readCappedText } from "@/lib/comandle-event";
import { recordCyberMonstersVisit } from "@/lib/cybermonsters-daily";
import { CYBERMONSTERS_ORIGIN, cyberMonstersVisit } from "@/lib/cybermonsters-event";
import { siteDay } from "@/lib/views";

/** En toda respuesta: el allow-origin fijo, y Vary para que ningún cache mezcle orígenes */
const CORS = { "Access-Control-Allow-Origin": CYBERMONSTERS_ORIGIN, Vary: "Origin", "Cache-Control": "no-store" };

function reply(status: number): Response {
  return new Response(null, { status, headers: CORS });
}

/**
 * POST /api/cybermonsters - suma una página abierta de Cyber Monsters
 * (feature `cyberMonstersStats`; campos y contadores en
 * src/lib/cybermonsters-event.ts).
 *
 * El sitio es estático, en otro origen, y avisa una vez por página con
 * `fetch(url, { method: "POST", body: JSON.stringify({ page, ref, from,
 * visitor }), credentials: "omit", keepalive: true, mode: "cors" })`: un
 * pedido simple de CORS, sin preflight, con el JSON como text/plain, igual que
 * comandle. Un pedido por página, y no uno por contador, para que cada visita
 * sea una sola función.
 *
 * Solo cuenta si `Origin` es exactamente el del sitio. 204 si se contó (o si
 * la tabla todavía no existe), 400 si el body no sirve, 403 por origen. Sin
 * cuerpo: el sitio no lee la respuesta.
 *
 * Privacidad: no se guarda IP, ni su hash, ni user agent, ni ningún
 * identificador, y no pasa por `rate_limits`. Cualquiera que mande el `Origin`
 * a mano puede inflar los contadores; se acepta, como en comandle.
 */
export async function POST(request: NextRequest) {
  if (!config.features.cyberMonstersStats) notFound();
  if (request.headers.get("origin") !== CYBERMONSTERS_ORIGIN) return reply(403);

  const raw = await readCappedText(request);
  if (raw === null) return reply(400);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return reply(400);
  }
  const visit = cyberMonstersVisit(body);
  if (!visit) return reply(400);

  await recordCyberMonstersVisit(siteDay(config.timeZone), visit);
  return reply(204);
}

/**
 * Preflight. El pedido simple no lo dispara, pero si el sitio alguna vez manda
 * `Content-Type: application/json`, el navegador pregunta antes y esto lo deja
 * pasar.
 */
export async function OPTIONS() {
  if (!config.features.cyberMonstersStats) notFound();
  return new Response(null, {
    status: 204,
    headers: {
      ...CORS,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "86400",
    },
  });
}
