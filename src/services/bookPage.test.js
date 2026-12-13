import { describe, it, expect } from "vitest";
import {
  dateLine, diffAmount, formEntry, landBadge, lineSizePx, notesParagraphs, readLabel, stoppedLine, titleSizePx,
} from "./bookPage";

const view = (over = {}, read = {}) => ({
  entry: { id: "e1", title: "T", author: "A", status: "finished" },
  read_count: 1,
  ...over,
  _read: { read_number: 1, status: "finished", feelings: [], ...read },
});

describe("lineSizePx — the kept line steps down at 120 and 300 characters", () => {
  it.each([[1, 28], [120, 28], [121, 20], [300, 20], [301, 16]])("%i chars → %ipx", (n, px) => {
    expect(lineSizePx("x".repeat(n))).toBe(px);
  });
  it("counts characters, not UTF-16 units", () => {
    expect(lineSizePx("😀".repeat(120))).toBe(28);
  });
});

it("title drops to 28px past ~14 characters", () => {
  expect(titleSizePx("1984")).toBe(40);
  expect(titleSizePx("The Hero of Ages")).toBe(28);
});

describe("notesParagraphs", () => {
  it("splits on blank lines and keeps single newlines inside a paragraph", () => {
    expect(notesParagraphs("one\ntwo\n\n\nthree 😀\n")).toEqual(["one\ntwo", "three 😀"]);
  });
  it("is empty for nothing or whitespace", () => {
    expect(notesParagraphs(null)).toEqual([]);
    expect(notesParagraphs("  \n\n ")).toEqual([]);
  });
});

describe("dateLine — never invents a date", () => {
  const line = (over, read) => { const v = view(over, read); return dateLine(v, v._read); };
  it("finished, with and without a date", () => {
    expect(line({}, { finished_at: "2026-12-02" })).toBe("Finished 2 Dec 2026");
    expect(line({}, {})).toBe("Finished · date not set");
  });
  it("reading, paused, set down", () => {
    expect(line({}, { status: "reading", started_at: "2026-11-01" })).toBe("Started 1 Nov 2026");
    expect(line({}, { status: "paused" })).toBe("Paused");
    expect(line({}, { status: "abandoned", set_down_at: "2026-10-09" })).toBe("Set down · Oct 2026");
    expect(line({}, { status: "abandoned" })).toBe("Set down");
  });
  it("to read, and rereads", () => {
    expect(line({ read_count: 0, entry: { status: "want_to_read" } }, { status: "want_to_read" })).toBe("On your To Read");
    expect(line({ read_count: 2 }, {})).toBe("Read twice");
    expect(line({ read_count: 3 }, {})).toBe("Read 3 times");
  });
});

describe("landBadge", () => {
  it("loved is filled; the rest are outline; none when unset", () => {
    expect(landBadge({ land: "loved" })).toEqual({ text: "Loved it", filled: true });
    expect(landBadge({ land: "liked" })).toEqual({ text: "Liked it", filled: false });
    expect(landBadge({ land: "mixed" })).toEqual({ text: "Mixed", filled: false });
    expect(landBadge({ land: "not_for_me" })).toEqual({ text: "Not for me", filled: false });
    expect(landBadge({ land: null, status: "finished" })).toBeNull();
  });
  it("a set-down book with no land says Set down", () => {
    expect(landBadge({ land: null, status: "abandoned" })).toEqual({ text: "Set down", filled: false });
  });
});

it("readLabel is dated by when it ended, else began, else bare", () => {
  expect(readLabel({ read_number: 2, finished_at: "2027-06-10" })).toBe("Read 2 · Jun 2027");
  expect(readLabel({ read_number: 1, started_at: "2026-12-01" })).toBe("Read 1 · Dec 2026");
  expect(readLabel({ read_number: 3 })).toBe("Read 3");
});

it("diffAmount", () => {
  expect(diffAmount({ kind: "gone", from: 10 })).toBe("10 → gone");
  expect(diffAmount({ kind: "changed", from: 9, to: 10 })).toBe("9 → 10");
  expect(diffAmount({ kind: "new", to: 8 })).toBe("new · 8");
});

it("stoppedLine prefers their words, then progress, else nothing", () => {
  expect(stoppedLine({ stopped_at: "p. 140" })).toBe("Stopped around p. 140");
  expect(stoppedLine({ progress: 35 })).toBe("Stopped around 35%");
  expect(stoppedLine({})).toBeNull();
});

it("formEntry seeds the edit form from the chosen read, not the shelf copy", () => {
  const e = formEntry(
    { entry: { id: "e1", title: "T", author: "A", cover_url: null, isbn: null } },
    { status: "finished", feelings: [{ slug: "awe", intensity: 9 }], own_line: null, notes: "n", land: "loved",
      started_at: null, finished_at: "2026-01-01", arc: null },
  );
  expect(e.emotions).toEqual([{ emotion_id: "awe", strength: 9 }]);
  expect(e.quote).toBeNull();            // a line saved on an earlier read is not this read's own
  expect(e.verdict).toBe("loved");
  expect(e.arc_start_emotion_id).toBeNull();
});
