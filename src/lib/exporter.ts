/** Draw every frame and encode the MP4 in the browser (WebCodecs through Mediabunny). */
import {
  AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output, canEncodeAudio, canEncodeVideo,
} from "mediabunny";
import { loadFonts } from "../engine/fonts";
import { Renderer, type Scene } from "../engine/renderer";
import { FORMATS } from "../types";
import { exportSection } from "./audio";

export const VIDEO_BITRATE = 12_000_000;
const AUDIO_BITRATE = 192_000;

/** Let the screen update. Unlike a timer, this is not slowed down in background tabs. */
const breathe = () => new Promise<void>((resolve) => {
  const channel = new MessageChannel();
  channel.port1.onmessage = () => { channel.port1.close(); resolve(); };
  channel.port2.postMessage(0);
});

async function ensureAac(sampleRate: number): Promise<void> {
  const wanted = { numberOfChannels: 2, sampleRate, bitrate: AUDIO_BITRATE };
  if (await canEncodeAudio("aac", wanted)) return;
  // Firefox and Linux have no built-in AAC encoder; load a WebAssembly one.
  const { registerAacEncoder } = await import("@mediabunny/aac-encoder");
  registerAacEncoder();
}

export async function exportVideo(
  scene: Scene, song: AudioBuffer, start: number,
  onProgress: (fraction: number, message: string) => void, signal: AbortSignal,
): Promise<Blob> {
  const { width, height } = FORMATS[scene.style.format];
  if (typeof VideoEncoder === "undefined" ||
      !(await canEncodeVideo("avc", { width, height, bitrate: VIDEO_BITRATE }))) {
    throw new Error("This browser cannot make H.264 video. Use a current Chrome or Edge on a computer.");
  }
  onProgress(0, "Preparing");
  await loadFonts(scene.lines.map((l) => `${l.text} ${l.original}`).join(" "));
  const audio = await exportSection(song, start, scene.length);
  await ensureAac(audio.sampleRate);

  const { poseFps } = scene.style;
  const fps = scene.style.output30 ? 30 : poseFps;
  const poses = Math.max(1, Math.round(scene.length * poseFps));
  const frames = Math.max(1, Math.round(scene.length * fps));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: "in-memory" }),
    target: new BufferTarget(),
  });
  const video = new CanvasSource(canvas, { codec: "avc", bitrate: VIDEO_BITRATE, keyFrameInterval: 2 });
  const sound = new AudioBufferSource({ codec: "aac", bitrate: AUDIO_BITRATE });
  output.addVideoTrack(video, { frameRate: fps });
  output.addAudioTrack(sound);
  const renderer = new Renderer();
  try {
    signal.throwIfAborted();
    await output.start();
    // Audio goes in alongside the picture; awaiting it first could stall the muxer.
    const soundDone = sound.add(audio).then(() => sound.close());
    soundDone.catch(() => {});                 // reported by the await below
    let drawn = -1;
    for (let frame = 0; frame < frames; frame++) {
      signal.throwIfAborted();
      const pose = Math.min(poses - 1, Math.floor((frame * poseFps) / fps + 1e-6));
      if (pose !== drawn) {
        renderer.render(canvas, pose, scene);
        drawn = pose;
        onProgress((0.97 * frame) / frames, `Painting frame ${pose + 1} of ${poses}`);
        await breathe();                           // keep Cancel and the progress bar alive
      }
      await video.add(frame / fps, 1 / fps);
    }
    video.close();
    await soundDone;
    signal.throwIfAborted();
    onProgress(0.98, "Finishing the file");
    await output.finalize();
    return new Blob([output.target.buffer!], { type: "video/mp4" });
  } catch (error) {
    await output.cancel().catch(() => {});
    throw error;
  } finally {
    renderer.dispose();
  }
}
