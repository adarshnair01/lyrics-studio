import type { RawLine } from "./lines";
import type { ModelId } from "./models";

export interface Request {
  samples: Float32Array;
  model: ModelId;
  language: string;      // "auto" or a Whisper language code
  translate: boolean;
}

export interface WorkerResult {
  language: string;
  warnings: string[];
  lines: (RawLine & { translation: string })[];
}

export type Reply =
  | { type: "status"; message: string; progress: number }
  | { type: "log"; message: string }
  | { type: "done"; result: WorkerResult }
  | { type: "error"; message: string };
