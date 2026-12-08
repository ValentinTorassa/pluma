/**
 * El texto de /.well-known/security.txt (RFC 9116): a quién avisar de un
 * problema de seguridad del sitio, hasta cuándo vale y en qué idiomas.
 */
export type SecurityTxt = { contact: string; expires: string; preferredLanguages: string };

export function buildSecurityTxt(security: SecurityTxt, site: string): string {
  return [
    `Contact: ${security.contact}`,
    `Expires: ${security.expires}`,
    `Preferred-Languages: ${security.preferredLanguages}`,
    `Canonical: ${site.replace(/\/+$/, "")}/.well-known/security.txt`,
    "",
  ].join("\n");
}
