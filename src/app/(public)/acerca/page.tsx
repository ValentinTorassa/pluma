import type { Metadata, ResolvingMetadata } from "next";
import { acercaPage } from "@tenant/pages/acerca";
import { withOpenGraphUrl } from "@/lib/open-graph";

export const dynamic = "force-dynamic";

export async function generateMetadata(_props: PageProps<"/acerca">, parent: ResolvingMetadata): Promise<Metadata> {
  return withOpenGraphUrl(await acercaPage.metadata({}), parent, "/acerca");
}

export default async function About() {
  // Llamada directa (no <Page />): sin un límite de componente extra, el HTML
  // y el RSC quedan igual que cuando la página vivía en esta ruta.
  return acercaPage.Page({});
}
