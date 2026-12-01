import type { Style } from "../types";
import { hash } from "./random";

type Ctx = CanvasRenderingContext2D;
const wrap = (v: number) => ((v % 1) + 1) % 1;

function steam(ctx: Ctx, x: number, y: number, u: number, t: number, id: number) {
  ctx.lineCap = "round";
  for (let wisp = 0; wisp < 3; wisp++) {
    const life = wrap(t * 0.32 + wisp / 3 + hash(id, wisp));
    const height = (110 + 190 * life) * u;
    const base = y - life * 90 * u;
    const alpha = Math.sin(life * Math.PI) * 0.5;
    for (const [width, strength] of [[30, 0.16], [15, 0.3], [6, 0.5]]) {
      ctx.beginPath();
      for (let i = 0; i <= 20; i++) {
        const k = i / 20;
        const sway = Math.sin(k * 6 + t * 2.2 + wisp * 2.1 + id) * (6 + 38 * k) * u;
        const px = x + (wisp - 1) * 22 * u + sway;
        if (i === 0) ctx.moveTo(px, base);
        else ctx.lineTo(px, base - k * height);
      }
      ctx.strokeStyle = `rgba(255,238,224,${alpha * strength})`;
      ctx.lineWidth = width * u;
      ctx.stroke();
    }
  }
}

function petals(ctx: Ctx, w: number, h: number, u: number, t: number) {
  const colors = ["#f6b8a8", "#ffd7c2", "#ef8f86", "#fbe3cf"];
  for (let i = 0; i < 22; i++) {
    const speed = 0.05 + hash(i, 1) * 0.07;
    const y = wrap(hash(i, 2) + t * speed) * 1.2 - 0.1;
    const x = wrap(hash(i, 3) + Math.sin(t * (0.5 + hash(i, 4)) + i) * 0.05 + t * 0.012);
    const size = (12 + hash(i, 5) * 20) * u;
    ctx.save();
    ctx.translate(x * w, y * h);
    ctx.rotate(t * (hash(i, 6) - 0.5) * 3 + i);
    ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.sin(t * 1.4 + i)));
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.bezierCurveTo(size * 0.9, -size * 0.5, size * 0.55, size * 0.8, 0, size);
    ctx.bezierCurveTo(-size * 0.55, size * 0.8, -size * 0.9, -size * 0.5, 0, -size);
    ctx.fillStyle = colors[i % colors.length];
    ctx.globalAlpha = 0.85;
    ctx.fill();
    ctx.restore();
  }
}

function glows(ctx: Ctx, w: number, h: number, u: number, t: number, dust: boolean) {
  const count = dust ? 60 : 26;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < count; i++) {
    const salt = dust ? 100 : 200;
    const x = wrap(hash(i, salt) + Math.sin(t * 0.35 + i) * 0.03 + t * 0.004) * w;
    const y = wrap(hash(i, salt + 1) - t * (dust ? 0.008 : 0.018)) * h;
    const pulse = 0.5 + 0.5 * Math.sin(t * (1 + hash(i, salt + 2) * 3) + i);
    const radius = (dust ? 2 + hash(i, salt + 3) * 3 : 14 + hash(i, salt + 3) * 18) * u;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, `rgba(255,222,150,${(dust ? 0.55 : 0.95) * pulse})`);
    glow.addColorStop(1, "rgba(255,190,90,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  ctx.restore();
}

function rain(ctx: Ctx, w: number, h: number, u: number, t: number) {
  ctx.lineCap = "round";
  for (let i = 0; i < 130; i++) {
    const y = wrap(hash(i, 301) + t * (0.9 + hash(i, 302) * 0.6)) * 1.15 - 0.1;
    const x = wrap(hash(i, 303) - y * 0.08);
    const length = (30 + hash(i, 304) * 60) * u;
    ctx.beginPath();
    ctx.moveTo(x * w, y * h);
    ctx.lineTo(x * w - length * 0.16, y * h + length);
    ctx.strokeStyle = `rgba(214,230,255,${0.18 + hash(i, 305) * 0.3})`;
    ctx.lineWidth = 2.4 * u;
    ctx.stroke();
  }
}

/** Where the current picture sits in the frame, as fractions of the frame. */
export interface Placement { media: string; x: number; y: number; w: number; h: number }

export function drawEffects(ctx: Ctx, w: number, h: number, t: number, style: Style, at: Placement) {
  const u = Math.min(w, h) / 1080;
  ctx.save();
  style.steam.forEach((p, i) => {
    if (p.media === at.media) steam(ctx, (at.x + p.x * at.w) * w, (at.y + p.y * at.h) * h, u, t, i + 1);
  });
  if (style.effects.dust) glows(ctx, w, h, u, t, true);
  if (style.effects.fireflies) glows(ctx, w, h, u, t, false);
  if (style.effects.petals) petals(ctx, w, h, u, t);
  if (style.effects.rain) rain(ctx, w, h, u, t);
  ctx.restore();
}
