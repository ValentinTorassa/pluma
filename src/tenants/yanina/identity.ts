import type { TenantIdentity } from "../types";

/**
 * Quién escribe y quién publica, para el JSON-LD (src/lib/structured-data.ts).
 * Sin referencias externas: la persona es la del sitio, con el nombre, el rol y
 * la bio de /admin/configuracion, y es ella quien publica.
 */
export const identity: TenantIdentity = {
  person: null,
  organization: null,
};
