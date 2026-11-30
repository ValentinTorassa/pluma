import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { config } from "@tenant/config";
import { messages } from "@tenant/messages";
import {
  addBookExpense,
  addBookMove,
  addBookSale,
  markBookExpensePaid,
  removeBookExpense,
  removeBookMove,
  removeBookSale,
  saveBookConfig,
  setBookSaleInvoiced,
  setBookSaleStatus,
} from "@/app/admin/actions";
import { ConfirmButton } from "@/components/ConfirmButton";
import {
  BOOK_CHANNELS,
  EXPENSE_STATUSES,
  MOVE_KINDS,
  SALE_STATUSES,
  saleNet,
  summarize,
  type BookChannelKey,
  type ExpenseStatus,
  type MoveKind,
  type SaleStatus,
} from "@/lib/book-sales-calc";
import { getBookPanelData } from "@/lib/book-sales";
import type { Messages } from "@/tenants/types";

/** Opcional en el contrato: un tenant sin la feature no define estos textos */
const bookMessages = (messages.admin as Messages["admin"]).bookSales;

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: bookMessages?.title,
  robots: { index: false, follow: false },
};

/*
 * Solo clases que el sitio ya usa en otro lado: el CSS de Tailwind es uno para
 * todos los tenants, y yanina tiene que salir idéntica.
 */
const input = "w-full rounded-lg border border-line bg-white px-3 py-2 text-sm outline-none focus:border-accent";
const label = "mb-1 block text-sm font-medium";
const card = "rounded-xl border border-line bg-white p-5";
const button =
  "rounded-full border border-line bg-white px-4 py-2 text-sm transition-colors hover:border-accent hover:text-accent";
const small =
  "rounded-full border border-line px-4 py-1.5 text-xs font-medium transition-colors hover:border-accent hover:text-accent";
const danger =
  "rounded-full border border-line px-4 py-1.5 text-xs font-medium text-red-600 transition-colors hover:border-red-400";
const th = "px-3 py-2";
const td = "px-3 py-2";

/**
 * /admin/libro - ventas, stock, gastos y link de pago del libro (feature
 * `bookSales`). Los datos están en Turso (tablas book_*), detrás del login: el
 * repo es público y acá no hay ningún dato del negocio.
 */
export default async function AdminBookSalesPage({ searchParams }: Props) {
  const m = bookMessages;
  if (!config.features.bookSales || !m) notFound();
  const params = await searchParams;
  const errorCode = typeof params.error === "string" ? params.error : null;
  const error = errorCode && errorCode in m.errors ? m.errors[errorCode as keyof typeof m.errors] : null;
  const saved = params.ok === "1";

  const data = await getBookPanelData();
  const money = new Intl.NumberFormat(config.locale, { style: "currency", currency: "ARS", maximumFractionDigits: 0 });
  const number = new Intl.NumberFormat(config.locale);
  // YYYY-MM-DD de hoy en la zona del sitio, para los campos de fecha
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: config.timeZone }).format(new Date());
  const shortDate = new Intl.DateTimeFormat(config.locale, { dateStyle: "short", timeZone: "UTC" });
  const fmtDate = (d: string) => shortDate.format(new Date(`${d}T12:00:00Z`));

  return (
    <div>
      <h1 className="font-serif text-3xl font-semibold">{m.title}</h1>
      <p className="mt-2 mb-6 text-sm text-muted">{m.intro}</p>
      {error ? <p className="mb-6 text-sm font-medium text-red-700">{error}</p> : null}
      {saved ? <p className="mb-6 text-sm font-medium text-green-700">{m.saved}</p> : null}

      {data === null ? (
        <p className="rounded-xl border border-dashed border-line p-10 text-center text-red-700">{m.missingTable}</p>
      ) : (
        (() => {
          const s = summarize(data.sales, data.moves, data.expenses);
          const stats: [string, string][] = [
            [m.summary.stock, number.format(s.stock)],
            [m.summary.consigned, number.format(s.consigned)],
            [m.summary.soldPaper, number.format(s.soldPaper)],
            [m.summary.soldDigital, number.format(s.soldDigital)],
            [m.summary.givenAway, number.format(s.givenAway)],
            [m.summary.net, money.format(s.net)],
            [m.summary.expensesPaid, money.format(s.expensesPaid)],
            [m.summary.expensesPlanned, money.format(s.expensesPlanned)],
            [m.summary.result, money.format(s.result)],
          ];
          const channelName = (key: string) => m.channels[key as BookChannelKey] ?? key;
          return (
            <div className="space-y-6">
              {/* Resumen */}
              <section className={card}>
                <h2 className="mb-4 text-lg font-semibold">{m.summary.title}</h2>
                <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
                  {stats.map(([name, value]) => (
                    <div key={name}>
                      <p className="text-xs uppercase tracking-wider text-muted">{name}</p>
                      <p className="text-2xl font-semibold tabular-nums">{value}</p>
                    </div>
                  ))}
                </div>
                <p className="mt-4 text-xs text-muted">{m.summary.resultHint}</p>
                {s.printed > 0 && s.stock <= data.config.stockAlert ? (
                  <p className="mt-2 text-sm font-medium text-red-700">{m.summary.lowStock}</p>
                ) : null}
                {s.toShip > 0 ? (
                  <p className="mt-2 text-sm">
                    {m.summary.toShip}
                    {s.toShip}
                  </p>
                ) : null}
                {s.toInvoice > 0 ? (
                  <p className="mt-2 text-sm">
                    {m.summary.toInvoice}
                    {s.toInvoice}
                  </p>
                ) : null}
              </section>

              {/* Por canal */}
              <section className={card}>
                <h2 className="mb-4 text-lg font-semibold">{m.byChannel.title}</h2>
                {s.byChannel.length === 0 ? (
                  <p className="text-sm text-muted">{m.byChannel.empty}</p>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="border-b border-line text-left text-xs uppercase tracking-wider text-muted">
                      <tr>
                        <th className={th}>{m.byChannel.channel}</th>
                        <th className={`${th} text-right`}>{m.byChannel.books}</th>
                        <th className={`${th} text-right`}>{m.byChannel.net}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {s.byChannel.map((c) => (
                        <tr key={c.key}>
                          <td className={td}>{channelName(c.key)}</td>
                          <td className={`${td} text-right tabular-nums`}>{c.books}</td>
                          <td className={`${td} text-right tabular-nums`}>{money.format(c.net)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>

              {/* Precio y link de pago */}
              <section className={card}>
                <h2 className="mb-1 text-lg font-semibold">{m.config.title}</h2>
                <p className="mb-4 text-xs text-muted">{m.config.intro}</p>
                <p className="mb-4 text-sm">
                  {data.config.paymentLink ? (
                    <a
                      href={data.config.paymentLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono text-xs text-accent"
                    >
                      {data.config.paymentLink}
                    </a>
                  ) : (
                    <span className="text-muted">{m.config.paymentLinkEmpty}</span>
                  )}
                </p>
                <form action={saveBookConfig} className="grid gap-4 md:grid-cols-3">
                  <div>
                    <label className={label} htmlFor="price">
                      {m.config.price}
                    </label>
                    <input id="price" name="price" inputMode="numeric" required className={input} defaultValue={data.config.price} />
                  </div>
                  <div>
                    <label className={label} htmlFor="paymentLink">
                      {m.config.paymentLink}
                    </label>
                    <input
                      id="paymentLink"
                      name="paymentLink"
                      type="url"
                      autoComplete="off"
                      placeholder="https://mpago.la/…"
                      className={input}
                      defaultValue={data.config.paymentLink ?? ""}
                    />
                    <p className="text-xs text-muted">{m.config.paymentLinkHint}</p>
                  </div>
                  <div>
                    <label className={label} htmlFor="stockAlert">
                      {m.config.stockAlert}
                    </label>
                    <input id="stockAlert" name="stockAlert" inputMode="numeric" className={input} defaultValue={data.config.stockAlert} />
                  </div>
                  <div>
                    <button type="submit" className={button}>
                      {m.config.save}
                    </button>
                  </div>
                </form>
              </section>

              {/* Nueva venta */}
              <section className={card}>
                <h2 className="mb-1 text-lg font-semibold">{m.sale.title}</h2>
                <p className="mb-4 text-xs text-muted">{m.sale.defaultsHint}</p>
                <form action={addBookSale} className="grid gap-4 md:grid-cols-3">
                  <div>
                    <label className={label} htmlFor="sale-date">{m.sale.date}</label>
                    <input id="sale-date" name="date" type="date" required className={input} defaultValue={today} />
                  </div>
                  <div>
                    <label className={label} htmlFor="sale-channel">{m.sale.channel}</label>
                    <select id="sale-channel" name="channel" required className={input} defaultValue="directa">
                      {BOOK_CHANNELS.map((c) => (
                        <option key={c.key} value={c.key}>
                          {m.channels[c.key]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={label} htmlFor="sale-status">{m.sale.status}</label>
                    <select id="sale-status" name="status" className={input} defaultValue="pagada">
                      {SALE_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {m.saleStatuses[st]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={label} htmlFor="sale-quantity">{m.sale.quantity}</label>
                    <input id="sale-quantity" name="quantity" inputMode="numeric" required className={input} defaultValue={1} />
                  </div>
                  <div>
                    <label className={label} htmlFor="sale-price">{m.sale.unitPrice}</label>
                    <input id="sale-price" name="unitPrice" inputMode="numeric" required className={input} defaultValue={data.config.price} />
                  </div>
                  <div>
                    <label className={label} htmlFor="sale-commission">{m.sale.commission}</label>
                    <input id="sale-commission" name="commission" inputMode="numeric" className={input} />
                  </div>
                  <div>
                    <label className={label} htmlFor="sale-shipping">{m.sale.shipping}</label>
                    <input id="sale-shipping" name="shipping" inputMode="numeric" className={input} />
                  </div>
                  <div>
                    <label className={label} htmlFor="sale-packaging">{m.sale.packaging}</label>
                    <input id="sale-packaging" name="packaging" inputMode="numeric" className={input} />
                  </div>
                  <div>
                    <label className={label} htmlFor="sale-ref">{m.sale.ref}</label>
                    <input id="sale-ref" name="ref" className={input} />
                  </div>
                  <div>
                    <label className={label} htmlFor="sale-customer">{m.sale.customer}</label>
                    <input id="sale-customer" name="customer" autoComplete="off" className={input} />
                  </div>
                  <div>
                    <label className={label} htmlFor="sale-contact">{m.sale.contact}</label>
                    <input id="sale-contact" name="contact" autoComplete="off" className={input} />
                  </div>
                  <div>
                    <label className={label} htmlFor="sale-notes">{m.sale.notes}</label>
                    <input id="sale-notes" name="notes" className={input} />
                  </div>
                  <div className="flex items-center gap-2">
                    <input id="sale-invoiced" name="invoiced" type="checkbox" />
                    <label className="text-sm" htmlFor="sale-invoiced">{m.sale.invoiced}</label>
                  </div>
                  <div>
                    <button type="submit" className={button}>
                      {m.sale.add}
                    </button>
                  </div>
                </form>
              </section>

              {/* Ventas */}
              <section className={card}>
                <h2 className="mb-4 text-lg font-semibold">{m.sale.listTitle}</h2>
                {data.sales.length === 0 ? (
                  <p className="text-sm text-muted">{m.sale.empty}</p>
                ) : (
                  <div className="overflow-hidden">
                    <table className="w-full text-sm">
                      <thead className="border-b border-line text-left text-xs uppercase tracking-wider text-muted">
                        <tr>
                          <th className={th}>{m.sale.date}</th>
                          <th className={th}>{m.sale.channel}</th>
                          <th className={`${th} text-right`}>{m.sale.quantity}</th>
                          <th className={`${th} text-right`}>{m.sale.net}</th>
                          <th className={th}>{m.sale.customer}</th>
                          <th className={th}>{m.sale.status}</th>
                          <th className={th}>{m.sale.invoiced}</th>
                          <th className={th} />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {data.sales.map((sale) => (
                          <tr key={sale.id}>
                            <td className={`${td} text-xs`}>{fmtDate(sale.date)}</td>
                            <td className={td}>{channelName(sale.channel)}</td>
                            <td className={`${td} text-right tabular-nums`}>{sale.quantity}</td>
                            <td className={`${td} text-right tabular-nums`}>{money.format(saleNet(sale))}</td>
                            <td className={`${td} max-w-xs truncate text-xs`} title={[sale.customer, sale.contact, sale.ref, sale.notes].filter(Boolean).join(" · ")}>
                              {sale.customer ?? ""}
                            </td>
                            <td className={td}>
                              <form action={setBookSaleStatus} className="flex items-center gap-2">
                                <input type="hidden" name="id" value={sale.id} />
                                <select name="status" defaultValue={sale.status} className={input}>
                                  {SALE_STATUSES.map((st) => (
                                    <option key={st} value={st}>
                                      {m.saleStatuses[st as SaleStatus]}
                                    </option>
                                  ))}
                                </select>
                                <button type="submit" className={small}>
                                  {m.config.save}
                                </button>
                              </form>
                            </td>
                            <td className={td}>
                              <form action={setBookSaleInvoiced}>
                                <input type="hidden" name="id" value={sale.id} />
                                <input type="hidden" name="invoiced" value={sale.invoiced ? "0" : "1"} />
                                <button type="submit" className={small}>
                                  {sale.invoiced ? m.sale.markNotInvoiced : m.sale.markInvoiced}
                                </button>
                              </form>
                            </td>
                            <td className={`${td} text-right`}>
                              <form action={removeBookSale}>
                                <input type="hidden" name="id" value={sale.id} />
                                <ConfirmButton confirmText={m.removeConfirm} className={danger}>
                                  {m.remove}
                                </ConfirmButton>
                              </form>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* Stock */}
              <section className={card}>
                <h2 className="mb-4 text-lg font-semibold">{m.move.title}</h2>
                <form action={addBookMove} className="grid gap-4 md:grid-cols-3">
                  <div>
                    <label className={label} htmlFor="move-date">{m.move.date}</label>
                    <input id="move-date" name="date" type="date" required className={input} defaultValue={today} />
                  </div>
                  <div>
                    <label className={label} htmlFor="move-kind">{m.move.kind}</label>
                    <select id="move-kind" name="kind" required className={input} defaultValue="tirada">
                      {Object.keys(MOVE_KINDS).map((k) => (
                        <option key={k} value={k}>
                          {m.moveKinds[k as MoveKind]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={label} htmlFor="move-quantity">{m.move.quantity}</label>
                    <input id="move-quantity" name="quantity" inputMode="numeric" required className={input} />
                  </div>
                  <div>
                    <label className={label} htmlFor="move-cost">{m.move.cost}</label>
                    <input id="move-cost" name="cost" inputMode="numeric" className={input} />
                  </div>
                  <div>
                    <label className={label} htmlFor="move-destination">{m.move.destination}</label>
                    <input id="move-destination" name="destination" className={input} />
                  </div>
                  <div>
                    <label className={label} htmlFor="move-notes">{m.move.notes}</label>
                    <input id="move-notes" name="notes" className={input} />
                  </div>
                  <div>
                    <button type="submit" className={button}>
                      {m.move.add}
                    </button>
                  </div>
                </form>

                <h3 className="mt-8 mb-4 text-sm font-semibold">{m.move.listTitle}</h3>
                {data.moves.length === 0 ? (
                  <p className="text-sm text-muted">{m.move.empty}</p>
                ) : (
                  <table className="w-full text-sm">
                    <tbody className="divide-y divide-line">
                      {data.moves.map((mv) => (
                        <tr key={mv.id}>
                          <td className={`${td} text-xs`}>{fmtDate(mv.date)}</td>
                          <td className={td}>{m.moveKinds[mv.kind as MoveKind] ?? mv.kind}</td>
                          <td className={`${td} text-right tabular-nums`}>{mv.quantity}</td>
                          <td className={`${td} max-w-xs truncate text-xs`} title={[mv.destination, mv.notes].filter(Boolean).join(" · ")}>
                            {mv.destination ?? ""}
                          </td>
                          <td className={`${td} text-right tabular-nums`}>{mv.cost ? money.format(mv.cost) : ""}</td>
                          <td className={`${td} text-right`}>
                            <form action={removeBookMove}>
                              <input type="hidden" name="id" value={mv.id} />
                              <ConfirmButton confirmText={m.removeConfirm} className={danger}>
                                {m.remove}
                              </ConfirmButton>
                            </form>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>

              {/* Gastos */}
              <section className={card}>
                <h2 className="mb-4 text-lg font-semibold">{m.expense.title}</h2>
                <form action={addBookExpense} className="grid gap-4 md:grid-cols-3">
                  <div>
                    <label className={label} htmlFor="expense-date">{m.expense.date}</label>
                    <input id="expense-date" name="date" type="date" required className={input} defaultValue={today} />
                  </div>
                  <div>
                    <label className={label} htmlFor="expense-concept">{m.expense.concept}</label>
                    <input id="expense-concept" name="concept" required className={input} />
                  </div>
                  <div>
                    <label className={label} htmlFor="expense-amount">{m.expense.amount}</label>
                    <input id="expense-amount" name="amount" inputMode="numeric" required className={input} />
                  </div>
                  <div>
                    <label className={label} htmlFor="expense-category">{m.expense.category}</label>
                    <input id="expense-category" name="category" className={input} />
                  </div>
                  <div>
                    <label className={label} htmlFor="expense-status">{m.expense.status}</label>
                    <select id="expense-status" name="status" className={input} defaultValue="previsto">
                      {EXPENSE_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {m.expenseStatuses[st]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={label} htmlFor="expense-notes">{m.expense.notes}</label>
                    <input id="expense-notes" name="notes" className={input} />
                  </div>
                  <div>
                    <button type="submit" className={button}>
                      {m.expense.add}
                    </button>
                  </div>
                </form>

                <h3 className="mt-8 mb-4 text-sm font-semibold">{m.expense.listTitle}</h3>
                {data.expenses.length === 0 ? (
                  <p className="text-sm text-muted">{m.expense.empty}</p>
                ) : (
                  <table className="w-full text-sm">
                    <tbody className="divide-y divide-line">
                      {data.expenses.map((ex) => (
                        <tr key={ex.id}>
                          <td className={`${td} text-xs`}>{fmtDate(ex.date)}</td>
                          <td className={`${td} max-w-xs truncate`} title={[ex.category, ex.notes].filter(Boolean).join(" · ")}>
                            {ex.concept}
                          </td>
                          <td className={`${td} text-right tabular-nums`}>{money.format(ex.amount)}</td>
                          <td className={`${td} text-xs`}>{m.expenseStatuses[ex.status as ExpenseStatus] ?? ex.status}</td>
                          <td className={`${td} text-right`}>
                            <div className="flex items-center gap-2">
                              {ex.status !== "pagado" ? (
                                <form action={markBookExpensePaid}>
                                  <input type="hidden" name="id" value={ex.id} />
                                  <button type="submit" className={small}>
                                    {m.expense.markPaid}
                                  </button>
                                </form>
                              ) : null}
                              <form action={removeBookExpense}>
                                <input type="hidden" name="id" value={ex.id} />
                                <ConfirmButton confirmText={m.removeConfirm} className={danger}>
                                  {m.remove}
                                </ConfirmButton>
                              </form>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>
            </div>
          );
        })()
      )}
    </div>
  );
}
