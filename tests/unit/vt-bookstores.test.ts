import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

// El país del visitante lo pone Vercel en un header; acá se cambia por prueba
const visitor = vi.hoisted(() => ({ country: "AR" as string | null }));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(visitor.country ? { "x-vercel-ip-country": visitor.country } : {}),
}));
// Next importa cada logo como { src, width, height }; Vitest, como una ruta
vi.mock("@/tenants/vt/assets/librerias/buchin.svg", () => ({ default: { src: "/logos/buchin.svg", width: 464, height: 232 } }));
vi.mock("@/tenants/vt/assets/librerias/fantasia.png", () => ({ default: { src: "/logos/fantasia.png", width: 933, height: 258 } }));
vi.mock("@/tenants/vt/assets/librerias/homo-sapiens.png", () => ({ default: { src: "/logos/homo-sapiens.png", width: 471, height: 232 } }));
vi.mock("@/tenants/vt/assets/librerias/libreria-municipal.png", () => ({ default: { src: "/logos/libreria-municipal.png", width: 647, height: 294 } }));
vi.mock("@/tenants/vt/assets/librerias/paradoxa.png", () => ({ default: { src: "/logos/paradoxa.png", width: 488, height: 173 } }));

import { BookStores } from "@/tenants/vt/components/BookStores";
import { BOOKSTORES, bookstoreMapHref, bookstoresFor } from "@/tenants/vt/lib/bookstores";
import { visitorBookstores } from "@/tenants/vt/lib/ebook-visitor";
import { PRESALE_ENDS_AT } from "@/tenants/vt/lib/print-presale";

const BEFORE = Date.parse("2026-12-15T20:00:00-03:00");
const AFTER = Date.parse("2026-12-16T09:00:00-03:00");

afterEach(() => {
  visitor.country = "AR";
});

describe("las librerías de Rosario", () => {
  it("son cinco, en el orden que pidió Valen y el de valentorassa.com/libro, cada una con su dirección", () => {
    expect(BOOKSTORES.map((b) => `${b.name}, ${b.address}`)).toEqual([
      "Homo Sapiens, Sarmiento 829",
      "Buchín Libros, Entre Ríos 735",
      "Paradoxa Libros, Mendoza 923",
      "Fantasía Libros, Mendoza 1127",
      "Librería Municipal, Pte. Roca 731",
    ]);
    expect(new Set(BOOKSTORES.map((b) => b.id)).size).toBe(BOOKSTORES.length);
  });

  it("el mapa busca el nombre, la dirección y la ciudad", () => {
    expect(bookstoreMapHref(BOOKSTORES[0])).toBe(
      "https://www.google.com/maps/search/?api=1&query=Homo%20Sapiens%2C%20Sarmiento%20829%2C%20Rosario",
    );
  });
});

describe("bookstoresFor: a quién y desde cuándo", () => {
  it("con la preventa abierta no van: los ejemplares todavía no están en las librerías", () => {
    expect(bookstoresFor("AR", BEFORE)).toEqual([]);
    expect(bookstoresFor("AR", PRESALE_ENDS_AT - 1)).toEqual([]);
  });

  it("desde la medianoche del 15 al 16 de diciembre, a quien entra desde Argentina", () => {
    expect(bookstoresFor("AR", PRESALE_ENDS_AT)).toBe(BOOKSTORES);
    expect(bookstoresFor("AR", AFTER)).toBe(BOOKSTORES);
  });

  it("desde otro país no van; sin saber el país (fuera de Vercel), sí", () => {
    expect(bookstoresFor("ES", AFTER)).toEqual([]);
    expect(bookstoresFor(null, AFTER)).toBe(BOOKSTORES);
  });

  it("visitorBookstores lee el país del header", async () => {
    expect(await visitorBookstores(AFTER)).toBe(BOOKSTORES);
    expect(await visitorBookstores(BEFORE)).toEqual([]);
    visitor.country = "UY";
    expect(await visitorBookstores(AFTER)).toEqual([]);
  });
});

describe("BookStores (la sección de /libro)", () => {
  const html = renderToStaticMarkup(createElement(BookStores, { stores: BOOKSTORES }));
  const items = html.match(/<li>[\s\S]*?<\/li>/g) ?? [];

  it("una por librería: el nombre, la dirección y el link al mapa en otra pestaña", () => {
    expect(items).toHaveLength(5);
    BOOKSTORES.forEach((store, i) => {
      expect(items[i]).toContain(`<span class="book-store-name">${store.name}</span>`);
      expect(items[i]).toContain(store.address);
      expect(items[i]).toContain(`href="${bookstoreMapHref(store).replace(/&/g, "&amp;")}"`);
      expect(items[i]).toContain('target="_blank"');
      expect(items[i]).toContain('rel="noopener noreferrer"');
    });
  });

  it("cada una con su logo, con sus medidas y sin texto alternativo (el nombre va al lado)", () => {
    expect(items[0]).toContain('src="/logos/homo-sapiens.png"');
    expect(items[1]).toContain('<img src="/logos/buchin.svg" width="464" height="232" alt="" loading="lazy"');
    expect(items[2]).toContain('src="/logos/paradoxa.png"');
    expect(items[3]).toContain('src="/logos/fantasia.png"');
    expect(items[4]).toContain('src="/logos/libreria-municipal.png"');
    expect(html.match(/<img /g)).toHaveLength(5);
  });

  it("avisa a los lectores de pantalla que el link abre el mapa", () => {
    for (const item of items) expect(item).toContain('<span class="vh">. Ver en el mapa</span>');
  });
});
