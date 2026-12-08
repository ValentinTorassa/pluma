import Link from "next/link";
import type { ArticleCardProps } from "../../types";
import { Icon } from "../components/Icon";
import { config } from "../config";
import { isoDate, shortDate } from "../lib/dates";
import { articleIcon } from "../lib/icons";
import { inlineCode } from "../lib/inline";

/**
 * Fila de la lista de artículos: ícono, fecha, título y bajada. Un número de
 * Apuntes (la home no los lista, la búsqueda sí) va directo a /apuntes/N, sin
 * pasar por la redirección de /articulo/.
 */
export function ArticleCard({ article }: ArticleCardProps) {
  const date = article.publishedAt ?? article.createdAt;
  const href =
    config.features.apuntes && article.issueNumber != null
      ? `/apuntes/${article.issueNumber}`
      : `/articulo/${article.slug}`;

  return (
    <li>
      <Icon name={articleIcon(article)} />
      <time className="tnum" dateTime={isoDate(date)}>
        {shortDate(date)}
      </time>
      <div>
        <Link href={href}>{article.title}</Link>
        {article.excerpt && <p>{inlineCode(article.excerpt)}</p>}
      </div>
    </li>
  );
}
