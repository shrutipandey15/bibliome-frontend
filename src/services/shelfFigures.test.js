// Fix brief #1 / #2 — the browser half of the "every surface agrees" check. The
// seed is the same shape as the backend's tests/test_shelf_figures_agree.py:
// 17 tagged books (eight 10s), 8 untagged finished books, 1 set down with no
// feeling, 14 To Read. The backend test asserts DNA, the card, Patterns and /me
// print 26 and 8.4 for that shelf; this pins the shelf header, stats row and
// nav badge to the same two numbers.
import { describe, it, expect } from "vitest";
import { meanToTenth, readingFigures, formatAvg } from "./shelfFigures";

const STRENGTHS = [10, 10, 10, 10, 10, 10, 10, 10, 9, 9, 8, 8, 7, 7, 6, 5, 4];

function seededShelf() {
  const tagged = STRENGTHS.map((s, i) => ({
    id: `t${i}`, status: "finished", intensity: s, emotions: [{ emotion_id: "grief", strength: s }],
  }));
  const untagged = Array.from({ length: 8 }, (_, i) => ({
    id: `u${i}`, status: "finished", intensity: null, emotions: [],
  }));
  const setDown = [{ id: "d", status: "abandoned", intensity: null, emotions: [] }];
  const tbr = Array.from({ length: 14 }, (_, i) => ({
    id: `w${i}`, status: "want_to_read", intensity: null, emotions: [],
  }));
  return [...tagged, ...untagged, ...setDown, ...tbr];
}

describe("readingFigures", () => {
  it("counts books read, not the To Read pile", () => {
    expect(readingFigures(seededShelf()).booksRead).toBe(26);
  });

  it("averages only books with a feeling — untagged books are not 5s", () => {
    expect(readingFigures(seededShelf()).avgIntensity).toBe(8.4);
  });

  it("matches the server's rounding on exact halves (8.25 → 8.3)", () => {
    expect(meanToTenth([8, 8, 8, 9])).toBe(8.3);
    expect(meanToTenth([7, 8])).toBe(7.5);
    expect(meanToTenth([])).toBe(null);
  });

  it("prints one decimal, or a dash when nothing is rated", () => {
    expect(formatAvg(8)).toBe("8.0");
    expect(formatAvg(null)).toBe("—");
  });
});
