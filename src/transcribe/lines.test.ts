import { describe, expect, it } from "vitest";
import { buildLines, isSilent, looksInvented, splitWindows, trimTail } from "./lines";

const w = (text: string, start: number, end: number) => ({ text, start, end });

describe("windows", () => {
  it("keeps short sections whole", () => {
    expect(splitWindows(new Float32Array(16000 * 15))).toEqual([[0, 240000]]);
  });
  it("covers long sections without gaps, cutting at the quiet moment", () => {
    const rate = 16000;
    const audio = new Float32Array(rate * 70).fill(0.5);
    audio.fill(0, 25 * rate, 25.2 * rate);
    const windows = splitWindows(audio, rate);
    expect(windows[0][1] / rate).toBeGreaterThanOrEqual(25);
    expect(windows[0][1] / rate).toBeLessThanOrEqual(25.2);
    expect(windows.at(-1)![1]).toBe(audio.length);
    windows.forEach(([a, b], i) => {
      expect(b - a).toBeLessThanOrEqual(29.5 * rate);
      if (i) expect(a).toBe(windows[i - 1][1]);
    });
  });
  it("trims silent padding but keeps a short tail", () => {
    const audio = new Float32Array(16000 * 15);
    audio.fill(0.5, 0, 16000 * 4);
    expect(trimTail(audio).length / 16000).toBeCloseTo(4.2, 1);
  });
  it("detects silence", () => expect(isSilent(new Float32Array(1000))).toBe(true));
});

describe("lines", () => {
  it("assigns words to segments and shifts them by the window offset", () => {
    const lines = buildLines(
      [w(" hello there", 0, 2), w(" bye now", 3, 5)],
      [w(" hello", 0.2, 0.9), w(" there", 0.9, 1.8), w(" bye", 3.1, 3.5), w(" now", 3.5, 4)], 10, 30);
    expect(lines.map((l) => [l.text, l.start, l.end, l.words.length])).toEqual(
      [["hello there", 10.2, 11.8, 2], ["bye now", 13.1, 14, 2]]);
  });
  it("splits long segments at word boundaries", () => {
    const words = Array.from({ length: 20 }, (_, i) => w(` word${i}`, i, i + 1));
    const lines = buildLines([w(words.map((x) => x.text).join(""), 0, 20)], words, 0, 30);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.flatMap((l) => l.words)).toHaveLength(20);
    lines.forEach((l) => expect(l.text.length).toBeLessThan(70));
  });
  it("clamps times to the window and survives a missing end", () => {
    const [line] = buildLines([{ text: " la", start: 14, end: NaN }], [], 0, 15);
    expect([line.start, line.end]).toEqual([14, 15]);
  });
  it("drops invented credits and endless repeats but keeps normal refrains", () => {
    expect(looksInvented("Thanks for watching!", 2)).toBe(true);
    expect(looksInvented("na ".repeat(30), 5)).toBe(true);
    expect(looksInvented("♪♪", 3)).toBe(true);
    expect(looksInvented("la la la la", 3)).toBe(false);
    expect(looksInvented("तुम ही हो, तुम ही हो", 4)).toBe(false);
  });
});
