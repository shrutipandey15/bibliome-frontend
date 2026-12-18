import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useJournal } from "../contexts/JournalContext";
import { MIN_BOOKS } from "../components/dna/constants";
import FeelingTaps from "../components/firstweek/FeelingTaps";
import { forget, sortQueue, taggedBooks } from "../services/firstWeek";
import { useHead } from "../hooks/useHead";
import "../components/firstweek/firstweek.css";

const NOTE_CHARS = 220;

/**
 * Sort your shelf (G): one untagged book at a time, for readers who arrived with
 * a library (an import) and anyone with books that never got a feeling. Nobody
 * is asked to do them all — DNA needs five, and the page says so and stops
 * asking at five. Skip puts a book at the back for now; Don't remember never
 * asks again; It was fine is the honest no-feeling answer the form has.
 */
export default function SortShelfPage() {
  useHead({ title: "Sort your shelf — Bibliome", robots: "noindex, nofollow" });
  const { entries, editEntry, loading } = useJournal();
  const navigate = useNavigate();
  // The queue is fixed once the shelf has loaded, so a save never reshuffles it.
  const [queue, setQueue] = useState(null);
  useEffect(() => {
    if (!loading && queue === null) setQueue(sortQueue(entries).map((e) => e.id));
  }, [loading, entries, queue]);
  const [emotions, setEmotions] = useState([]);
  const [done, setDone] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const startedBelow = useRef(null);
  if (startedBelow.current === null && !loading) startedBelow.current = taggedBooks(entries).length < MIN_BOOKS;
  const [dnaReady, setDnaReady] = useState(false);

  const byId = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const book = queue && byId.get(queue[0]);
  const tagged = taggedBooks(entries).length;

  const advance = () => { setQueue((q) => q.slice(1)); setEmotions([]); setError(null); };
  const save = async (data) => {
    setBusy(true);
    try {
      await editEntry(book.id, data);
      setDone((n) => n + 1);
      if (data.emotions && startedBelow.current && tagged + 1 >= MIN_BOOKS) {
        startedBelow.current = false;
        setDnaReady(true);
      }
      advance();
    } catch { setError("Couldn’t save that. Try again."); }
    setBusy(false);
  };
  const next = () => save({
    emotions,
    intensity: Math.max(...emotions.map((e) => e.strength)),
  });
  const fine = () => save({ felt_fine: true });
  const skip = () => { setQueue((q) => [...q.slice(1), q[0]]); setEmotions([]); setError(null); };
  const notRemembered = () => { forget(book.id); advance(); };

  const below = tagged < MIN_BOOKS;
  const progress = below
    ? `${tagged} of ${MIN_BOOKS} books with a feeling. At ${MIN_BOOKS}, your DNA.`
    : `${done} sorted · ${queue?.length ?? 0} to go`;

  if (queue === null) return <div className="fw-sort" aria-busy="true">Opening…</div>;

  return (
    <div className="fw-sort">
      <div className="fw-sort-bar">
        <Link to="/" className="fw-back">‹ Shelf</Link>
        <h1 className="fw-sort-title">Sort your shelf</h1>
        <p className="fw-sort-progress" aria-live="polite">{progress}</p>
      </div>

      {dnaReady ? (
        <section className="fw-sort-card fw-sort-done" aria-live="polite">
          <h2 className="fw-title">Your DNA is ready.</h2>
          <p className="fw-author">Five books with a feeling. See it now, or keep going.</p>
          <div className="fw-actions">
            <button type="button" className="btn quiet" onClick={() => setDnaReady(false)}>Keep going</button>
            <button type="button" className="btn brass" onClick={() => navigate("/?view=dna")}>See your DNA</button>
          </div>
        </section>
      ) : !book ? (
        <section className="fw-sort-card fw-sort-done">
          <h2 className="fw-title">That’s every book.</h2>
          <p className="fw-author">Nothing left without a feeling.</p>
          <div className="fw-actions"><Link className="btn brass" to="/">Back to your shelf</Link></div>
        </section>
      ) : (
        <section className="fw-sort-card" aria-labelledby="fw-sort-book">
          <div className="fw-book">
            {book.cover_url
              ? <img className="fw-cover" src={book.cover_url} alt="" />
              : <span className="fw-cover fw-cover-blank" aria-hidden="true" />}
            <div>
              <h2 id="fw-sort-book" className="fw-title">{book.title}</h2>
              {book.author && <p className="fw-author">{book.author}</p>}
              <p className="fw-meta">
                {book.status === "abandoned" ? "Set down" : book.finished_at ? `Finished ${book.finished_at.slice(0, 4)}` : "Read"}
                {book.imported_rating ? ` · you gave it ${book.imported_rating} ${book.imported_rating === 1 ? "star" : "stars"}` : ""}
              </p>
            </div>
          </div>
          {book.notes && (
            <blockquote className="fw-wrote">
              <span className="fw-wrote-label">You wrote</span>
              “{book.notes.length > NOTE_CHARS ? `${book.notes.slice(0, NOTE_CHARS).trimEnd()}…` : book.notes}”
            </blockquote>
          )}
          <p className="fw-ask">What did it do to you?</p>
          <FeelingTaps value={emotions} onChange={setEmotions} />
          {error && <p className="fw-error" role="alert">{error}</p>}
          <div className="fw-actions fw-sort-actions">
            <button type="button" className="btn quiet" onClick={skip} disabled={busy || queue.length < 2}>Skip</button>
            <button type="button" className="btn quiet" onClick={notRemembered} disabled={busy}>Don’t remember</button>
            <button type="button" className="btn quiet" onClick={fine} disabled={busy}>It was fine</button>
            <button type="button" className="btn brass" onClick={next} disabled={busy || !emotions.length}>Next</button>
          </div>
        </section>
      )}
    </div>
  );
}
