import { useContext, useState } from "react";
import { JournalContext } from "../../contexts/JournalContext";
import { getEmotionFamilies } from "../../services/emotions";
import { postEcho } from "../../services/api";
import CrisisInterstitial from "./CrisisInterstitial";
import "./EchoComposer.css";

/**
 * Echo composer. [F3.2 / B3.2]
 *
 * Two panes. The left is a sheet with nothing on it but the sentence and the
 * friction line; the right holds everything that is *about* the sentence — the
 * book, the feeling, who sees it — and ends in the post button. The old single
 * column made you scroll past the anchor fields to reach the button, which put
 * the fiddly decisions between the reader and the thing they came to say.
 *
 * The emotion picker shows all twenty-one, grouped by family. The old "+14 more…"
 * reveal existed because a flat wall of twenty-one chips is unreadable — grouping
 * fixes the same problem without hiding two thirds of the vocabulary behind a
 * click. Still one primary and an optional second: no sprawl.
 */
const MAX_BODY = 500;
const WHO = [
  ["public", "Anyone", "No account needed. It can turn up in a search."],
  ["community", "Signed-in readers", "Nobody outside Bibliome."],
];

// `book`: {title, author, entryId} to start anchored to one of the reader's own
// shelf books (the book page's "Write an Echo").
export default function EchoComposer({ onPosted, onClose, book = null }) {
  const [body, setBody] = useState("");
  const [bookTitle, setBookTitle] = useState(book?.title || "");
  const [bookAuthor, setBookAuthor] = useState(book?.author || "");
  // The reader's own books are offered first in the title field; picking one
  // links the Echo to that shelf entry (the server also links an exact match).
  const shelf = useContext(JournalContext)?.entries ?? [];
  const [entryId, setEntryId] = useState(book?.entryId || null);
  const pickTitle = (value) => {
    setBookTitle(value);
    const own = shelf.filter((e) => e.title.toLowerCase() === value.trim().toLowerCase());
    setEntryId(own.length === 1 ? own[0].id : null);
    if (own.length === 1 && !bookAuthor) setBookAuthor(own[0].author || "");
  };
  const [primary, setPrimary] = useState(null);
  const [secondary, setSecondary] = useState(null);
  // Open unless they say otherwise, and said in full beside the button.
  const [visibility, setVisibility] = useState("public");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [crisis, setCrisis] = useState(null);
  const [held, setHeld] = useState(false);

  const toggleEmotion = (id) => {
    if (primary === id) { setPrimary(secondary); setSecondary(null); return; }
    if (secondary === id) { setSecondary(null); return; }
    if (!primary) { setPrimary(id); return; }
    if (!secondary) { setSecondary(id); return; }
    // Both taken — replace the primary, keep it to two max (no sprawl).
    setPrimary(id);
  };

  const submit = async () => {
    if (!body.trim() || busy) return;
    setError("");
    setBusy(true);
    try {
      const res = await postEcho({
        body: body.trim(),
        book_title: bookTitle.trim() || null,
        book_author: bookAuthor.trim() || null,
        primary_emotion: primary,
        secondary_emotion: secondary,
        visibility,
        ...(entryId ? { entry_id: entryId } : {}),
      });
      if (res.crisis) { setCrisis(res.crisis); return; }
      if (res.held_for_review) { setHeld(true); return; }
      onPosted?.(res.echo);
      onClose?.();
    } catch (err) {
      setError(err.message || "Couldn't post your echo.");
    } finally {
      setBusy(false);
    }
  };

  if (crisis) return <CrisisInterstitial crisis={crisis} onClose={onClose} />;

  if (held) {
    return (
      <div className="ec ec-held" role="status" aria-live="polite">
        <div className="ec-held-glyph" aria-hidden="true">◷</div>
        <h2 className="ec-title">Held for review.</h2>
        <p className="ec-held-text">
          Something in this tripped the filter. A human will look at it, and it lands in
          your feed once it clears.
        </p>
        <div className="ec-footer"><button className="btn brass" onClick={onClose}>Okay</button></div>
      </div>
    );
  }

  const families = getEmotionFamilies();
  const picked = [primary, secondary].filter(Boolean).length;
  const pickHint = picked === 0 ? "up to two" : picked === 1 ? "one more, if you want" : "that's both";

  return (
    <div className="ec">
      {/* ── the sheet ── */}
      <div className="ec-write">
        <div className="ec-write-head">
          <span className="ec-kicker">write an echo</span>
          <span className={`ec-count ${body.length > MAX_BODY - 60 ? "near" : ""}`}>
            {body.length} / {MAX_BODY}
          </span>
        </div>
        <p className="ec-friction">What did it do to you? No one's grading this.</p>
        <div className="ec-write-rule" />
        <textarea
          className="ec-body"
          placeholder="What did this book actually do to you?"
          value={body}
          maxLength={MAX_BODY}
          onChange={(e) => setBody(e.target.value)}
          aria-label="Your reflection"
        />
        {/* The rules of the room, stated where you're breaking or keeping them. */}
        <div className="ec-write-foot">no formatting · no edits after posting · no counts, ever</div>
      </div>

      {/* ── what the sheet is about ── */}
      <div className="ec-anchor">
        <div className="ec-label">anchor to a book <span className="ec-opt">optional</span></div>
        <input className="ec-input" placeholder="Title" value={bookTitle} list="ec-shelf"
          onChange={(e) => pickTitle(e.target.value)} />
        <datalist id="ec-shelf">
          {[...new Set(shelf.filter((e) => e.status !== "want_to_read").map((e) => e.title))].map((t) => <option key={t} value={t} />)}
        </datalist>
        <input className="ec-input" placeholder="Author" value={bookAuthor} onChange={(e) => setBookAuthor(e.target.value)} />

        <div className="ec-feel-head">
          <span className="ec-label">the feeling</span>
          <span className={`ec-pick-hint ${picked === 2 ? "full" : ""}`}>{pickHint}</span>
        </div>

        <div className="ec-fams" role="group" aria-label="Anchor emotions">
          {families.map(({ family, emotions }) => (
            <div key={family}>
              <div className="ec-fam-name">{family}</div>
              <div className="ec-emo">
                {emotions.map(([id, e]) => {
                  const on = primary === id || secondary === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={on}
                      className={`ec-emo-chip ${on ? "active" : ""} ${primary === id ? "primary" : ""}`}
                      style={{ "--emo-c": e.color }}
                      onClick={() => toggleEmotion(id)}
                    >
                      <span className="ec-emo-swatch" />
                      {e.label || id}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="ec-vis-block">
          <div className="ec-label" id="ec-vis-h">who can read it</div>
          <div className="ec-vis" role="group" aria-labelledby="ec-vis-h">
            {WHO.map(([value, name, sub]) => (
              <button key={value} type="button" aria-pressed={visibility === value}
                className={`ec-vis-opt ${visibility === value ? "active" : ""}`} onClick={() => setVisibility(value)}>
                <div className="ec-vis-name">{name}</div>
                <div className="ec-vis-sub">{sub}</div>
              </button>
            ))}
          </div>
          <p className="ec-vis-note">It carries your handle, never your email. You can change this later.</p>
        </div>

        {error && <div className="ec-error" role="alert" aria-live="assertive">{error}</div>}

        <div className="ec-footer">
          <button className="ec-cancel" onClick={onClose} disabled={busy}>cancel</button>
          <button className="btn brass" onClick={submit} disabled={!body.trim() || busy}>
            {busy ? "Posting…" : "Post echo"}
          </button>
        </div>
      </div>
    </div>
  );
}
