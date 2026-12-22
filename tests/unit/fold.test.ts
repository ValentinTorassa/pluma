import { describe, expect, it } from "vitest";
import { fold, includesFolded } from "@/lib/fold";

describe("fold", () => {
  it("saca tildes, diéresis y eñes, y pasa a minúsculas", () => {
    expect(fold("Contraseña Pingüino ÁRBOL")).toBe("contrasena pinguino arbol");
  });
});

describe("includesFolded", () => {
  it("encuentra la frase con o sin tildes, de los dos lados", () => {
    expect(includesFolded("La Psicología forense", "psicologia forense")).toBe(true);
    expect(includesFolded("La psicologia forense", "Psicología")).toBe(true);
    expect(includesFolded("La psicología forense", "forense psicología")).toBe(false);
  });

  it("nino encuentra niño, pero año no encuentra humano", () => {
    expect(includesFolded("El niño y la ley", "nino")).toBe(true);
    expect(includesFolded("Un ser humano", "año")).toBe(false);
    expect(includesFolded("Pasó un AÑO", "año")).toBe(true);
    expect(includesFolded("Pasó un an\u0303o", "año")).toBe(true); // la ñ escrita como n + tilde
  });
});
