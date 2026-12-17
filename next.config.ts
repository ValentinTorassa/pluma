import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import type { NextConfig } from "next";
import { HIGHLIGHT_LANGUAGES } from "./src/lib/content/languages";
import { BASE_CSP } from "./src/lib/csp";

/**
 * Multi-instancia: cada deployment (proyecto de Vercel) elige su tenant en
 * BUILD con PLUMA_TENANT (por defecto "yanina" = producción actual).
 * `@tenant/*` apunta a src/tenants/<tenant>/ para JS/TS (Turbopack y webpack)
 * y para CSS (`@import "@tenant/theme.css"` en globals.css).
 */
const tenant = process.env.PLUMA_TENANT ?? "yanina";
const tenantsDir = join(process.cwd(), "src", "tenants");
const knownTenants = readdirSync(tenantsDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name);

if (!/^[a-z0-9-]+$/.test(tenant) || !knownTenants.includes(tenant)) {
  throw new Error(
    `PLUMA_TENANT="${tenant}" no es un tenant conocido. Opciones: ${knownTenants.join(", ")} (carpetas en src/tenants/).`,
  );
}

const REQUIRED_FILES = [
  "index.ts",
  "config.ts",
  "messages.ts",
  "fonts.ts",
  "theme.css",
  "Logo.tsx",
  "og.tsx",
  "icon.svg",
  "slots/Header.tsx",
  "slots/HomeHero.tsx",
  "slots/ArticleCard.tsx",
  "slots/Footer.tsx",
  "theme-script.ts",
  "publishing.ts",
  "agents.ts",
  "identity.ts",
  "pages/home.tsx",
  "pages/article.tsx",
  "pages/series.tsx",
  "pages/apuntes.tsx",
  "pages/libro.tsx",
];
const missing = REQUIRED_FILES.filter((f) => !existsSync(join(tenantsDir, tenant, f)));
if (missing.length > 0) {
  throw new Error(`El tenant "${tenant}" está incompleto. Faltan: ${missing.join(", ")}`);
}

const tsconfigPath = tenant === "yanina" ? "tsconfig.json" : `tsconfig.${tenant}.json`;
if (!existsSync(join(process.cwd(), tsconfigPath))) {
  throw new Error(`Falta ${tsconfigPath} (paths de @tenant/* para el tenant "${tenant}").`);
}

/**
 * app/icon.svg se genera desde el tenant: un icon.svg estático conserva la URL
 * y el hash (`/icon.svg?icon.<hash>.svg`) que ya sirve producción. Está en
 * .gitignore; se copia solo si cambió para no disparar recargas en dev.
 */
const iconSource = join(tenantsDir, tenant, "icon.svg");
const iconTarget = join(process.cwd(), "src", "app", "icon.svg");
if (!existsSync(iconTarget) || !readFileSync(iconTarget).equals(readFileSync(iconSource))) {
  copyFileSync(iconSource, iconTarget);
}

/**
 * app/not-found.tsx también se genera: solo existe si el tenant define
 * pages/not-found.tsx. Un tenant sin página propia (yanina) conserva el 404
 * por defecto de Next.js, igual que en producción. Está en .gitignore.
 */
const notFoundSource = join(tenantsDir, tenant, "pages", "not-found.tsx");
const notFoundTarget = join(process.cwd(), "src", "app", "not-found.tsx");
const notFoundModule =
  '// Generado por next.config.ts desde src/tenants/<tenant>/pages/not-found.tsx. No editar.\nexport { default } from "@tenant/pages/not-found";\n';
if (existsSync(notFoundSource)) {
  if (!existsSync(notFoundTarget) || readFileSync(notFoundTarget, "utf8") !== notFoundModule) {
    writeFileSync(notFoundTarget, notFoundModule);
  }
} else if (existsSync(notFoundTarget)) {
  rmSync(notFoundTarget);
}

/**
 * Rutas de features: viven en src/feature-routes/ y se copian a src/app/ solo
 * si el tenant activa la feature (generadas, en .gitignore). Así un tenant sin
 * la feature no tiene la ruta: /feed.xml o /serie/x siguen dando el mismo 404
 * de ruta inexistente que antes, no un notFound() dentro de un segmento.
 */
const FEATURE_ROUTES: Record<string, string[]> = {
  series: [
    "(public)/series/page.tsx",
    "(public)/serie/[slug]/page.tsx",
    // Admin de series (además requiere `publishing` en el tenant)
    "admin/(panel)/series/page.tsx",
    "admin/(panel)/series/nueva/page.tsx",
    "admin/(panel)/series/[id]/page.tsx",
  ],
  apuntes: ["(public)/apuntes/page.tsx", "(public)/apuntes/[numero]/page.tsx"],
  book: ["(public)/libro/page.tsx", "api/book-click/route.ts", "admin/(panel)/libro/page.tsx"],
  // /llms.txt es de todos los tenants (src/app/llms.txt/route.ts)
  agentAccess: ["(public)/articulo/[slug]/md/route.ts", "llms-full.txt/route.ts"],
  rss: ["feed.xml/route.ts"],
  newsletter: ["api/newsletter/route.ts", "api/newsletter/challenge/route.ts"],
  publicApi: ["api/v1/posts/route.ts", "api/v1/posts/[slug]/route.ts", "api/v1/series/route.ts"],
  views: ["api/view/route.ts"],
  comandleStats: ["api/comandle/route.ts"],
  cyberMonstersStats: ["api/cybermonsters/route.ts"],
  cspReports: ["api/csp-report/route.ts", "admin/(panel)/csp/page.tsx"],
  previewBotHome: ["api/preview-head/route.ts"],
  securityTxt: [".well-known/security.txt/route.ts"],
};
// El config del tenant solo importa tipos: el require hook de next.config.ts lo transpila
// eslint-disable-next-line @typescript-eslint/no-require-imports
const tenantFeatures: Record<string, boolean> = require(join(tenantsDir, tenant, "config.ts")).config.features;
for (const [feature, files] of Object.entries(FEATURE_ROUTES)) {
  for (const file of files) {
    const target = join(process.cwd(), "src", "app", file);
    if (tenantFeatures[feature]) {
      const content = `// Generado por next.config.ts desde src/feature-routes/${file} (feature "${feature}"). No editar.\n${readFileSync(join(process.cwd(), "src", "feature-routes", file), "utf8")}`;
      if (!existsSync(target) || readFileSync(target, "utf8") !== content) {
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, content);
      }
    } else if (existsSync(target)) {
      rmSync(target);
    }
  }
}

/**
 * Headers de seguridad para todas las rutas. La CSP no va acá para todas: en
 * Vercel los headers de esta lista le llegan al render también como headers
 * del request, y un `Content-Security-Policy` sin nonce le gana al que pone
 * src/proxy.ts (Next.js deja sus scripts sin nonce; ver NONCE_REQUEST_HEADER en
 * src/lib/csp.ts). Las páginas llevan solo la CSP del proxy; las rutas que el
 * proxy no toca, la base (`cspOutsideProxy`).
 */
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
  },
  { key: "X-Frame-Options", value: "DENY" },
];

/** Las rutas que excluye el matcher de src/proxy.ts (mantener las dos listas iguales), con la CSP base */
const cspOutsideProxy = ["/api/:path*", "/_next/:path*", "/favicon.ico", "/icon.svg", "/images/:path*"].map(
  (source) => ({ source, headers: [{ key: "Content-Security-Policy", value: BASE_CSP }] }),
);

/**
 * Gramáticas de Shiki que el resaltador no carga nunca. rehype-pretty-code
 * importa `shiki` entero y el trazado se lleva las ~240 de @shikijs/langs, pero
 * src/lib/content/highlighter.ts solo conoce HIGHLIGHT_LANGUAGES. Se conservan
 * esas y las que importan (html importa javascript y css).
 */
function unusedShikiGrammars(): string[] {
  const dir = "node_modules/@shikijs/langs/dist";
  // Si el paquete cambia de forma no se excluye nada: pesa más, pero anda.
  if (!existsSync(join(process.cwd(), dir))) return [];
  const keep = new Set<string>();
  const pending: string[] = [...HIGHLIGHT_LANGUAGES];
  for (let name = pending.pop(); name !== undefined; name = pending.pop()) {
    if (keep.has(name)) continue;
    const file = join(process.cwd(), dir, `${name}.mjs`);
    if (!existsSync(file)) {
      throw new Error(`HIGHLIGHT_LANGUAGES: "${name}" no es un lenguaje de Shiki (no existe ${dir}/${name}.mjs).`);
    }
    keep.add(name);
    for (const m of readFileSync(file, "utf8").matchAll(/from\s+["']\.\/([\w-]+)\.mjs["']/g)) {
      pending.push(m[1]);
    }
  }
  const unused = readdirSync(join(process.cwd(), dir))
    .filter((f) => f.endsWith(".mjs"))
    .map((f) => f.slice(0, -".mjs".length))
    .filter((name) => !keep.has(name));
  // Un solo patrón con llaves: la config se copia entera a cada función
  // (required-server-files.json) y 300 rutas sueltas la engordan 18 KB.
  // Con una sola alternativa las llaves no expanden.
  if (unused.length < 2) return unused.map((name) => `${dir}/${name}.mjs`);
  return [`${dir}/{${unused.join(",")}}.mjs`];
}

/**
 * Archivos que el trazado mete en las funciones de Vercel y que nunca se cargan.
 * Cada deployment guarda sus funciones y cuentan para el "Function Storage" del
 * plan Hobby; casi todo el peso eran binarios nativos de otras plataformas.
 *
 * Turbopack compara cada clave contra la ruta de la entrada
 * (`/app/(public)/acerca/page`, `/app/api/og/[slug]/route`) y le alcanza con
 * que la contenga: `/**` agarra todo y `/page` agarra todas las páginas y
 * ningún route handler.
 */
const outputFileTracingExcludes: NextConfig["outputFileTracingExcludes"] = {
  "/**": [
    // Vercel corre Node en Linux x64 con glibc: sharp carga @img/sharp-linux-x64
    // y libsql carga @libsql/linux-x64-gnu. Las variantes musl y wasm32 sobran.
    "node_modules/@img/sharp-libvips-linuxmusl-x64/**",
    "node_modules/@img/sharp-linuxmusl-x64/**",
    "node_modules/@img/sharp-wasm32/**",
    "node_modules/@libsql/linux-x64-musl/**",
    // El tema de Shiki es el de variables CSS (src/lib/content/pipeline.ts):
    // ningún tema empaquetado se importa.
    "node_modules/@shikijs/themes/**",
    // Y de los lenguajes, solo los de src/lib/content/languages.ts.
    ...unusedShikiGrammars(),
  ],
  // next/og carga @vercel/og (y sharp, si está) recién al armar un
  // ImageResponse, y eso solo pasa en opengraph-image y /api/og/[slug], que son
  // route handlers. Las páginas lo arrastran porque importan opengraph-image
  // para sus metadatos, pero nunca lo ejecutan.
  "/page": [
    "node_modules/sharp/**",
    "node_modules/@img/**",
    "node_modules/next/dist/compiled/@vercel/og/**",
  ],
};

const nextConfig: NextConfig = {
  poweredByHeader: false,
  typescript: { tsconfigPath },
  outputFileTracingExcludes,
  turbopack: {
    resolveAlias: {
      "@tenant": `./src/tenants/${tenant}`,
    },
  },
  webpack: (config) => {
    config.resolve.alias["@tenant"] = join(tenantsDir, tenant);
    return config;
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }, ...cspOutsideProxy];
  },
  async rewrites() {
    // Yanina conserva exactamente sus rutas anteriores. VT ofrece un Markdown
    // alternativo; la regla va antes de las rutas para que [slug] no tome x.md.
    return tenantFeatures.agentAccess
      ? { beforeFiles: [{ source: "/articulo/:slug.md", destination: "/articulo/:slug/md" }] }
      : [];
  },
};

export default nextConfig;
