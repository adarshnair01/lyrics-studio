import { describe, expect, it } from "vitest";
import { activeLine, makeLine, sceneStarts, spreadLines, wordTimes } from "./timing";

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

describe("scenes", () => {
  it("snaps scene changes to nearby lyric starts", () => {
    const lines = [makeLine({ start: 6, end: 9 })];
    expect(sceneStarts(3, 15, lines, false)).toEqual([0, 5, 10]);
    expect(sceneStarts(3, 15, lines, true)).toEqual([0, 6, 10]);
  });
});
