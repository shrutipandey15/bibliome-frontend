import { useState, useCallback, useRef, useEffect } from "react";
import { ImagePlus } from "lucide-react";
import {
  getThreadMessages, sendThreadMessage, sendThreadImageMessage, reactToThreadMessage, blockThread, reportThread,
} from "../../services/api";
import useScopePresence from "../../hooks/useScopePresence";
import useSessionState from "../../hooks/useSessionState";
import { titleCase } from "../../utils/titleCase";
import CrisisInterstitial from "../echo/CrisisInterstitial";
import Modal from "../Modal";
import ChatMessage, { withDays } from "../chat/ChatMessage";
import ChatShell, { REPORT_CATEGORIES } from "../chat/ChatShell";
import Composer from "../chat/Composer";
import useConversation from "../chat/useConversation";

const POLL_MS = 45000;

/**
 * The letters, once both readers have said yes.
 *
 * Live: a reply appears as it lands, and the header says when the other reader
 * is here or writing. Loading, scrolling and sending are shared with collection
 * rooms (useConversation).
 *
 * The one line NOT crossed: read state stays private. No read receipts, no
 * "seen at", no notice of when a letter was opened — promised in the copy below
 * and enforced by the backend serving nothing of the sort.
 *
 * Mount it with a `key` per thread: a draft to one reader must never turn up in
 * the box for another.
 */
export default function ResonanceThread({ threadId, bookTitle, coverUrl, handle, notice, onClose, onEnded, onSent }) {
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useSessionState(`chat-draft:${threadId}`, "");
  const [file, setFile] = useState(null);
  const [replyTo, setReplyTo] = useState(null);
  const [error, setError] = useState("");
  const [crisis, setCrisis] = useState(null);
  const [safety, setSafety] = useState(null); // "block" | "report"
  const [justSent, setJustSent] = useState(false);
  const inputRef = useRef(null);

  const chat = useConversation({
    fetchPage: useCallback((p) => (p ? getThreadMessages(threadId, p) : getThreadMessages(threadId)), [threadId]),
    post: ({ body, file: photo, replyTo: re }) => (photo
      ? sendThreadImageMessage(threadId, body, photo, re?.id || null)
      : sendThreadMessage(threadId, body, re?.id || null)),
    react: (mid, kind, on) => reactToThreadMessage(threadId, mid, kind, on),
    kind: "resonance_message",
    scope: `thread:${threadId}`,
    pollMs: POLL_MS,
  });
  const { present, typing, notifyTyping } = useScopePresence(threadId ? `thread:${threadId}` : null, chat.messages.at(-1));

  useEffect(() => {
    if (!justSent) return undefined;
    const t = setTimeout(() => setJustSent(false), 2500);
    return () => clearTimeout(t);
  }, [justSent]);

  const send = async () => {
    const message = { body: draft.trim() || "(a photo)", file, replyTo };
    setDraft(""); setFile(null); setReplyTo(null); setError("");
    try {
      const saved = await chat.send(message);
      setJustSent(true);
      onSent?.();
      if (saved.crisis) setCrisis(saved.crisis);
    } catch (err) {
      // Still unsent: the letter goes back in the box, ahead of anything typed since.
      setError(err?.message || "Couldn't send that.");
      setDraft((now) => [draft, now].filter(Boolean).join("\n"));
      setFile((now) => now || file);
      setReplyTo((now) => now || replyTo);
    }
  };

  // Block and report both end the conversation silently — the other reader is
  // told nothing, it simply stops. So we close out to the list without a
  // confirmation flourish.
  const endIt = async (fn) => {
    try { await fn(); onEnded?.(); }
    catch { setSafety(null); setError("Couldn't do that just now."); }
  };

  const q = query.trim().toLowerCase();
  const visible = q ? chat.messages.filter((m) => m.body.toLowerCase().includes(q)) : chat.messages;
  const about = bookTitle ? `about ${titleCase(bookTitle)}` : "";
  const status = handle && typing.has(handle) ? "writing…"
    : handle && present.has(handle) ? <><span className="chat-here-dot" aria-hidden="true" />here now{about && ` · ${about}`}</>
      : about;

  return (
    <>
      <ChatShell
        back={(
          <button type="button" className="chat-back" onClick={onClose}>← <span className="chat-back-word">Resonance</span></button>
        )}
        cover={coverUrl}
        title={handle ? `@${handle}` : "Your reader"}
        status={status}
        label="Letters"
        notice={notice}
        chat={chat}
        search={{ value: query, onChange: setQuery, label: "Search letters" }}
        menuLabel="Thread options"
        menu={[
          { label: "Report…", onSelect: () => setSafety("report") },
          { label: "Block and end…", onSelect: () => setSafety("block"), danger: true },
        ]}
        composer={(
          <Composer
            inputRef={inputRef}
            value={draft}
            sendLabel="Send the letter"
            placeholder="Take the time you'd take with paper."
            onSend={send}
            onChange={(e) => { setDraft(e.target.value); setError(""); notifyTyping(); }}
            file={file}
            onFile={setFile}
            replyTo={replyTo}
            onCancelReply={() => setReplyTo(null)}
            error={error}
            hint={justSent ? "Sent. No edits after." : "sent once · no edits after"}
            tools={(openPicker) => (
              <button type="button" className="chat-act" onClick={openPicker} aria-label="Attach a photo" data-tip="Attach a photo">
                <ImagePlus size={20} aria-hidden="true" />
              </button>
            )}
          />
        )}
      >
        {/* The first two messages are the notes you each wrote before you knew
            who the other was; the server seeds the thread with them. */}
        {!chat.hasOlder && !q && (
          <p className="chat-preface">
            You'll see when they're here and when they're writing. A letter being
            read is never reported — no receipts, no “seen”.
          </p>
        )}
        {q && visible.length === 0 ? <p className="chat-note">No letters match “{query.trim()}”.</p> : (
          <ul className="chat-list">
            {withDays(visible, (m, run) => (
              <ChatMessage
                {...run}
                variant="letter"
                m={m}
                onJump={(mid) => { setQuery(""); chat.jumpTo(mid); }}
                onReact={(kind) => chat.toggleReaction(m, kind)}
                onReply={() => {
                  setReplyTo({ id: m.id, handle: m.handle, mine: m.is_mine, body: m.body });
                  inputRef.current?.focus();
                }}
              />
            ), { group: !q })}
          </ul>
        )}
      </ChatShell>

      {crisis && <CrisisInterstitial crisis={crisis} onClose={() => setCrisis(null)} />}

      {safety && (
        <Modal
          onClose={() => setSafety(null)}
          title={safety === "block" ? "Block and end this conversation?" : "Report this conversation?"}
          className="chat-report"
          backdropClassName="rr-modal-backdrop"
        >
          <p className="chat-report-line">
            {safety === "block"
              ? "This ends the letters for good and blocks them everywhere. It's silent — they aren't told, the conversation just stops."
              : "A moderator will look. Reporting also ends the letters and blocks them — silently; they aren't told."}
          </p>
          {safety === "block" ? (
            <button className="btn danger" onClick={() => endIt(() => blockThread(threadId))}>Block and end</button>
          ) : (
            <div className="chat-report-actions">
              {REPORT_CATEGORIES.map((c) => (
                <button key={c.id} className="chat-report-btn" onClick={() => endIt(() => reportThread(threadId, c.id, true))}>
                  {c.label}
                </button>
              ))}
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
