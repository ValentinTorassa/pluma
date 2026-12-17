import { desc } from "drizzle-orm";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { config } from "@tenant/config";
import { messages } from "@tenant/messages";
import { deleteBookOrder } from "@/app/admin/actions";
import { ConfirmButton } from "@/components/ConfirmButton";
import { db } from "@/db";
import { bookOrders } from "@/db/schema";
import { isAuthenticated } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };
const PAGE_SIZE = 30;

export default async function BookOrdersPage({ searchParams }: {
  searchParams: Promise<{ page?: string }>;
}) {
  const m = messages.admin.bookOrders;
  if (!config.features.book || !m) notFound();
  if (!(await isAuthenticated())) redirect("/admin/login");
  const requested = Number((await searchParams).page);
  const page = Number.isSafeInteger(requested) && requested > 0 && requested < 100000 ? requested : 1;
  const rows = await db.select().from(bookOrders).orderBy(desc(bookOrders.createdAt), desc(bookOrders.code))
    .limit(PAGE_SIZE + 1).offset((page - 1) * PAGE_SIZE).catch(() => null);
  const date = new Intl.DateTimeFormat(config.locale, {
    dateStyle: "short", timeStyle: "short", timeZone: config.timeZone,
  });
  return (
    <section>
      <h1 className="font-serif text-3xl font-semibold">{m.title}</h1>
      <p className="my-4 text-sm text-muted">{m.intro}</p>
      {!rows ? <p role="alert">{m.unavailable}</p> : rows.length === 0 && <p>{m.empty}</p>}
      {rows?.slice(0, PAGE_SIZE).map((row) => (
        <article key={row.code} className="mb-4 rounded-lg border border-line p-4">
          <h2 className="font-mono font-bold">{row.code}</h2>
          <p className="mb-3 text-sm text-muted">
            {date.format(row.createdAt)} · {row.currency === "usd" ? m.paypal : m.mercadoPago} · {" "}
            {new Intl.NumberFormat(config.locale, { style: "currency", currency: row.currency, currencyDisplay: "code" }).format(row.cents / 100)}
          </p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 text-sm wrap-anywhere">
            <dt>{m.recipient}</dt><dd>{row.name}</dd>
            <dt>{m.email}</dt><dd>{row.email}</dd>
            <dt>{m.payer}</dt><dd>{row.payer ?? row.name}</dd>
          </dl>
          <div className="mt-4 flex flex-wrap gap-5 text-sm">
            <a download={`${row.code}.json`} className="text-accent underline"
              href={`data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(row))}`}>{m.download}</a>
            <form action={deleteBookOrder}>
              <input type="hidden" name="code" value={row.code} />
              <ConfirmButton className="text-red-700" confirmText={m.confirm}>{m.remove}</ConfirmButton>
            </form>
          </div>
        </article>
      ))}
      <div className="flex gap-6">
        {page > 1 && <Link href={`?page=${page - 1}`}>{m.newer}</Link>}
        {rows && rows.length > PAGE_SIZE && <Link href={`?page=${page + 1}`}>{m.older}</Link>}
      </div>
    </section>
  );
}
