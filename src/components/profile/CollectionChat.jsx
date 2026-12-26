import { useState, useEffect, useRef, useCallback } from "react";
import { Pin, Plus, X } from "lucide-react";
import {
  getCollectionConversations, getCollectionMessages, sendCollectionMessage, sendCollectionImageMessage,
  deleteCollectionMessage, reactToCollectionMessage, reportCollectionConversation, getCollectionSparks,
  getCollectionMembers, getCollectionPinned, setCollectionPinned,
} from "../../services/api";
import CrisisInterstitial from "../echo/CrisisInterstitial";
import useRealtimeEvent from "../../hooks/useRealtimeEvent";
import useScopePresence from "../../hooks/useScopePresence";
import useSessionState from "../../hooks/useSessionState";
import { splitMentions, activeMentionQuery, insertMention } from "../../lib/mentions";
import Modal from "../Modal";
import ChatMessage, { withDays } from "../chat/ChatMessage";
import ChatShell, { REPORT_CATEGORIES } from "../chat/ChatShell";
import Composer from "../chat/Composer";
import useConversation from "../chat/useConversation";
import "./CollectionChat.css";

// A select can't ellipsise its options: cut long titles by hand.
const shortTitle = (t, max = 40) => (t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t);

function typingLabel(handles) {
  const names = [...handles];
  if (names.length === 1) return `@${names[0]} is typing…`;
  if (names.length === 2) return `@${names[0]} and @${names[1]} are typing…`;
  return "Several people are typing…";
}

const PAGE = 50;
const POLL_MS = 20000;

/**
 * A collection's room [#6, revised].
 *
 * ONE room per collection; a book is an optional tag on a message and a filter
 * over the same room. Loading, live updates, scrolling and sending are shared
 * with letters (useConversation); this adds what only a group needs: mentions,
 * a pinned message, book tags, delete, and sparks for a silent room.
 *
 * Mount it with a `key` per collection: the draft belongs to one room.
 */
export default function CollectionChat({ collectionId: id, title = "Discussion", back, notice }) {
  const [books, setBooks] = useState([]);
  const [members, setMembers] = useState([]);
  const [sparks, setSparks] = useState([]);
  const [pinned, setPinned] = useState(null);
  const [filter, setFilter] = useState("");
  const [query, setQuery] = useState("");

  const [draft, setDraft] = useSessionState(`chat-draft:${id}`, "");
  const [attach, setAttach] = useState("");
  const [file, setFile] = useState(null);
  const [replyTo, setReplyTo] = useState(null);
  const [mentionQuery, setMentionQuery] = useState(null);

  const [error, setError] = useState("");
  const [crisis, setCrisis] = useState(null);
  const [reporting, setReporting] = useState(false);
  const [reported, setReported] = useState(false);
  const inputRef = useRef(null);

  const chat = useConversation({
    fetchPage: useCallback(
      (p) => getCollectionMessages(id, { ...p, bookId: filter || null, limit: PAGE }), [id, filter],
    ),
    post: ({ body, file: photo, bookId, replyTo: re }) => (photo
      ? sendCollectionImageMessage(id, body, photo, bookId, re?.id || null)
      : sendCollectionMessage(id, body, bookId, re?.id || null)),
    react: (mid, kind, on) => reactToCollectionMessage(id, mid, kind, on),
    kind: "collection_message",
    scope: `collection:${id}`,
    pollMs: POLL_MS,
  });
  const { present, typing, notifyTyping } = useScopePresence(id ? `collection:${id}` : null, chat.messages.at(-1));

  const loadPinned = useCallback(
    () => getCollectionPinned(id).then((r) => setPinned(r.pinned || null)).catch(() => {}), [id],
  );
  useEffect(() => {
    getCollectionConversations(id).then(setBooks).catch(() => setBooks([]));
    getCollectionSparks(id).then((r) => setSparks(r.sparks || [])).catch(() => {});
    getCollectionMembers(id).then(setMembers).catch(() => setMembers([]));
    loadPinned();
  }, [id, loadPinned]);
  // Quiet nudges, never stored notifications: another member moved the pin, or
  // the pinned message may be the one just deleted.
  useRealtimeEvent("notify", (ev) => (
    ["collection_pinned", "chat_message_deleted"].includes(ev.kind) ? loadPinned() : undefined));

  const handles = members.map((m) => m.handle).filter(Boolean);
  const matches = mentionQuery === null ? []
    : handles.filter((h) => h.toLowerCase().startsWith(mentionQuery.toLowerCase())).slice(0, 6);
  const attached = books.find((b) => b.book_id === attach);

  // Going to a message leaves any search or filter that could be hiding it. A
  // filter reloads the room, so the jump waits for that.
  const goal = useRef(null);
  const { loading, jumpTo } = chat;
  const goTo = (mid) => {
    setQuery("");
    if (filter) { goal.current = mid; setFilter(""); } else jumpTo(mid);
  };
  useEffect(() => {
    if (loading || !goal.current) return;
    jumpTo(goal.current);
    goal.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when a load ends
  }, [loading]);

  /** Put text in the box and leave the caret after it. */
  const write = (text, caret = text.length) => {
    setDraft(text);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.setSelectionRange(caret, caret);
    });
  };

  const pickMention = (handle) => {
    const { text, caret } = insertMention(draft, inputRef.current?.selectionStart ?? draft.length, handle);
    setMentionQuery(null);
    write(text, caret);
  };

  const send = async () => {
    const message = {
      body: draft.trim() || "(a photo)", file, replyTo,
      bookId: attach || null, bookTitle: attached?.title,
    };
    setDraft(""); setAttach(""); setFile(null); setReplyTo(null); setMentionQuery(null); setError("");
    try {
      const saved = await chat.send(message);
      if (saved.crisis) setCrisis(saved.crisis);
    } catch (err) {
      // Still unsaid: everything goes back where it was, ahead of anything typed since.
      setError(err.message);
      setDraft((now) => [draft, now].filter(Boolean).join("\n"));
      setAttach((now) => now || attach);
      setFile((now) => now || file);
      setReplyTo((now) => now || replyTo);
    }
  };

  const togglePin = async (mid) => {
    try {
      const r = await setCollectionPinned(id, pinned?.id === mid ? null : mid);
      setPinned(r.pinned || null);
    } catch (err) { setError(err.message); }
  };

  const remove = async (mid) => {
    if (!window.confirm("Delete this message? It can't be undone.")) return;
    try { await deleteCollectionMessage(id, mid); chat.remove(mid); loadPinned(); }
    catch (err) { setError(err.message); }
  };

  const report = async (category) => {
    setReporting(false);
    try { await reportCollectionConversation(id, category); setReported(true); }
    catch (err) { setError(err.message); }
  };

  const q = query.trim().toLowerCase();
  const visible = q ? chat.messages.filter((m) => m.body.toLowerCase().includes(q)) : chat.messages;

  const here = [...present];
  const status = typing.size > 0 ? typingLabel(typing)
    : here.length ? <><span className="chat-here-dot" aria-hidden="true" />{here.map((h) => `@${h}`).join(", ")} here now</>
      : members.length > 1 ? `${members.length} readers` : "";

  return (
    <>
      <ChatShell
        back={back}
        title={title}
        status={status}
        label="Messages"
        chat={chat}
        search={{ value: query, onChange: setQuery, label: "Search messages" }}
        filter={books.length > 0 ? {
          active: !!filter,
          clear: () => setFilter(""),
          control: (
            <select className="cc-select" aria-label="Showing" value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">Every book</option>
              {books.map((b) => <option key={b.book_id} value={b.book_id}>{shortTitle(b.title)}</option>)}
            </select>
          ),
        } : null}
        menuLabel="Room options"
        menu={[{ label: "Report this conversation…", onSelect: () => setReporting(true) }]}
        notice={notice}
        banner={pinned && (
          <div className="cc-pinned">
            <Pin size={14} aria-hidden="true" />
            <button type="button" className="cc-pinned-go" onClick={() => goTo(pinned.id)}>
              <span className="sr-only">Pinned by {pinned.handle ? `@${pinned.handle}` : "a reader"}: </span>
              <span className="cc-pinned-body">{pinned.body}</span>
            </button>
            <button type="button" className="chat-act cc-pinned-clear" aria-label="Unpin" data-tip="Unpin" onClick={() => togglePin(pinned.id)}>
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        )}
        composer={(
          <Composer
            inputRef={inputRef}
            value={draft}
            enterSends
            sendLabel="Send"
            placeholder="Say something…"
            onSend={send}
            onChange={(e) => {
              setDraft(e.target.value);
              setError("");
              notifyTyping();
              setMentionQuery(activeMentionQuery(e.target.value, e.target.selectionStart));
            }}
            onKeyDown={(e) => {
              if (mentionQuery === null) return;
              if (matches.length && (e.key === "Enter" || e.key === "Tab")) { e.preventDefault(); pickMention(matches[0]); }
              else if (e.key === "Escape") setMentionQuery(null);
            }}
            file={file}
            onFile={setFile}
            replyTo={replyTo}
            onCancelReply={() => setReplyTo(null)}
            error={error}
            hint={reported ? "Reported. A moderator will look. Nothing here changes for anyone else — block someone if you don’t want to see them." : null}
            tools={(openPicker) => (
              <Tools
                books={books}
                attach={attach}
                onPhoto={openPicker}
                onCite={() => write(`${draft}${draft && !/\s$/.test(draft) ? " " : ""}p. `)}
                onBook={(b) => setAttach(attach === b ? "" : b)}
              />
            )}
          >
            {attached && (
              <div className="cc-tag cc-tag--draft">
                <span>about “{attached.title}”</span>
                <button type="button" className="chat-x" onClick={() => setAttach("")} aria-label="Remove book tag">×</button>
              </div>
            )}
            {matches.length > 0 && (
              <ul className="cc-mention-menu">
                {matches.map((h) => (
                  <li key={h}>
                    <button type="button" onMouseDown={(e) => { e.preventDefault(); pickMention(h); }}>@{h}</button>
                  </li>
                ))}
              </ul>
            )}
          </Composer>
        )}
      >
        {chat.messages.length === 0 ? <Empty sparks={sparks} onUse={write} />
          : visible.length === 0 ? <p className="chat-note">No messages match “{query.trim()}”.</p> : (
            <ul className="chat-list">
              {withDays(visible, (m, run) => (
                <ChatMessage
                  {...run}
                  m={m}
                  tag={m.book_title && (
                    <button type="button" className="cc-tag" onClick={() => m.book_id && setFilter(m.book_id)}
                      data-tip="Show only this book">
                      on “{m.book_title}”
                    </button>
                  )}
                  body={splitMentions(m.body, handles).map((part, i) => (
                    <span key={i} className={part.mention ? "cc-mention" : undefined}>{part.text}</span>
                  ))}
                  onJump={goTo}
                  onReact={(kind) => chat.toggleReaction(m, kind)}
                  onReply={() => {
                    setReplyTo({ id: m.id, handle: m.handle, mine: m.is_mine, body: m.body });
                    inputRef.current?.focus();
                  }}
                  menu={[
                    { label: pinned?.id === m.id ? "Unpin" : "Pin", onSelect: () => togglePin(m.id) },
                    ...(m.is_mine ? [{ label: "Delete…", danger: true, onSelect: () => remove(m.id) }] : []),
                  ]}
                />
              ), { group: !q })}
            </ul>
          )}
      </ChatShell>

      {crisis && <CrisisInterstitial crisis={crisis} onClose={() => setCrisis(null)} />}

      {reporting && (
        <Modal
          onClose={() => setReporting(false)}
          title="Report this conversation?"
          className="chat-report"
          backdropClassName="rr-modal-backdrop"
        >
          <p className="chat-report-line">
            A moderator will take a look. Nothing changes here for anyone else —
            block someone directly if you don't want to see them.
          </p>
          <div className="chat-report-actions">
            {REPORT_CATEGORIES.map((c) => (
              <button key={c.id} className="chat-report-btn" onClick={() => report(c.id)}>{c.label}</button>
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}

/** The "+": photo, page citation, book tag. */
function Tools({ books, attach, onPhoto, onCite, onBook }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const pick = (fn) => () => { fn(); setOpen(false); };

  return (
    <div className="cc-tools" ref={ref}>
      <button type="button" className="chat-act" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label="More options">
        <Plus size={20} aria-hidden="true" />
      </button>
      {open && (
        <ul className="cc-tools-menu">
          <li><button type="button" onClick={pick(onPhoto)}>Attach a photo</button></li>
          <li><button type="button" onClick={pick(onCite)}>Cite a page</button></li>
          {books.length > 0 && (
            <li className="cc-tools-books">
              <span className="cc-tools-books-label">Tag a book</span>
              {books.map((b) => (
                <button key={b.book_id} type="button" className={attach === b.book_id ? "on" : ""} onClick={pick(() => onBook(b.book_id))}>
                  {b.title}
                </button>
              ))}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

/** A silent room is the hardest moment in any group chat, so it gets help.
 *  Tapping a spark fills the box rather than posting — the words stay yours. */
function Empty({ sparks, onUse }) {
  return (
    <div className="cc-empty">
      <p className="chat-note">Nothing said here yet. Someone has to go first.</p>
      {sparks.length > 0 && (
        <ul className="cc-sparks">
          {sparks.map((s, i) => (
            <li key={i}>
              <button type="button" className={`cc-spark is-${s.kind}`} onClick={() => onUse(s.text)}>{s.text}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
