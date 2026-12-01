import { FONTS } from "../types";
import { fontCss } from "./lyrics";

/** Canvas text silently falls back unless fonts are loaded before drawing. */
export async function loadFonts(sample = ""): Promise<void> {
  const text = `Aaé ${sample}`;
  await Promise.all([...FONTS, "Patrick Hand SC"].map((f) =>
    document.fonts.load(fontCss(f, 40), text).catch(() => [])));
}
