/** Turn a picture into a ready-to-draw image, entirely in the browser. */
import type { Media } from "../types";
import { newId } from "../engine/timing";

const MAX_IMAGE = 2400;
const IMAGE_TYPES = /\.(jpe?g|png|webp)$/i;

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

export async function loadMedia(file: Blob, name: string, id = newId(),
                                focus = { x: 0.5, y: 0.5 }): Promise<Media> {
  if (file.size > 300 * 1024 * 1024) throw new Error("That file is larger than 300 MB.");
  if (!IMAGE_TYPES.test(name)) throw new Error("Unsupported file type. Use a JPG, PNG or WebP picture.");
  return { id, name, file, image: await stillImage(file), focus };
}

export function releaseMedia(media: Media): void {
  URL.revokeObjectURL(media.image.src);
}
