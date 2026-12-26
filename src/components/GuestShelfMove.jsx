import { useEffect, useRef, useState } from "react";
import { useJournal } from "../contexts/JournalContext";
import { createEntry, getAllEntries } from "../services/api";
import { clearGuest, readGuest, removeGuest } from "../services/guestShelf";
import { findDuplicateEntry } from "../utils/findDuplicate";
import Modal from "./Modal";

const some = (n) => `${n} ${n === 1 ? "book" : "books"}`;

/**
 * The books logged before signing in, moved to the reader's shelf. An empty shelf
 * just gets them. One that already has books is asked first: this may be someone
 * else's browser, or an old account with its own record.
 */
export default function GuestShelfMove() {
  const { loadEntries } = useJournal();
  const [count] = useState(() => readGuest().length);
  const [step, setStep] = useState(null);          // null | "ask" | "moving"
  const [note, setNote] = useState(null);          // { text, bad }
  const started = useRef(false);
  const shelf = useRef([]);

  const move = async () => {
    setStep("moving");
    let added = 0, already = 0, failed = 0;
    for (const { id, ...entry } of readGuest()) {
      if (findDuplicateEntry(shelf.current, entry)) { already++; removeGuest(id); continue; }
      // Forgotten here only once the server has it, so a failure loses nothing.
      try { await createEntry(entry); added++; removeGuest(id); } catch { failed++; }
    }
    if (added) await loadEntries();
    setStep(null);
    setNote({
      bad: failed > 0,
      text: [
        added && `${some(added)} added to your shelf.`,
        already && `${some(already)} ${already === 1 ? "was" : "were"} there already.`,
        failed && `Couldn’t add ${some(failed)}. Still in this browser; we’ll ask again next time.`,
      ].filter(Boolean).join(" "),
    });
  };

  useEffect(() => {
    if (!count || started.current) return;
    started.current = true;
    // Asked of the server, not the cached shelf: "empty" has to be true.
    getAllEntries().then(({ entries }) => {
      shelf.current = entries || [];
      if (shelf.current.length) setStep("ask");
      else move();
    }).catch(() => { /* the books stay put; the next load tries again */ });
  }, [count]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!note || note.bad) return;
    const t = setTimeout(() => setNote(null), 6000);
    return () => clearTimeout(t);
  }, [note]);

  if (step === "ask") {
    return (
      <Modal onClose={() => setStep(null)} ariaLabel="Books logged in this browser" className="rr-modal-card" backdropClassName="rr-modal-backdrop">
        <div className="fw-quick">
          <h2 className="fw-title">Add {some(count)} to your shelf?</h2>
          <p className="fw-author">Logged in this browser before you signed in.</p>
          <div className="fw-actions">
            <button type="button" className="btn quiet" onClick={() => { clearGuest(); setStep(null); }}>Delete them</button>
            <button type="button" className="btn brass" onClick={move}>Add them</button>
          </div>
        </div>
      </Modal>
    );
  }
  if (step === "moving") return <div className="toast" role="status">Adding your books…</div>;
  return note && (
    <div className={`toast toast-${note.bad ? "error" : "success"}`} role="status" onClick={() => setNote(null)}>{note.text}</div>
  );
}
