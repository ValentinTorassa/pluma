import { readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, it, vi } from "vitest";

/**
 * Cada página del panel con datos controla la sesión ella misma, antes de
 * consultar la base: el navegador la puede pedir sin su layout.
 */
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirect:${to}`);
  },
  notFound: () => {
    throw new Error("notFound");
  },
}));
vi.mock("@/db", () => ({
  get db() {
    throw new Error("consultó la base");
  },
}));
vi.mock("@tenant/config", () => import("@/tenants/vt/config"));
vi.mock("@tenant/messages", () => import("@/tenants/vt/messages"));
vi.mock("@tenant/publishing", () => import("@/tenants/vt/publishing"));

/** Formularios vacíos: no muestran nada guardado */
const EMPTY_FORMS = ["articulos/nuevo", "series/nueva"];

const panel = (root: string) => join(__dirname, "..", "..", root, "admin", "(panel)");
const list = (root: string) =>
  readdirSync(panel(root), { recursive: true, encoding: "utf8" }).filter(
    (file) => file.endsWith("page.tsx") && !EMPTY_FORMS.some((form) => file.startsWith(form)),
  );
const features = list("src/feature-routes");
// Las de features que un build dejó copiadas en src/app son las mismas: cuenta el original
const pages = [
  ...features.map((file) => ["src/feature-routes", file]),
  ...list("src/app").filter((file) => !features.includes(file)).map((file) => ["src/app", file]),
];

it("encuentra las páginas del panel", () => {
  expect(pages.length).toBeGreaterThanOrEqual(8);
});

it.each(pages)("%s: %s pide la sesión antes que los datos", async (root, file) => {
  const { default: Page } = await import(join(panel(root), file));
  const props = { params: Promise.resolve({ id: "x" }), searchParams: Promise.resolve({}) };
  await expect(Page(props)).rejects.toThrow("redirect:/admin/login");
});
