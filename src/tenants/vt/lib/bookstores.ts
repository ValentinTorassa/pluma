/**
 * Las librerías de Rosario que tienen el libro impreso, en /libro (VT), en el
 * orden que pidió Valen: Homo Sapiens primera y Paradoxa en el medio. Son las
 * mismas, en el mismo orden, que muestra valentorassa.com/libro (`bookstores`
 * en `src/libroContent.ts` de ValenTorassa-Web): al sumar o sacar una, cambiar
 * las dos listas. El logo de cada una está en `../assets/librerias/` y lo
 * elige `../components/BookStores.tsx` por `id`.
 *
 * Se muestran desde que cierra la preventa (`PRESALE_ENDS_AT`): antes los
 * ejemplares todavía no están en las librerías.
 */
import { presaleOpen } from "./print-presale";

export type BookstoreId = "buchin" | "fantasia" | "homo-sapiens" | "libreria-municipal" | "paradoxa";
export type Bookstore = { id: BookstoreId; name: string; address: string };

export const BOOKSTORES: readonly Bookstore[] = [
  { id: "homo-sapiens", name: "Homo Sapiens", address: "Sarmiento 829" },
  { id: "buchin", name: "Buchín Libros", address: "Entre Ríos 735" },
  { id: "paradoxa", name: "Paradoxa Libros", address: "Mendoza 923" },
  { id: "fantasia", name: "Fantasía Libros", address: "Mendoza 1127" },
  { id: "libreria-municipal", name: "Librería Municipal", address: "Pte. Roca 731" },
];

/** La búsqueda de la librería en Google Maps: nombre, dirección y ciudad */
export function bookstoreMapHref({ name, address }: Pick<Bookstore, "name" | "address">): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name}, ${address}, Rosario`)}`;
}

/**
 * Las librerías para un visitante de ese país, a esa hora: desde Argentina
 * (o sin saber el país, como el impreso) y con la preventa ya cerrada.
 */
export function bookstoresFor(country: string | null, now: number = Date.now()): readonly Bookstore[] {
  return (country === null || country === "AR") && !presaleOpen(now) ? BOOKSTORES : [];
}
