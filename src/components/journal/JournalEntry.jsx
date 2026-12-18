import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { MoreHorizontal } from "lucide-react";
import { usePrivateJournal } from "../../contexts/PrivateJournalContext";
import { useJournal } from "../../contexts/JournalContext";
import { entryHeading } from "../../services/journalEntryBody";
import { EMOTIONS } from "../../services/emotions";
import { inkOf } from "../../services/contrast";
import { countWords, longDate, timeOf } from "./format";

/** One entry, read in full: date, title, book, feelings, the writing; Edit,
 *  Delete (confirmed once) and the entries either side of it. */
export default function JournalEntry() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { pages, loading, removePage } = usePrivateJournal();
  const [menu, setMenu] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState(null);

  const at = pages.findIndex((p) => p.id === id);
  const page = pages[at];

  if (loading) return <div className="jr-quiet">Opening your journal…</div>;
  if (!page) {
    return (
      <div className="jr-quiet">
        This entry isn&rsquo;t here. It may have been deleted.{" "}
        <Link to="/journal" className="jr-link">All entries</Link>
      </div>
    );
  }

  // pages run newest first.
  const newer = pages[at - 1];
  const older = pages[at + 1];
  const words = countWords(page.text);

  const remove = async () => {
    setError(null);
    try {
      await removePage(page.id);
      navigate("/journal", { replace: true });
    } catch (err) {
      setError(err.message || "Couldn't delete this entry.");
    }
  };

  return (
    <article className="jr-entry">
      <div className="jr-entry-bar">
        <Link to="/journal" className="jr-link jr-link-quiet">All entries</Link>
        <div className="jr-entry-actions">
          <Link to={`/journal/${page.id}/edit`} className="jr-ghost">Edit</Link>
          <div className="jr-menu">
            <button
              type="button"
              className="jr-icon-btn jr-icon-btn--ruled"
              aria-label="More"
              aria-expanded={menu}
              onClick={() => { setMenu(!menu); setConfirming(false); }}
            >
              <MoreHorizontal size={16} />
            </button>
            {menu && (
              <div className="jr-menu-pop">
                <button type="button" className="jr-menu-item is-danger" onClick={() => { setMenu(false); setConfirming(true); }}>
                  Delete…
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {confirming && (
        <div className="jr-confirm-delete" role="alert">
          <span>Delete this entry? This can&rsquo;t be undone.</span>
          <div className="jr-confirm-actions">
            <button type="button" className="jr-ghost" onClick={() => setConfirming(false)}>Cancel</button>
            <button type="button" className="jr-danger" onClick={remove}>Delete</button>
          </div>
          {error && <div className="jr-error">{error}</div>}
        </div>
      )}

      <header className="jr-entry-head">
        <div className="jr-page-date">{longDate(page.entry_date)}{page.created_at && ` · ${timeOf(page.created_at)}`}</div>
        <h1 className="jr-entry-title">{entryHeading(page)}</h1>
        {page.book && <BookLine book={page.book} />}
        {page.emotions?.length > 0 && (
          <div className="jr-tags">
            {page.emotions.map((e) => {
              const meta = EMOTIONS[e.emotion_id] || {};
              return (
                <span key={e.emotion_id} className="jr-tag"
                  style={{ "--tag": meta.color || "var(--ink-faint)", "--tag-ink": inkOf(meta.color) }}>
                  <span className="jr-tag-dot" aria-hidden="true" />
                  {meta.label || e.emotion_id}
                </span>
              );
            })}
          </div>
        )}
      </header>

      <div className="jr-entry-body">
        {page.text.split(/\n{2,}/).map((para, i) => <p key={i}>{para}</p>)}
      </div>
      <div className="jr-words">{words} {words === 1 ? "word" : "words"}</div>

      <nav className="jr-entry-nav" aria-label="Other entries">
        {older ? <Link to={`/journal/${older.id}`} className="jr-entry-nav-link">← Older<span>{entryHeading(older)}</span></Link> : <span />}
        {newer && <Link to={`/journal/${newer.id}`} className="jr-entry-nav-link is-newer">Newer →<span>{entryHeading(newer)}</span></Link>}
      </nav>
    </article>
  );
}

/** The book, linked while it's still on the shelf; just its title if not. */
function BookLine({ book }) {
  const { entries } = useJournal();
  const onShelf = entries.some((e) => String(e.id) === book.id);
  return (
    <div className="jr-entry-book">
      About{" "}
      {onShelf ? <Link to={`/book/${book.id}`} className="jr-link">{book.title}</Link> : <em>{book.title}</em>}
    </div>
  );
}
