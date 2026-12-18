import { useState, useEffect, useMemo, useRef } from "react";
import { chipStyle, inkOf } from "../services/contrast";
import CollectionsPicker from "./CollectionsPicker";
import { Loader2, BookOpen, Pencil } from "lucide-react";
import { EMOTIONS, getEmotionFamilies } from "../services/emotions";
import { searchBooks } from "../services/api";
import useIsNarrow from "../hooks/useIsNarrow";
import "./EntryModal.css";
import { fullDate } from "../services/dates";
import Cover from "./Cover";
import { OverflowMenu } from "./chat/ChatMessage";

// A strength slider filled, up to its value, in the feeling's own colour.
const sliderStyle = (color, v) => ({ "--fill": inkOf(color) || "var(--ink-soft)", "--pct": `${((v - 1) / 9) * 100}%` });

// Exported so a test can pin the bands (fix brief #32): 4/10 used to read
// "lingered", stronger than the "okay-ish" a 4 usually means.
export const INTENSITY_LABELS = [
  "", "barely", "barely", "a little", "a little",
  "felt it", "felt it", "couldn't shake it", "couldn't shake it", "wrecked", "wrecked",
];

// Strength an emotion gets the moment you tap it. Keep tagging fast: default,
// adjust only when it matters. [Part B]
const DEFAULT_STRENGTH = 6;

// Mirrors `EntryStatus` in the backend's app/schemas/entry.py. All six have been
// storable since migration 022, but this list offered three, so the reader had
// no way to say a book was abandoned — which also meant the DNF reason axis and
// the abandonment insights could never fire from the UI.
//
// Order is the reading arc: not started → in progress → the three ways it ends →
// read again. Exported so a test can pin it against the backend vocabulary.
export const STATUS_OPTIONS = [
  { value: "want_to_read", label: "Want to read" },
  { value: "reading",      label: "Reading" },
  { value: "paused",       label: "Paused" },
  { value: "abandoned",    label: "Set down" },
  { value: "finished",     label: "Finished" },
  { value: "reread",       label: "Reread" },
];

// The two ways a reader stops. Both count as put-down in the backend's DNF
// tally, so both are asked why.
export const DNF_STATUSES = ["abandoned", "paused"];
// Only an open book has a "how far in"; the backend stores progress for these.
export const PROGRESS_STATUSES = ["reading", "paused"];

// "How did it land?" — asked in the open once a book is finished (or reread).
// Optional, never gates save. Mirrors `Verdict` in the backend's
// app/schemas/entry.py; exported so a test can pin the two lists together.
export const VERDICT_OPTIONS = [
  { value: "loved",      label: "Loved it" },
  { value: "liked",      label: "Liked it" },
  { value: "mixed",      label: "Mixed" },
  { value: "not_for_me", label: "Not for me" },
];
// Only a book the reader got to the end of has a verdict.
export const VERDICT_STATUSES = ["finished", "reread"];
// The verdicts that earn a "what went wrong?" follow-up.
export const NEGATIVE_VERDICTS = ["mixed", "not_for_me"];
// Mirrors `VerdictReason` in app/schemas/entry.py.
export const VERDICT_REASON_OPTIONS = [
  { value: "ending_let_me_down", label: "The ending let me down" },
  { value: "overhyped",          label: "Overhyped" },
  { value: "didnt_connect",      label: "Didn't connect" },
  { value: "badly_written",      label: "Badly written" },
  { value: "forgettable",        label: "Forgettable" },
];
// The "something else…" box: the reader's own words for a feeling we don't have.
// Mirrors MAX_OTHER_FEELING_CHARS in the backend.
export const MAX_OTHER_FEELING = 80;

// Why a book was put down — shown for both DNF_STATUSES.
// Mirrors `DnfReason` in the backend's app/schemas/entry.py. The API validates
// against that Literal, so a value offered here but missing there is a 422 the
// reader can do nothing about. Exported so a test can pin the two lists together.
export const DNF_OPTIONS = [
  { value: "bored",         label: "Too slow" },
  { value: "too_much",      label: "Too much" },
  { value: "badly_written", label: "Badly written" },
  { value: "wrong_time",    label: "Wrong time" },
  { value: "lost_me",       label: "I got lost" },
  { value: "drifted",       label: "Just drifted" },
];

// A single-select one-tap axis (verdict, DNF reason). Tapping the active option
// clears it — every axis here is optional. `wrap` lays the taps out as separate
// chips instead of a joined segmented control (for the longer DNF list).
function OneTap({ label, options, value, onChange, wrap }) {
  return (
    <div className="em-field">
      <div className="label-sm em-field-label">{label}</div>
      <div className={`em-oneshot ${wrap ? "em-oneshot-wrap" : ""}`} role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            className={`em-tap ${value === o.value ? "active" : ""}`}
            onClick={() => onChange(value === o.value ? null : o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

// How an already-shelved copy describes itself in the notice. Only ever states
// what the entry actually holds — no date invented for a book that hasn't got one.
function describeShelved(e) {
  const parts = [];
  const when = (iso) => fullDate(iso) || null;
  const finished = e.finished_at && when(e.finished_at);
  const started = e.started_at && when(e.started_at);
  if (e.status === "finished" && finished) parts.push(`finished ${finished}`);
  else if (e.status === "finished") parts.push("finished");
  else if (e.status === "reading") parts.push(started ? `reading since ${started}` : "currently reading");
  else if (e.status === "want_to_read") parts.push("on your want-to-read");
  else if (e.status === "abandoned") parts.push("put down");
  else if (e.status === "paused") parts.push(started ? `paused since ${started}` : "paused");
  else if (e.status === "reread") parts.push(finished ? `reread, first finished ${finished}` : "reread");
  const emo = e.emotions?.[0] && EMOTIONS[e.emotions[0].emotion_id];
  if (emo) parts.push(`tagged ${emo.name.toLowerCase()}`);
  return parts.join(" · ");
}

/**
 * Close a form, asking first if it holds unsaved changes (fix brief #11). The
 * one guard for every way out — Escape, the backdrop, "cancel" — so none of
 * them can throw a draft away silently.
 */
export function confirmDiscard(dirty, close, isNew = false) {
  if (dirty && !window.confirm(isNew ? "Discard this book?" : "Discard this entry? What you've filled in won't be saved.")) return;
  close();
}

export default function EntryModal({
  entry, onSave, onDelete, onClose, onFinish, onCheckin, onDirtyChange,
  // Returns the already-shelved copy of what's being typed, or null. Defaulted
  // so every existing caller (and every test) behaves exactly as before.
  findDuplicate = () => null,
  onOpenExisting,
  // Opened from a "add it →" link on the book page: scroll to and focus that
  // part of the form. "feelings" | "quote" | "notes".
  focusField = null,
  // A new book opened from a "not tagged yet" feeling on Patterns starts with
  // that feeling chosen (handoff D).
  initialFeeling = null,
  // A new book picked in Add book's search ("Log it", §11 item 2): its title,
  // author, cover and isbn arrive filled in, as if chosen from this form's search.
  initialBook = null,
  // Feelings already picked in the quick log, carried into "More details" (G).
  initialEmotions = null,
}) {
  const [title, setTitle] = useState(entry?.title || initialBook?.title || "");
  const [author, setAuthor] = useState(entry?.author || initialBook?.author || "");
  const [coverUrl, setCoverUrl] = useState(entry?.cover_url || initialBook?.cover_url || "");
  const [isbn, setIsbn] = useState(entry?.isbn || initialBook?.isbn || "");
  // Per-emotion intensity [Part B]: each tagged emotion carries its own 1–10
  // strength. Round-trips from EmotionOut.strength on edit.
  const [emotions, setEmotions] = useState(
    entry?.emotions?.map((e) => ({ id: e.emotion_id, strength: e.strength ?? DEFAULT_STRENGTH }))
      || initialEmotions?.map((e) => ({ id: e.emotion_id, strength: e.strength }))
      || (initialFeeling ? [{ id: initialFeeling, strength: DEFAULT_STRENGTH }] : []),
  );
  const [openFamily, setOpenFamily] = useState(null);
  const [quote, setQuote] = useState(entry?.quote || "");
  // Full entry fields [F2.1 / B2.4]: reading status, dates, private notes.
  // A new book starts as Reading (UI brief): the common case when logging one.
  const [status, setStatus] = useState(entry?.status || "reading");
  // How far in, only asked while a book is open. "" means the reader hasn't
  // said, which is saved as null — not as 0%. [F2.8]
  const [progress, setProgress] = useState(
    entry?.progress == null ? "" : String(entry.progress)
  );
  const [startedAt, setStartedAt] = useState(entry?.started_at || "");
  const [finishedAt, setFinishedAt] = useState(entry?.finished_at || "");
  const [notes, setNotes] = useState(entry?.notes || "");
  // Disambiguating axes [Part C]: both optional, both skippable.
  const [verdict, setVerdict] = useState(entry?.verdict || null);
  const [dnfReason, setDnfReason] = useState(entry?.dnf_reason || null);
  // Where they stopped, in their own words ("p. 140", "35%"). Optional.
  const [stoppedAt, setStoppedAt] = useState(entry?.stopped_at || "");
  const [verdictReason, setVerdictReason] = useState(entry?.verdict_reason || null);
  const [otherFeeling, setOtherFeeling] = useState(entry?.other_feeling || "");
  const [otherOpen, setOtherOpen] = useState(Boolean(entry?.other_feeling));
  // The family open when the words were typed: kept beside them, never counted
  // — it says near which feelings the list is missing one (#28).
  const [otherFamily, setOtherFamily] = useState(entry?.other_feeling_family || null);
  // "It was fine": an honest answer that records no feeling (#27).
  const [fine, setFine] = useState(Boolean(entry?.felt_fine));
  const asksVerdict = VERDICT_STATUSES.includes(status);
  const asksVerdictReason = asksVerdict && NEGATIVE_VERDICTS.includes(verdict);

  // The optional tail — verdict, quote, notes — folds away on a phone so the
  // fast path is one screen. It does NOT fold when editing a book that already
  // has any of them: collapsing a reader's own notes out of sight is how they
  // get silently overwritten by someone who thought the field was empty. Read
  // from `entry` rather than live state, so the fold doesn't spring open again
  // while you're typing into it.
  const isNarrow = useIsNarrow();

  // ── The phone wizard ──
  //
  // Below 640 a NEW entry is asked as three questions instead of presented as
  // one form. The form is ~10 field groups; on a phone that is four screens of
  // scrolling before the reader knows whether they are nearly done, and the one
  // required field (title) is at the top with the save at the very bottom.
  //
  // Editing is deliberately NOT stepped. An edit is usually a one-field fix —
  // "actually I finished it Tuesday" — and walking three steps to change a date
  // is worse than scrolling to it. Desktop is not stepped either: the whole form
  // fits there, and stepping would only add clicks.
  //
  // `useIsNarrow` reports "wide" where matchMedia is missing (jsdom), so every
  // existing test and every server render takes exactly the path it took before.
  const wizard = isNarrow && !entry?.id;
  const [step, setStep] = useState(1);

  // A want-to-read book hasn't been read, so "what did it do to you?" is a
  // question the reader can't answer yet. On the phone wizard that screen is
  // mandatory scrolling past nothing; drop it and the flow is two steps. The
  // desktop form just leaves the emotions blank, so it needs no branch.
  const skipEmotions = status === "want_to_read";
  const STEPS = wizard && skipEmotions ? 2 : 3;
  // Wizard section → step number. Status is asked before emotions so the wizard
  // knows whether the emotions step applies at all.
  const stepFor = { book: 1, status: 2, emotions: 3 };
  const onStep = (section) => !wizard || step === stepFor[section];

  // Changing the status back to want-to-read on step 2 shrinks the wizard; if
  // the reader was already on step 3, pull them back onto the last real step.
  useEffect(() => { if (step > STEPS) setStep(STEPS); }, [step, STEPS]);

  const [moreOpen, setMoreOpen] = useState(
    () => !isNarrow || Boolean(entry?.quote || entry?.notes),
  );
  // Above 640 the <summary> is hidden, so a resize must never leave it shut with
  // no way to reopen it. Only forces open — a phone user's own toggle stands.
  useEffect(() => { if (!isNarrow) setMoreOpen(true); }, [isNarrow]);

  // Land on the part of the form the reader asked for (book page "add it →").
  useEffect(() => {
    if (!focusField) return;
    if (focusField !== "feelings") setMoreOpen(true);
    // After the open <details> has laid out.
    const t = setTimeout(() => {
      const el = document.querySelector(`[data-field="${focusField}"]`);
      el?.scrollIntoView?.({ block: "center" });
      if (focusField !== "feelings") el?.focus?.();
    }, 0);
    return () => clearTimeout(t);
  }, [focusField]);

  const families = getEmotionFamilies();
  useEffect(() => {
    if (wizard && step === stepFor.emotions && openFamily === null && families[0]) {
      setOpenFamily(families[0].family);
    }
  }, [wizard, step, openFamily, families]);

  const [searchResults, setSearchResults] = useState([]);
  const [showResults, setShowResults] = useState(false);
  const [searching, setSearching] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const searchTimeout = useRef(null);
  const resultsRef = useRef(null);
  const inputRef = useRef(null);
  const justSelected = useRef(false);
  const isEditing = useRef(!!entry?.id);

  useEffect(() => {
    if (isEditing.current) return;
    if (justSelected.current) { justSelected.current = false; return; }
    // A book handed in already chosen (Log it) doesn't reopen the search while
    // its title is untouched. A compare, not a one-shot flag, so it holds when
    // an effect runs twice.
    if (initialBook && title === initialBook.title) return;
    if (title.length < 3) { setSearchResults([]); setShowResults(false); return; }
    setSearching(true);
    clearTimeout(searchTimeout.current);
    searchTimeout.current = setTimeout(async () => {
      try {
        const results = await searchBooks(title.trim());
        setSearchResults(results.slice(0, 5));
        setShowResults(results.length > 0);
        setSelectedIndex(-1);
      } catch { setSearchResults([]); }
      setSearching(false);
    }, 600);
    return () => clearTimeout(searchTimeout.current);
  }, [title]);

  useEffect(() => {
    const handleClick = (e) => {
      if (resultsRef.current && !resultsRef.current.contains(e.target) &&
          inputRef.current && !inputRef.current.contains(e.target)) {
        setShowResults(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const selectBook = (book) => {
    justSelected.current = true;
    setTitle(book.title);
    setAuthor(book.author || "");
    setCoverUrl(book.cover_url || "");
    setIsbn(book.isbn || "");
    setShowResults(false);
    setSearchResults([]);
  };
  const useCustomTitle = () => {
    justSelected.current = true;
    setShowResults(false);
    setSearchResults([]);
  };
  const handleKeyDown = (e) => {
    if (!showResults || searchResults.length === 0) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setSelectedIndex((i) => Math.min(i + 1, searchResults.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setSelectedIndex((i) => Math.max(i - 1, 0)); }
    else if (e.key === "Enter" && selectedIndex >= 0) { e.preventDefault(); selectBook(searchResults[selectedIndex]); }
    // This Escape is the dropdown's: stop it here, or it reaches the dialog's
    // own Escape and closes the whole form, draft and all (fix brief #11).
    else if (e.key === "Escape") { e.stopPropagation(); setShowResults(false); }
  };
  const isSelected = (id) => emotions.some((e) => e.id === id);
  const toggleEmo = (id) => {
    setFine(false);
    setEmotions((prev) =>
      prev.some((e) => e.id === id)
        ? prev.filter((e) => e.id !== id)
        : [...prev, { id, strength: DEFAULT_STRENGTH }]);
  };
  const toggleFine = () => {
    if (!fine) setEmotions([]);
    setFine(!fine);
  };
  const setStrength = (id, strength) => setEmotions((prev) =>
    prev.map((e) => (e.id === id ? { ...e, strength } : e)));

  // Which tagged emotions need a slider in the standalone list below the doors.
  const openIds = new Set(
    (families.find((f) => f.family === openFamily)?.emotions || []).map(([id]) => id),
  );
  const strengthRows = wizard ? emotions.filter((e) => !openIds.has(e.id)) : emotions;

  const strengths = emotions.map((e) => e.strength);
  const topStrength = strengths.length ? Math.max(...strengths) : null;

  // Unsaved changes: anything the reader could lose differs from how the form
  // opened. Reported up so the dialog can ask before closing (fix brief #11).
  const draft = JSON.stringify([title, author, coverUrl, isbn, emotions, quote, status, progress,
    startedAt, finishedAt, notes, verdict, dnfReason, stoppedAt, verdictReason, otherFeeling, fine]);
  const opened = useRef(draft);
  const dirty = draft !== opened.current;
  useEffect(() => { onDirtyChange?.(dirty); }, [dirty, onDirtyChange]);

  // Collections chosen for a NEW book, filed once it has an id (#20).
  const [pendingCollections, setPendingCollections] = useState([]);

  // `traceArc`: go on into the three-beat arc once it's shelved (fix brief #7).
  const handleSave = ({ traceArc = false } = {}) => {
    if (!title.trim()) return;
    onSave({
      title: title.trim(),
      author: author.trim() || null,
      cover_url: coverUrl || null,
      isbn: isbn || null,
      // The shared slider is gone; the scalar is the strongest felt emotion.
      // With no feeling tagged there is no intensity — null, never an invented
      // 5 that the shelf average then counted (fix brief #1).
      intensity: topStrength,
      emotions: emotions.map((e) => ({ emotion_id: e.id, strength: e.strength })),
      quote: quote.trim() || null,
      status,
      started_at: startedAt || null,
      finished_at: finishedAt || null,
      notes: notes.trim() || null,
      // A verdict only means something for a book read to the end; a reason
      // only follows a verdict that didn't land.
      verdict: asksVerdict ? (verdict || null) : null,
      verdict_reason: asksVerdictReason ? (verdictReason || null) : null,
      other_feeling: otherFeeling.trim().slice(0, MAX_OTHER_FEELING) || null,
      other_feeling_family: otherFeeling.trim() ? otherFamily : null,
      felt_fine: fine && emotions.length === 0,
      // A DNF reason means something on both ways of stopping. The backend's
      // own tally counts `paused` as put-down (dna_signals._DNF_STATUSES), so
      // asking only on `abandoned` left half the pile unexplained.
      dnf_reason: DNF_STATUSES.includes(status) ? (dnfReason || null) : null,
      stopped_at: status === "abandoned" ? (stoppedAt.trim().slice(0, 40) || null) : null,
      // A closed book has no "how far in" — its status is the answer.
      progress: PROGRESS_STATUSES.includes(status) && progress !== ""
        ? Number(progress) : null,
    }, entry?.id || null, ...(traceArc || pendingCollections.length ? [{
      ...(traceArc ? { traceArc: true } : {}),
      ...(pendingCollections.length ? { collections: pendingCollections } : {}),
    }] : []));
  };
  // The three-beat arc (FinishFlow) is how a book earns the Arc goals. It used to
  // be offered only on a book not yet finished, so the commonest book of all —
  // one shelved already finished — could never get one (fix brief #7).
  const closed = ["finished", "reread"];
  const canTraceArc = !!onFinish && !entry?.arc_start_emotion_id;
  const handleDelete = () => {
    if (!entry?.id) return;
    if (!window.confirm(`Remove “${entry.title || "this book"}” from your shelf? Its feelings and notes go with it.`)) return;
    onDelete(entry.id);
  };

  // Already on the shelf? Recomputed as they type — including for a title typed
  // straight in without ever touching the search, which is exactly the path that
  // produces accidental doubles. A memo, not state: `findDuplicate` returns a
  // fresh object each call, and storing that in state would re-render forever.
  //
  // This NEVER blocks the save. Rereading is real, and a shelf that argues with
  // you about your own second reading is worse than one with two rows in it. The
  // notice informs and offers the other entry; the primary button just stops
  // pretending it's the first copy.
  const duplicate = useMemo(
    () => (isEditing.current ? null : findDuplicate({ title, author, isbn })),
    [findDuplicate, title, author, isbn],
  );

  const isEdit = !!entry?.id;
  const primaryEmo = emotions[0] ? EMOTIONS[emotions[0].id] : null;
  const coverColor = primaryEmo?.color || "var(--oxblood)";
  const firstWords = title ? title.split(" ").slice(0, 3).join(" ") : "";

  return (
    // Dialog semantics (role/aria-modal/focus trap) are owned by the wrapping
    // <Modal> now — don't duplicate them here. [F1.7]
    <div className={`em-card ${wizard ? "em-wiz" : ""}`}>
      {/* The book, as it stands: what you're editing, in plain words. */}
      <div className="em-left">
        <Cover url={coverUrl} title={title || "Untitled"} author={author} color={coverColor} className="em-left-cover" />
        <div className="em-left-title">{title || "Untitled"}</div>
        {author && <div className="em-left-author">{author}</div>}
        <dl className="em-left-facts">
          <dt>Status</dt>
          <dd>{STATUS_OPTIONS.find((o) => o.value === status)?.label || status}</dd>
          {startedAt && <><dt>Started</dt><dd>{fullDate(startedAt)}</dd></>}
          {finishedAt && <><dt>Finished</dt><dd>{fullDate(finishedAt)}</dd></>}
        </dl>
      </div>

      <div className="em-right">
        {!wizard && <button className="em-close" onClick={onClose} aria-label="Close">×</button>}
        {/* Destructive, so in the header's "…" rather than beside Save. */}
        {!wizard && isEdit && (
          <div className="em-menu">
            <OverflowMenu label="More actions" items={[{ label: "Remove from shelf", danger: true, onSelect: handleDelete }]} />
          </div>
        )}

        {wizard ? (
          <>
            <div className="em-wiz-head">
              <div className="em-wiz-grab" aria-hidden="true" />
              <div className="em-wiz-head-row">
                <div className="label-sm em-wiz-count">
                  shelving a book · {step} of {STEPS}
                </div>
                <button type="button" className="em-wiz-close" onClick={onClose}>Close</button>
              </div>
            </div>

            <h2 className="em-h em-wiz-h">
              {step === stepFor.book && "What did you read?"}
              {step === stepFor.status && "Where did you leave it?"}
              {step === stepFor.emotions && "What did it do to you?"}
            </h2>
            {step === stepFor.status && <p className="em-wiz-sub">Everything here is optional.</p>}
            {step === stepFor.emotions && <p className="em-wiz-sub">Pick as many as are true.</p>}
          </>
        ) : (
          <>
            {isEdit && <div className="label" style={{ marginBottom: 8 }}>Edit entry</div>}
            <h2 className="em-h">
              {isEdit
                ? (firstWords ? <>What did <em>{firstWords}</em> do to you?</> : "Edit entry")
                : "Add a book"}
            </h2>
            {!isEdit && <p className="em-sub">ok. who did this to you.</p>}
          </>
        )}

        {onStep("book") && (
        <div className="em-field">
          {!wizard && <div className="label-sm em-field-label">title · author</div>}
          <div className="em-search-wrap">
            <input
              ref={inputRef}
              className="em-input em-input-title"
              placeholder={isEdit ? "Book title" : "Search for a book…"}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onFocus={() => searchResults.length > 0 && setShowResults(true)}
              onKeyDown={handleKeyDown}
              autoComplete="off"
            />
            {searching && <Loader2 size={14} className="em-search-spinner" />}
            {showResults && (
              <div className="em-search-results" ref={resultsRef}>
                {searchResults.map((book, i) => (
                  <div
                    key={`${book.title}-${book.isbn || i}`}
                    className={`em-search-item ${i === selectedIndex ? "selected" : ""}`}
                    onClick={() => selectBook(book)}
                    onMouseEnter={() => setSelectedIndex(i)}
                  >
                    {book.cover_url ? (
                      <img className="em-search-cover" src={book.cover_url} alt="" onError={(e) => { e.target.style.display = "none"; }} />
                    ) : (
                      <div className="em-search-cover-placeholder"><BookOpen size={18} /></div>
                    )}
                    <div>
                      <div className="em-search-book-title">{book.title}</div>
                      <div className="em-search-book-author">
                        {book.author || "Unknown author"}{book.published_year && ` · ${book.published_year}`}
                        {/* The series lives here, not in the title (fix brief #15). */}
                        {book.series && ` · ${book.series}${book.series_index ? ` #${book.series_index}` : ""}`}
                      </div>
                    </div>
                  </div>
                ))}
                <div className="em-search-item em-search-custom" onClick={useCustomTitle}>
                  <div className="em-search-cover-placeholder"><Pencil size={18} /></div>
                  <div>
                    <div className="em-search-book-title">Use “{title}” as-is</div>
                    <div className="em-search-book-author">Add title &amp; author manually</div>
                  </div>
                </div>
              </div>
            )}
          </div>
          <input
            className="em-input em-input-author"
            placeholder="Author"
            aria-label="Author"
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
          />

          {/* aria-live, because it appears mid-typing rather than on an action —
              a sighted user sees it arrive; a screen reader user is told. */}
          {duplicate && (
            <div className="em-dupe" role="status" aria-live="polite">
              <div className="em-dupe-body">
                <div className="em-dupe-line">
                  {duplicate.reason === "title"
                    ? <>You have a <em>{duplicate.entry.title}</em> on the shelf already.</>
                    : <><em>{duplicate.entry.title}</em> is already on your shelf.</>}
                </div>
                {(() => {
                  const said = describeShelved(duplicate.entry);
                  return said ? <div className="em-dupe-meta">{said}</div> : null;
                })()}
                <p className="em-dupe-sub">
                  {duplicate.reason === "title"
                    ? "Same title, and one of the two has no author — so it might be a different book entirely."
                    : "Reading it again? A second entry keeps both records, and both sets of feelings, separate."}
                </p>
              </div>
              {onOpenExisting && (
                <button
                  type="button"
                  className="em-dupe-open"
                  onClick={() => onOpenExisting(duplicate.entry)}
                >
                  open that entry →
                </button>
              )}
            </div>
          )}
          {wizard && (
            <p className="em-wiz-note">
              Search never blocks the save — type it in yourself if it isn't there.
            </p>
          )}
        </div>
        )}

        {onStep("status") && (
        <div className="em-field">
          <div className="label-sm em-field-label">reading status</div>
          <div className="em-status" role="radiogroup" aria-label="Reading status">
            {STATUS_OPTIONS.map((o) => (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={status === o.value}
                className={`chip em-status-opt ${status === o.value ? "active" : ""}`}
                onClick={() => setStatus(o.value)}
              >
                {o.label}
              </button>
            ))}
          </div>
          {status !== "want_to_read" && (
            <div className="em-dates">
              {(isEdit || startedAt || !["finished", "reread"].includes(status)) && (
              <label className="em-date">
                <span className="label-sm em-field-label">started</span>
                <input
                  type="date"
                  className="em-input"
                  value={startedAt || ""}
                  max={finishedAt || undefined}
                  onChange={(e) => setStartedAt(e.target.value)}
                />
              </label>
              )}
              {(status === "finished" || status === "reread") && (
                <label className="em-date">
                  <span className="label-sm em-field-label">finished</span>
                  <input
                    type="date"
                    className="em-input"
                    value={finishedAt || ""}
                    min={startedAt || undefined}
                    onChange={(e) => setFinishedAt(e.target.value)}
                  />
                </label>
              )}
            </div>
          )}

          {/* Roughly how far in — asked only of an open book, and only ever
              optional. A page number would mean asking which printing you hold;
              a rough share is the question a reader can actually answer. */}
          {PROGRESS_STATUSES.includes(status) && (
            <div className="em-progress">
              <label className="em-progress-label" htmlFor="em-progress-input">
                <span className="label-sm em-field-label">roughly how far in</span>
              </label>
              <input
                id="em-progress-input"
                type="range"
                className="em-progress-range"
                min={0}
                max={100}
                step={5}
                value={progress === "" ? 0 : progress}
                onChange={(e) => setProgress(e.target.value)}
              />
              <span className="em-progress-value">
                {progress === "" ? "not said" : `${progress}%`}
              </span>
              {progress !== "" && (
                <button type="button" className="em-progress-clear" onClick={() => setProgress("")}>
                  clear
                </button>
              )}
            </div>
          )}
        </div>
        )}

        {onStep("emotions") && (
        <div className="em-field" data-field="feelings">
          {!wizard && <div className="label-sm em-field-label">what did it make you feel?</div>}
          {/* Six doors → the feelings inside. Recognition, not recall. [Part A] */}
          <div className="em-fam-doors">
            {families.map(({ family, emotions: famEmos }) => {
              const count = famEmos.filter(([id]) => isSelected(id)).length;
              const open = openFamily === family;
              return (
                <button
                  key={family}
                  type="button"
                  className={`em-fam-door ${open ? "open" : ""} ${count ? "has-sel" : ""}`}
                  aria-expanded={open}
                  onClick={() => setOpenFamily(open ? null : family)}
                >
                  {family}
                  {count > 0 && <span className="em-fam-count">{count}</span>}
                </button>
              );
            })}
          </div>
          {openFamily && (wizard ? (
            <div className="em-emo-rows">
              {(families.find((f) => f.family === openFamily)?.emotions || []).map(([id, e]) => {
                const active = isSelected(id);
                const strength = emotions.find((x) => x.id === id)?.strength ?? DEFAULT_STRENGTH;
                const label = e.label || id;
                return (
                  <div key={id} className={`em-emo-row ${active ? "active" : ""}`}>
                    <button
                      type="button"
                      className="em-emo-row-tap"
                      aria-pressed={active}
                      onClick={() => toggleEmo(id)}
                    >
                      <span className="swatch" style={{ background: e.color }} />
                      <span className="em-emo-row-label">{label}</span>
                    </button>
                    {active && (
                      <div className="em-emo-row-strength">
                        <input
                          className="em-strength-range"
                          type="range"
                          min="1" max="10"
                          value={strength}
                          style={sliderStyle(e.color, strength)}
                          aria-label={`${label} strength`}
                          onChange={(ev) => setStrength(id, +ev.target.value)}
                        />
                        <span className="em-strength-num">{strength}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="em-emo-chips em-fam-chips">
              {(families.find((f) => f.family === openFamily)?.emotions || []).map(([id, e]) => {
                const active = isSelected(id);
                return (
                  <button
                    key={id}
                    type="button"
                    className={`chip ${active ? "active" : ""}`}
                    style={chipStyle(e.color)}
                    aria-pressed={active}
                    onClick={() => toggleEmo(id)}
                  >
                    <span className="swatch" />
                    {e.label || id}
                  </button>
                );
              })}
            </div>
          ))}
          {/* The two honest ways out, on a row of their own after every family
              (#27, #28). Inside a family, typed words read as filed under it. */}
          <div className="em-feel-out">
            <button
              type="button"
              className={`chip em-chip-other ${fine ? "active" : ""}`}
              aria-pressed={fine}
              onClick={toggleFine}
            >
              it was fine
            </button>
            <button
              type="button"
              className={`chip em-chip-other ${otherOpen ? "active" : ""}`}
              aria-pressed={otherOpen}
              onClick={() => setOtherOpen((o) => !o)}
            >
              something else…
            </button>
          </div>
          {fine && <p className="em-fine-note">No feeling recorded: it stays out of your DNA.</p>}
          {otherOpen && (
            <input
              className="em-input em-other-feeling"
              type="text"
              maxLength={MAX_OTHER_FEELING}
              placeholder="in your own words — what did it make you feel?"
              aria-label="something else, in your own words"
              value={otherFeeling}
              onChange={(e) => {
                setOtherFeeling(e.target.value);
                if (openFamily) setOtherFamily(openFamily);
              }}
            />
          )}
        </div>
        )}
        {onStep("emotions") && strengthRows.length > 0 && (
          <div className="em-field">
            <div className="label-sm em-field-label">
              {wizard ? "tagged from other families" : "how strong was each?"}
            </div>
            <div className="em-strengths">
              {strengthRows.map(({ id, strength }) => {
                const e = EMOTIONS[id] || {};
                // Phrases are authored with their own casing — several now open
                // with a first-person "I", so we must not lowercase them here.
                const label = e.label || id;
                return (
                  <div className="em-strength-row" key={id}>
                    <span className="em-strength-name">
                      <span className="swatch" style={{ background: e.color }} />
                      <span className="em-strength-text" title={label}>{label}</span>
                    </span>
                    <input
                      className="em-strength-range"
                      type="range"
                      min="1" max="10"
                      value={strength}
                      style={sliderStyle(e.color, strength)}
                      aria-label={`${label} strength`}
                      onChange={(ev) => setStrength(id, +ev.target.value)}
                    />
                    <span className="em-strength-num">{strength}</span>
                    <button
                      type="button"
                      className="em-strength-x"
                      aria-label={`Remove ${label}`}
                      onClick={() => toggleEmo(id)}
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* DNF reason — only surfaces when the book was abandoned, so it stays
            in the main flow: it is already conditional, and folding a field
            that only appears when it is relevant hides it twice. [Part C] */}
        {onStep("status") && DNF_STATUSES.includes(status) && (
          <OneTap
            label="why did you put it down?"
            options={DNF_OPTIONS}
            value={dnfReason}
            onChange={setDnfReason}
            wrap
          />
        )}
        {onStep("status") && status === "abandoned" && (
          <label className="em-field">
            <span className="label-sm em-field-label">where did you stop? (optional)</span>
            <input
              type="text"
              className="em-input"
              placeholder="p. 140, or 35%"
              maxLength={40}
              value={stoppedAt}
              onChange={(e) => setStoppedAt(e.target.value)}
            />
          </label>
        )}

        {/* How did it land? — in the open, not folded: for a finished book it is
            the one question worth a tap. It separates "loved it" from "it wrecked
            me and I hated it", which feelings alone cannot. [v3] */}
        {onStep("status") && asksVerdict && (
          <OneTap
            label="how did it land?"
            options={VERDICT_OPTIONS}
            value={verdict}
            onChange={setVerdict}
          />
        )}
        {onStep("status") && asksVerdictReason && (
          <OneTap
            label="what went wrong? (optional)"
            options={VERDICT_REASON_OPTIONS}
            value={verdictReason}
            onChange={setVerdictReason}
            wrap
          />
        )}

        {/* Fields stay mounted while folded — their values live in this
            component's state, so nothing is lost either way, but keeping them
            mounted means a collapse can't drop focus mid-typing. */}
        {onStep("status") && (
        <details
          className="em-more"
          open={moreOpen}
          onToggle={(e) => setMoreOpen(e.currentTarget.open)}
        >
          <summary className="em-more-summary">
            <span>Add more details</span>
            <span className="em-more-chev" aria-hidden="true">⌄</span>
          </summary>

          <div className="em-field">
            <label className="label-sm em-field-label" htmlFor="em-quote">The line that lives in your head</label>
            <textarea
              id="em-quote"
              className="em-input em-textarea em-quote"
              data-field="quote"
              placeholder="Optional — the quote you can't forget…"
              value={quote}
              onChange={(e) => setQuote(e.target.value)}
              rows={2}
            />
          </div>

          <div className="em-field">
            <label className="label-sm em-field-label" htmlFor="em-notes">Private notes</label>
            <textarea
              id="em-notes"
              className="em-input em-textarea em-notes"
              data-field="notes"
              placeholder="Just for you — thoughts, context, where you were…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={6}
            />
          </div>

          {/* File it where it's logged — collections were reachable only from
              /me (fix brief #20). */}
          <div className="em-field">
            <div className="label-sm em-field-label">collections</div>
            <CollectionsPicker entryId={entry?.id || null} onPendingChange={setPendingCollections} />
          </div>
        </details>
        )}

        {wizard ? (
          <div className="em-footer em-wiz-footer">
            {step > 1 && (
              <button type="button" className="btn ghost em-wiz-back" onClick={() => setStep(step - 1)}>
                Back
              </button>
            )}
            {step < STEPS ? (
              <button
                type="button"
                className="btn em-wiz-next"
                onClick={() => setStep(step + 1)}
                disabled={step === 1 && !title.trim()}
              >
                Next
              </button>
            ) : (
              <button type="button" className="btn em-wiz-next" onClick={handleSave} disabled={!title.trim()}>
                {duplicate ? "Shelve it again" : "Shelve it"}
              </button>
            )}
          </div>
        ) : (
        <div className="em-footer">
          <div className="em-footer-actions">
            {isEdit && onCheckin && entry?.status === "reading" && (
              <button className="btn ghost em-checkin" onClick={() => onCheckin(entry)}>
                Check in
              </button>
            )}
            {isEdit && onFinish && !closed.includes(entry?.status) && (
              <button className="btn ghost em-finish" onClick={() => onFinish(entry)}>
                Finish this book
              </button>
            )}
            {isEdit && canTraceArc && closed.includes(entry?.status) && (
              <button className="btn ghost em-finish" onClick={() => onFinish(entry)}>
                Add how it changed as you read
              </button>
            )}
            <button className="btn ghost" onClick={onClose}>Cancel</button>
            {!isEdit && canTraceArc && closed.includes(status) && (
              <button className="btn ghost em-finish" onClick={() => handleSave({ traceArc: true })}
                disabled={!title.trim()}>
                Save and add how it changed
              </button>
            )}
            {/* The label carries the warning, so the click doesn't have to be
                intercepted. "shelve it again" is an accurate description of what
                the button is about to do — no confirm step, no disabled state. */}
            <button className="btn brass" onClick={() => handleSave()} disabled={!title.trim()}>
              {isEdit ? "Save changes" : duplicate ? "Shelve it again" : "Shelve it"}
            </button>
          </div>
        </div>
        )}
      </div>
    </div>
  );
}
