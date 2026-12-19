#!/usr/bin/env node
/**
 * El mail «llegó la segunda tirada» a la lista de espera del impreso (VT: la
 * lista `impreso` de /api/newsletter, NEWSLETTER_PRINT_LIST_UUIDS), como
 * campaña de listmonk. Sin flags no crea ni manda nada.
 *
 *   node scripts/vt-print-waitlist-mail.mjs           muestra el mail y, con credenciales, la lista y cuántos confirmaron
 *   node scripts/vt-print-waitlist-mail.mjs --draft   además crea la campaña como borrador (una sola vez, por nombre)
 *   node scripts/vt-print-waitlist-mail.mjs --send    crea el borrador si falta y lo arranca: sale a los confirmados
 *
 * Variables: LISTMONK_URL (la base, por ejemplo https://news.valentorassa.com),
 * LISTMONK_API_USER y LISTMONK_API_TOKEN (un usuario de API de listmonk) y
 * NEWSLETTER_PRINT_LIST_UUIDS (la misma que en Vercel).
 *
 * Mandarlo recién con la segunda tirada a la venta en /libro#impreso (sacar o
 * mover PRINT_SOLD_OUT_AT en src/tenants/vt/lib/print-presale.ts), y antes de
 * --send mirar el borrador en listmonk y mandarse una prueba. listmonk le
 * escribe solo a quien confirmó la suscripción (la lista es de doble opt-in) y
 * cada mail lleva el link para darse de baja de la plantilla.
 */
import { pathToFileURL } from "node:url";

export const MAIL = {
  name: "Libro: llegó la segunda tirada",
  subject: "Llegó la segunda tirada de «No podés defender lo que no entendés»",
  body: [
    "Hola,",
    "",
    "Te anotaste para que te avisara cuando llegara la segunda tirada del libro impreso. Ya llegó.",
    "",
    "Lo podés comprar en [vtsecurity.com.ar/libro](https://vtsecurity.com.ar/libro#impreso).",
    "",
    "Es el único mail de esta lista: no te vuelvo a escribir por esto.",
    "",
    "Gracias por esperarlo.",
    "",
    "Valentín",
  ].join("\n"),
};

/**
 * Corre el script con lo que le pasen (en las pruebas, un fetch falso). Devuelve
 * el código de salida: 0 si hizo lo pedido, 1 si faltó algo.
 *
 * @param {{ argv?: string[], env?: Record<string, string | undefined>, fetch?: typeof globalThis.fetch, log?: (line: string) => void }} [options]
 * @returns {Promise<number>}
 */
export async function run({ argv = [], env = {}, fetch = globalThis.fetch, log = console.log } = {}) {
  const mode = argv.includes("--send") ? "send" : argv.includes("--draft") ? "draft" : "dry";
  log(`Asunto: ${MAIL.subject}\n\n${MAIL.body}\n`);

  const base = (env.LISTMONK_URL ?? "").replace(/\/+$/, "");
  const user = env.LISTMONK_API_USER ?? "";
  const token = env.LISTMONK_API_TOKEN ?? "";
  const uuid = (env.NEWSLETTER_PRINT_LIST_UUIDS ?? "").split(",").map((s) => s.trim()).find(Boolean) ?? "";
  if (!base || !user || !token || !uuid) {
    log("Faltan LISTMONK_URL, LISTMONK_API_USER, LISTMONK_API_TOKEN o NEWSLETTER_PRINT_LIST_UUIDS: no consulto listmonk.");
    return mode === "dry" ? 0 : 1;
  }

  async function api(method, path, body) {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { Authorization: `token ${user}:${token}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`listmonk ${method} ${path}: ${res.status}`);
    return (await res.json()).data;
  }

  const list = (await api("GET", "/api/lists?per_page=all")).results.find((l) => l.uuid === uuid);
  if (!list) {
    log("No hay en listmonk una lista con el UUID de NEWSLETTER_PRINT_LIST_UUIDS.");
    return 1;
  }
  const confirmed = list.subscriber_statuses?.confirmed;
  log(`Lista: ${list.name} (id ${list.id}, ${list.optin}), ${list.subscriber_count} suscriptores${confirmed === undefined ? "" : `, ${confirmed} confirmados`}.`);
  if (mode === "dry") {
    log("Prueba: no creé ni mandé nada. --draft crea el borrador; --send lo manda.");
    return 0;
  }

  let campaign = (await api("GET", "/api/campaigns?per_page=all")).results.find((c) => c.name === MAIL.name);
  if (campaign && campaign.status !== "draft") {
    log(`La campaña ${campaign.id} ya existe y está ${campaign.status}: no la toco.`);
    return 1;
  }
  if (!campaign) {
    campaign = await api("POST", "/api/campaigns", {
      name: MAIL.name,
      subject: MAIL.subject,
      lists: [list.id],
      type: "regular",
      content_type: "markdown",
      messenger: "email",
      body: MAIL.body,
    });
    log(`Borrador creado: campaña ${campaign.id}.`);
  } else {
    log(`El borrador ya estaba: campaña ${campaign.id}.`);
  }
  if (mode === "draft") {
    log("Revisalo en listmonk (vista previa y mail de prueba) antes de --send.");
    return 0;
  }

  await api("PUT", `/api/campaigns/${campaign.id}/status`, { status: "running" });
  log(`Campaña ${campaign.id} en marcha: listmonk la manda a los confirmados de ${list.name}.`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(await run({ argv: process.argv.slice(2), env: process.env }));
}
