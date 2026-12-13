import buchin from "../assets/librerias/buchin.svg";
import homoSapiens from "../assets/librerias/homo-sapiens.png";
import libreriaMunicipal from "../assets/librerias/libreria-municipal.png";
import mandrake from "../assets/librerias/mandrake.png";
import paradoxa from "../assets/librerias/paradoxa.png";
import { type Bookstore, type BookstoreId, bookstoreMapHref } from "../lib/bookstores";
import { copy } from "../messages";

type Logo = { src: string; width: number; height: number };

/** El logo de cada librería, con sus colores (los archivos, en `../assets/librerias/`) */
const LOGOS: Record<BookstoreId, Logo> = {
  buchin,
  "homo-sapiens": homoSapiens,
  "libreria-municipal": libreriaMunicipal,
  mandrake,
  paradoxa,
};

/**
 * Las librerías de Rosario que tienen el libro, en /libro: el logo de cada una
 * sobre un recuadro claro (también en el tema oscuro, porque llevan sus
 * colores), el nombre y la dirección. Cada una abre su ubicación en el mapa.
 */
export function BookStores({ stores }: { stores: readonly Bookstore[] }) {
  return (
    <ul className="book-stores">
      {stores.map((store) => {
        const logo = LOGOS[store.id];
        return (
          <li key={store.id}>
            <a href={bookstoreMapHref(store)} target="_blank" rel="noopener noreferrer">
              <span className="book-store-logo" aria-hidden="true">
                {/* Logos chicos y ya a medida: sin el optimizador de imágenes */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={logo.src} width={logo.width} height={logo.height} alt="" loading="lazy" decoding="async" />
              </span>
              <span className="book-store-name">{store.name}</span>
              <span className="book-store-address">
                {store.address}
                <span aria-hidden="true">{" ↗"}</span>
                <span className="vh">{`. ${copy.book.stores.map}`}</span>
              </span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
