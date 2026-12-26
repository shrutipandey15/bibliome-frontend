import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { getPublicBook, searchPublicBooks } from "../services/api";
import { stashReturn } from "../services/pendingInvite";
import { count, countBookPage, countOnce } from "../services/visitCounts";
import { useHead } from "../hooks/useHead";
import Cover from "../components/Cover";
import ThemeToggle from "../components/ThemeToggle";
import { AboutBookView, FeelingChips, useAbout } from "./AboutBookPage";
import "./BookPage.css";

/**
 * Books without an account: search, and a book's page. Books are open, people are
 * private: all a page says about readers is which feelings several of them share,
 * leaving out anyone who opted out. Signed in, the same addresses are
 * the member pages (App.jsx), so a link works for both.
 */

const DEBOUNCE_MS = 400;

// The last answer, so Back from a book finds the same list and asks nobody again.
let last = null;

function VisitorBar({ search }) {
  const { pathname, search: query } = useLocation();
  const park = () => stashReturn(pathname + query);     // signing in comes back here
  return (
    <header className="bk-topbar vb-bar">
      <Link className="vb-mark" to="/">Biblio<em>me</em></Link>
      <nav className="vb-nav" aria-label="Main">
        {search && <Link className="bk-link" to="/books">Search</Link>}
        <Link className="bk-link" to="/login" onClick={park}>Sign in</Link>
        <Link className="btn primary" to="/login?mode=register" onClick={park}>Begin →</Link>
        <ThemeToggle />
      </nav>
    </header>
  );
}

export function VisitorSearchPage() {
  useHead({ title: "Look up a book — Bibliome", robots: "noindex, nofollow" });
  const [params, setParams] = useSearchParams();
  // Typing asks our own catalog; pressing Search asks everyone else too. The
  // outside sources are other people's servers, so a keystroke never reaches them.
  const [found, setFound] = useState(() => (last && last.ask.text.trim() === params.get("q") ? last : null));
  const [ask, setAsk] = useState(() => found?.ask || { text: params.get("q") || "", everywhere: false });
  const syncUrl = useRef();
  syncUrl.current = setParams;

  useEffect(() => { countOnce("visit", "search"); }, []);

  const q = ask.text.trim();
  const enough = q.length >= 2;
  useEffect(() => {
    if (!enough) { setFound(null); return; }
    if (last?.ask === ask) return;              // `found` is always the answer to an `ask`
    let live = true;
    const timer = setTimeout(async () => {
      // In the address, so Back from a book finds the search still here.
      syncUrl.current({ q }, { replace: true });
      try {
        const res = await searchPublicBooks(q, ask.everywhere);
        if (!live) return;
        setFound(last = { ask, ...res });
        countOnce("explored", "search");
        if (ask.everywhere) count("search", "search");
      } catch (error) { if (live) setFound({ ask, error, results: [] }); }
    }, ask.everywhere ? 0 : DEBOUNCE_MS);
    return () => { live = false; clearTimeout(timer); };
  }, [ask, q, enough]);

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

  return (
    <div className="bk">
      <VisitorBar />
      <main className="vb-main">
        <h1 className="bk-title vb-h1">Look up a book</h1>
        <p className="bk-author">What it’s about, and how it opens. No account needed.</p>
        <form className="vb-form" role="search" onSubmit={submit}>
          <input className="vb-input" type="search" value={ask.text} maxLength={200} autoFocus
            onChange={(e) => setAsk({ text: e.target.value, everywhere: false })}
            placeholder="Title or author" aria-label="Title or author" />
          <button type="submit" className="btn primary" disabled={!enough}>Search</button>
        </form>
        <p className="bk-muted vb-note" role="status">{note}</p>
        <ul className="vb-results" aria-busy={waiting}>
          {results.map((b) => (
            <li key={b.id}>
              <Link className="vb-row" to={`/books/${b.id}`} state={{ book: b }}>
                <Cover className="vb-cover" url={b.cover_url} title={b.title} author={b.author} />
                <span className="vb-meta">
                  <span className="vb-title">{b.title}</span>
                  {b.author && <span className="bk-muted">{b.author}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}

export function VisitorBookPage() {
  const { bookId } = useParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const { about, error, load } = useAbout(bookId, getPublicBook);
  const book = about || state?.book;
  useEffect(() => { countBookPage(bookId); }, [bookId]);
  const signUpTo = (then) => {
    const { id, title, author, cover_url } = book;
    stashReturn(`/books/${bookId}`, { then, book: { id, title, author, cover_url } });
    navigate("/login?mode=register");
  };
  return (
    <AboutBookView
      book={book} about={about} error={error} onRetry={() => load()}
      home={<Link className="bk-link" to="/books">Look up another book</Link>}
      topbar={<VisitorBar search />}
      actions={<>
        <button type="button" className="btn primary" onClick={() => signUpTo("want")}>Want to read</button>
        <button type="button" className="btn secondary" onClick={() => signUpTo("log")}>I’ve read it</button>
        <p className="bk-muted bk-small">Saving it needs a free account: an email and a password.</p>
      </>}
    >
      <FeelingChips slugs={about?.feelings} note="Named by several readers here" />
    </AboutBookView>
  );
}
