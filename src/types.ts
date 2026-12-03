export interface Word { start: number; end: number; text: string }

export interface Line {
  id: string;
  start: number;
  end: number;
  text: string;
  original: string;
  translation: string;
  words: Word[];
  /** The line's start/end when its word timings were measured. */
  span: [number, number];
}

export interface Media {
  id: string;
  name: string;
  /** The original file, kept so the project can be saved and reopened. */
  file: Blob;
  /** The picture, or the first frame of a short video. */
  image: HTMLImageElement;
  /** Set for a short video: still frames that are stretched over the scene. */
  clip?: { frames: HTMLCanvasElement[]; seconds: number };
  focus: { x: number; y: number };
}

export interface Song {
  id: string;
  name: string;
  file: Blob;
  buffer: AudioBuffer;
  duration: number;
  url: string;
  peaks: number[];
}

export type FormatId = "9:16" | "4:5" | "1:1" | "16:9";
export const FORMATS: Record<FormatId, { width: number; height: number; label: string }> = {
  "9:16": { width: 1080, height: 1920, label: "Reels / Shorts" },
  "4:5": { width: 1080, height: 1350, label: "Feed" },
  "1:1": { width: 1080, height: 1080, label: "Square" },
  "16:9": { width: 1920, height: 1080, label: "YouTube" },
};

export type LookId = "gouache" | "terracotta" | "chalk" | "moonlit" | "film" | "original";
export type Reveal = "write" | "pop" | "fade";
export type EffectId = "petals" | "fireflies" | "dust" | "rain";

export interface Style {
  /** "plain": just the lyrics on one colour; pictures are kept but not drawn. */
  background: "pictures" | "plain";
  bg: string;
  format: FormatId;
  look: LookId;
  paint: number;
  boil: number;
  grain: number;
  fit: "auto" | "crop" | "pad";
  drift: number;
  cutOnLyrics: boolean;
  poseFps: number;
  /** A video clip changes to its next frame every this many poses. */
  clipHold: number;
  output30: boolean;
  font: string;
  ink: string;
  accent: string;
  lyricSize: number;
  lyricY: number;
  reveal: Reveal;
  /** "single": a long lyric plays as one row after another. "block": all rows together. */
  lyricRows: "single" | "block";
  showTranslation: boolean;
  script: "romanized" | "original";
  title: string;
  artist: string;
  titleSeconds: number;
  effects: Record<EffectId, boolean>;
  /** Positions are fractions of the picture they belong to, so steam follows it. */
  steam: { x: number; y: number; media: string }[];
}

export const FONTS = ["Caveat", "Kalam", "Gochi Hand", "Gaegu", "Patrick Hand", "Amatic SC"];

export const DEFAULT_STYLE: Style = {
  background: "pictures", bg: "#111111",
  format: "9:16", look: "gouache", paint: 0.7, boil: 0.5, grain: 0.5, fit: "auto",
  drift: 0.08, cutOnLyrics: true, poseFps: 10, clipHold: 3, output30: true,
  font: "Caveat", ink: "#ffd9a8", accent: "#ff9d76", lyricSize: 96, lyricY: 0.73,
  lyricRows: "single",
  reveal: "write", showTranslation: true, script: "romanized", title: "", artist: "",
  titleSeconds: 2.5,
  effects: { petals: false, fireflies: false, dust: true, rain: false }, steam: [],
};
