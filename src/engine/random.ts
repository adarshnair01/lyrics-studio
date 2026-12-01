/** Deterministic noise so the preview and the export are identical. */
export function hash(...values: number[]): number {
  let h = 2166136261;
  for (const v of values) {
    h = Math.imul(h ^ Math.floor(v * 1000), 16777619);
    h ^= h >>> 13;
    h = Math.imul(h, 1274126177);
    h ^= h >>> 16;
  }
  return (h >>> 0) / 4294967296;
}
