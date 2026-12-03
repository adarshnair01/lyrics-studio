import type { Line, Media, Style } from "../types";
import { drawEffects, type Placement } from "./effects";
import { LOOKS } from "./looks";
import { drawLyric, drawTitle } from "./lyrics";
import { Painter } from "./paint";
import { hash } from "./random";
import { activeLine, clamp, sceneStarts } from "./timing";

export interface Scene { media: Media[]; lines: Line[]; style: Style; length: number }

function canvas(width: number, height: number) {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  return c;
}

/** Shown before any picture is added, so every look and effect can be tried. */
function placeholder(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#3b2250");
  sky.addColorStop(0.45, "#d9605a");
  sky.addColorStop(0.7, "#f5b26b");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#ffe0a3";
  ctx.beginPath();
  ctx.arc(w * 0.66, h * 0.4, Math.min(w, h) * 0.13, 0, Math.PI * 2);
  ctx.fill();
  for (const [level, color] of [[0.58, "#8f4a5c"], [0.68, "#5b2f4a"], [0.8, "#2e1b35"]] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let i = 0; i <= 24; i++) {
      const x = i / 24;
      ctx.lineTo(x * w, h * (level + Math.sin(x * 7 + level * 20) * 0.035));
    }
    ctx.lineTo(w, h);
    ctx.fill();
  }
}

export class Renderer {
  private painter = Painter.create();
  private base = canvas(1, 1);
  private tiny = canvas(1, 1);
  /** Position of the picture drawn last; used to attach steam to it. */
  placement: Placement = { media: "", x: 0, y: 0, w: 1, h: 1 };

  get painterAvailable(): boolean { return this.painter !== null; }

  /** Draw pose number `pose` of the video onto `target` at the target's resolution. */
  render(target: HTMLCanvasElement, pose: number, scene: Scene): void {
    const { style, media } = scene;
    const { width: w, height: h } = target;
    const t = pose / style.poseFps;
    const boil = Math.floor(pose / 2);               // lines re-"draw" every second pose
    if (this.base.width !== w || this.base.height !== h) {
      this.base.width = w;
      this.base.height = h;
    }
    const ctx = target.getContext("2d")!;
    if (style.background === "plain") {
      // Exactly the chosen colour: no picture, no paint, no grain.
      ctx.fillStyle = style.bg;
      ctx.fillRect(0, 0, w, h);
      this.placement = { media: "plain", x: 0, y: 0, w: 1, h: 1 };
      this.overlay(ctx, w, h, t, boil, scene);
      return;
    }
    const bctx = this.base.getContext("2d")!;
    bctx.imageSmoothingQuality = "high";
    if (media.length) this.compose(bctx, w, h, t, scene);
    else {
      placeholder(bctx, w, h);
      this.placement = { media: "", x: 0, y: 0, w: 1, h: 1 };
    }

    let painted: HTMLCanvasElement = this.base;
    if (this.painter && !this.painter.lost) {
      painted = this.painter.render(this.base, LOOKS[style.look], {
        paint: style.paint, boil: style.look === "original" ? 0 : style.boil,
        grain: style.grain, seed: hash(boil, 5),
      });
    }
    ctx.drawImage(painted, 0, 0, w, h);
    this.overlay(ctx, w, h, t, boil, scene);
  }

  /** Effects, the opening title and the current lyric, drawn over the background. */
  private overlay(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, boil: number, scene: Scene) {
    const { style, lines, length } = scene;
    drawEffects(ctx, w, h, t, style, this.placement);
    const titled = style.title.trim() && t < style.titleSeconds;
    if (titled) drawTitle(ctx, w, h, t, style, boil);
    const line = activeLine(lines, Math.min(t + 0.5 / style.poseFps, length));
    if (line) drawLyric(ctx, w, h, line, t, style, boil);
  }

  private compose(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, scene: Scene) {
    const { style, media, lines, length } = scene;
    const starts = sceneStarts(media.length, length, lines, style.cutOnLyrics);
    let i = starts.length - 1;
    while (i > 0 && starts[i] > t + 1e-6) i--;
    const item = media[i];
    const span = Math.max(0.1, (starts[i + 1] ?? length) - starts[i]);
    const local = t - starts[i];
    let image: CanvasImageSource = item.image;
    let iw = item.image.naturalWidth, ih = item.image.naturalHeight;
    if (item.clip) {
      // The clip is slowed to fill the scene and shown in held steps, like stop motion.
      const pose = Math.floor(t * style.poseFps + 1e-6);
      const held = Math.floor(pose / Math.max(1, style.clipHold)) * Math.max(1, style.clipHold);
      const progress = clamp((held / style.poseFps - starts[i]) / span, 0, 1);
      const frame = item.clip.frames[Math.min(item.clip.frames.length - 1, Math.floor(progress * item.clip.frames.length))];
      image = frame; iw = frame.width; ih = frame.height;
    }

    const ratio = (iw / ih) / (w / h);
    const fit = style.fit === "auto" ? (Math.min(ratio, 1 / ratio) >= 0.55 ? "crop" : "pad") : style.fit;
    // Slow camera move, alternating zoom in and out between scenes.
    const progress = clamp(local / span, 0, 1);
    const zoom = 1.01 + style.drift * (i % 2 ? 1 - progress : progress);
    const shake = Math.min(w, h) / 1080 * 2.5 * style.boil;
    const jx = (hash(Math.floor(t * style.poseFps), 11) - 0.5) * shake;
    const jy = (hash(Math.floor(t * style.poseFps), 12) - 0.5) * shake;

    if (fit === "pad") {
      this.tiny.width = Math.max(2, Math.round(w / 40));
      this.tiny.height = Math.max(2, Math.round(h / 40));
      const tctx = this.tiny.getContext("2d")!;
      const cover = Math.max(this.tiny.width / iw, this.tiny.height / ih);
      tctx.drawImage(image, (this.tiny.width - iw * cover) / 2, (this.tiny.height - ih * cover) / 2,
                     iw * cover, ih * cover);
      ctx.drawImage(this.tiny, 0, 0, w, h);
      ctx.fillStyle = "rgba(20,8,12,0.45)";
      ctx.fillRect(0, 0, w, h);
    }
    const scale = (fit === "crop" ? Math.max(w / iw, h / ih) : Math.min(w / iw, h / ih)) * zoom;
    const dw = iw * scale, dh = ih * scale;
    // Where the picture overflows the frame, the focus point decides what stays visible.
    const place = (space: number, size: number, focus: number) =>
      size > space ? clamp(space / 2 - focus * size, space - size, 0) : (space - size) / 2;
    const x = place(w, dw, item.focus.x) + jx;
    const y = place(h, dh, item.focus.y) + jy;
    ctx.drawImage(image, x, y, dw, dh);
    this.placement = { media: item.id, x: x / w, y: y / h, w: dw / w, h: dh / h };
  }

  dispose(): void { this.painter?.dispose(); }
}
