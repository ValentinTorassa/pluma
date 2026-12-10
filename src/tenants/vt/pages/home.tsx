import Link from "next/link";
import { figureNames } from "@/lib/content/directives";
import { getArchiveMonths } from "@/lib/data";
import { plural } from "@/lib/format";
import { getLatestPosts } from "@/lib/issues";
import { getSeriesContext, getSeriesList } from "@/lib/series";
import { getSiteSettings } from "@/lib/settings";
import { readingMinutes } from "@/lib/tags";
import type { SearchParams, TenantPage } from "../../types";
import { BookPromo } from "../components/BookPromo";
import { FigureSlot, hasMiniFigure } from "../components/FigureSlot";
import { Icon } from "../components/Icon";
import { JsonLd } from "../components/JsonLd";
import { NewsletterForm } from "../components/NewsletterForm";
import { SeriesList } from "../components/SeriesList";
import { config } from "../config";
import { isoDate, shortDate } from "../lib/dates";
import { articleIcon } from "../lib/icons";
import { inlineCode, plainText } from "../lib/inline";
import { alternates, organizationJsonLd } from "../lib/seo";
import { copy, messages } from "../messages";
import { ArticleCard } from "../slots/ArticleCard";
import { HomeHero } from "../slots/HomeHero";

const m = copy.home;

/** "Lo último" + la lista corta de artículos, como en la maqueta */
const HOME_POSTS = 7;

async function HomePage() {
  const [site, posts, seriesList, months] = await Promise.all([
    getSiteSettings(),
    getLatestPosts(HOME_POSTS),
    config.features.series ? getSeriesList() : Promise.resolve([]),
    getArchiveMonths(),
  ]);
  const [latest, ...rest] = posts;
  /** Todo lo publicado: si es más que lo de la home, la lista termina con el link al archivo */
  const total = months.reduce((sum, mo) => sum + mo.count, 0);
  const context = latest ? await getSeriesContext(latest) : null;
  const latestFigures = latest ? figureNames(latest.content) : [];
  const latestMini = latestFigures.find(hasMiniFigure);
  const latestDate = latest ? (latest.publishedAt ?? latest.createdAt) : null;

  return (
    <div className="site">
      <div className="home col">
        <HomeHero site={site} />

        {!latest && (
          <section className="sec">
            <p className="muted">{messages.home.empty}</p>
          </section>
        )}

        {latest && latestDate && (
          <section className="sec latest-section" aria-labelledby="latest-h">
            <div className="sec-head latest-head">
              <h2 className="eyebrow" id="latest-h">
                {m.latest}
              </h2>
              <time className="latest-date" dateTime={isoDate(latestDate)}>
                {shortDate(latestDate)}
              </time>
            </div>
            <article className="latest">
              <div className="latest-meta">
                <Icon name={articleIcon(latest)} />
                <div>
                  {context && (
                    <p className="eyebrow">
                      {context.series.title}
                      {` · ${copy.article.part} ${context.part} ${copy.article.of} ${context.total}`}
                    </p>
                  )}
                  <h3>
                    <Link href={`/articulo/${latest.slug}`}>{latest.title}</Link>
                  </h3>
                </div>
              </div>
              {latest.excerpt && <p className="lede">{inlineCode(latest.excerpt)}</p>}
              {latestMini && (
                <Link
                  className="latest-fig"
                  href={`/articulo/${latest.slug}`}
                  aria-label={`${m.read}${latest.title}`}
                >
                  <FigureSlot name={latestMini} variant="mini" />
                </Link>
              )}
              <div className="latest-foot">
                <Link className="latest-read" href={`/articulo/${latest.slug}`}>
                  {m.readLatest}
                  <span className="vh">{`: ${latest.title}`}</span>
                  <span aria-hidden="true">{" →"}</span>
                </Link>
                <p className="fig-note tnum">
                  {`${readingMinutes(`${latest.excerpt} ${latest.content}`)} ${copy.article.min}`}
                  {latestFigures.length > 0 &&
                    ` · ${latestFigures.length} ${plural(latestFigures.length, m.figures)}`}
                </p>
              </div>
            </article>
          </section>
        )}

        {/* Lo último va primero, para que al entrar ya haya un artículo a mano; el libro, justo después */}
        {config.features.book && <BookPromo />}

        {rest.length > 0 && (
          <section className="sec" aria-labelledby="posts-h">
            <div className="sec-head">
              <h2 className="t-h2" id="posts-h">
                {m.articles}
              </h2>
              {config.features.rss && <a href="/feed.xml">{m.rss}</a>}
            </div>
            <ul className="posts">
              {rest.map((a) => (
                <ArticleCard key={a.id} article={a} upvotes={0} commentCount={0} />
              ))}
            </ul>
            {total > posts.length && (
              <p className="posts-more">
                <Link className="textlink" href="/archivo">
                  {m.allArticles(total)}
                  <span aria-hidden="true">{" →"}</span>
                </Link>
              </p>
            )}
          </section>
        )}

        {seriesList.length > 0 && (
          <section className="sec" aria-labelledby="series-h">
            <div className="sec-head">
              <h2 className="t-h2" id="series-h">
                {m.series}
              </h2>
            </div>
            <SeriesList items={seriesList} />
          </section>
        )}

        {config.features.newsletter && (
          <section className="sec" aria-label={copy.newsletter.section}>
            <NewsletterForm
              id="nl-home"
              lead={
                <>
                  <b>{copy.newsletter.homeStrong}</b>
                  {copy.newsletter.homeLead}
                </>
              }
            />
          </section>
        )}
      </div>
      <JsonLd data={organizationJsonLd()} />
    </div>
  );
}

export const homePage: TenantPage<{ searchParams: SearchParams }> = {
  Page: HomePage,
  metadata: async () => {
    const site = await getSiteSettings();
    return {
      title: { absolute: `${config.siteName} ${copy.brandSuffix} - ${site.authorName}` },
      description: plainText(site.siteDescription),
      alternates: alternates("/"),
    };
  },
};
