import type { LookId } from "../types";

type RGB = [number, number, number];
export interface Look {
  name: string;
  hint: string;
  brush: number;       // painterly smoothing, 0..1
  saturation: number;
  contrast: number;
  shadow: RGB;         // colour mixed into dark areas
  light: RGB;          // colour mixed into bright areas
  tint: number;        // how strongly the two colours apply
  levels: number;      // flat colour steps (0 = off)
  grain: number;
}

export const LOOKS: Record<LookId, Look> = {
  gouache: { name: "Gouache", hint: "Flat, warm brushwork", brush: 1, saturation: 1.16,
    contrast: 1.04, shadow: [0.30, 0.09, 0.10], light: [1.0, 0.86, 0.66], tint: 0.22,
    levels: 14, grain: 1 },
  terracotta: { name: "Terracotta", hint: "Red-ochre evening", brush: 1, saturation: 1.05,
    contrast: 1.08, shadow: [0.32, 0.06, 0.05], light: [1.0, 0.66, 0.38], tint: 0.48,
    levels: 11, grain: 1 },
  chalk: { name: "Pastel chalk", hint: "Soft, dusty and light", brush: 0.75, saturation: 0.82,
    contrast: 0.88, shadow: [0.36, 0.31, 0.50], light: [1.0, 0.93, 0.88], tint: 0.34,
    levels: 18, grain: 1.9 },
  moonlit: { name: "Moonlit", hint: "Blue night", brush: 0.9, saturation: 0.9,
    contrast: 1.06, shadow: [0.03, 0.07, 0.25], light: [0.68, 0.82, 1.0], tint: 0.46,
    levels: 16, grain: 1.1 },
  film: { name: "Soft film", hint: "Photo with grain", brush: 0.12, saturation: 0.96,
    contrast: 1.03, shadow: [0.10, 0.12, 0.16], light: [1.0, 0.93, 0.82], tint: 0.2,
    levels: 0, grain: 1.2 },
  original: { name: "Original", hint: "No colour changes", brush: 0, saturation: 1,
    contrast: 1, shadow: [0, 0, 0], light: [1, 1, 1], tint: 0, levels: 0, grain: 0 },
};
