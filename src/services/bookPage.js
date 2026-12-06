// Pure rules for the book page (read mode). Kept out of the components so each
// can be tested without rendering.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-02" → "2 Dec 2026". */
export const dayLabel = (iso) =>
  iso ? `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}` : null;

/** "2026-12-02" → "Dec 2026". */
export const monthYear = (iso) =>
  iso ? `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}` : null;

/** The kept line steps down as it gets longer: 34px, then 24 past 120 characters,
 *  then 20 past 300. */
export const lineSizePx = (text) => {
  const n = [...(text || "")].length;
  return n > 300 ? 20 : n > 120 ? 24 : 34;
};

/** Title: 34px, 28px past ~14 characters. */
export const titleSizePx = (title) => ([...(title || "")].length > 14 ? 28 : 34);

/** Real paragraphs on blank lines; a single newline stays a line break (render
 *  with `white-space: pre-line`). Nothing is cut. */
export const notesParagraphs = (notes) =>
  (notes || "").split(/\n[ \t]*\n/).map((p) => p.replace(/^\n+|\n+$/g, "")).filter((p) => p.trim());

const LAND = { loved: "Loved it", liked: "Liked it", mixed: "Mixed", not_for_me: "Not for me" };

/** The pill under the author: "Loved it" is filled, the rest outline. A set-down
 *  book with no land says "Gave up". Nothing when land isn't set. */
export function landBadge(read) {
  if (read.land) return { text: LAND[read.land], filled: read.land === "loved" };
  if (read.status === "abandoned") return { text: "Gave up", filled: false };
  return null;
}

/** "Read 2 · Jun 2027" — dated by when it ended, else when it began, else bare. */
export function readLabel(read) {
  const when = monthYear(read.finished_at || read.started_at);
  return when ? `Read ${read.read_number} · ${when}` : `Read ${read.read_number}`;
}

/** The small line under the author. Never invents a date. */
export function dateLine(view, read) {
  if (view.entry.status === "want_to_read" && view.read_count === 0) return "On your To Read";
  if (view.read_count > 1) return view.read_count === 2 ? "Read twice" : `Read ${view.read_count} times`;
  switch (read.status) {
    case "finished": return read.finished_at ? `Finished ${dayLabel(read.finished_at)}` : "Finished · date not set";
    case "reading": return read.started_at ? `Started ${dayLabel(read.started_at)}` : "Reading";
    case "paused": return "Paused";
    case "abandoned": return read.set_down_at ? `Set down · ${monthYear(read.set_down_at)}` : "Set down";
    default: return "On your To Read";
  }
}

/** "Stopped around p. 140", or "Stopped around 35%" for a bare number. */
export const stoppedLine = (read) => {
  const s = (read.stopped_at || "").trim();
  if (s) return `Stopped around ${s}`;
  return read.progress != null ? `Stopped around ${read.progress}%` : null;
};

/** One diff row's right-hand side: "10 → gone", "9 → 10", "new · 8". */
export const diffAmount = (row) =>
  row.kind === "gone" ? `${row.from} → gone` : row.kind === "new" ? `new · ${row.to}` : `${row.from} → ${row.to}`;

/** What EntryModal is seeded with to edit one read: the book's own fields from
 *  the entry, everything else from that read. */
export function formEntry(view, read) {
  return {
    id: view.entry.id,
    title: view.entry.title,
    author: view.entry.author,
    cover_url: view.entry.cover_url,
    isbn: view.entry.isbn ?? null,
    status: read.status,
    started_at: read.started_at,
    finished_at: read.finished_at,
    progress: read.progress,
    stopped_at: read.stopped_at,
    emotions: read.feelings.map((f) => ({ emotion_id: f.slug, strength: f.intensity })),
    quote: read.own_line,
    notes: read.notes,
    verdict: read.land,
    verdict_reason: read.verdict_reason,
    dnf_reason: read.dnf_reason,
    other_feeling: read.other_feeling,
    other_feeling_family: read.other_feeling_family,
    felt_fine: read.felt_fine,
    arc_start_emotion_id: read.arc?.start ?? null,
  };
}
