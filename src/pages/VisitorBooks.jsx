import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { getPublicBook, getPublicEchoes } from "../services/api";
import { stashReturn } from "../services/pendingInvite";
import { countBookPage, countOnce } from "../services/visitCounts";
import { useHead } from "../hooks/useHead";
import { guestHasRoom, saveGuest } from "../services/guestShelf";
import BookSearch from "../components/BookSearch";
import Modal from "../components/Modal";
import BookEchoes from "../components/echo/BookEchoes";
import QuickLog from "../components/firstweek/QuickLog";
import ThemeToggle from "../components/ThemeToggle";
import { AboutBookView, FeelingChips, useAbout } from "./AboutBookPage";
import "./BookPage.css";

/**
 * Books without an account: search, and a book's page. Books are open, people are
 * private: all a page says about readers is which feelings several of them share,
 * leaving out anyone who opted out, and the echoes they opened to anyone. Signed in, the same addresses are
 * the member pages (App.jsx), so a link works for both.
 */

export function VisitorBar({ search, back = null }) {
  const { pathname, search: query } = useLocation();
  const park = () => stashReturn(back || pathname + query);     // signing in comes back here
  return (
    <header className="bk-topbar vb-bar">
      <Link className="vb-mark" to="/">Biblio<em>me</em></Link>
      <nav className="vb-nav" aria-label="Main">
        {search && <Link className="bk-link vb-wide" to="/echoes">Echoes</Link>}
        {search && <Link className="bk-link" to="/books">Search</Link>}
        <Link className="bk-link" to="/login" onClick={park}>Sign in</Link>
        <Link className="btn primary" to="/login?mode=register" onClick={park}>Begin →</Link>
        <ThemeToggle />
      </nav>
    </header>
  );
}

/** The quick log, kept in this browser (services/guestShelf.js). */
export function GuestLog({ book, onSaved, onClose }) {
  return (
    <Modal onClose={onClose} ariaLabel={`Log ${book.title}`} className="rr-modal-card" backdropClassName="rr-modal-backdrop">
      <QuickLog book={book} onClose={onClose} onSave={(entry) => {
        saveGuest(book.id, entry);
        countOnce("guest_log", "dna");
        onSaved();
      }} />
    </Modal>
  );
}

export function VisitorSearchPage() {
  useHead({ title: "Look up a book — Bibliome", robots: "noindex, nofollow" });
  const [params, setParams] = useSearchParams();
  useEffect(() => { countOnce("visit", "search"); }, []);
  return (
    <div className="bk">
      <VisitorBar />
      <main className="vb-main">
        <h1 className="bk-title vb-h1">Look up a book</h1>
        <p className="bk-author">What it’s about, and how it opens. No account needed.</p>
        {/* In the address, so Back from a book finds the search still here. */}
        <BookSearch initial={params.get("q") || ""} autoFocus onAsk={(q) => setParams({ q }, { replace: true })} />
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
  const [logging, setLogging] = useState(false);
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
        <button type="button" className="btn secondary" onClick={() => (guestHasRoom(book.id) ? setLogging(true) : signUpTo("log"))}>I’ve read it</button>
        <p className="bk-muted bk-small">Want to read needs a free account. A book you’ve read can be logged without one.</p>
      </>}
    >
      <FeelingChips slugs={about?.feelings} note="Named by several readers here" />
      <BookEchoes title={book?.title} author={book?.author} fetcher={getPublicEchoes} />
      {logging && <GuestLog book={book} onClose={() => setLogging(false)} onSaved={() => navigate("/reading-dna")} />}
    </AboutBookView>
  );
}
