/** Start a transcription worker, relay its progress and romanize what it hears. */
import { romanize } from "../lib/romanizer";
import type { Word } from "../types";
import type { Reply, Request, WorkerResult } from "./protocol";

export interface Transcript {
  language: string;
  warnings: string[];
  lines: { start: number; end: number; text: string; original: string; translation: string; words: Word[] }[];
}

export interface Progress { progress: number; message: string; logs: string[] }

export function toTranscript(result: WorkerResult): Transcript {
  return {
    language: result.language,
    warnings: result.warnings,
    lines: result.lines.map((line) => ({
      start: line.start, end: line.end, translation: line.translation, original: line.text,
      text: romanize(line.text),
      words: line.words.map((w) => ({ ...w, text: romanize(w.text) })).filter((w) => w.text),
    })),
  };
}

export function transcribe(
  request: Request, onProgress: (p: Progress) => void, signal: AbortSignal,
): Promise<Transcript> {
  signal.throwIfAborted();
  // A fresh worker per run: ending it returns all model memory to the computer.
  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  const state: Progress = { progress: 0, message: "Starting…", logs: [] };
  return new Promise<Transcript>((resolve, reject) => {
    const cancel = () => reject(signal.reason);
    signal.addEventListener("abort", cancel, { once: true });
    worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (data.type === "done") return resolve(toTranscript(data.result));
      if (data.type === "error") return reject(new Error(data.message));
      if (data.type === "log") state.logs = [...state.logs, data.message].slice(-200);
      else Object.assign(state, { message: data.message, progress: data.progress });
      onProgress({ ...state });
    };
    worker.onerror = (e) => reject(new Error(
      `The speech engine stopped${e.message ? `: ${e.message}` : " (the computer may be out of memory)"}. ` +
      "Try a smaller model."));
    worker.postMessage(request, [request.samples.buffer]);
  }).finally(() => worker.terminate());
}
