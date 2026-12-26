import { apiFetch } from "./api";
import { peekReturn, peekThen } from "./pendingInvite";

/**
 * Visits without an account, as daily totals (open access plan, Phase 3): "40
 * people opened a book page today", never who. No cookie and no id. The tab's own
 * storage remembers what it has already been counted for, until it is closed.
 */
const KEY = "bibliome_counted";

/** Every time. A count that fails must never be noticed. */
export function count(what, page) {
  apiFetch("/public/counts", { method: "POST", keepalive: true, body: JSON.stringify({ what, page }) }).catch(() => {});
}

/** Once per tab. Without storage it isn't counted: too few beats too many. */
export function countOnce(what, page) {
  try {
    const done = (sessionStorage.getItem(KEY) || "").split(" ");
    if (done.includes(what)) return;
    sessionStorage.setItem(KEY, [...done, what].join(" ").trim());
  } catch { return; }
  count(what, page);
}

const LAST_BOOK = "bibliome_last_book";
export function countBookPage(bookId) {
  countOnce("visit", "book");
  countOnce("saw_book", "book");
  count("book_page", "book");
  try {
    const before = sessionStorage.getItem(LAST_BOOK);
    sessionStorage.setItem(LAST_BOOK, bookId);
    if (before && before !== bookId) countOnce("explored", "book");
  } catch { /* storage unavailable */ }
}

/** Which page led to the sign-up form. */
export function signupPage(via) {
  if (via === "card") return "card";
  const from = peekReturn();
  if (from === "/?view=dna") return "dna";
  const then = peekThen();
  if (then?.then === "reply") return "other";
  if (then || /^\/books\/./.test(from || "")) return "book";
  if (/^\/books(\?|$)/.test(from || "")) return "search";
  return from ? "other" : "landing";
}
