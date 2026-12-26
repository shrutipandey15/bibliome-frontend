import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ChevronLeft } from "lucide-react";
import { useJournal } from "../contexts/JournalContext";
import { ApiError, getBookAbout, getBookProfile, getEchoFeed } from "../services/api";
import BookEchoes from "../components/echo/BookEchoes";
import { EMOTIONS } from "../services/emotions";
import { chipStyle } from "../services/contrast";
import { notesParagraphs, titleSizePx } from "../services/bookPage";
import { useHead } from "../hooks/useHead";
import Cover from "../components/Cover";
import "./BookPage.css";

const SUPPORT_EMAIL = import.meta.env.VITE_SUPPORT_EMAIL;
const SOURCE = { google: "Google Books", openlibrary: "Open Library" };
const OURS = "bibliome";       // a summary of our own (backend, scripts/import_summaries.py)

/**
 * A book, whether or not it's on your shelf: what it's about and something real
 * to read from it. (/book/:entryId is the other one: what YOU recorded.)
 *
 * The first visit to a book asks outside sources and takes a few seconds, so the
 * title and cover the search already had are shown while that happens.
 */
export default function AboutBookPage() {
  const { bookId } = useParams();
  const { state, key } = useLocation();
  const navigate = useNavigate();
  const { entries, loading, shelveBook } = useJournal();
  const { about, error, load } = useAbout(bookId, getBookAbout);
  const [readers, setReaders] = useState(null);
  const [shelving, setShelving] = useState("idle");   // idle | adding | added | error

  useEffect(() => {
    let live = true;
    setReaders(null); setShelving("idle");
    // How it left readers is an extra: without it the page simply doesn't say.
    getBookProfile(bookId).then((p) => { if (live) setReaders(p); }).catch(() => {});
    return () => { live = false; };
  }, [bookId]);

  const book = about || state?.book;
  const mine = (entries || []).find((e) => e.book_id === bookId);
  const shelve = async () => {
    setShelving("adding");
    try { await shelveBook(book); setShelving("added"); }
    catch { setShelving("error"); }
  };

  // They tapped Want to read, and we asked for an account first: finish it. After
  // the shelf has loaded, or its arrival would drop the book from the list again.
  const finish = state?.then === "want" && !!about && !loading;
  useEffect(() => {
    if (!finish) return;
    navigate(`/books/${bookId}`, { replace: true, state: { book } });
    if (!mine) shelve();
  }, [finish]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <AboutBookView
      book={book} about={about} error={error} onRetry={() => load()}
      home={<Link className="bk-link" to="/">Back to your shelf</Link>}
      topbar={
        <div className="bk-topbar">
          <button type="button" className="bk-back" onClick={() => (key === "default" ? navigate("/") : navigate(-1))}>
            <ChevronLeft size={16} aria-hidden="true" />
            Back
          </button>
        </div>
      }
      actions={<>
        {mine ? (
          <Link className="btn primary" to={`/book/${mine.id}`}>On your shelf</Link>
        ) : (
          <button type="button" className="btn primary" onClick={shelve}
            disabled={shelving === "adding" || shelving === "added"}>
            {shelving === "added" ? "On your shelf" : shelving === "adding" ? "Adding…" : "Want to read"}
          </button>
        )}
        {/* The quick log, opened over this page by the header (App.jsx RouteRibbon). */}
        {!mine && shelving !== "added" && (
          <button type="button" className="btn secondary"
            onClick={() => navigate(`/books/${bookId}`, { replace: true, state: { then: "log", book } })}>
            I’ve read it
          </button>
        )}
        {shelving === "error" && <p className="bk-muted" role="alert">Couldn’t add it. Try again.</p>}
      </>}
    >
      <Readers profile={readers} />
      <BookEchoes title={book?.title} author={book?.author} fetcher={getEchoFeed} />
    </AboutBookView>
  );
}

/** What the server already put in this page (backend, routers/book_pages.py). */
function embedded(bookId) {
  try {
    const book = JSON.parse(document.getElementById("book-data").textContent);
    return book.id === bookId ? book : null;
  } catch { return null; }
}

/** The book's details from `fetcher`, and a way to ask again. */
export function useAbout(bookId, fetcher) {
  const [about, setAbout] = useState(() => embedded(bookId));
  const [error, setError] = useState(null);
  const load = useCallback(async (alive = () => true) => {
    setError(null);
    try {
      const found = await fetcher(bookId);
      if (alive()) setAbout(found);
    } catch (err) { if (alive()) setError(err); }
  }, [bookId, fetcher]);
  useEffect(() => {
    let live = true;
    const here = embedded(bookId);
    setAbout(here);
    if (!here) load(() => live);
    return () => { live = false; };
  }, [load, bookId]);
  return { about, error, load };
}

const shorten = (text, max = 155) => {
  const t = text.trim().replace(/\s+/g, " ");
  return t.length <= max ? t : `${t.slice(0, max).replace(/\s+\S*$/, "").replace(/[ ,;:.–—-]+$/, "")}…`;
};

/** The page itself, for readers and for visitors (VisitorBooks.jsx): the same
 *  book, with a different bar on top and a different thing to do about it. */
export function AboutBookView({ book, about, error, onRetry, home, topbar, actions, children }) {
  // Google reads this after the server's own tags (backend, routers/book_pages.py),
  // so both say the same: `listed` is the server's answer to "may this be in search".
  useHead({
    title: book ? `${book.title}${book.author ? ` by ${book.author}` : ""} — Bibliome` : "Bibliome",
    ...(book?.id && { canonical: `/books/${book.id}` }),
    ...(about?.blurb && { description: shorten(about.blurb) }),
    ...(book?.cover_url?.startsWith("https://") && { ogImage: book.cover_url }),
    ogType: "book",
    robots: about?.listed ? "index, follow" : "noindex, follow",
  });

  if (error && !(book && !about && error.status !== 404)) {
    const gone = error instanceof ApiError && error.status === 404;
    return (
      <div className="bk bk-state" role="alert">
        <p>{gone ? "We don’t have that book." : "Couldn’t open this book."}</p>
        {!gone && <button type="button" className="btn secondary" onClick={onRetry}>Try again</button>}
        {home}
      </div>
    );
  }
  if (!book) return <div className="bk bk-state" aria-busy="true">Opening…</div>;

  return (
    <div className="bk">
      {topbar}

      <main className="bk-main">
        <div className="bk-side">
          <header className="bk-header">
            <Cover className="bk-cover" url={book.cover_url} title={book.title} author={book.author} />
            <div className="bk-headtext">
              <h1 className="bk-title" style={{ fontSize: `${titleSizePx(book.title)}px` }}>{book.title}</h1>
              {book.author && <div className="bk-author">{book.author}</div>}
              {book.published_year && <div className="bk-dateline">{book.published_year}</div>}
            </div>
          </header>
          <div className="bk-actions ab-actions">{actions}</div>
        </div>

        <div className="bk-body" aria-busy={!about && !error}>
          {about ? <About about={about}>{children}</About>
            : error ? (
              <div className="bk-section" role="alert">
                <p className="bk-empty">Couldn’t fetch what this book is about.</p>
                <button type="button" className="bk-link" onClick={onRetry}>Try again →</button>
              </div>
            )
            : <p className="bk-muted bk-toread" role="status">Finding the blurb…</p>}
          {!about && children}
          {/* Corrections, and anyone who holds the rights to a blurb. */}
          {about && SUPPORT_EMAIL && (
            <a className="bk-link ab-wrong"
              href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Something wrong: ${book.title} (${book.id})`)}`}>
              Something wrong with this page?
            </a>
          )}
        </div>
      </main>
    </div>
  );
}

/** `children`, what it did to readers, goes straight after the blurb: an opening
 *  can run to a page, and that part is why anyone would come here for a book. */
function About({ about, children }) {
  const source = SOURCE[about.blurb_source];
  const google = about.blurb_source === "google" || about.preview_url;
  return (
    <>
      <section className="bk-section" aria-labelledby="ab-blurb-h">
        <h2 className="bk-label" id="ab-blurb-h">What it’s about</h2>
        {about.blurb ? (
          <>
            <Paragraphs text={about.blurb} />
            {about.blurb_source === OURS && <p className="bk-muted bk-small">Written for Bibliome</p>}
            {source && (
              <p className="bk-muted bk-small">
                From {about.blurb_url
                  ? <a href={about.blurb_url} target="_blank" rel="noopener noreferrer">{source}</a> : source}
              </p>
            )}
          </>
        ) : (
          <p className="bk-empty">
            {about.complete ? "No blurb in English for this one yet." : "Couldn’t reach the blurb just now. Try again later."}
          </p>
        )}
      </section>

      {children}

      {about.opening ? (
        <section className="bk-line" aria-labelledby="ab-open-h">
          <h2 className="bk-label" id="ab-open-h">How it opens</h2>
          <Paragraphs text={about.opening} />
          <p className="bk-muted bk-small">Public domain text</p>
        </section>
      ) : about.first_line && (
        <section className="bk-line" aria-labelledby="ab-open-h">
          <h2 className="bk-label" id="ab-open-h">The first line</h2>
          <p className="bk-quote ab-first">{about.first_line}</p>
          <p className="bk-muted bk-small">As recorded by Open Library</p>
        </section>
      )}

      {about.preview_url && (
        <section className="bk-section" aria-labelledby="ab-prev-h">
          <h2 className="bk-label" id="ab-prev-h">Preview</h2>
          <a className="bk-link" href={about.preview_url} target="_blank" rel="noopener noreferrer">
            {about.preview_kind === "full" ? "Full view" : "Limited preview"} on Google Books ↗
          </a>
        </section>
      )}
      {/* Google's terms: its mark sits beside anything that came from Google Books. */}
      {google && <img className="ab-google" src="https://books.google.com/googlebooks/images/poweredby.png" alt="Powered by Google" />}
    </>
  );
}

const Paragraphs = ({ text }) => (
  <div className="bk-notes">{notesParagraphs(text).map((p, i) => <p key={i}>{p}</p>)}</div>
);

/** What it did to readers. The server withholds this below its reader floor, and
 *  its confidence label always travels with it ("predicted · no reader…"). */
function Readers({ profile }) {
  const top = Object.entries(profile?.emotion_profile || {})
    .filter(([slug]) => EMOTIONS[slug])
    .sort(([, a], [, b]) => b.tagged_by_fraction - a.tagged_by_fraction || b.mean_strength - a.mean_strength)
    .slice(0, 5);
  return <FeelingChips slugs={top.map(([slug]) => slug)} note={profile?.confidence_label} />;
}

export function FeelingChips({ slugs, note }) {
  const known = (slugs || []).filter((slug) => EMOTIONS[slug]);
  if (!known.length) return null;
  return (
    <section className="bk-section" aria-labelledby="ab-readers-h">
      <h2 className="bk-label" id="ab-readers-h">How it left readers</h2>
      <div className="bk-chips">
        {known.map((slug) => <span className="bk-tag" key={slug} style={chipStyle(EMOTIONS[slug].color)}>{EMOTIONS[slug].label}</span>)}
      </div>
      <p className="bk-muted bk-small">{note}</p>
    </section>
  );
}
