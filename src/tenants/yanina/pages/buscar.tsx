import type { Metadata } from "next";
import { SearchBox } from "@/components/SearchBox";
import { getApprovedCommentCounts, getUpvoteCounts, searchPublished } from "@/lib/data";
import { plural } from "@/lib/format";
import type { TenantPage } from "../../types";
import { messages } from "../messages";
import { ArticleCard } from "../slots/ArticleCard";

const m = messages.search;

/** Igual que cuando la página vivía en app/(public)/buscar/page.tsx */
async function SearchPage({ query }: { query: string }) {
  const rows = query.length >= 2 ? await searchPublished(query) : [];
  const ids = rows.map((a) => a.id);
  const [upvoteCounts, commentCounts] = await Promise.all([
    getUpvoteCounts(ids),
    getApprovedCommentCounts(ids),
  ]);

  return (
    <div className="mx-auto max-w-3xl animate-fade-up px-6 py-14">
      <h1 className="font-serif text-4xl font-semibold tracking-tight">{m.title}</h1>
      <div className="mt-6">
        <SearchBox defaultValue={query} large />
      </div>

      {query.length > 0 && query.length < 2 && (
        <p className="mt-8 text-muted">{m.tooShort}</p>
      )}

      {query.length >= 2 && rows.length === 0 && (
        <p className="mt-8 text-muted">{`${m.noResults}“`}{query}”.</p>
      )}

      {rows.length > 0 && (
        <p className="mt-8 text-sm text-muted">
          {rows.length} {plural(rows.length, m.results)}
        </p>
      )}

      <section className="mt-4">
        {rows.map((a) => (
          <ArticleCard
            key={a.id}
            article={a}
            upvotes={upvoteCounts.get(a.id) ?? 0}
            commentCount={commentCounts.get(a.id) ?? 0}
          />
        ))}
      </section>
    </div>
  );
}

export const searchPage: TenantPage<{ query: string }> = {
  Page: SearchPage,
  metadata: async (): Promise<Metadata> => ({ title: m.title }),
};
