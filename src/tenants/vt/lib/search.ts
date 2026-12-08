import type { Article } from "@/db/schema";
import { parseTags } from "@/lib/tags";

/** Con menos letras que esto no se busca: casi todo lo contendría */
export const MIN_QUERY = 2;

/** Minúsculas y sin tildes ni diéresis: «contrasena» encuentra «contraseña», y al revés */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** La búsqueda como la compara `searchArticles`: sin tildes, en minúsculas y con un espacio entre palabras */
export function searchWords(query: string): string[] {
  return fold(query).split(/\s+/).filter(Boolean);
}

type Searchable = Pick<Article, "title" | "excerpt" | "content" | "tags">;

/**
 * Los artículos que tienen todas las palabras de la búsqueda, en cualquier
 * parte: título, bajada, temas o texto, con o sin tildes. Van primero los que
 * las tienen todas en el título; después, los que las tienen entre el título,
 * la bajada y los temas; al final, los que necesitan el texto. Dentro de cada
 * grupo queda el orden en que llegan (del más nuevo al más viejo).
 */
export function searchArticles<T extends Searchable>(rows: readonly T[], query: string): T[] {
  const words = searchWords(query);
  if (words.join(" ").length < MIN_QUERY) return [];
  const hasAll = (text: string) => words.every((w) => text.includes(w));

  const ranked = rows.flatMap((article) => {
    const title = fold(article.title);
    const summary = `${title} ${fold(article.excerpt)} ${fold(parseTags(article).join(" "))}`;
    const rank = hasAll(title) ? 0 : hasAll(summary) ? 1 : hasAll(`${summary} ${fold(article.content)}`) ? 2 : -1;
    return rank < 0 ? [] : [{ article, rank }];
  });
  // sort es estable: dentro de un mismo grupo no cambia el orden por fecha
  return ranked.sort((a, b) => a.rank - b.rank).map(({ article }) => article);
}
