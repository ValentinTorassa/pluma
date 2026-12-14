/**
 * Visitas de Cyber Monsters (feature `cyberMonstersStats`).
 *
 * cybermonsters.vtsecurity.com.ar es un sitio estático (GitHub Pages) en otro
 * origen. Cada página abierta manda UN pedido a POST /api/cybermonsters con
 * `{ page, ref, from, visitor }`, y cada campo suma 1 a su contador del día en
 * `cybermonsters_daily` (evento + clave), como `comandle_daily`:
 *
 *   open     `page`: la ruta abierta, `/` (la semana más nueva), `/weeks/` (la
 *            lista de semanas) o `/AAAA-wNN/` (una semana). Otra ruta es 400.
 *   ref      el `?ref=` del link, con las reglas de las altas a la newsletter
 *            (`directo` sin ref, `otro` si no parece uno)
 *   from     host del referrer en minúsculas (`ninguno` sin referrer,
 *            `interno` desde el mismo sitio, `otro` si no parece un host)
 *   visitor  solo en la primera página del día en ese navegador: `nuevo` si
 *            el navegador no tenía ninguna visita anotada, `vuelve` si sí.
 *            Sumados, son los navegadores distintos del día; `nuevo` sumado
 *            en todos los días, los navegadores distintos desde que se cuenta.
 *
 * El navegador guarda solo el día de su última visita contada (localStorage),
 * y no lo manda. Acá no se guarda IP, ni su hash, ni user agent, ni ningún
 * identificador. Se puede inflar mandando el `Origin` a mano, como comandle:
 * son números para orientarse. Pura: la usa el route handler y se prueba sin
 * base.
 */
import { referrerHost } from "./comandle-event";
import { signupRef } from "./newsletter-origin";

/** El único origen que puede sumar */
export const CYBERMONSTERS_ORIGIN = "https://cybermonsters.vtsecurity.com.ar";

/** `/`, `/weeks/` o `/2026-w50/`: las páginas que publica el sitio */
export const PAGE = /^\/(?:(?:\d{4}-w\d{2}|weeks)\/)?$/;

export const VISITORS = ["nuevo", "vuelve"] as const;
export type Visitor = (typeof VISITORS)[number];

export type CyberMonstersEvent = "open" | "ref" | "from" | "visitor";

/** Una página abierta, lista para contar */
export type CyberMonstersVisit = { page: string; ref: string; from: string; visitor: Visitor | null };

/**
 * La visita, o `null` si el body no es una del sitio. `ref` y `from` se
 * normalizan como en comandle; `page` y `visitor` tienen que ser exactos.
 * Los campos que sobren se ignoran.
 */
export function cyberMonstersVisit(body: unknown): CyberMonstersVisit | null {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return null;
  const { page, ref, from, visitor } = body as Record<string, unknown>;
  if (typeof page !== "string" || !PAGE.test(page)) return null;
  if (typeof ref !== "string" || typeof from !== "string") return null;
  if (visitor != null && !(VISITORS as readonly unknown[]).includes(visitor)) return null;
  return { page, ref: signupRef(ref), from: referrerHost(from), visitor: (visitor ?? null) as Visitor | null };
}

/** Los contadores que suma una visita: tres siempre, y `visitor` si vino */
export function visitCounters(visit: CyberMonstersVisit): Array<{ event: CyberMonstersEvent; key: string }> {
  const rows: Array<{ event: CyberMonstersEvent; key: string }> = [
    { event: "open", key: visit.page },
    { event: "ref", key: visit.ref },
    { event: "from", key: visit.from },
  ];
  if (visit.visitor) rows.push({ event: "visitor", key: visit.visitor });
  return rows;
}
