/** Runs Whisper off the main thread so the preview stays smooth. */
import {
  AutoProcessor, AutoTokenizer, Tensor, WhisperForConditionalGeneration, env,
} from "@huggingface/transformers";
import ortFactory from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url";
import ortBinary from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url";
import { buildLines, isSilent, looksInvented, splitWindows, trimTail, type Timed } from "./lines";
import { MODELS, TRANSLATOR, detectDevice, precision, type Device, type ModelId } from "./models";
import type { Reply, Request, WorkerResult } from "./protocol";

const RATE = 16000;

env.allowLocalModels = false;
// Serve the inference runtime with the app instead of from a third-party CDN.
env.backends.onnx.wasm!.wasmPaths = {
  mjs: new URL(ortFactory, self.location.href).href,
  wasm: new URL(ortBinary, self.location.href).href,
};
env.useWasmCache = false;

const send = (reply: Reply) => (self as unknown as Worker).postMessage(reply);
const status = (message: string, progress: number) => send({ type: "status", message, progress });
const log = (message: string) => send({ type: "log", message });

/* The library's types are very broad; these are the parts used here. */
/* eslint-disable @typescript-eslint/no-explicit-any */
interface Engine { model: any; processor: any; tokenizer: any }

async function load(id: ModelId, from: number, to: number): Promise<Engine> {
  const info = MODELS[id];
  let { device, shaderF16 } = await detectDevice();
  const build = async (target: Device): Promise<Engine> => {
    if (!info.download[target]) {
      throw new Error("The Best model needs a graphics processor (WebGPU). Choose Balanced instead, " +
                      "or use a current Chrome or Edge on a computer.");
    }
    log(`Loading ${info.label} on the ${target === "webgpu" ? "graphics processor" : "CPU (slower)"}. ` +
        `The first time downloads about ${info.download[target]}.`);
    const files = new Map<string, [number, number]>();
    const progress_callback = (p: any) => {
      if (p.status !== "progress" || !p.total) return;
      files.set(p.file, [p.loaded, p.total]);
      let loaded = 0, total = 0;
      for (const [a, b] of files.values()) { loaded += a; total += b; }
      status(`Fetching speech model: ${Math.round(loaded / 1e6)} of ${Math.round(total / 1e6)} MB`,
             from + (to - from) * (loaded / total));
    };
    const [processor, tokenizer, model] = await Promise.all([
      AutoProcessor.from_pretrained(info.repo, { progress_callback }),
      AutoTokenizer.from_pretrained(info.repo, { progress_callback }),
      WhisperForConditionalGeneration.from_pretrained(info.repo, {
        device: target, dtype: precision(id, target, shaderF16), progress_callback,
      }),
    ]);
    return { processor, tokenizer, model };
  };
  status("Loading speech model", from);
  try {
    return await build(device);
  } catch (error) {
    if (device === "wasm" || !info.download.wasm || isNetwork(error)) throw error;
    log(`The graphics processor failed (${(error as Error).message}); trying the CPU.`);
    return build("wasm");
  }
}

const isNetwork = (error: unknown) => /fetch|network|NetworkError|Could not locate file|Unauthorized/i.test(String(error));

function release(value: any) {
  for (const item of Object.values(value ?? {})) (item as any)?.dispose?.();
}

/** Whisper's first prediction after <start> is the language being sung. */
async function detectLanguage(engine: Engine, features: Tensor): Promise<{ code: string; probability: number }> {
  const config = engine.model.generation_config;
  const start = BigInt(config.decoder_start_token_id);
  const output = await engine.model({
    input_features: features,
    decoder_input_ids: new Tensor("int64", BigInt64Array.of(start), [1, 1]),
  });
  const logits = output.logits.data as Float32Array;
  const scores = Object.entries(config.lang_to_id as Record<string, number>)
    .map(([token, id]) => ({ code: token.slice(2, -2), score: logits[id] }));
  release(output);
  const best = scores.reduce((a, b) => (b.score > a.score ? b : a));
  const total = scores.reduce((sum, s) => sum + Math.exp(s.score - best.score), 0);
  return { code: best.code, probability: 1 / total };
}

/** One window of at most 30 s: segment text and word timings from the same tokens. */
async function transcribeWindow(engine: Engine, samples: Float32Array, language: string) {
  const { input_features } = await engine.processor(samples);
  const output = await engine.model.generate({
    inputs: input_features,
    language,
    task: "transcribe",
    return_timestamps: true,
    return_token_timestamps: true,
    // Encoder frames (20 ms each) that hold real audio; the rest is padding.
    num_frames: Math.ceil(samples.length / 320),
    // Also keeps generation to one pass, which respects num_frames above.
    max_new_tokens: 440,
  });
  const sequence: number[] = output.sequences.tolist()[0].map(Number);
  const times: number[] = output.token_timestamps.tolist()[0];
  const begin = Math.max(sequence.findIndex((t) => t >= engine.tokenizer.timestamp_begin), 0);
  const chunk = {
    tokens: sequence.slice(begin),
    token_timestamps: times.slice(begin).map((t) => Math.round(t * 100) / 100),
    stride: [samples.length / RATE, 0, 0],
  };
  const decode = (return_timestamps: true | "word"): Timed[] => {
    const [, decoded] = engine.tokenizer._decode_asr([chunk], {
      time_precision: 0.02, return_timestamps, force_full_sequences: false,
    });
    return (decoded.chunks as { text: string; timestamp: [number | null, number | null] }[])
      .map((c) => ({ text: c.text, start: c.timestamp[0] ?? 0, end: c.timestamp[1] ?? NaN }));
  };
  return { segments: decode(true), words: decode("word") };
}

async function translateSlice(engine: Engine, samples: Float32Array, language: string): Promise<string> {
  const { input_features } = await engine.processor(samples);
  const tokens = await engine.model.generate({
    inputs: input_features, language, task: "translate", max_new_tokens: 96,
  });
  return engine.tokenizer.batch_decode(tokens, { skip_special_tokens: true })[0].trim();
}

async function run(request: Request): Promise<WorkerResult> {
  const { model, language, translate } = request;
  const samples = trimTail(request.samples, RATE);
  const warnings: string[] = [];
  let engine = await load(model, 0.02, 0.45);
  const windows = splitWindows(samples, RATE);
  let code = language;
  if (language === "auto") {
    status("Detecting language", 0.46);
    // Judge by the first stretch that actually has sound.
    const [a, b] = windows.find(([a, b]) => !isSilent(samples.subarray(a, b))) ?? windows[0];
    const { input_features } = await engine.processor(samples.subarray(a, b));
    const found = await detectLanguage(engine, input_features);
    code = found.code;
    log(`Language: ${code} (confidence ${Math.round(found.probability * 100)}%)`);
    if (code === "ur") {
      // Hindi songs are often detected as Urdu; Devanagari romanizes far better.
      log("Detected Urdu; transcribing as Hindi for readable Hinglish (pick Urdu to override).");
      code = "hi";
    } else if (found.probability < 0.5) {
      warnings.push("Language detection is uncertain. If the lyrics look wrong, choose the " +
                    "language yourself and transcribe again.");
    }
  }

  const lines: WorkerResult["lines"] = [];
  for (const [i, [a, b]] of windows.entries()) {
    status(windows.length > 1 ? `Transcribing part ${i + 1} of ${windows.length}` : "Transcribing",
           0.5 + 0.35 * (i / windows.length));
    const part = samples.subarray(a, b);
    if (isSilent(part)) continue;
    const { segments, words } = await transcribeWindow(engine, part, code);
    for (const line of buildLines(segments, words, a / RATE, (b - a) / RATE)) {
      log(`  [${line.start.toFixed(2)} -> ${line.end.toFixed(2)}] ${line.text}`);
      lines.push({ ...line, translation: "" });
    }
  }
  if (!lines.length) {
    warnings.push("No lyrics were detected in this part of the song. Try another start time, " +
                  "another model, or type the lines yourself.");
  }

  if (translate && lines.length && code !== "en") {
    try {
      if (model === "turbo") {
        await engine.model.dispose();
        engine = await load(TRANSLATOR, 0.85, 0.9);
      }
      for (const [i, line] of lines.entries()) {
        status(`Translating line ${i + 1} of ${lines.length}`, 0.9 + 0.09 * (i / lines.length));
        const clip = samples.subarray(Math.floor(Math.max(0, line.start - 0.15) * RATE),
                                      Math.ceil((line.end + 0.15) * RATE));
        const meaning = await translateSlice(engine, clip, code);
        if (meaning && !looksInvented(meaning, line.end - line.start + 3)) {
          line.translation = meaning;
          log(`  meaning: ${meaning}`);
        }
      }
    } catch (error) {
      // Translation is optional; never lose the lyrics over it.
      warnings.push(`The English meanings could not be added (${(error as Error).message}).`);
    }
  }
  return { language: code, warnings, lines };
}

self.onmessage = async ({ data }: MessageEvent<Request>) => {
  try {
    send({ type: "done", result: await run(data) });
  } catch (error) {
    console.error(error);
    const detail = error instanceof Error ? error.message : String(error);
    send({
      type: "error",
      message: isNetwork(error)
        ? `Could not download the speech model. Check your internet connection and try again. (${detail})`
        : `Transcription failed: ${detail}`,
    });
  }
};
