import { openedBooks, MIN_BOOKS } from "../components/dna/constants";
import { EMOTIONS } from "./emotions";

// What DNA actually counts: opened books with at least one feeling (the
// backend's `tagged_count`). Counting every opened book showed "5 / 5" to a
// reader the mirror then turned away.
export function taggedBooks(entries) {
  return openedBooks(entries).filter((e) => e.emotions?.length);
}

/** The feelings that come up most on the shelf so far, at least EARLY_AT books
 *  in and below the gate. Counts only — no archetype: below MIN_BOOKS the
 *  engine abstains, and a label at three books would be a guess. */
export const EARLY_AT = 3;
export function firstFeelings(entries, max = 3) {
  const tagged = taggedBooks(entries);
  if (tagged.length < EARLY_AT || tagged.length >= MIN_BOOKS) return [];
  return topFeelings(tagged, max).map(({ id, label }) => ({ id, label }));
}

/** Feelings by how many of these books they came up in, then by strength. */
export function topFeelings(tagged, max = 3) {
  const score = new Map();
  for (const e of tagged) {
    for (const em of e.emotions) {
      const [n, s] = score.get(em.emotion_id) || [0, 0];
      score.set(em.emotion_id, [n + 1, s + (em.strength || 0)]);
    }
  }
  return [...score.entries()]
    .filter(([id]) => EMOTIONS[id])
    .sort((a, b) => b[1][0] - a[1][0] || b[1][1] - a[1][1])
    .slice(0, max)
    .map(([id, [count]]) => ({ id, label: EMOTIONS[id].name, count }));
}

// "Don't remember" in Sort your shelf: never asked again on this device.
// ponytail: localStorage, so another device asks again; a server flag if readers notice.
const SKIP_KEY = "bibliome_sort_skipped";
export function forgotten() {
  try { return new Set(JSON.parse(localStorage.getItem(SKIP_KEY) || "[]")); } catch { return new Set(); }
}
export function forget(id) {
  const s = forgotten();
  s.add(id);
  try { localStorage.setItem(SKIP_KEY, JSON.stringify([...s])); } catch { /* private mode */ }
}

/** Books Sort your shelf asks about: read or set down, no feeling, not "it was
 *  fine", not forgotten. The remembered ones first — loved or hated (5 or 1
 *  star), then the ones the reader wrote about, then the most recent. */
export function sortQueue(entries, skip = forgotten()) {
  const ext = (r) => (r == null ? 3 : r === 5 || r === 1 ? 0 : r === 4 || r === 2 ? 1 : 2);
  const when = (e) => e.finished_at || e.created_at || "";
  return (entries || [])
    .filter((e) => ["finished", "abandoned"].includes(e.status) && !e.emotions?.length
      && !e.felt_fine && !skip.has(e.id) && !String(e.id).startsWith("temp-"))
    .sort((a, b) => ext(a.imported_rating) - ext(b.imported_rating)
      || (b.notes ? 1 : 0) - (a.notes ? 1 : 0)
      || (when(b) > when(a) ? 1 : when(b) < when(a) ? -1 : 0));
}

// Set by sign-up, read once by the shelf: "What do you read for?" as the last
// step of signing up, never again uninvited.
export const ASK_READ_FOR = "bibliome_ask_readfor";

// The Shelf's "books without a feeling" line, once DNA is running, shows only
// past this many (an import), so a reader with two untagged books isn't nagged.
export const SORT_LINE_AT = 10;

/** The echo, plus where the reader stands below the gate: "2 of 5". */
export function withProgress(profile) {
  if (!profile?.echo) return null;
  const below = profile.enough === false && typeof profile.tagged_count === "number";
  return { ...profile.echo, progress: below ? { n: profile.tagged_count, of: profile.needed ?? MIN_BOOKS } : null };
}
