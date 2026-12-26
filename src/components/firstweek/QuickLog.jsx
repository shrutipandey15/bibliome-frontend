import { useState } from "react";
import FeelingTaps from "./FeelingTaps";

/**
 * Log it, the short way (G): the book from Add book's search, what it did to
 * you, Save. Everything else is "More details", the full form with the book
 * and the feelings carried over. A finished book; the form has every other
 * status. Want to read is not here: it stays one tap in the search.
 * Without an account there is no full form, so no `onMore` and no button.
 */
export default function QuickLog({ book, onSave, onMore, onClose }) {
  const [emotions, setEmotions] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave({
        title: book.title,
        author: book.author || null,
        cover_url: book.cover_url || null,
        isbn: book.isbn || null,
        status: "finished",
        emotions,
        // The strongest feeling, as the form does; none without a feeling.
        intensity: emotions.length ? Math.max(...emotions.map((e) => e.strength)) : null,
      });
    } catch {
      setError("Couldn’t save that book. Try again.");
      setSaving(false);
    }
  };

  return (
    <div className="fw-quick" role="dialog" aria-labelledby="fw-quick-title">
      <div className="fw-book">
        {book.cover_url
          ? <img className="fw-cover" src={book.cover_url} alt="" />
          : <span className="fw-cover fw-cover-blank" aria-hidden="true" />}
        <div>
          <h2 id="fw-quick-title" className="fw-title">{book.title}</h2>
          {book.author && <p className="fw-author">{book.author}</p>}
        </div>
        {onClose && <button type="button" className="fw-x" onClick={onClose} aria-label="Close">×</button>}
      </div>
      <p className="fw-ask">What did it do to you?</p>
      <FeelingTaps value={emotions} onChange={setEmotions} />
      {error && <p className="fw-error" role="alert">{error}</p>}
      <div className="fw-actions">
        {onMore && <button type="button" className="btn quiet" onClick={() => onMore(emotions)}>More details</button>}
        <button type="button" className="btn brass" onClick={save} disabled={saving}>
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
    </div>
  );
}
