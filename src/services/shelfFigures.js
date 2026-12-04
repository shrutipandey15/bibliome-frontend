// What "books read" and "average intensity" mean — the browser's copy of the one
// definition in the backend's app/services/shelf_figures.py. The shelf header,
// the stats row and the nav badge are computed here from the entries already in
// hand; DNA, Patterns and /me get the same two numbers from the server. Both
// sides are pinned to the same seeded shelf (shelfFigures.test.js and the
// backend's tests/test_shelf_figures_agree.py), so they can't drift again.
//
//   booksRead     every book opened: any status but want_to_read.
//   avgIntensity  the mean over books read that carry an intensity — exactly the
//                 books with a feeling tagged (an untagged book has none). null
//                 when nothing is rated.
import { openedBooks } from "../components/dna/constants";

// Mean of whole numbers to one decimal, halves rounded up, in integer arithmetic
// so it matches the server's mean_to_tenth exactly (Python's round() and
// toFixed() disagree on halves).
export function meanToTenth(values) {
  if (!values.length) return null;
  const n = values.length;
  const sum = values.reduce((a, b) => a + b, 0);
  return Math.floor((20 * sum + n) / (2 * n)) / 10;
}

export function readingFigures(entries) {
  const opened = openedBooks(entries);
  const rated = opened.map((e) => e.intensity).filter((v) => typeof v === "number");
  return { booksRead: opened.length, avgIntensity: meanToTenth(rated) };
}

// How an average prints: one decimal always ("8.0", not "8"), a dash for none.
export function formatAvg(avg) {
  return avg == null ? "—" : avg.toFixed(1);
}
