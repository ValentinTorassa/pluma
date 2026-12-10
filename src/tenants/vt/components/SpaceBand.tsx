"use client";

import { useEffect, useRef } from "react";
import type { BandLook, SpaceBand as Band } from "../space/band";

/**
 * Tux con casco de astronauta flotando entre puntos, al pie de todas las páginas: pixel art en un
 * canvas, con el mismo motor de los fondos de pantalla (`../space`). El motor va en su propio
 * chunk y se carga recién cuando el pie está cerca; anima solo mientras se ve. Toma el fondo de
 * cada tema, así la franja no tiene borde. Es decorativa: no tiene texto.
 */
const LOOKS = {
  dark: { name: "noche", bg: "#000000" },
  light: { name: "papel", bg: "#fbfbf9" },
} satisfies Record<string, BandLook>;

const look = (): BandLook => (document.documentElement.dataset.theme === "light" ? LOOKS.light : LOOKS.dark);

export function SpaceBand() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let band: Band | null = null;
    let cancelled = false;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        void import("../space/band.js").then(({ mountSpaceBand }) => {
          if (!cancelled) band = mountSpaceBand(canvas, look());
        });
      },
      { rootMargin: "600px 0px" },
    );
    io.observe(canvas);
    // ThemeToggle cambia el tema en <html data-theme>
    const mo = new MutationObserver(() => band?.setPalette(look()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => {
      cancelled = true;
      io.disconnect();
      mo.disconnect();
      band?.destroy();
    };
  }, []);

  return (
    <div className="space-band" aria-hidden="true">
      <canvas ref={canvasRef} />
    </div>
  );
}
