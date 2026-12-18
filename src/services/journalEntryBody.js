/**
 * What goes inside a journal entry's ciphertext.
 *
 * Entries written before F sealed the bare prose. From F on, the sealed text is
 * a small JSON envelope — title, prose and the linked book — so the title and
 * which book an entry is about are encrypted exactly like the writing. The
 * server never sees any of the three (journalCryptoContract.md).
 *
 * Reading is backward compatible: anything that isn't a v2 envelope is an old
 * entry, and its whole plaintext is the prose. No migration job runs; an old
 * entry becomes an envelope the next time it's saved.
 */
const MARK = "bibliome_journal";

export function packBody({ title = "", text = "", book = null }) {
  return JSON.stringify({
    [MARK]: 2,
    title,
    text,
    book: book ? { id: book.id, title: book.title } : null,
  });
}

export function unpackBody(plaintext) {
  try {
    const o = JSON.parse(plaintext);
    if (o && o[MARK] === 2 && typeof o.text === "string") {
      return {
        title: typeof o.title === "string" ? o.title : "",
        text: o.text,
        book: o.book && o.book.id ? { id: String(o.book.id), title: String(o.book.title || "") } : null,
      };
    }
  } catch { /* not JSON: an entry from before F */ }
  return { title: "", text: plaintext, book: null };
}

/** Title, else the first line — what a list row or a link calls an entry. */
export function entryHeading(page) {
  if (page.title?.trim()) return page.title.trim();
  const first = (page.text || "").trim().split("\n")[0].trim();
  return first || "Untitled";
}
