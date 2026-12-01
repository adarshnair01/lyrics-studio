/** Breaking a long lyric into short lines that take turns on screen. */
import type { Line, Word } from "../types";
import { clamp } from "./timing";

const MIN_SECONDS = 0.6;

/**
 * Split words (given by width) into `count` rows of similar length, none wider than
 * `maxWidth`, so no single word is left stranded. Returns the word count of each row.
 */
export function balanceRows(widths: number[], space: number, maxWidth: number, count: number): number[] {
  const n = widths.length;
  const rows = Math.max(1, Math.min(count, n));
  // best[r][i]: lowest cost of putting the first i words into r rows.
  const best = Array.from({ length: rows + 1 }, () => new Array<number>(n + 1).fill(Infinity));
  const from = Array.from({ length: rows + 1 }, () => new Array<number>(n + 1).fill(0));
  best[0][0] = 0;
  for (let r = 1; r <= rows; r++) {
    for (let i = r; i <= n; i++) {
      let width = -space;
      for (let j = i - 1; j >= r - 1; j--) {
        width += widths[j] + space;
        if (width > maxWidth && j < i - 1) break;
        const cost = best[r - 1][j] + width * width;
        if (cost < best[r][i]) {
          best[r][i] = cost;
          from[r][i] = j;
        }
      }
    }
  }
  if (!Number.isFinite(best[rows][n])) {
    // The words cannot fit in this many rows; use one more.
    return rows < n ? balanceRows(widths, space, maxWidth, rows + 1) : widths.map(() => 1);
  }
  const sizes: number[] = [];
  for (let r = rows, i = n; r > 0; i = from[r][i], r--) sizes.unshift(i - from[r][i]);
  return sizes;
}

/**
 * The words of the short line showing at time `t`. Each takes over when its first word
 * is sung, but stays long enough to be read.
 */
export function currentPiece(words: Word[], sizes: number[], line: Line, t: number): Word[] {
  const pieces: Word[][] = [];
  for (let i = 0, at = 0; i < sizes.length; at += sizes[i++]) pieces.push(words.slice(at, at + sizes[i]));
  const shortest = Math.min(MIN_SECONDS, (line.end - line.start) / pieces.length);
  const starts = pieces.map((p, i) => (i ? p[0].start : line.start));
  for (let i = 1; i < starts.length; i++) starts[i] = Math.max(starts[i], starts[i - 1] + shortest);
  for (let i = starts.length - 1; i > 0; i--) {
    starts[i] = Math.min(starts[i], line.end - (starts.length - i) * shortest);
  }
  let now = starts.length - 1;
  while (now > 0 && t < starts[now] - 1e-6) now--;
  const from = starts[now];
  const to = starts[now + 1] ?? line.end;
  // Every word must appear while its own short line is still on screen.
  return pieces[now].map((word) => {
    const start = clamp(word.start, from, Math.max(from, to - 0.25));
    return { text: word.text, start, end: clamp(word.end, start, to) };
  });
}
