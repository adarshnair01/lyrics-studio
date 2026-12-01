/** Turn a picture or short clip into ready-to-draw frames, entirely in the browser. */
import { ALL_FORMATS, BlobSource, CanvasSink, Input } from "mediabunny";
import type { Media } from "../types";
import { newId } from "../engine/timing";

export const CLIP_SECONDS = 4;
export const CLIP_FPS = 30;
const MAX_IMAGE = 2400;
const MAX_CLIP = 1920;
const IMAGE_TYPES = /\.(jpe?g|png|webp)$/i;
const VIDEO_TYPES = /\.(mp4|mov|m4v)$/i;

function loadImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not load a picture frame."));
    image.src = URL.createObjectURL(blob);
  });
}

/** Frames are kept as JPEGs so a clip does not hold gigabytes of raw pixels. */
async function toImage(canvas: OffscreenCanvas): Promise<HTMLImageElement> {
  return loadImage(await canvas.convertToBlob({ type: "image/jpeg", quality: 0.93 }));
}

const fitWithin = (width: number, height: number, limit: number) => {
  const scale = Math.min(1, limit / Math.max(width, height));
  return { width: Math.max(2, Math.round(width * scale)), height: Math.max(2, Math.round(height * scale)) };
};

async function stillFrame(file: Blob): Promise<HTMLImageElement> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("Could not open this picture. Use a JPG, PNG or WebP.");
  }
  const size = fitWithin(bitmap.width, bitmap.height, MAX_IMAGE);
  const canvas = new OffscreenCanvas(size.width, size.height);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#000";                       // transparent areas become black
  ctx.fillRect(0, 0, size.width, size.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, size.width, size.height);
  bitmap.close();
  return toImage(canvas);
}

async function clipFrames(file: Blob): Promise<{ frames: HTMLImageElement[]; duration: number }> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack().catch(() => null);
    if (!track) throw new Error("That file has no readable video.");
    if (!(await track.canDecode())) {
      throw new Error("This browser cannot decode that video. Try Chrome or Edge, or save it as an H.264 MP4.");
    }
    const first = await track.getFirstTimestamp();
    const total = (await track.computeDuration()) - first;
    const duration = Math.min(total, CLIP_SECONDS);
    if (!(duration >= 0.3)) throw new Error("The clip is too short; about 3 seconds works best.");
    const size = fitWithin(await track.getDisplayWidth(), await track.getDisplayHeight(), MAX_CLIP);
    const sink = new CanvasSink(track, { ...size, fit: "fill", poolSize: 2 });
    const count = Math.max(1, Math.round(duration * CLIP_FPS));
    const times = Array.from({ length: count }, (_, i) => first + i / CLIP_FPS);
    const frames: HTMLImageElement[] = [];
    const copy = new OffscreenCanvas(size.width, size.height);
    const ctx = copy.getContext("2d")!;
    for await (const wrapped of sink.canvasesAtTimestamps(times)) {
      if (!wrapped) {
        if (frames.length) frames.push(frames[frames.length - 1]);
        continue;
      }
      ctx.drawImage(wrapped.canvas, 0, 0);
      frames.push(await toImage(copy));
    }
    if (!frames.length) throw new Error("No frames could be read from the video.");
    return { frames, duration: frames.length / CLIP_FPS };
  } finally {
    input.dispose();
  }
}

export async function loadMedia(
  file: Blob, name: string, id = newId(), focus = { x: 0.5, y: 0.5 },
): Promise<Media> {
  if (file.size > 300 * 1024 * 1024) throw new Error("That file is larger than 300 MB.");
  if (IMAGE_TYPES.test(name)) {
    return { id, name, file, kind: "image", duration: 0, frames: [await stillFrame(file)], focus };
  }
  if (VIDEO_TYPES.test(name)) {
    return { id, name, file, kind: "video", focus, ...(await clipFrames(file)) };
  }
  throw new Error("Unsupported file type. Use JPG, PNG, WebP, MP4 or MOV.");
}

export function releaseMedia(media: Media): void {
  new Set(media.frames.map((f) => f.src)).forEach((url) => URL.revokeObjectURL(url));
}
