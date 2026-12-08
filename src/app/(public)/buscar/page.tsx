import type { Metadata } from "next";
import { searchPage } from "@tenant/pages/buscar";

export const dynamic = "force-dynamic";

/** `?q=` como texto: si viene repetido o vacío, la búsqueda arranca en blanco */
async function queryOf(searchParams: PageProps<"/buscar">["searchParams"]) {
  const { q } = await searchParams;
  return typeof q === "string" ? q : "";
}

export async function generateMetadata(props: PageProps<"/buscar">): Promise<Metadata> {
  return searchPage.metadata({ query: await queryOf(props.searchParams) });
}

export default async function SearchRoute(props: PageProps<"/buscar">) {
  // Llamada directa (no <Page />): sin un límite de componente extra, el HTML
  // queda igual que cuando la página vivía en esta ruta. En el RSC cambia solo
  // el orden de un trozo (el viewport), por generateMetadata.
  return searchPage.Page({ query: await queryOf(props.searchParams) });
}
