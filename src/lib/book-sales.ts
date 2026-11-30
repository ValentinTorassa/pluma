import "server-only";
import { desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { bookConfig, bookExpenses, bookSales, bookStockMoves } from "@/db/schema";
import { DEFAULT_PRICE, DEFAULT_STOCK_ALERT } from "./book-sales-calc";

/**
 * Lectura y escritura del panel de ventas del libro (feature `bookSales`,
 * migración 0013). Solo lo usan /admin/libro y sus server actions, que piden
 * sesión: ninguna página pública lee estas tablas. El link de pago está acá
 * (tabla `book_config`) y no en `settings`, que alimenta el sitio público, ni
 * en el código, que es público.
 */

export type BookConfig = { price: number; paymentLink: string | null; stockAlert: number };

const CONFIG_KEYS = ["price", "paymentLink", "stockAlert"] as const;

export type BookSaleRow = typeof bookSales.$inferSelect;
export type BookMoveRow = typeof bookStockMoves.$inferSelect;
export type BookExpenseRow = typeof bookExpenses.$inferSelect;

export type BookPanelData = {
  config: BookConfig;
  sales: BookSaleRow[];
  moves: BookMoveRow[];
  expenses: BookExpenseRow[];
};

function toInt(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= 0 ? n : fallback;
}

/**
 * Todo lo del panel. `null` si las tablas no existen (falta la migración 0013),
 * para que el admin lo diga en vez de mostrar un panel vacío que parece "sin
 * ventas".
 */
export async function getBookPanelData(): Promise<BookPanelData | null> {
  try {
    const [rows, sales, moves, expenses] = await Promise.all([
      db.select().from(bookConfig).where(inArray(bookConfig.key, [...CONFIG_KEYS])),
      db.select().from(bookSales).orderBy(desc(bookSales.date), desc(bookSales.createdAt)),
      db.select().from(bookStockMoves).orderBy(desc(bookStockMoves.date), desc(bookStockMoves.createdAt)),
      db.select().from(bookExpenses).orderBy(desc(bookExpenses.date), desc(bookExpenses.createdAt)),
    ]);
    const map = new Map(rows.map((r) => [r.key, r.value]));
    return {
      config: {
        price: toInt(map.get("price"), DEFAULT_PRICE),
        paymentLink: map.get("paymentLink") || null,
        stockAlert: toInt(map.get("stockAlert"), DEFAULT_STOCK_ALERT),
      },
      sales,
      moves,
      expenses,
    };
  } catch (err) {
    console.error("[pluma] no se pudieron leer las tablas del libro:", err);
    return null;
  }
}

export async function saveBookConfig(cfg: BookConfig): Promise<void> {
  const entries: [string, string][] = [
    ["price", String(cfg.price)],
    ["paymentLink", cfg.paymentLink ?? ""],
    ["stockAlert", String(cfg.stockAlert)],
  ];
  for (const [key, value] of entries) {
    await db.insert(bookConfig).values({ key, value }).onConflictDoUpdate({ target: bookConfig.key, set: { value } });
  }
}

export async function insertBookSale(row: typeof bookSales.$inferInsert): Promise<void> {
  await db.insert(bookSales).values(row);
}

export async function updateBookSale(
  id: string,
  set: Partial<Pick<BookSaleRow, "status" | "invoiced">>,
): Promise<void> {
  await db.update(bookSales).set(set).where(eq(bookSales.id, id));
}

export async function deleteBookSale(id: string): Promise<void> {
  await db.delete(bookSales).where(eq(bookSales.id, id));
}

export async function insertBookMove(row: typeof bookStockMoves.$inferInsert): Promise<void> {
  await db.insert(bookStockMoves).values(row);
}

export async function deleteBookMove(id: string): Promise<void> {
  await db.delete(bookStockMoves).where(eq(bookStockMoves.id, id));
}

export async function insertBookExpense(row: typeof bookExpenses.$inferInsert): Promise<void> {
  await db.insert(bookExpenses).values(row);
}

export async function updateBookExpense(id: string, set: Partial<Pick<BookExpenseRow, "status">>): Promise<void> {
  await db.update(bookExpenses).set(set).where(eq(bookExpenses.id, id));
}

export async function deleteBookExpense(id: string): Promise<void> {
  await db.delete(bookExpenses).where(eq(bookExpenses.id, id));
}
