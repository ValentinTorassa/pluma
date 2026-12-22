import { sql } from "drizzle-orm";
import { articles } from "@/db/schema";

/**
 * Los artículos con ese tema tal como está escrito, con espacios, tildes o lo
 * que tenga. El `case` es porque json_each corta la consulta entera si un solo
 * artículo tiene un JSON roto.
 */
export function hasTag(tag: string) {
  return sql`case when json_valid(${articles.tags}) then exists (
    select 1 from json_each(${articles.tags}) where lower(json_each.value) = lower(${tag})
  ) else 0 end`;
}
