import { config } from "@tenant/config";
import { siteUrl } from "@/lib/paths";
import { buildSecurityTxt } from "@/lib/security-txt";

/** GET /.well-known/security.txt (RFC 9116): a quién avisar de un problema de seguridad del sitio */
export function GET() {
  if (!config.security) return new Response("Not found", { status: 404 });
  return new Response(buildSecurityTxt(config.security, siteUrl()), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
