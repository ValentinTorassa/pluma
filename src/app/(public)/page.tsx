import type { Metadata, ResolvingMetadata } from "next";
import { homePage } from "@tenant/pages/home";
import { withOpenGraphUrl } from "@/lib/open-graph";

export const dynamic = "force-dynamic";

export async function generateMetadata(props: PageProps<"/">, parent: ResolvingMetadata): Promise<Metadata> {
  const metadata = await homePage.metadata({ searchParams: await props.searchParams });
  // og:url es la URL canónica que eligió el tenant (un home paginado tiene la suya)
  const canonical = metadata.alternates?.canonical;
  return withOpenGraphUrl(metadata, parent, typeof canonical === "string" ? canonical : "/");
}

export default async function Home(props: PageProps<"/">) {
  const searchParams = await props.searchParams;
  // Llamada directa (no <Page />): sin un límite de componente extra, el HTML
  // y el streaming quedan igual que cuando la página vivía en esta ruta.
  return homePage.Page({ searchParams });
}
