export type ModelId = "base" | "small" | "turbo";
export type Device = "webgpu" | "wasm";

export interface ModelInfo {
  label: string;
  repo: string;
  /** Approximate first-time download. */
  download: Record<Device, string | null>;
}

export const MODELS: Record<ModelId, ModelInfo> = {
  base: { label: "Draft (fast, rough)", repo: "onnx-community/whisper-base_timestamped",
          download: { webgpu: "210 MB", wasm: "80 MB" } },
  small: { label: "Balanced", repo: "onnx-community/whisper-small_timestamped",
           download: { webgpu: "590 MB", wasm: "250 MB" } },
  turbo: { label: "Best (large-v3-turbo)", repo: "onnx-community/whisper-large-v3-turbo_timestamped",
           download: { webgpu: "1.6 GB", wasm: null } },
};

/** Turbo cannot translate, so English meanings come from this model instead. */
export const TRANSLATOR: ModelId = "small";

/** Which precision to download for each half of the model. */
export function precision(model: ModelId, device: Device, shaderF16: boolean) {
  if (device === "wasm") return { encoder_model: "q8", decoder_model_merged: "q8" } as const;
  const encoder = model !== "turbo" ? "fp32" : shaderF16 ? "fp16" : "q4";
  return { encoder_model: encoder, decoder_model_merged: "q4" } as const;
}

/** Whether speech recognition can use the graphics processor here. */
export async function detectDevice(): Promise<{ device: Device; shaderF16: boolean }> {
  try {
    const adapter = await navigator.gpu?.requestAdapter();
    if (adapter) return { device: "webgpu", shaderF16: adapter.features.has("shader-f16") };
  } catch { /* fall through to the CPU */ }
  return { device: "wasm", shaderF16: false };
}
