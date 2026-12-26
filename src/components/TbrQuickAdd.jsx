import { useState, useEffect, useRef } from "react";
import { resolveBook, searchBooks } from "../services/api";
import { useJournal } from "../contexts/JournalContext";
import "./TbrQuickAdd.css";

const DEBOUNCE_MS = 400;
const MAX_RESULTS = 6;

/**
 * Add book (§11 item 2): the one way in from the header and the + button. Search
 * first; each result offers "Want to read" (the TBR fast-add below, unchanged)
 * and "Log it" (the full form, book filled in, via `onLog`). `onManual` opens
 * the empty form for a book search can't find. The book itself opens its page
 * (`onOpen`): the blurb and a taste of it, before deciding anything.
 *
 * Want to read [B2.2] — search, one tap, done.
 *
 * The whole point is what it does NOT do. No modal, no emotion picker, no
 * intensity slider, no save button: the reader hasn't read this book, so there
 * is nothing to describe yet. Adding is a single tap on the result row, and the
 * row confirms in place rather than closing the surface — the common case is
 * shelving three books in a row, and a surface that dismisses itself after each
 * one turns that into three searches.
 */
export default function TbrQuickAdd({ onClose, onOpen, onLog, onManual, onImport }) {
  const { entries, shelveBook } = useJournal();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  // Keyed by result key: "adding" | "added" | "already" | "error".
  const [rowState, setRowState] = useState({});
  const [opening, setOpening] = useState(null);      // the row whose page is opening
  const [openError, setOpenError] = useState(null);
  const timer = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  useEffect(() => {
    if (query.trim().length < 2) { setResults([]); setSearching(false); return; }
    setSearching(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try {
        const found = await searchBooks(query.trim());
        setResults(found.slice(0, MAX_RESULTS));
      } catch { setResults([]); }
      setSearching(false);
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer.current);
  }, [query]);

  const add = async (book, key) => {
    if (rowState[key] === "adding" || rowState[key] === "added") return;
    setRowState((s) => ({ ...s, [key]: "adding" }));
    try {
      const created = await shelveBook(book);
      // The server is the authority on whether this was new. Saying "added" for
      // a book already on the shelf would be a small lie the reader can catch.
      setRowState((s) => ({ ...s, [key]: created ? "added" : "already" }));
    } catch {
      setRowState((s) => ({ ...s, [key]: "error" }));
    }
  };

  const open = async (book, key) => {
    if (opening) return;
    setOpening(key); setOpenError(null);
    try { onOpen(await resolveBook(book), book); }
    catch { setOpening(null); setOpenError(key); }
  };

  // Books already shelved before this session, so the row opens in the right
  // state instead of confirming an add that never happened.
  const shelved = new Set(
    (entries || []).map((e) => normKey(e.title, e.author))
  );

  return (
    <div className="tbr-quick" role="dialog" aria-label="Add a book">
      <div className="tbr-quick-bar">
        <input
          ref={inputRef}
          className="tbr-quick-input"
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && onClose?.()}
          placeholder="Search a book…"
          aria-label="Search books"
        />
        {onClose && (
          <button className="tbr-quick-close" onClick={onClose} aria-label="Close">×</button>
        )}
      </div>

      {searching && <p className="tbr-quick-hint">Searching…</p>}

      {!searching && query.trim().length >= 2 && results.length === 0 && (
        <p className="tbr-quick-hint">Nothing found.</p>
      )}

      <ul className="tbr-quick-results">
        {results.map((book, i) => {
          const key = `${normKey(book.title, book.author)}-${i}`;
          const state = rowState[key]
            || (shelved.has(normKey(book.title, book.author)) ? "already" : "idle");
          return (
            <li key={key} className={`tbr-quick-row is-${state}`}>
              <button type="button" className="tbr-quick-open" onClick={() => open(book, key)}
                disabled={!onOpen} aria-busy={opening === key} aria-label={`About ${book.title}`}>
                {book.cover_url
                  ? <img className="tbr-quick-cover" src={book.cover_url} alt="" loading="lazy" />
                  : <span className="tbr-quick-cover tbr-quick-cover-blank" aria-hidden="true" />}
                <span className="tbr-quick-meta">
                  <span className="tbr-quick-title">{book.title}</span>
                  {book.author && <span className="tbr-quick-author">{book.author}</span>}
                  {openError === key && <span className="tbr-quick-author" role="alert">Couldn’t open it. Try again.</span>}
                </span>
              </button>
              {/* Want to read: one tap, nothing else asked, and the search stays
                  open. Log it: the full form, with this book filled in. */}
              <button
                type="button"
                className="tbr-quick-want"
                onClick={() => add(book, key)}
                disabled={state === "adding" || state === "added" || state === "already"}
                aria-label={`${LABEL[state]}: ${book.title}`}
              >
                {LABEL[state]}
              </button>
              {onLog && (
                <button type="button" className="tbr-quick-log" onClick={() => onLog(book)}
                  aria-label={`Log it: ${book.title}`}>
                  Log it
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {onManual && (
        <button type="button" className="tbr-quick-manual" onClick={onManual}>
          Not here? Add it by hand →
        </button>
      )}
      {/* The only other way in was the empty shelf, so one logged book shut
          the door on an import (G). */}
      {onImport && (
        <button type="button" className="tbr-quick-manual" onClick={onImport}>
          Coming from Goodreads or StoryGraph? Import your library →
        </button>
      )}
    </div>
  );
}

const LABEL = {
  idle: "Want to read",
  adding: "…",
  added: "Added",
  already: "Already there",
  error: "Try again",
};

// Mirrors the server's dedupe rule closely enough to pre-mark rows. It is only
// ever used for display — the server, not this, decides what actually dedupes.
function normKey(title, author) {
  const n = (s) => (s || "").toLowerCase().replace(/[^\w\s]/g, "").replace(/\s+/g, " ").trim();
  return `${n(title)}|${n(author)}`;
}
