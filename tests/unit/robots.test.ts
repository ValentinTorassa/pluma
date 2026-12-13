import { afterEach, describe, expect, it, vi } from "vitest";
import { config as vt } from "@/tenants/vt/config";
import { config as yanina } from "@/tenants/yanina/config";

/** /robots.txt del tenant dado (src/app/robots.ts lee `@tenant/config`) */
async function robotsFor(config: typeof vt | typeof yanina) {
  vi.resetModules();
  vi.doMock("@tenant/config", () => ({ config }));
  const { default: robots } = await import("@/app/robots");
  return robots();
}

describe("/robots.txt", () => {
  afterEach(() => {
    vi.doUnmock("@tenant/config");
    delete process.env.NEXT_PUBLIC_SITE_URL;
  });

  it("vt declara Content-Signal y conserva los Disallow", async () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://vtsecurity.com.ar";
    expect(await robotsFor(vt)).toEqual({
      rules: [
        {
          userAgent: "*",
          allow: "/",
          disallow: ["/admin", "/api"],
          other: { "Content-Signal": "search=yes, ai-input=yes, ai-train=yes" },
        },
      ],
      sitemap: "https://vtsecurity.com.ar/sitemap.xml",
    });
  });

  it("yanina queda como estaba: sin Content-Signal", async () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://yaninacolombero.com";
    expect(await robotsFor(yanina)).toEqual({
      rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/api"] }],
      sitemap: "https://yaninacolombero.com/sitemap.xml",
    });
  });
});
