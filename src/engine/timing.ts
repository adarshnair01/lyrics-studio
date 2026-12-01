import type { Line, Media, Word } from "../types";

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function makeLine(partial: Partial<Line> & { start: number; end: number }): Line {
  return {
    id: newId(), text: "", original: "", translation: "", words: [],
    span: [partial.start, partial.end], ...partial,
  };
}

/** The line shown at time t (the latest one that has started and not ended). */
export function activeLine(lines: Line[], t: number): Line | null {
  let found: Line | null = null;
  for (const line of lines) {
    if (line.text.trim() && line.start <= t && t < line.end &&
        (!found || line.start >= found.start)) found = line;
  }
  return found;
}

/**
 * When each displayed word should appear. Measured word timings are used when they
 * still match the text (shifted and scaled if the line was retimed); otherwise the
 * line's time is shared out by word length.
 */
export function wordTimes(line: Line, script: "romanized" | "original"): Word[] {
  const shown = script === "original" && line.original ? line.original : line.text;
  const tokens = shown.trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  const length = Math.max(0.05, line.end - line.start);
  if (line.words.length === tokens.length) {
    const [s, e] = line.span;
    const scale = length / Math.max(0.05, e - s);
    const map = (v: number) => clamp(line.start + (v - s) * scale, line.start, line.end);
    return line.words.map((w, i) => ({ text: tokens[i], start: map(w.start), end: map(w.end) }));
  }
  const weights = tokens.map((t) => t.length + 2);
  const total = weights.reduce((a, b) => a + b, 0);
  let at = line.start;
  return tokens.map((text, i) => {
    const d = (length * 0.8 * weights[i]) / total;
    const word = { text, start: at, end: at + d };
    at += d;
    return word;
  });
}

/** Make words appear faster (pace > 1) or slower than sung, without leaving their line. */
export function paceWords(words: Word[], line: Line, pace: number): Word[] {
  if (pace === 1) return words;
  const latest = Math.max(line.start, line.end - 0.15);
  const move = (t: number, hi: number) => clamp(line.start + (t - line.start) / pace, line.start, hi);
  return words.map((w) => ({ text: w.text, start: move(w.start, latest), end: move(w.end, line.end) }));
}

/** Shift every line by `delta` seconds, keeping all of them inside 0..length. */
export function shiftLines(lines: Line[], delta: number, length: number): Line[] {
  if (!lines.length) return lines;
  const first = Math.min(...lines.map((l) => l.start));
  const last = Math.max(...lines.map((l) => l.start));
  const d = clamp(delta, -first, Math.max(0, length - 0.2 - last));
  const move = (t: number) => +(t + d).toFixed(2);
  return lines.map((l) => ({
    ...l, start: move(l.start), end: move(l.end), span: [move(l.span[0]), move(l.span[1])],
    words: l.words.map((w) => ({ ...w, start: move(w.start), end: move(w.end) })),
  }));
}

/** Scene change times: equal parts, optionally nudged onto nearby lyric starts. */
export function sceneStarts(count: number, length: number, lines: Line[], snap: boolean): number[] {
  const starts = [0];
  for (let i = 1; i < count; i++) {
    const even = (i * length) / count;
    let at = even;
    if (snap) {
      const reach = length / count / 2;
      const near = lines
        .map((l) => l.start)
        .filter((s) => Math.abs(s - even) < reach && s > starts[i - 1] + 0.5)
        .sort((a, b) => Math.abs(a - even) - Math.abs(b - even))[0];
      if (near !== undefined) at = near;
    }
    starts.push(at);
  }
  return starts;
}

/** Which frame of a clip to show `local` seconds into a scene lasting `span` seconds. */
export function clipFrame(media: Media, local: number, span: number, mode: "stretch" | "loop"): number {
  const count = media.frames.length;
  if (count <= 1) return 0;
  if (mode === "stretch") {
    return clamp(Math.floor((local / span) * count + 1e-6), 0, count - 1);
  }
  // Ping-pong at real speed so the loop has no jump.
  const fps = count / media.duration;
  const step = Math.floor(local * fps + 1e-6) % (2 * count - 2);
  return step < count ? step : 2 * count - 2 - step;
}

/** Spread pasted lyric lines evenly across the video. */
export function spreadLines(texts: string[], originals: string[], length: number): Line[] {
  const step = length / Math.max(1, texts.length);
  return texts.map((text, i) => makeLine({
    start: +(i * step).toFixed(2), end: +((i + 1) * step).toFixed(2),
    text, original: originals[i] === text ? "" : originals[i],
  }));
}
