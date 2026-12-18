import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  createJournalEntry,
  deleteJournalEntry,
  getAllJournalEntries,
  updateJournalEntry,
} from "../services/api";
import { decryptEntry, encryptEntry } from "../services/journalCrypto";
import { packBody, unpackBody } from "../services/journalEntryBody";
import { useJournalKey } from "./JournalKeyContext";

/**
 * The journal's pages, decrypted, in memory.
 *
 * Everything here holds plaintext, which is the reason it is a separate file
 * from JournalKeyContext: the key never enters this module except as a value
 * fetched from `getDek()` at the instant of an encrypt or decrypt call.
 *
 * Nothing in here is cached to disk. The book-entry cache in services/offline.js
 * writes to localStorage — appropriate for book titles, catastrophic for journal
 * prose, because localStorage survives the tab and is readable by any XSS. The
 * pages live in React state and die with the tab, same as the key.
 */

const PrivateJournalContext = createContext(null);

/** Decrypted entries about one shelf book: empty while the journal is locked
 *  (or outside the provider). The link lives inside the ciphertext, so locked
 *  there is nothing to show and nothing hints that entries exist. */
export function useJournalEntriesAbout(bookId) {
  const pages = useContext(PrivateJournalContext)?.pages;
  return useMemo(
    () => (pages || []).filter((p) => p.book?.id === String(bookId)),
    [pages, bookId],
  );
}

export function usePrivateJournal() {
  const ctx = useContext(PrivateJournalContext);
  if (!ctx) throw new Error("usePrivateJournal must be used inside PrivateJournalProvider");
  return ctx;
}

// Long enough that it isn't saving mid-word, short enough that closing the tab
// after a thought doesn't lose it.
const AUTOSAVE_MS = 1200;

export function todayISO() {
  const d = new Date();
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

export function PrivateJournalProvider({ children }) {
  const { status, getDek: getDekNow, keyEpoch } = useJournalKey();
  const unlocked = status === "unlocked";
  // The key context hands out a new getter each render. Reading it through a
  // ref keeps load/flushNow stable, so a re-render of the key provider doesn't
  // re-fetch and re-decrypt the whole journal over what's in memory. Reloads
  // follow `unlocked` and `keyEpoch`, which is what they're meant to follow.
  const getDekRef = useRef(getDekNow);
  getDekRef.current = getDekNow;
  const getDek = useCallback(() => getDekRef.current(), []);

  const [pages, setPages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);
  // Pages whose ciphertext this key could not open — sealed under a rotated key,
  // or damaged. Surfaced, never silently dropped: a journal that quietly loses
  // days is worse than one that admits it.
  const [unreadable, setUnreadable] = useState([]);

  // "idle" | "saving" | "saved" | "error". The whisper on screen renders this
  // directly, and it only says "saved" after the server has acknowledged the
  // write — never optimistically, because the one thing a journal must not lie
  // about is whether the words survived.
  const [saveState, setSaveState] = useState("idle");
  const [saveError, setSaveError] = useState(null);

  // ── Load + decrypt ──
  const load = useCallback(async () => {
    const dek = getDek();
    if (!dek) return;
    setLoading(true);
    setLoadError(null);
    try {
      const { entries } = await getAllJournalEntries();
      const opened = [];
      const failed = [];
      for (const e of entries) {
        try {
          opened.push(toPage(e, unpackBody(await decryptEntry(dek, e.ciphertext, e.nonce))));
        } catch {
          failed.push({ id: e.id, entry_date: e.entry_date, key_version: e.key_version });
        }
      }
      setPages(opened);
      setUnreadable(failed);
    } catch (err) {
      setLoadError(err);
    }
    setLoading(false);
  }, [getDek]);

  useEffect(() => {
    if (!unlocked) {
      // Locking drops the plaintext too. Leaving decrypted prose in state behind
      // a lock screen would make the lock decorative.
      setPages([]);
      setUnreadable([]);
      setSaveState("idle");
      draftRef.current = null;
      return;
    }
    load();
  }, [unlocked, keyEpoch, load]);

  // ── Autosave ──
  // One draft open at a time: the editor opens it, types into it, and flushes it
  // on the way out. Writes are serialized through one promise chain. Without it,
  // the first keystroke's POST and the second's PUT race, and a slow POST means
  // two entries — a duplicate the schema permits (a day can hold several
  // entries) and so would never catch.
  //
  // Each queued save holds its own draft object, not draftRef: opening another
  // entry swaps draftRef for a new object, and a save still in the queue must
  // finish writing the entry it was queued for.
  const chainRef = useRef(Promise.resolve());
  const timerRef = useRef(null);
  const draftRef = useRef(null);

  const flushNow = useCallback(async () => {
    clearTimeout(timerRef.current);
    const draft = draftRef.current;
    const dek = getDek();
    if (!dek || !draft || !isDirty(draft)) return chainRef.current;

    chainRef.current = chainRef.current.then(async () => {
      if (!isDirty(draft)) return;
      const body = bodyKey(draft);
      const emo = emoKey(draft);
      if (!draft.id && !draft.text.trim() && !draft.title.trim()) {
        // Nothing written yet. An empty page is not a page; don't create one.
        setSaveState("idle");
        return;
      }
      setSaveState("saving");
      try {
        const { ciphertext, nonce } = await encryptEntry(dek, packBody(draft));
        const emotions = draft.emotions.map(({ emotion_id, strength }) => ({ emotion_id, strength }));
        let saved;
        if (draft.id) {
          // Tags only travel when they changed: a tag change re-runs the DNA.
          saved = await updateJournalEntry(draft.id, {
            ciphertext, nonce, entry_date: draft.date,
            ...(emo !== draft.savedEmo ? { emotions } : {}),
          });
        } else {
          saved = await createJournalEntry({
            entry_date: draft.date, ciphertext, nonce, key_version: 1, emotions,
          });
          draft.id = saved.id;
        }
        draft.savedBody = body;
        draft.savedEmo = emo;
        const page = toPage(saved, { title: draft.title, text: draft.text, book: draft.book });
        setPages((prev) => {
          const idx = prev.findIndex((p) => p.id === saved.id);
          if (idx === -1) return [page, ...prev];
          const next = [...prev];
          next[idx] = page;
          return next;
        });
        // Only now. The whisper is a claim about the server, not about intent.
        setSaveState(isDirty(draft) ? "saving" : "saved");
        setSaveError(null);
      } catch (err) {
        setSaveError(err);
        setSaveState("error");
      }
    });
    return chainRef.current;
  }, [getDek]);

  /** Open an entry for editing (a page, or null for a new one on `date`),
   *  without marking it dirty. Returns the draft so the editor can seed its
   *  fields from it. */
  const openDraft = useCallback((page, date = todayISO()) => {
    clearTimeout(timerRef.current);
    const draft = page
      ? { id: page.id, date: page.entry_date, title: page.title || "", text: page.text || "",
          book: page.book || null, emotions: page.emotions || [] }
      : { id: null, date, title: "", text: "", book: null, emotions: [] };
    draft.savedBody = bodyKey(draft);
    draft.savedEmo = emoKey(draft);
    draftRef.current = draft;
    setSaveState("idle");
    setSaveError(null);
    return draft;
  }, []);

  /** Called on every change. Debounced; the editor owns the fields. */
  const writeDraft = useCallback((patch) => {
    const draft = draftRef.current;
    if (!draft) return;
    Object.assign(draft, patch);
    if (isDirty(draft)) setSaveState("saving");
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(flushNow, AUTOSAVE_MS);
  }, [flushNow]);

  /** The id the open draft was saved under (null until its first save). */
  const draftId = useCallback(() => draftRef.current?.id || null, []);

  // Unsaved words at teardown get one last chance. Nothing here can await, so
  // this is best-effort by nature — the 1.2s debounce is what actually keeps the
  // window small.
  useEffect(() => {
    const onHide = () => {
      if (draftRef.current && isDirty(draftRef.current)) flushNow();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
      clearTimeout(timerRef.current);
    };
  }, [flushNow]);

  const removePage = useCallback(async (id) => {
    await chainRef.current;  // a save in flight for this entry lands first
    await deleteJournalEntry(id);
    setPages((prev) => prev.filter((p) => p.id !== id));
    if (draftRef.current?.id === id) draftRef.current = null;
  }, []);

  // ── Derived ──
  /** Newest first: by day, then by when it was written within the day. */
  const sorted = useMemo(() => [...pages].sort(newestFirst), [pages]);

  /** Client-side search — the only kind there is or can be (contract §4). Runs
   *  over the pages already decrypted in this tab, which is exactly the honest
   *  scope: this device, this session, what's been loaded. */
  const search = useCallback((query) => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return sorted.filter((p) =>
      [p.title, p.text, p.book?.title].some((f) => f && f.toLowerCase().includes(q))
    );
  }, [sorted]);

  return (
    <PrivateJournalContext.Provider value={{
      pages: sorted, unreadable,
      loading, loadError, saveState, saveError,
      openDraft, writeDraft, flushNow, draftId, removePage, search, reload: load,
    }}>
      {children}
    </PrivateJournalContext.Provider>
  );
}

function toPage(e, body) {
  return {
    id: e.id,
    entry_date: e.entry_date,
    ...body,
    emotions: e.emotions || [],
    key_version: e.key_version,
    created_at: e.created_at,
    updated_at: e.updated_at,
  };
}

function newestFirst(a, b) {
  if (a.entry_date !== b.entry_date) return a.entry_date < b.entry_date ? 1 : -1;
  return (a.created_at || "") < (b.created_at || "") ? 1 : -1;
}

const bodyKey = (d) => JSON.stringify([d.date, d.title, d.text, d.book?.id || null]);
const emoKey = (d) => d.emotions.map((e) => e.emotion_id).sort().join(",");
const isDirty = (d) => bodyKey(d) !== d.savedBody || emoKey(d) !== d.savedEmo;
