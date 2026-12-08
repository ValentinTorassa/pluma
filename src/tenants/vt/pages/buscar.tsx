import type { Metadata } from "next";
import Link from "next/link";
import { getAllPublishedArticles } from "@/lib/data";
import type { TenantPage } from "../../types";
import { MIN_QUERY, searchArticles, searchWords } from "../lib/search";
import { copy, messages } from "../messages";
import { ArticleCard } from "../slots/ArticleCard";

const m = copy.search;

/**
 * Buscar: el campo arriba (con el foco puesto si se llega sin búsqueda, como
 * desde la lupa del header), los resultados con la misma fila que la lista
 * de la home y, al final, el archivo como la otra forma de encontrar algo.
 */
async function SearchPage({ query }: { query: string }) {
  const q = query.trim();
  const all = await getAllPublishedArticles();
  const searched = searchWords(q).join(" ").length >= MIN_QUERY;
  const results = searched ? searchArticles(all, q) : [];

  const archive = all.length > 0 && (
    <Link className="textlink" href="/archivo">
      {copy.home.allArticles(all.length)}
      <span aria-hidden="true">{" →"}</span>
    </Link>
  );

  return (
    <div className="site">
      <div className="col page search">
        <h1 className="t-display">{m.title}</h1>
        <form className="searchform" action="/buscar" role="search">
          <label className="vh" htmlFor="q">
            {m.label}
          </label>
          <input
            className="input"
            id="q"
            name="q"
            type="search"
            defaultValue={q}
            placeholder={m.placeholder}
            autoComplete="off"
            enterKeyHint="search"
            autoFocus={!q}
          />
          <button className="btn" type="submit">
            {m.submit}
          </button>
        </form>

        {!q && all.length > 0 && <p className="fig-note">{m.scope(all.length)}</p>}
        {q && !searched && <p className="fig-note">{messages.search.tooShort}</p>}

        {searched && (
          <section className="sec" aria-labelledby="results-h">
            {/* Sin la línea de «Lo último»: el borde de la primera fila ya separa */}
            <div className="sec-head">
              <h2 className="eyebrow" id="results-h">
                {results.length > 0 ? m.results(results.length, q) : m.none(q)}
              </h2>
            </div>
            {results.length > 0 ? (
              <>
                <ul className="posts">
                  {results.map((a) => (
                    <ArticleCard key={a.id} article={a} upvotes={0} commentCount={0} />
                  ))}
                </ul>
                {archive && <p className="posts-more">{archive}</p>}
              </>
            ) : (
              <p className="search-help">{m.noneHelp}</p>
            )}
          </section>
        )}

        {/* Sin resultados en la lista, el archivo va aparte, con su propia línea */}
        {results.length === 0 && archive && <p className="search-archive">{archive}</p>}
      </div>
    </div>
  );
}

export const searchPage: TenantPage<{ query: string }> = {
  Page: SearchPage,
  metadata: async ({ query }): Promise<Metadata> => {
    const q = query.trim();
    // Una página por búsqueda no tiene que quedar en los buscadores; la de /buscar sola, sí
    return q
      ? { title: `${m.title}: ${q.slice(0, 60)}`, robots: { index: false, follow: true } }
      : { title: m.title };
  },
};
