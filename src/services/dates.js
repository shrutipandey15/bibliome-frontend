// One date format for the app (ui brief 2.3): "5 Dec 2026". Feeds may say
// "2 days ago" under a week, with the full date in a title for hover.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** "5 Dec 2026". A bare "YYYY-MM-DD" is cut from the string — read through a
 *  Date it would land on the day before west of Greenwich. */
export function fullDate(v) {
  if (!v) return "";
  if (typeof v === "string" && DATE_ONLY.test(v)) {
    return `${Number(v.slice(8, 10))} ${MONTHS[Number(v.slice(5, 7)) - 1]} ${v.slice(0, 4)}`;
  }
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "" : `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** Relative under a week ("just now", "5 min ago", "3 hours ago", "2 days ago"), else fullDate. */
export function feedDate(v, now = Date.now()) {
  const t = new Date(v).getTime();
  if (Number.isNaN(t)) return "";
  const mins = Math.floor(Math.max(0, now - t) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hour${hrs === 1 ? "" : "s"} ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days} day${days === 1 ? "" : "s"} ago`;
  return fullDate(v);
}

/** For a title attribute: "5 Dec 2026, 14:05" in the reader's clock. */
export function dateTimeTitle(v) {
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  return `${fullDate(d)}, ${d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
}

/** "14:05" in the reader's clock — beside a message, under its day separator. */
export function clockTime(v) {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

/** The reader's calendar day of a timestamp, for grouping ("2026-12-05"). */
export function localDay(v) {
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
