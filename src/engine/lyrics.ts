import type { Line, Style, Word } from "../types";
import { hash } from "./random";
import { balanceRows, currentPiece } from "./pieces";
import { clamp, paceWords, wordTimes } from "./timing";

type Ctx = CanvasRenderingContext2D;
interface Placed extends Word { x: number; y: number; width: number }

export const fontCss = (family: string, size: number) =>
  `${family === "Gochi Hand" || family.startsWith("Patrick") ? 400 : 700} ${size}px "${family}", "Kalam", cursive, sans-serif`;

/** Centre words into rows no wider than 85% of the frame, shrinking if needed. */
export function layoutWords(ctx: Ctx, words: Word[], family: string, size: number,
                            maxWidth: number, maxRows = 3) {
  for (;;) {
    ctx.font = fontCss(family, size);
    const space = ctx.measureText(" ").width + size * 0.04;
    const rows: { items: Placed[]; width: number }[] = [];
    let widest = 0;
    for (const word of words) {
      const width = ctx.measureText(word.text).width;
      widest = Math.max(widest, width);
      let row = rows[rows.length - 1];
      if (!row || row.width + space + width > maxWidth) {
        row = { items: [], width: -space };
        rows.push(row);
      }
      row.items.push({ ...word, x: row.width + space, y: 0, width });
      row.width += space + width;
    }
    if ((rows.length <= maxRows && widest <= maxWidth) || size <= 18) {
      return { rows, size };
    }
    size *= 0.92;
  }
}

function inked(ctx: Ctx, text: string, x: number, y: number, size: number, fill: string) {
  ctx.lineJoin = "round";
  ctx.shadowColor = "rgba(25,8,4,0.85)";
  ctx.shadowBlur = size * 0.2;
  ctx.shadowOffsetY = size * 0.05;
  ctx.strokeStyle = "rgba(40,14,8,0.78)";
  ctx.lineWidth = size * 0.09;
  ctx.strokeText(text, x, y);
  ctx.shadowColor = "transparent";
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

export function drawLyric(ctx: Ctx, w: number, h: number, line: Line, t: number,
                          style: Style, boilSeed: number) {
  const u = Math.min(w, h) / 1080;
  const maxWidth = w * 0.85 - 12 * u;
  let words = paceWords(wordTimes(line, style.script), line, style.lyricPace);
  const single = style.lyricRows === "single";
  let layout = layoutWords(ctx, words, style.font, style.lyricSize * u, maxWidth, single ? Infinity : 3);
  if (single && layout.rows.length > 1) {
    // Too long for one row: show it as several short lines, one after another.
    ctx.font = fontCss(style.font, layout.size);
    const space = ctx.measureText(" ").width + layout.size * 0.04;
    const groups = balanceRows(words.map((word) => ctx.measureText(word.text).width),
                               space, maxWidth, layout.rows.length);
    words = currentPiece(words, groups, line, t);
    layout = layoutWords(ctx, words, style.font, layout.size, maxWidth, Infinity);
  }
  const { rows, size } = layout;
  const rowHeight = size * 1.18;
  const meaning = style.showTranslation ? line.translation.trim() : "";
  const small = meaning
    ? layoutWords(ctx, meaning.split(/\s+/).map((text) => ({ text, start: 0, end: 0 })),
                  "Patrick Hand SC", size * 0.52, w * 0.82, 3)
    : null;
  const smallHeight = small ? small.rows.length * small.size * 1.25 + size * 0.18 : 0;
  const total = rows.length * rowHeight + smallHeight;
  // Keep the whole block inside the frame, clear of app buttons at the bottom.
  const top = clamp(style.lyricY * h - total / 2, h * 0.04, h * 0.88 - total);
  const fadeOut = clamp((line.end - t) / 0.2, 0, 1);
  // The widest row decides the block's width; the block stays inside the frame.
  const block = Math.max(...rows.map((r) => r.width), ...(small?.rows.map((r) => r.width) ?? []), 0);
  const margin = w * 0.04;
  const left = clamp(style.lyricX * w - block / 2, margin, Math.max(margin, w - margin - block));
  const align = style.lyricAlign === "left" ? 0 : style.lyricAlign === "right" ? 1 : 0.5;
  const rowLeft = (width: number) => left + (block - width) * align;

  ctx.save();
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.font = fontCss(style.font, size);
  let n = 0;
  rows.forEach((row, r) => {
    for (const word of row.items) {
      const index = n++;
      if (t < word.start - 0.02) continue;
      const span = clamp(word.end - word.start, 0.16, 0.7);
      const p = clamp((t - word.start + 0.1) / span, 0, 1);
      const x = rowLeft(row.width) + word.x;
      const y = top + (r + 0.5) * rowHeight;
      const singing = t < word.end + 0.08;
      ctx.save();
      ctx.translate(x + word.width / 2 + (hash(boilSeed, index, 1) - 0.5) * 3 * u * style.boil * 2,
                    y + (hash(boilSeed, index, 2) - 0.5) * 3 * u * style.boil * 2);
      ctx.rotate((hash(boilSeed, index, 3) - 0.5) * 0.035 * style.boil);
      ctx.globalAlpha = fadeOut;
      if (style.reveal === "fade") ctx.globalAlpha *= p;
      if (style.reveal === "pop") {
        const scale = p < 1 ? 0.7 + 0.3 * p + Math.sin(p * Math.PI) * 0.18 : 1;
        ctx.scale(scale, scale);
      }
      if (style.reveal === "write" && p < 1) {
        // Uncover the word left to right, like a pen moving across it.
        ctx.beginPath();
        ctx.rect(-word.width / 2 - size * 0.3, -size, size * 0.3 + (word.width + size * 0.2) * p, size * 2);
        ctx.clip();
      }
      inked(ctx, word.text, -word.width / 2, 0, size, singing ? style.accent : style.ink);
      ctx.restore();
    }
  });
  if (small) {
    ctx.globalAlpha = fadeOut * clamp((t - line.start) / 0.35, 0, 1);
    ctx.font = fontCss("Patrick Hand SC", small.size);
    small.rows.forEach((row, r) => {
      const y = top + rows.length * rowHeight + size * 0.18 + (r + 0.5) * small.size * 1.25;
      for (const word of row.items) {
        inked(ctx, word.text, rowLeft(row.width) + word.x, y, small.size, "#fff1e2");
      }
    });
  }
  ctx.restore();
}

export function drawTitle(ctx: Ctx, w: number, h: number, t: number, style: Style, boilSeed: number) {
  if (!style.title.trim() || t >= style.titleSeconds) return;
  const u = Math.min(w, h) / 1080;
  const words = style.title.trim().split(/\s+/).map((text) => ({ text, start: 0, end: 0 }));
  const { rows, size } = layoutWords(ctx, words, style.font, 220 * u, w * 0.82, 2);
  const progress = clamp(t / Math.min(1.4, style.titleSeconds * 0.6), 0, 1);
  const fade = clamp((style.titleSeconds - t) / 0.35, 0, 1);
  const top = h * 0.36 - (rows.length * size) / 2;
  ctx.save();
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.globalAlpha = fade;
  ctx.translate((hash(boilSeed, 91) - 0.5) * 5 * u * style.boil, (hash(boilSeed, 92) - 0.5) * 5 * u * style.boil);
  rows.forEach((row, r) => {
    const x = (w - row.width) / 2;
    const y = top + (r + 0.5) * size;
    const p = clamp(progress * rows.length - r, 0, 1);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - size * 0.3, y - size, (row.width + size * 0.6) * p, size * 2);
    ctx.clip();
    ctx.font = fontCss(style.font, size);
    for (const word of row.items) inked(ctx, word.text, x + word.x, y, size, style.ink);
    ctx.restore();
  });
  if (style.artist.trim()) {
    ctx.globalAlpha = fade * clamp((t - 0.6) / 0.5, 0, 1);
    ctx.textAlign = "center";
    ctx.font = fontCss("Patrick Hand SC", 46 * u);
    inked(ctx, style.artist.trim(), w / 2, top + rows.length * size + 50 * u, 46 * u, "#fff1e2");
  }
  ctx.restore();
}
