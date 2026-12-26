import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { searchPublicBooks } from "../services/api";
import { count, countOnce } from "../services/visitCounts";
import Cover from "./Cover";
import "./BookSearch.css";

const DEBOUNCE_MS = 250;

// The last answer, so Back from a book finds the same list and asks nobody again.
let last = null;

/**
 * Book search without an account: the box and its answers. `initial` is what to
 * have typed already, `onAsk` hears each search, `onPick` takes a book instead of
 * opening its page. `className="bs--hero"` is the landing page's: bigger, with the
 * answers in a panel over the page instead of pushing it down.
 */
export default function BookSearch({ initial = "", page = "search", label = null, autoFocus = false, className = "", onAsk, onPick }) {
  // Typing asks our own catalog; pressing Search asks everyone else too. The
  // outside sources are other people's servers, so a keystroke never reaches them.
  const [found, setFound] = useState(() => (last && last.ask.text.trim() === initial ? last : null));
  const [ask, setAsk] = useState(() => found?.ask || { text: initial, everywhere: false });
  const asked = useRef();
  asked.current = onAsk;

  const q = ask.text.trim();
  const enough = q.length >= 2;
  useEffect(() => {
    if (!enough) { setFound(null); return; }
    if (last?.ask === ask) return;              // `found` is always the answer to an `ask`
    let live = true;
    const timer = setTimeout(async () => {
      asked.current?.(q);
      try {
        const res = await searchPublicBooks(q, ask.everywhere);
        if (!live) return;
        setFound(last = { ask, ...res });
        countOnce("explored", page);
        if (ask.everywhere) count("search", page);
      } catch (error) { if (live) setFound({ ask, error, results: [] }); }
    }, ask.everywhere ? 0 : DEBOUNCE_MS);
    return () => { live = false; clearTimeout(timer); };
  }, [ask, q, enough, page]);

  const waiting = enough && found?.ask !== ask;
  const submit = (e) => {
    e.preventDefault();
    if (enough && !(waiting && ask.everywhere)) setAsk({ text: ask.text, everywhere: true });
  };
  const results = found?.results || [];

  let note = "";
  if (waiting) note = ask.everywhere ? "Looking everywhere…" : "Looking…";
  else if (found?.error) note = found.error.status === 429 ? "That’s a lot of searching. Give it a minute." : "Couldn’t search just now. Try again.";
  else if (found && ask.everywhere && !found.everywhere) note = "Couldn’t look further just now. This is what we have here.";
  else if (found && !results.length) note = ask.everywhere ? "Nothing found." : "Not one we have yet. Press Search to look everywhere.";
  else if (found && !ask.everywhere) note = "Not the one? Press Search to look everywhere.";

  const row = (b) => (
    <>
      <Cover className="bs-cover" url={b.cover_url} title={b.title} author={b.author} />
      <span className="bs-meta">
        <span className="bs-title">{b.title}</span>
        {b.author && <span className="bs-author">{b.author}</span>}
      </span>
    </>
  );
  return (
    <div className={`bs ${className}`}>
      {/* A real form, so it works before (or without) our code. */}
      <form className="bs-form" role="search" action="/books" onSubmit={submit}>
        <input className="bs-input" type="search" name="q" value={ask.text} maxLength={200} autoFocus={autoFocus}
          autoComplete="off" enterKeyHint="search"
          onChange={(e) => setAsk({ text: e.target.value, everywhere: false })}
          placeholder={label || "Title or author"} aria-label={label ? `${label}: title or author` : "Title or author"} />
        <button type="submit" className="btn primary">Search</button>
      </form>
      <div className={`bs-panel${enough ? " is-open" : ""}`}>
        <p className="bs-note" role="status">{note}</p>
        <ul className="bs-results" aria-busy={waiting}>
          {results.map((b) => (
            <li key={b.id}>
              {onPick
                ? <button type="button" className="bs-row" onClick={() => onPick(b)}>{row(b)}</button>
                : <Link className="bs-row" to={`/books/${b.id}`} state={{ book: b }}>{row(b)}</Link>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
