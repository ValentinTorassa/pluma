import { describe, expect, it } from "vitest";
import { buildSecurityTxt } from "@/lib/security-txt";
import { config as vt } from "@/tenants/vt/config";
import { config as yanina } from "@/tenants/yanina/config";

const DAY = 24 * 60 * 60 * 1000;

describe("security.txt", () => {
  it("lleva los campos de RFC 9116 y un Canonical en el sitio", () => {
    const txt = buildSecurityTxt(
      { contact: "mailto:security@example.com", expires: "2027-12-01T03:00:00.000Z", preferredLanguages: "es, en" },
      "https://example.com/",
    );
    expect(txt).toBe(
      [
        "Contact: mailto:security@example.com",
        "Expires: 2027-12-01T03:00:00.000Z",
        "Preferred-Languages: es, en",
        "Canonical: https://example.com/.well-known/security.txt",
        "",
      ].join("\n"),
    );
  });

  it("vt: el contacto es un mail de su dominio y Expires vale por menos de un año", () => {
    expect(vt.features.securityTxt).toBe(true);
    const s = vt.security;
    expect(s).not.toBeNull();
    if (!s) return;
    expect(s.contact).toBe("mailto:security@vtsecurity.com.ar");
    expect(s.expires).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    const left = Date.parse(s.expires) - Date.now();
    expect(left, "security.txt venció: renová `security.expires` en src/tenants/vt/config.ts").toBeGreaterThan(0);
    expect(left, "RFC 9116 recomienda que Expires esté a menos de un año").toBeLessThan(366 * DAY);
  });

  it("yanina no publica el archivo", () => {
    expect(yanina.features.securityTxt).toBe(false);
    expect(yanina.security).toBeNull();
  });
});
