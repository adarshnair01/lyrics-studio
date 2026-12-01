/** Song loading, waveform and section cutting with the Web Audio API. */
import type { Song } from "../types";
import { newId } from "../engine/timing";

export const MAX_SECONDS = 240;
export const SPEECH_RATE = 16000;
export const EXPORT_RATE = 48000;

function peaksOf(audio: AudioBuffer, count = 1200): number[] {
  const samples = audio.getChannelData(0);
  const step = Math.max(1, Math.floor(samples.length / count));
  const peaks = Array.from({ length: Math.ceil(samples.length / step) }, (_, i) => {
    let max = 0;
    for (let j = i * step; j < Math.min(samples.length, (i + 1) * step); j += 4) {
      max = Math.max(max, Math.abs(samples[j]));
    }
    return max;
  });
  const top = peaks.reduce((a, b) => Math.max(a, b), 0.01);
  return peaks.map((p) => p / top);
}

export async function loadSong(file: Blob, name: string, id = newId()): Promise<Song> {
  if (file.size > 300 * 1024 * 1024) throw new Error("That file is larger than 300 MB.");
  const context = new AudioContext();
  let buffer: AudioBuffer;
  try {
    buffer = await context.decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new Error("This browser cannot read that audio file. Try an MP3, WAV or M4A.");
  } finally {
    void context.close();
  }
  if (buffer.duration < 1) throw new Error("That song is shorter than one second.");
  return {
    id, name, file, buffer, duration: Math.round(buffer.duration * 100) / 100,
    url: URL.createObjectURL(file), peaks: peaksOf(buffer),
  };
}

/** Render `duration` seconds from `start`, silent-padded if the song ends early. */
async function renderSection(
  song: AudioBuffer, start: number, duration: number, channels: number, rate: number, fade: boolean,
): Promise<AudioBuffer> {
  const context = new OfflineAudioContext(channels, Math.round(duration * rate), rate);
  const source = context.createBufferSource();
  source.buffer = song;
  const gain = context.createGain();
  if (fade) {
    // Short fades so the cut does not click.
    gain.gain.setValueAtTime(0, 0);
    gain.gain.linearRampToValueAtTime(1, 0.02);
    gain.gain.setValueAtTime(1, Math.max(0.02, duration - 0.25));
    gain.gain.linearRampToValueAtTime(0, duration);
  }
  source.connect(gain).connect(context.destination);
  source.start(0, Math.max(0, start));
  return context.startRendering();
}

/** Mono 16 kHz samples, the input the speech model expects. */
export async function speechSamples(song: AudioBuffer, start: number, duration: number): Promise<Float32Array> {
  const section = await renderSection(song, start, duration, 1, SPEECH_RATE, false);
  return section.getChannelData(0).slice();
}

export const exportSection = (song: AudioBuffer, start: number, duration: number) =>
  renderSection(song, start, duration, 2, EXPORT_RATE, true);
