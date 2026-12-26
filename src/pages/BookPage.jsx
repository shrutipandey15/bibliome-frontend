import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ChevronLeft } from "lucide-react";
import { useJournal } from "../contexts/JournalContext";
import { ApiError, getDNAProfile, getEntryView } from "../services/api";
import { formEntry } from "../services/bookPage";
import { useHead } from "../hooks/useHead";
import Modal from "../components/Modal";
import EntryModal, { confirmDiscard } from "../components/EntryModal";
import FinishFlow from "../components/FinishFlow";
import EchoCard from "../components/dna/EchoCard";
import EchoComposer from "../components/echo/EchoComposer";
import { shouldEcho } from "../components/dna/echo";
import { withProgress } from "../services/firstWeek";
import { findDuplicateEntry } from "../utils/findDuplicate";
import {
  BookActions, BookHeader, EarlierReadCard, EchoList, FeelingsList, Firsts, JournalAbout, KeptLine,
  NotesBody, ReadDiff, ReadSwitcher, SetDownReasons,
} from "../components/book/BookSections";
import { trackEvent } from "../services/events";
import "./BookPage.css";

/**
 * One shelf entry, read-only: everything the reader recorded about the book.
 *
 * Opening a book used to open the edit form, where one stray tap could change the
 * entry. Editing now sits behind Edit. A reread keeps every read: the page shows
 * one at a time (`?read=N`, newest by default) and compares it with the one
 * before. Only the owner can open it; the API answers 404 for anyone else.
 */
export default function BookPage() {
  const { entryId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const readParam = params.get("read") ? Number(params.get("read")) : null;
  const { entries, saveRead, finishBook, removeEntry, adoptProfile } = useJournal();

  const [view, setView] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null);     // { read, focus }
  const [finishing, setFinishing] = useState(false);
  const [composing, setComposing] = useState(false);
  const [echo, setEcho] = useState(null);
  const [toast, setToast] = useState(null);
  const [busy, setBusy] = useState(false);
  const editBtn = useRef(null);
  const dirty = useRef(false);

  const load = useCallback(async (read) => {
    try {
      setView(await getEntryView(entryId, read));
      setError(null);
    } catch (err) { setError(err); }
  }, [entryId]);
  useEffect(() => { load(readParam); }, [load, readParam]);
  useEffect(() => { trackEvent("book_page_opened"); }, [entryId]);

  useHead({ title: view ? `${view.entry.title} — Bibliome` : "Bibliome", robots: "noindex, nofollow" });
  const showToast = (message) => { setToast(message); setTimeout(() => setToast(null), 4000); };

  // What a save earned: the DNA's echo for this book, shown here, not on the shelf.
  const showEchoFor = useCallback(async () => {
    try {
      const prof = await getDNAProfile();
      adoptProfile(prof);
      if (prof?.echo && prof.echo.entry_id === String(entryId)) setEcho(withProgress(prof));
    } catch { /* the save succeeded; no echo is not an error */ }
  }, [adoptProfile, entryId]);

  // Arrived straight from "shelve it": the echo, or on into the three-beat arc.
  useEffect(() => {
    const s = location.state;
    if (!s || !view) return;
    navigate(location.pathname + location.search, { replace: true, state: null });
    if (s.traceArc) setFinishing(true);
    else if (s.echoFor) showEchoFor();
    else if (s.nudge) showToast("Add a feeling and it counts toward your DNA.");
  }, [view]);   // eslint-disable-line react-hooks/exhaustive-deps

  if (error) {
    const gone = error instanceof ApiError && error.status === 404;
    return (
      <div className="bk bk-state" role="alert">
        <p>{gone ? "That book isn’t on your shelf." : "Couldn’t open this book."}</p>
        {!gone && <button type="button" className="btn secondary" onClick={() => load(readParam)}>Try again</button>}
        <Link className="bk-link" to="/">Back to your shelf</Link>
      </div>
    );
  }
  if (!view) return <div className="bk bk-state" aria-busy="true">Opening…</div>;

  const reads = view.reads.filter((r) => r.status !== "want_to_read" || view.read_count === 0);
  const read = view.reads.find((r) => r.read_number === view.selected_read);
  const reread = view.read_count > 1;
  const newest = view.reads[0];
  const isNewest = read.read_number === newest.read_number;
  const toRead = view.read_count === 0;

  const goBack = () => (location.key === "default" ? navigate("/") : navigate(-1));
  const select = (n) => setParams(n === newest.read_number ? {} : { read: String(n) }, { replace: true });

  const openEdit = (focus = null) => { dirty.current = false; setEditing({ read, focus }); };
  const closeEdit = () => confirmDiscard(dirty.current, () => {
    dirty.current = false; setEditing(null);
    // Back where they were: the Edit button, whichever link opened the form.
    setTimeout(() => editBtn.current?.focus(), 0);
  });

  const onSave = async (data, existingId) => {
    const prev = formEntry(view, editing.read);
    try {
      const saved = await saveRead(existingId, { ...data, read_number: editing.read.read_number });
      dirty.current = false;
      setEditing(null);
      // A reread started from the form opens on its new read.
      await load(data.status === "reread" ? null : view.selected_read);
      if (data.status === "reread") setParams({}, { replace: true });
      setTimeout(() => editBtn.current?.focus(), 0);
      if (saved && shouldEcho(prev, data)) showEchoFor();
    } catch { showToast("Failed to save book"); }
  };

  const onDelete = async (id) => {
    try { await removeEntry(id); navigate("/", { replace: true }); }
    catch { showToast("Failed to delete book"); }
  };

  const setStatus = async (status) => {
    setBusy(true);
    try {
      await saveRead(entryId, { status, read_number: read.read_number });
      await load(view.selected_read);
    } catch { showToast("Couldn’t update this book"); }
    finally { setBusy(false); }
  };

  const onFinish = async (id, data) => {
    const saved = await finishBook(id, data);
    await load(null);
    showEchoFor();
    return saved;
  };

  const main = !isNewest ? null
    : toRead ? { label: "Start reading", busy, onClick: () => setStatus("reading") }
    : ["reading", "paused"].includes(read.status) ? { label: "Finish it", onClick: () => setFinishing(true) }
    : read.status === "abandoned" ? { label: "Pick it back up", busy, onClick: () => setStatus("reading") }
    : null;
  const editLabel = reread ? `Edit Read ${read.read_number}` : "Edit";
  // The finish flow works on the newest read: hand it that read's view of the book.
  const finishEntry = { ...formEntry(view, newest), id: view.entry.id };

  const bookId = entries.find((e) => String(e.id) === String(entryId))?.book_id;

  return (
    <div className="bk">
      <div className="bk-topbar">
        <button type="button" className="bk-back" onClick={goBack}>
          <ChevronLeft size={16} aria-hidden="true" />
          Shelf
        </button>
        <button type="button" className="btn secondary" onClick={() => openEdit()} ref={editBtn}>{editLabel}</button>
      </div>

      <main className="bk-main">
        {/* At ≥1024px: cover and facts in a left column, the writing on the right. */}
        <div className="bk-side">
          <BookHeader view={view} read={read} />
          <BookActions main={main} />
          {bookId && <Link className="bk-link bk-aboutlink" to={`/books/${bookId}`}>About this book →</Link>}
        </div>
        <div className="bk-body">
        {toRead ? (
          <p className="bk-muted bk-toread">Not read yet. Nothing is counted in your DNA until you start.</p>
        ) : (
          <>
            {reread && <ReadSwitcher reads={reads} selected={read.read_number} onSelect={select} />}
            <div id="bk-panel" role={reread ? "tabpanel" : undefined}
              aria-labelledby={reread ? `bk-tab-${read.read_number}` : undefined}>
              <ReadDiff diff={view.diff} />
              <SetDownReasons read={read} />
              <FeelingsList read={read} reread={reread} onAdd={() => openEdit("feelings")} />
              <KeptLine read={read} onAdd={() => openEdit("quote")} />
              <NotesBody read={read} reread={reread} onAdd={() => openEdit("notes")} />
            </div>
            {reread && view.reads
              .filter((r) => r.read_number !== read.read_number && r.status !== "want_to_read")
              .map((r) => <EarlierReadCard key={r.read_number} read={r} onOpen={select} />)}
            <EchoList echoes={view.echoes} reread={reread} onWrite={() => setComposing(true)} />
            <Firsts firsts={view.firsts} selectedRead={view.selected_read} />
          </>
        )}
        <JournalAbout bookId={view.entry.id} />
        </div>
      </main>

      {editing && (
        <Modal onClose={closeEdit} ariaLabel={reread ? `Edit Read ${editing.read.read_number}` : "Edit book"}
          className="rr-modal-card" backdropClassName="rr-modal-backdrop">
          <EntryModal
            key={`${entryId}-${editing.read.read_number}`}
            entry={formEntry(view, editing.read)}
            focusField={editing.focus}
            onSave={onSave}
            onDelete={onDelete}
            onClose={closeEdit}
            onDirtyChange={(d) => { dirty.current = d; }}
            onFinish={() => { setEditing(null); setFinishing(true); }}
            findDuplicate={(fields) => findDuplicateEntry(entries, fields, { excludeId: entryId })}
            onOpenExisting={(existing) => { setEditing(null); navigate(`/book/${existing.id}`); }}
          />
        </Modal>
      )}

      {finishing && (
        <Modal onClose={() => setFinishing(false)} ariaLabel={`Finish ${view.entry.title}`}
          className="rr-modal-card" backdropClassName="rr-modal-backdrop">
          <FinishFlow entry={finishEntry} onFinish={onFinish} onClose={() => setFinishing(false)} />
        </Modal>
      )}

      {composing && (
        <Modal onClose={() => setComposing(false)} ariaLabel="Write an Echo"
          className="rr-modal-card" backdropClassName="rr-modal-backdrop">
          <EchoComposer
            book={{ title: view.entry.title, author: view.entry.author, entryId: view.entry.id }}
            onPosted={() => load(view.selected_read)}
            onClose={() => setComposing(false)}
          />
        </Modal>
      )}

      {echo ? (
        <EchoCard echo={echo} onOpen={() => navigate("/?view=dna")} onAddAnother={() => navigate("/?add=tbr")}
          onDone={() => setEcho(null)} />
      ) : toast && <div className="toast toast-error" role="status" aria-live="polite" onClick={() => setToast(null)}>{toast}</div>}
    </div>
  );
}
