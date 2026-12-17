import { config } from "../config";
import { type EbookPurchase, formatPrices } from "../lib/ebook-purchase";
import type { saveBookOrder } from "../lib/save-book-order";
import { copy } from "../messages";
import { BookOrderForm } from "./BookOrderForm";

const m = copy.book.buy;

/** Los links de pago quedan en el servidor hasta guardar la entrega. */
export function BookBuy({ purchase, saveAction }: { purchase: EbookPurchase; saveAction: typeof saveBookOrder }) {
  const prices = formatPrices(purchase, config.locale);
  const options = (["ars", "usd"] as const).flatMap((key) => {
    const option = purchase[key];
    return option ? [{ key, amount: option.price, price: prices[key]! }] : [];
  });
  return (
    <div className="bookbuy">
      <div className="bookbuy-head">
        <h2 className="bookbuy-title">{m.title}</h2>
        <p className="bookbuy-format">{m.format}</p>
      </div>
      <BookOrderForm options={options} saveAction={saveAction} />
    </div>
  );
}
