import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { usePrivateJournal, todayISO } from "../../contexts/PrivateJournalContext";
import { useJournal } from "../../contexts/JournalContext";
import FeelingPicker from "./FeelingPicker";
import { countWords } from "./format";

/**
 * One editor for new and existing entries. Autosaves: every change is sealed on
 * this device and sent, and "Saved" appears only once the server has it. Title,
 * book and feelings are all optional and nothing asks for them.
 */
export default function JournalEditor() {
  const { id } = useParams();                       // undefined → a new entry
  const navigate = useNavigate();
  const { pages, loading, openDraft, writeDraft, flushNow, draftId } = usePrivateJournal();
  const { entries } = useJournal();
  const [fields, setFields] = useState(null);
  const areaRef = useRef(null);
  const page = id ? pages.find((p) => p.id === id) : null;

  // Open the draft once, as soon as the entry is there to open. Keyed on the
  // route, not on `page`: the first save updates `page`, and reopening then
  // would overwrite what was typed during the round trip.
  const openedFor = useRef(null);
  useEffect(() => {
    const key = id || "new";
    if (openedFor.current === key || (id && !page)) return;
    openedFor.current = key;
    const d = openDraft(page || null);
    setFields({ date: d.date, title: d.title, text: d.text, book: d.book, emotions: d.emotions });
  }, [id, page, openDraft]);

  // Leaving the editor by any route commits what's on it.
  useEffect(() => () => { flushNow(); }, [flushNow]);

  // The page grows with the writing instead of becoming a box that scrolls.
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [fields?.text]);

  const books = useMemo(
    () => [...entries].sort((a, b) => (a.title || "").localeCompare(b.title || "")),
    [entries],
  );

  if (id && !page) {
    return loading
      ? <div className="jr-quiet">Opening your journal…</div>
      : <div className="jr-quiet">This entry isn&rsquo;t here. <Link to="/journal" className="jr-link">All entries</Link></div>;
  }
  if (!fields) return null;

  const set = (patch) => {
    setFields((f) => ({ ...f, ...patch }));
    writeDraft(patch);
  };

  const done = async () => {
    await flushNow();
    const saved = draftId();
    navigate(saved ? `/journal/${saved}` : "/journal", { replace: !id });
  };

  const toggleFeeling = (slug) => {
    const has = fields.emotions.some((e) => e.emotion_id === slug);
    set({
      emotions: has
        ? fields.emotions.filter((e) => e.emotion_id !== slug)
        : [...fields.emotions, { emotion_id: slug, strength: 7 }],
    });
  };

  const words = countWords(fields.text);

  return (
    <div className="jr-editor">
      <div className="jr-editor-bar">
        <label className="jr-editor-date">
          <span>Writing for</span>
          <input
            type="date"
            className="jr-input"
            value={fields.date}
            max={todayISO()}
            required
            onChange={(e) => e.target.value && set({ date: e.target.value })}
          />
        </label>
        <SaveWhisper />
        <button type="button" className="jr-primary" onClick={done}>Done</button>
      </div>

      <input
        className="jr-title-input"
        value={fields.title}
        onChange={(e) => set({ title: e.target.value })}
        placeholder="Title (optional)"
        aria-label="Title"
        maxLength={200}
      />
      <textarea
        ref={areaRef}
        className="jr-writing"
        value={fields.text}
        spellCheck
        autoFocus
        onChange={(e) => set({ text: e.target.value })}
        onBlur={() => flushNow()}
        placeholder="Start anywhere."
        aria-label="Your entry"
      />
      <div className="jr-words">{words} {words === 1 ? "word" : "words"}</div>

      <div className="jr-editor-extras">
        <label className="jr-field">
          <span>About a book?</span>
          <select
            className="jr-input"
            value={fields.book?.id || ""}
            onChange={(e) => {
              const b = books.find((x) => String(x.id) === e.target.value);
              set({ book: b ? { id: String(b.id), title: b.title } : null });
            }}
          >
            <option value="">No book</option>
            {/* A book that's since left the shelf stays selectable as itself. */}
            {fields.book && !books.some((b) => String(b.id) === fields.book.id) && (
              <option value={fields.book.id}>{fields.book.title}</option>
            )}
            {books.map((b) => <option key={b.id} value={String(b.id)}>{b.title}</option>)}
          </select>
        </label>

        <div className="jr-field">
          <span>Feelings (optional)</span>
          <FeelingPicker selected={fields.emotions.map((e) => e.emotion_id)} onToggle={toggleFeeling} />
          <p className="jr-fineprint">
            Feelings are stored unencrypted, because your DNA reads them. The title,
            the writing and the book stay sealed on this device.
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * The whisper has to be true: "Saved" only after the server acknowledged the
 * write. If the write fails it says so and stays saying so; a journal that shows
 * "saved" over words that never left the tab is the one unforgivable bug here.
 */
function SaveWhisper() {
  const { saveState, saveError, flushNow } = usePrivateJournal();
  if (saveState === "error") {
    return (
      <div className="jr-whisper jr-whisper-error" role="status">
        Not saved: {saveError?.kind === "offline" ? "you're offline" : "the server refused"}.
        Your words are still here.{" "}
        <button type="button" className="jr-link" onClick={() => flushNow()}>Try again</button>
      </div>
    );
  }
  return (
    <div className="jr-whisper" role="status" aria-live="polite">
      {saveState === "saving" ? "Saving…" : saveState === "saved" ? "Saved" : ""}
    </div>
  );
}
