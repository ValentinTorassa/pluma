import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import {
  getApprovedCommentCounts,
  getPublishedArticles,
  getUpvoteCounts,
} from "@/lib/data";
import { getSiteSettings } from "@/lib/settings";
import type { SearchParams, TenantPage } from "../../types";
import { config } from "../config";
import { alternates, homeDescription, homeJsonLd, verification } from "../lib/seo";
import { messages } from "../messages";
import { ArticleCard } from "../slots/ArticleCard";
import { HomeHero } from "../slots/HomeHero";

const m = messages.home;

async function HomePage({ searchParams }: { searchParams: SearchParams }) {
  const page = Math.max(1, Number(searchParams.pagina) || 1);
  const tag = typeof searchParams.tag === "string" ? searchParams.tag : undefined;

  const [{ rows, totalPages }, site] = await Promise.all([
    getPublishedArticles(page, tag),
    getSiteSettings(),
  ]);
  const pageHref = (n: number) =>
    tag ? `/?tag=${encodeURIComponent(tag)}&pagina=${n}` : `/?pagina=${n}`;
  const ids = rows.map((a) => a.id);
  const [upvoteCounts, commentCounts] = await Promise.all([
    getUpvoteCounts(ids),
    getApprovedCommentCounts(ids),
  ]);

  return (
    <div className="mx-auto max-w-3xl animate-fade-up px-6 py-14">
      <HomeHero site={site} />

      {tag && (
        <p className="mb-8 text-sm text-muted">
          {m.taggedWith}{" "}
          <span className="font-medium text-accent">{tag}</span>
          {" · "}
          <Link href="/" className="link-underline hover:text-ink">
            {m.showAll}
          </Link>
        </p>
      )}

      {rows.length === 0 ? (
        <p className="text-muted">{m.empty}</p>
      ) : (
        <section>
          {rows.map((a) => (
            <ArticleCard
              key={a.id}
              article={a}
              upvotes={upvoteCounts.get(a.id) ?? 0}
              commentCount={commentCounts.get(a.id) ?? 0}
            />
          ))}
        </section>
      )}

      {totalPages > 1 && (
        <nav className="mt-10 flex items-center justify-between text-sm">
          {page > 1 ? (
            <Link href={pageHref(page - 1)} className="text-accent hover:underline">
              {m.newer}
            </Link>
          ) : (
            <span />
          )}
          <span className="text-muted">
            {`${m.page} `}{page}{` ${m.of} `}{totalPages}
          </span>
          {page < totalPages ? (
            <Link href={pageHref(page + 1)} className="text-accent hover:underline">
              {m.older}
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
      <JsonLd data={homeJsonLd(site)} />
    </div>
  );
}

/**
 * URL canónica del home: lleva la etiqueta y la página que muestra el listado
 * (las mismas URLs que arma la paginación) y deja afuera cualquier otro parámetro.
 */
function canonicalPath(searchParams: SearchParams): string {
  const page = Math.max(1, Number(searchParams.pagina) || 1);
  const tag = typeof searchParams.tag === "string" ? searchParams.tag : "";
  const query = [tag && `tag=${encodeURIComponent(tag)}`, page > 1 && `pagina=${page}`].filter(Boolean);
  return query.length > 0 ? `/?${query.join("&")}` : "/";
}

export const homePage: TenantPage<{ searchParams: SearchParams }> = {
  Page: HomePage,
  metadata: async ({ searchParams }) => {
    const site = await getSiteSettings();
    return {
      title: {
        absolute: `${config.siteName} - ${site.authorName}`,
      },
      description: homeDescription(site),
      alternates: alternates(canonicalPath(searchParams)),
      verification,
    };
  },
};
