import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { cyberMonstersDaily } from "@/db/schema";
import { visitCounters, type CyberMonstersVisit } from "./cybermonsters-event";

/**
 * Suma 1 en el día a cada contador de la visita (`visitCounters`), en un solo
 * viaje a la base: todos o ninguno. Devuelve si quedó registrada y no propaga
 * el error, como `recordComandleEvent`: el deploy puede llegar antes que la
 * migración 0013, y una métrica no tiene que responder error.
 */
export async function recordCyberMonstersVisit(day: string, visit: CyberMonstersVisit): Promise<boolean> {
  const [first, ...rest] = visitCounters(visit).map(({ event, key }) =>
    db
      .insert(cyberMonstersDaily)
      .values({ day, event, key, count: 1 })
      .onConflictDoUpdate({
        target: [cyberMonstersDaily.day, cyberMonstersDaily.event, cyberMonstersDaily.key],
        set: { count: sql`${cyberMonstersDaily.count} + 1` },
      }),
  );
  try {
    await db.batch([first, ...rest]);
    return true;
  } catch (err) {
    console.error("[pluma] no se pudo contar la visita de Cyber Monsters, sigue de largo:", err);
    return false;
  }
}
