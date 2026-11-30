import { integer, primaryKey, sqliteTable, text, uniqueIndex, index } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

export const articles = sqliteTable("articles", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  excerpt: text("excerpt").notNull().default(""),
  content: text("content").notNull().default(""),
  coverImage: text("cover_image"),
  /** JSON array de strings: '["forense","pericias"]' */
  tags: text("tags").notNull().default("[]"),
  status: text("status", { enum: ["draft", "published"] })
    .notNull()
    .default("draft"),
  publishedAt: integer("published_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
  /**
   * Serie a la que pertenece (feature `series`). Sin FK a propósito: en SQLite
   * agregar una columna con REFERENCES obliga a recrear la tabla, y la
   * migración tiene que ser aditiva.
   */
  seriesId: text("series_id"),
  /** Posición dentro de la serie (1, 2, 3…) */
  seriesOrder: integer("series_order"),
  /** Número de Apuntes si el artículo es un envío del newsletter (feature `apuntes`) */
  issueNumber: integer("issue_number"),
}, (t) => [
  index("articles_series_idx").on(t.seriesId, t.seriesOrder),
  uniqueIndex("articles_issue_number_unique").on(t.issueNumber),
]);

/** Series de artículos (feature `series`). */
export const series = sqliteTable("series", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  /** Una línea para listados (home) */
  summary: text("summary").notNull().default(""),
  /** Bajada de la página de la serie */
  description: text("description").notNull().default(""),
  /** Cantidad de partes planeadas (null = abierta) */
  plannedParts: integer("planned_parts"),
  /** JSON: [{ "title": "Procesos…", "summary": "…", "date": "2026-09-16" }] partes que todavía no salieron */
  upcoming: text("upcoming").notNull().default("[]"),
  /** JSON: [{ "title": "Antes de empezar", "body": "…" }] */
  facts: text("facts").notNull().default("[]"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
});

export const upvotes = sqliteTable(
  "upvotes",
  {
    id: text("id").primaryKey(),
    articleId: text("article_id")
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    /** SHA-256(ip + IP_SALT) - nunca guardamos la IP en crudo */
    ipHash: text("ip_hash").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [uniqueIndex("upvotes_article_ip_unique").on(t.articleId, t.ipHash)],
);

export const comments = sqliteTable(
  "comments",
  {
    id: text("id").primaryKey(),
    articleId: text("article_id")
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    parentId: text("parent_id"),
    username: text("username").notNull(),
    content: text("content").notNull(),
    /** SHA-256(ip + IP_SALT) - para moderación y rate limiting */
    ipHash: text("ip_hash").notNull(),
    status: text("status", { enum: ["pending", "approved", "rejected"] })
      .notNull()
      .default("pending"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [index("comments_article_status_idx").on(t.articleId, t.status)],
);

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull().default(""),
});

/**
 * Contadores de rate limiting (ventana fija) compartidos entre instancias
 * serverless. `key` = "<acción>:<ipHash>"; `window_start` en ms epoch.
 */
export const rateLimits = sqliteTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  windowStart: integer("window_start").notNull(),
});

/**
 * Tokens de la API de publicación (/api/v1, feature `publicApi`). Solo se
 * guarda el SHA-256 del token: el valor se imprime una vez al crearlo
 * (scripts/create-api-token.mjs) y no se puede recuperar desde la base.
 */
export const apiTokens = sqliteTable("api_tokens", {
  id: text("id").primaryKey(),
  /** Para quién es (p. ej. "agente de borradores") */
  name: text("name").notNull(),
  /** SHA-256 (hex) del token completo */
  tokenHash: text("token_hash").notNull().unique(),
  /** JSON array de scopes: '["posts:write","posts:publish"]' (ver src/lib/api-tokens.ts) */
  scopes: text("scopes").notNull().default("[]"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
  lastUsedAt: integer("last_used_at", { mode: "timestamp_ms" }),
  /** Con fecha = revocado (el token deja de valer; la fila queda como registro) */
  revokedAt: integer("revoked_at", { mode: "timestamp_ms" }),
});

export type Article = typeof articles.$inferSelect;
export type NewArticle = typeof articles.$inferInsert;
export type Upvote = typeof upvotes.$inferSelect;
export type Comment = typeof comments.$inferSelect;
export type Setting = typeof settings.$inferSelect;
export type Series = typeof series.$inferSelect;
export type ApiToken = typeof apiTokens.$inferSelect;

/**
 * Contador propio de visitas, por artículo y por día (feature `views`).
 * Agregado: no guardamos una fila por visita ni la IP en crudo. `article_view_hits`
 * existe solo para no contar dos veces al mismo visitante en el mismo día, y se
 * puede podar sin perder el histórico de `article_views`.
 */
export const articleViews = sqliteTable(
  "article_views",
  {
    articleId: text("article_id").notNull(),
    /** YYYY-MM-DD en la zona horaria del sitio */
    day: text("day").notNull(),
    views: integer("views").notNull().default(0),
    uniques: integer("uniques").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.articleId, t.day] }), index("article_views_day_idx").on(t.day)],
);

export const articleViewHits = sqliteTable(
  "article_view_hits",
  {
    articleId: text("article_id").notNull(),
    day: text("day").notNull(),
    /** SHA-256(ip + IP_SALT), igual que en upvotes y rate_limits */
    ipHash: text("ip_hash").notNull(),
  },
  (t) => [primaryKey({ columns: [t.articleId, t.day, t.ipHash] })],
);

/**
 * Lo mismo, para las páginas que no son un artículo (home, /apuntes, /acerca,
 * /series…). Van aparte de `article_views` y no mezcladas con una columna
 * "tipo" porque no comparten la clave: un artículo se cuenta por `id` y estas
 * por una clave de un conjunto cerrado (`src/lib/page-key.ts`).
 */
export const pageViews = sqliteTable(
  "page_views",
  {
    /**
     * Clave fija: home | acerca | series | apuntes | apuntes-numero | archivo |
     * buscar | libro. `apuntes-numero` (/apuntes/N) existe desde octubre de
     * 2026; antes esas visitas sumaban en `apuntes` (ver src/lib/page-key.ts).
     */
    page: text("page").notNull(),
    /** YYYY-MM-DD en la zona horaria del sitio */
    day: text("day").notNull(),
    views: integer("views").notNull().default(0),
    uniques: integer("uniques").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.page, t.day] }), index("page_views_day_idx").on(t.day)],
);

export const pageViewHits = sqliteTable(
  "page_view_hits",
  {
    page: text("page").notNull(),
    day: text("day").notNull(),
    /** SHA-256(ip + IP_SALT), igual que en upvotes y rate_limits */
    ipHash: text("ip_hash").notNull(),
  },
  (t) => [primaryKey({ columns: [t.page, t.day, t.ipHash] })],
);

/**
 * Altas a la newsletter por día, de dónde vinieron y en qué formulario
 * (feature `newsletter`, `src/lib/newsletter-origin.ts`). Un contador por
 * combinación, como `page_views`: ni el mail ni la IP, que ya tiene listmonk
 * (el mail) o no hace falta (la IP). Sirve para saber qué link trae altas.
 */
export const newsletterSignups = sqliteTable(
  "newsletter_signups",
  {
    /** YYYY-MM-DD en la zona horaria del sitio */
    day: text("day").notNull(),
    /** El `?ref=` del link (`directo` sin ref, `otro` si no es un ref válido) */
    ref: text("ref").notNull(),
    /** apuntes | articulo | home | libro | otro (libro = lista de espera del libro) */
    form: text("form").notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.day, t.ref, t.form] })],
);

/**
 * Altas a la newsletter que no se anotaron, por día, motivo y formulario
 * (feature `newsletter`, `src/lib/newsletter-rejections.ts`). El mismo
 * contador que `newsletter_signups`, aparte para no mezclar rechazos con altas
 * aceptadas. Ni el mail ni la IP, ni su hash. Motivo y formulario salen de
 * conjuntos cerrados, así que las filas por día tienen tope.
 */
export const newsletterRejections = sqliteTable(
  "newsletter_rejections",
  {
    /** YYYY-MM-DD en la zona horaria del sitio */
    day: text("day").notNull(),
    /** Un motivo de `REJECTIONS`: captcha-invalido, mail-invalido, rate-limit, listmonk-5xx, … */
    reason: text("reason").notNull(),
    /** Como en `newsletter_signups` (libro = lista de espera del libro); `ninguno` si se rechazó antes de saberlo */
    form: text("form").notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.day, t.reason, t.form] })],
);

/** Book PDF and waitlist-link clicks, aggregated by site day and a closed campaign tag. */
export const bookClicks = sqliteTable(
  "book_clicks",
  {
    day: text("day").notNull(),
    /** pdf | lista: a click, not a completed download or confirmed subscription. */
    event: text("event").notNull(),
    /** Closed BOOK_REFS set; all unknown values collapse to otro. */
    ref: text("ref").notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.day, t.event, t.ref] })],
);

/**
 * Eventos del juego comandle (comandle.valentorassa.com) por día (feature
 * `comandleStats`, `src/lib/comandle-event.ts`). Un contador por evento y
 * clave, como `newsletter_signups`: ni IP, ni hash de IP, ni user agent, ni
 * ningún identificador.
 */
export const comandleDaily = sqliteTable(
  "comandle_daily",
  {
    /** YYYY-MM-DD en la zona horaria del sitio */
    day: text("day").notNull(),
    /** ref | from | start | finish | streak | share | sala */
    event: text("event").notNull(),
    /**
     * Depende del evento: el `?ref=`, el host del referrer, `1`..`6`/`x`, el
     * tramo de racha o `-`. En `sala`, solo `start` o `finish`: el código de la
     * sala y el resultado van a `comandle_rooms`, no acá.
     */
    key: text("key").notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.day, t.event, t.key] })],
);

/**
 * El mismo contador de comandle partido por hora (migración 0011): cada evento
 * que suma en `comandle_daily` suma también acá, en la hora en que llegó al
 * servidor. Sirve para atar un pico a la pieza que lo trajo. `comandle_daily`
 * sigue siendo el total del día: las filas anteriores a esta tabla no tienen
 * hora y no se reparten. Tampoco guarda nada que identifique a alguien.
 */
export const comandleHourly = sqliteTable(
  "comandle_hourly",
  {
    /** YYYY-MM-DD en la zona horaria del sitio */
    day: text("day").notNull(),
    /** `00`..`23` en la zona horaria del sitio */
    hour: text("hour").notNull(),
    /** Los mismos eventos y claves que `comandle_daily` */
    event: text("event").notNull(),
    key: text("key").notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.day, t.hour, t.event, t.key] })],
);

/**
 * Partidas de comandle en modo clase (migración 0012): quien da una charla abre
 * una sala, el público juega el mismo comando y la pantalla del presentador lee
 * cómo les va (`GET /api/comandle?sala=`). Un contador por día, sala y clave
 * (`start` o el resultado), como `comandle_daily`: ni IP, ni hash de IP, ni user
 * agent, ni ningún identificador. El código de sala es al azar, lo genera la
 * página del presentador y no está atado a una persona; el mismo código otro
 * día es otra sala.
 */
export const comandleRooms = sqliteTable(
  "comandle_rooms",
  {
    /** YYYY-MM-DD en la zona horaria del sitio */
    day: text("day").notNull(),
    /** Código de 4 caracteres de `ROOM_ALPHABET` (src/lib/comandle-event.ts) */
    room: text("room").notNull(),
    /** `start` (primer intento) o el resultado: `1`..`6` (ganó en N) o `x` (perdió) */
    key: text("key").notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.day, t.room, t.key] })],
);

/**
 * Violaciones de la CSP que mandan los navegadores (feature `cspReports`,
 * `src/lib/csp-report.ts`). Agregadas: una fila por directiva, origen o
 * esquema bloqueado, ruta del documento y modo (`report`/`enforce`), con
 * cuántas veces llegó y cuándo por primera y última vez. Ni IP, ni su hash, ni
 * user agent, ni la URL completa. La ruta es pública, así que la tabla tiene
 * tope (`MAX_CSP_ROWS`): llena, solo siguen contando las filas que ya existen.
 */
export const cspReports = sqliteTable(
  "csp_reports",
  {
    /** effective-directive: script-src-elem, connect-src, … */
    directive: text("directive").notNull(),
    /** Origen (`https://host`), esquema (`data:`, `chrome-extension:`) o palabra clave (`inline`, `eval`) */
    blocked: text("blocked").notNull(),
    /** Ruta del documento, sin query ni fragmento */
    path: text("path").notNull(),
    /** report | enforce | - (el navegador no lo dijo) */
    disposition: text("disposition").notNull(),
    count: integer("count").notNull().default(0),
    firstSeen: integer("first_seen", { mode: "timestamp_ms" }).notNull(),
    lastSeen: integer("last_seen", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.directive, t.blocked, t.path, t.disposition] }),
    index("csp_reports_last_seen_idx").on(t.lastSeen),
  ],
);

/*
 * Panel de ventas del libro (feature `bookSales`, solo VT; migración 0013).
 * Datos privados del negocio: los lee y escribe solo el admin logueado
 * (/admin/libro, `src/lib/book-sales.ts`). No van en `settings`, que alimenta
 * las páginas públicas. Montos en pesos enteros; fechas YYYY-MM-DD en la zona
 * del sitio. Canales, tipos de movimiento y estados son claves de
 * `src/lib/book-sales-calc.ts`.
 */

/** Ajustes del panel: precio, link de pago, aviso de stock (clave → valor) */
export const bookConfig = sqliteTable("book_config", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

/** Una venta (papel o digital). La comisión, el envío y el embalaje son lo que se descuenta del precio */
export const bookSales = sqliteTable(
  "book_sales",
  {
    id: text("id").primaryKey(),
    date: text("date").notNull(),
    channel: text("channel").notNull(),
    quantity: integer("quantity").notNull().default(1),
    unitPrice: integer("unit_price").notNull().default(0),
    commission: integer("commission").notNull().default(0),
    shipping: integer("shipping").notNull().default(0),
    packaging: integer("packaging").notNull().default(0),
    /** pendiente | pagada | enviada | entregada | cancelada */
    status: text("status").notNull().default("pagada"),
    invoiced: integer("invoiced", { mode: "boolean" }).notNull().default(false),
    /** ref del link por el que llegó (los de `BOOK_REFS`), libre */
    ref: text("ref"),
    customer: text("customer"),
    contact: text("contact"),
    notes: text("notes"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("book_sales_date_idx").on(t.date)],
);

/** Movimientos de stock que no son ventas: tiradas, consignación, devoluciones, regalos, donaciones, ajustes */
export const bookStockMoves = sqliteTable(
  "book_stock_moves",
  {
    id: text("id").primaryKey(),
    date: text("date").notNull(),
    kind: text("kind").notNull(),
    /** Cantidad positiva; solo `ajuste` puede ser negativa */
    quantity: integer("quantity").notNull(),
    /** Costo total (solo tiradas; 0 si fue sin cargo) */
    cost: integer("cost").notNull().default(0),
    destination: text("destination"),
    notes: text("notes"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("book_stock_moves_date_idx").on(t.date)],
);

/** Gastos previstos y pagados (stickers, envíos de regalos, sobres, publicidad) */
export const bookExpenses = sqliteTable(
  "book_expenses",
  {
    id: text("id").primaryKey(),
    date: text("date").notNull(),
    concept: text("concept").notNull(),
    category: text("category"),
    amount: integer("amount").notNull().default(0),
    /** previsto | pagado */
    status: text("status").notNull().default("previsto"),
    notes: text("notes"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("book_expenses_date_idx").on(t.date)],
);
