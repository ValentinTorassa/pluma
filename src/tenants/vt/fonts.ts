import { IBM_Plex_Mono, Instrument_Sans, Newsreader } from "next/font/google";
import localFont from "next/font/local";

/** Títulos y textos editoriales */
const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
});

/** Texto de interfaz y cuerpo */
const instrumentSans = Instrument_Sans({
  variable: "--font-instrument-sans",
  subsets: ["latin"],
  style: ["normal", "italic"],
});

/** Código */
const plexMono = IBM_Plex_Mono({
  variable: "--font-ibm-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

const geist = localFont({
  src: "./assets/fonts/Geist-Variable.woff2",
  variable: "--font-geist-sans",
  weight: "100 900",
  preload: false,
});

const geistMono = localFont({
  src: "./assets/fonts/GeistMono-Variable.woff2",
  variable: "--font-geist-mono",
  weight: "100 900",
  preload: false,
});

/** Clases con las variables CSS de las fuentes, para el <html> */
export const fontVariables = [newsreader, instrumentSans, plexMono, geist, geistMono].map((font) => font.variable).join(" ");
