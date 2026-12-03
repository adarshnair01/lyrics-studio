/** Turn a picture into a ready-to-draw image, entirely in the browser. */
import type { Media } from "../types";
import { newId } from "../engine/timing";

const MAX_IMAGE = 2400;
const IMAGE_TYPES = /\.(jpe?g|png|webp)$/i;
const VIDEO_TYPES = /\.(mp4|m4v|mov|webm)$/i;
/** A clip is about three seconds; a little more is tolerated. */
const MAX_CLIP_SECONDS = 4.5;
const CLIP_FPS = 24;
const MAX_CLIP_EDGE = 960;

function loadImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not load a picture frame."));
    image.src = URL.createObjectURL(blob);
  });
}

const fitWithin = (width: number, height: number, limit: number) => {
  const scale = Math.min(1, limit / Math.max(width, height));
  return { width: Math.max(2, Math.round(width * scale)), height: Math.max(2, Math.round(height * scale)) };
};

async function stillImage(file: Blob): Promise<HTMLImageElement> {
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
  return loadImage(await canvas.convertToBlob({ type: "image/jpeg", quality: 0.93 }));
}

function seekTo(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const done = () => { video.removeEventListener("seeked", done); video.removeEventListener("error", fail); resolve(); };
    const fail = () => { video.removeEventListener("seeked", done); video.removeEventListener("error", fail); reject(new Error("Could not read this video.")); };
    video.addEventListener("seeked", done);
    video.addEventListener("error", fail);
    video.currentTime = time;
  });
}

/** Read a short video into still frames. They are drawn later at a slower pace. */
async function videoClip(file: Blob): Promise<{ frames: HTMLCanvasElement[]; seconds: number }> {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  const url = URL.createObjectURL(file);
  try {
    video.src = url;
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve();
      video.onerror = () => reject(new Error("This browser cannot play that video. Try an MP4 (H.264) or WebM."));
    });
    const seconds = video.duration;
    if (!isFinite(seconds) || seconds <= 0) throw new Error("Could not read the length of this video.");
    if (seconds > MAX_CLIP_SECONDS) throw new Error(`Use a clip of about 3 seconds (this one is ${seconds.toFixed(1)} s).`);
    const size = fitWithin(video.videoWidth, video.videoHeight, MAX_CLIP_EDGE);
    const count = Math.max(2, Math.round(seconds * CLIP_FPS));
    const frames: HTMLCanvasElement[] = [];
    for (let i = 0; i < count; i++) {
      await seekTo(video, Math.min(seconds - 0.001, (i / count) * seconds));
      const canvas = document.createElement("canvas");
      canvas.width = size.width;
      canvas.height = size.height;
      const ctx = canvas.getContext("2d")!;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(video, 0, 0, size.width, size.height);
      frames.push(canvas);
    }
    return { frames, seconds };
  } finally {
    URL.revokeObjectURL(url);
    video.removeAttribute("src");
    video.load();
  }
}

async function frameImage(canvas: HTMLCanvasElement): Promise<HTMLImageElement> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
  if (!blob) throw new Error("Could not make a thumbnail.");
  return loadImage(blob);
}

export async function loadMedia(file: Blob, name: string, id = newId(),
                                focus = { x: 0.5, y: 0.5 }): Promise<Media> {
  if (file.size > 300 * 1024 * 1024) throw new Error("That file is larger than 300 MB.");
  if (VIDEO_TYPES.test(name)) {
    const clip = await videoClip(file);
    return { id, name, file, image: await frameImage(clip.frames[0]), clip, focus };
  }
  if (!IMAGE_TYPES.test(name)) throw new Error("Unsupported file type. Use a JPG, PNG or WebP picture, or a 3-second MP4.");
  return { id, name, file, image: await stillImage(file), focus };
}

export function releaseMedia(media: Media): void {
  URL.revokeObjectURL(media.image.src);
  media.clip?.frames.forEach((f) => { f.width = 0; f.height = 0; });
}
