import { describe, expect, it } from "vitest";
import type { Media } from "../types";
import { activeLine, clipFrame, makeLine, paceWords, sceneStarts, shiftLines, spreadLines, wordTimes } from "./timing";

const line = makeLine({ start: 2, end: 6, text: "tum hi ho",
  words: [{ start: 2, end: 3, text: "tum" }, { start: 3, end: 4, text: "hi" }, { start: 4, end: 6, text: "ho" }] });

describe("lyric timing", () => {
  it("uses measured word times", () => {
    expect(wordTimes(line, "romanized").map((w) => w.start)).toEqual([2, 3, 4]);
  });
  it("moves and stretches word times with a retimed line", () => {
    expect(wordTimes({ ...line, start: 4, end: 12 }, "romanized").map((w) => w.start)).toEqual([4, 6, 8]);
  });
  it("shares time by length once the words no longer match", () => {
    const words = wordTimes({ ...line, text: "a completely different line" }, "romanized");
    expect(words).toHaveLength(4);
    expect(words[0].start).toBe(2);
    expect(words[3].end).toBeLessThanOrEqual(6);
  });
  it("picks the latest started line and skips empty ones", () => {
    const later = makeLine({ start: 3, end: 5, text: "x" });
    expect(activeLine([line, later], 4)).toBe(later);
    expect(activeLine([line, { ...later, text: " " }], 4)).toBe(line);
    expect(activeLine([line], 6)).toBeNull();
  });
  it("spreads pasted lines over the video", () => {
    expect(spreadLines(["a", "b"], ["a", "b"], 10).map((l) => [l.start, l.end])).toEqual([[0, 5], [5, 10]]);
  });
});

describe("scenes and clips", () => {
  it("snaps scene changes to nearby lyric starts", () => {
    const lines = [makeLine({ start: 6, end: 9 })];
    expect(sceneStarts(3, 15, lines, false)).toEqual([0, 5, 10]);
    expect(sceneStarts(3, 15, lines, true)).toEqual([0, 6, 10]);
  });
  it("stretches or ping-pongs a clip without leaving its range", () => {
    const clip = { frames: new Array(90), duration: 3 } as unknown as Media;
    expect(clipFrame(clip, 0, 15, "stretch")).toBe(0);
    expect(clipFrame(clip, 14.9, 15, "stretch")).toBe(89);
    for (let t = 0; t < 15; t += 0.1) {
      const f = clipFrame(clip, t, 15, "loop");
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(90);
    }
  });
});

describe("lyric pace and shifting", () => {
  it("brings words earlier or later but keeps them in their line", () => {
    const words = wordTimes(line, "romanized");
    expect(paceWords(words, line, 1)).toBe(words);
    expect(paceWords(words, line, 2).map((w) => w.start)).toEqual([2, 2.5, 3]);
    for (const w of paceWords(words, line, 0.5)) {
      expect(w.start).toBeLessThanOrEqual(line.end - 0.15);
      expect(w.end).toBeLessThanOrEqual(line.end);
    }
  });
  it("shifts every line and its words together without leaving the video", () => {
    const [moved] = shiftLines([line], 1, 15);
    expect([moved.start, moved.end, moved.words[0].start, moved.span[0]]).toEqual([3, 7, 3, 3]);
    expect(shiftLines([line], -10, 15)[0].start).toBe(0);
    expect(shiftLines([line], 100, 15)[0].start).toBe(14.8);
  });
});
