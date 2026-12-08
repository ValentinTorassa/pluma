import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { ICONS, type IconName } from "@/tenants/vt/components/icons";
import { GENERATED_ICONS } from "@/tenants/vt/components/icons.generated";
import {
  ARTICLE_FALLBACK,
  ARTICLE_RULES,
  SERIES_FALLBACK,
  SERIES_RULES,
  articleIcon,
  seriesIcon,
} from "@/tenants/vt/lib/icons";

const a = (slug: string, tags: string[] = []) => articleIcon({ slug, tags: JSON.stringify(tags) });

/** Una palabra que cumple el patrón: `capa*` → "capa" */
const word = (pattern: string) => pattern.replace(/\*$/, "");

describe("vt: íconos de lo publicado", () => {
  // Slugs de vtsecurity.com.ar/llms.txt al 07/12/2026. Los tags no son públicos:
  // cada uno tiene que resolverse por el slug, con cualquier tag que traiga.
  const published: [string, IconName][] = [
    ["error-502-de-afuera-hacia-adentro", "server"],
    ["standby-de-bash-a-terraform", "cloud"],
    ["jwt-decodificar-no-es-hackear", "ticket"],
    ["oauth-cuando-llama-un-agente", "lock"],
    ["ia-al-frente-de-mi-firewall", "robot"],
    ["allowlist-que-deja-salir-el-env", "env"],
    ["comandle-wordle-de-comandos-linux", "game"],
    ["gitops-desplego-lo-que-decia-git", "git"],
    ["webhook-de-pago-duplicado", "hook"],
    ["que-cuenta-como-experiencia-en-ciberseguridad", "badge"],
    ["address-already-in-use", "plug"],
    ["permisos-chmod-777", "chmod"],
    ["subiste-el-env-a-github", "env"],
  ];

  // Notas con fecha que todavía no salieron
  const coming: [string, IconName][] = [
    ["ufw-deny-docker-publica-el-puerto", "wall"],
    ["driver-de-linux-para-un-deck-usb", "usb"],
    ["tu-monitor-no-puede-vivir-en-el-servidor-que-vigila", "pulse"],
    ["un-secreto-que-se-lee-una-sola-vez", "key"],
    ["cambie-el-sistema-de-una-placa-sin-estar-ahi", "chip"],
    ["como-llega-un-arreglo-de-seguridad-a-debian", "box"],
  ];

  it.each([...published, ...coming])("%s → %s", (slug, icon) => {
    expect(a(slug)).toBe(icon);
    // el slug manda: un tag de otro tema no lo cambia
    expect(a(slug, ["docker", "linux", "seguridad", "apuntes"])).toBe(icon);
  });

  it("de los artículos publicados, ninguno cae en el ícono por defecto", () => {
    for (const [slug] of published) {
      const hit = ARTICLE_RULES.some(([, patterns]) =>
        slug.split("-").some((w) => patterns.some((p) => (p.endsWith("*") ? w.startsWith(word(p)) : w === p))),
      );
      expect(hit, slug).toBe(true);
    }
  });
});

describe("vt: reglas de los íconos", () => {
  it("cada ícono se puede alcanzar con alguna regla", () => {
    const reachable = new Set<IconName>([ARTICLE_FALLBACK, SERIES_FALLBACK]);
    for (const [icon, patterns] of ARTICLE_RULES) {
      if (patterns.some((p) => a(word(p)) === icon)) reachable.add(icon);
    }
    for (const [icon, patterns] of SERIES_RULES) {
      if (patterns.some((p) => seriesIcon({ slug: word(p) }) === icon)) reachable.add(icon);
    }
    expect([...reachable].sort()).toEqual((Object.keys(ICONS) as IconName[]).sort());
  });

  it("ninguna regla queda tapada entera por las anteriores", () => {
    for (const [icon, patterns] of ARTICLE_RULES) {
      expect(patterns.some((p) => a(word(p)) === icon), icon).toBe(true);
    }
  });

  it("los tags deciden cuando el slug no dice nada", () => {
    expect(a("lo-que-aprendi-este-anio", ["Firewall"])).toBe("wall");
    expect(a("lo-que-aprendi-este-anio", ["redes", "linux"])).toBe("nodes");
    expect(a("lo-que-aprendi-este-anio")).toBe("term");
  });
});

describe("vt: íconos generados", () => {
  it("icons.generated.ts es lo que da scripts/vt-icons.mjs", () => {
    const out = execFileSync(process.execPath, ["scripts/vt-icons.mjs", "--check"], { encoding: "utf8" });
    expect(out).toContain("al día");
  });

  it("no pisan a los de la maqueta y tienen las mismas partes", () => {
    const mockup = ["env", "chmod", "readme", "docker", "term", "key", "map", "tree", "git", "clock"];
    for (const name of mockup) expect(Object.keys(GENERATED_ICONS)).not.toContain(name);
    expect(Object.keys(ICONS).slice(0, 10)).toEqual(mockup);

    for (const [name, icon] of Object.entries(GENERATED_ICONS)) {
      expect(icon.rotate, name).toBeGreaterThanOrEqual(-8);
      expect(icon.rotate, name).toBeLessThanOrEqual(6);
      expect(icon.parts.length, name).toBeGreaterThan(0);
      for (const part of icon.parts) {
        expect(part.d, name).toMatch(/^M-?[\d.]+ -?[\d.]+/);
        // un decimal como mucho, como los de la maqueta
        expect(part.d, name).not.toMatch(/\.\d{2}/);
        if ("ground" in part) expect(part.d.endsWith("Z"), name).toBe(true);
        else expect(part.w, name).toBeGreaterThan(1);
      }
    }
  });

  it("todo entra en el viewBox de 64 con el margen que deja la rotación", () => {
    for (const [name, icon] of Object.entries(GENERATED_ICONS)) {
      for (const part of icon.parts) {
        if ("ground" in part) continue;
        // los trazos son solo M, L y Q con coordenadas absolutas
        expect(part.d, name).toMatch(/^[MLQ\d\s.-]+$/);
        for (const v of part.d.match(/-?[\d.]+/g)!.map(Number)) {
          expect(v, name).toBeGreaterThanOrEqual(3);
          expect(v, name).toBeLessThanOrEqual(61);
        }
      }
    }
  });
});
