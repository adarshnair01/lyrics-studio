import { describe, expect, it } from "vitest";
import { balanceRows, currentPiece } from "./pieces";
import { makeLine, wordTimes } from "./timing";

describe("one line at a time", () => {
  const line = makeLine({ start: 1, end: 7, text: "Are abhi abhi pyaara sa chahra dikha hai" });
  const words = wordTimes(line, "romanized");

  it("balances rows instead of stranding the last word", () => {
    expect(balanceRows([100, 100, 100, 100], 10, 330, 2)).toEqual([2, 2]);
  });

  it("never exceeds the width, adding a row if it must", () => {
    expect(balanceRows([300, 300, 300], 10, 320, 2)).toEqual([1, 1, 1]);
    expect(balanceRows([500], 10, 320, 1)).toEqual([1]);
  });

  it("shows every short line in turn, covering all words in order", () => {
    const seen: string[] = [];
    for (let t = line.start; t < line.end; t += 0.05) {
      const text = currentPiece(words, [3, 3, 2], line, t).map((w) => w.text).join(" ");
      if (seen[seen.length - 1] !== text) seen.push(text);
    }
    expect(seen).toEqual(["Are abhi abhi", "pyaara sa chahra", "dikha hai"]);
  });

  it("gives bunched-up words enough time to be read", () => {
    const bunched = words.map((w, i) => ({ ...w, start: i < 6 ? 1 + i * 0.02 : 6.9, end: 7 }));
    const shown = (t: number) => currentPiece(bunched, [3, 3, 2], line, t);
    expect(shown(1.3)[0].text).toBe("Are");
    expect(shown(1.7)[0].text).toBe("pyaara");
    expect(shown(6.5)[0].text).toBe("dikha");
    for (let t = 1; t < 7; t += 0.1) {
      for (const w of shown(t)) expect(w.start).toBeLessThanOrEqual(6.75);
    }
  });
});
