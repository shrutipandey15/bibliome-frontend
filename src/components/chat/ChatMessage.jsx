import { Fragment, useEffect, useRef, useState } from "react";
import { MoreHorizontal, Reply, SmilePlus } from "lucide-react";
import { REACTION_KINDS } from "../../lib/reactions";
import { avatarColor } from "../../lib/avatar";
import { clockTime, dateTimeTitle, fullDate, localDay } from "../../services/dates";
import ChatImage from "../ChatImage";
import PendingImage from "../PendingImage";
import ReactionMark from "./ReactionMark";
import "./chat.css";

/**
 * One message, for both conversations: Resonance letters (`variant="letter"`)
 * and collection rooms (`variant="room"`).
 *
 * - Side and tint say whose it is. Only a room, with more than two people in it,
 *   also names and pictures the sender, once per run of messages.
 * - `first` / `last` place it in that run (see withDays); the time shows once,
 *   under the last.
 * - Reactions given always show, on the bubble's corner, counted once more than
 *   one reader gave the same. Adding one, Reply and the "…" menu appear on hover,
 *   keyboard focus, or a long press on touch. A double tap gives love.
 * - `body` is what to draw for the text (rooms pass highlighted mentions);
 *   `menu` is the message's own "…" items ({ label, onSelect, danger }).
 */
const LONG_PRESS_MS = 450;
const DOUBLE_TAP_MS = 300;
const NO_CAPTION = "(a photo)"; // what a photo sent without words is stored as

export default function ChatMessage({
  m, variant = "room", first = true, last = true, tag, body, onReact, onReply, onJump, menu = [],
}) {
  const [active, setActive] = useState(false);     // touch: actions shown
  const [palette, setPalette] = useState(false);
  const press = useRef(null);
  const lastTap = useRef(0);
  const root = useRef(null);

  const done = () => { setPalette(false); setActive(false); };
  // Close the palette (and the long-press tools) on a tap elsewhere or Escape.
  useDismiss(root, palette || active, done);

  const startPress = (e) => {
    if (e.pointerType !== "touch") return;
    press.current = setTimeout(() => setActive(true), LONG_PRESS_MS);
  };
  const endPress = () => clearTimeout(press.current);
  useEffect(() => endPress, []);

  // Gives love, never takes it back: a stray third tap shouldn't undo it.
  const tap = (e) => {
    endPress();
    if (e.pointerType !== "touch" || e.target.closest("button, a")) return;
    const twice = e.timeStamp - lastTap.current < DOUBLE_TAP_MS;
    lastTap.current = twice ? 0 : e.timeStamp;
    if (twice && !m.pending && !(m.my_reactions || []).includes("love")) onReact?.("love");
  };

  const mine = m.is_mine;
  const counts = m.reaction_counts || {};
  const given = REACTION_KINDS.filter((r) => counts[r.kind] > 0);
  const handle = `@${m.handle || "a reader"}`;
  const named = variant === "room" && !mine;
  const photo = m.attachment_url || m.file;
  const items = [
    ...(navigator.clipboard ? [{ label: "Copy text", onSelect: () => navigator.clipboard.writeText(m.body).catch(() => {}) }] : []),
    ...menu,
  ].map((it) => ({ ...it, onSelect: () => { done(); it.onSelect(); } }));

  return (
    <li
      ref={root}
      data-mid={m.id}
      className={["chat-msg", `chat-msg--${variant}`, mine && "is-mine", first && "is-first", last && "is-last", given.length > 0 && "has-reactions",
        m.pending && "is-pending", (active || palette) && "is-active"].filter(Boolean).join(" ")}
    >
      {named && first && <span className="chat-msg-who" aria-hidden="true">{handle}</span>}
      <div className="chat-msg-row">
        {named && (last
          ? <span className="chat-avatar" style={{ "--avatar-c": avatarColor(m.handle || "reader") }} aria-hidden="true">
              {(m.handle?.[0] || "?").toUpperCase()}
            </span>
          : <span className="chat-avatar-gap" />)}

        <div
          className="chat-bubble"
          title={dateTimeTitle(m.created_at)}
          onPointerDown={startPress}
          onPointerUp={tap}
          onPointerCancel={endPress}
          onPointerLeave={endPress}
          onContextMenu={(e) => { if (active) e.preventDefault(); }}
        >
          <span className="sr-only">{mine ? "You" : handle}, {clockTime(m.created_at)}: </span>
          {m.reply_to && (
            <button type="button" className="chat-quote" onClick={() => onJump?.(m.reply_to.id)}>
              <span className="chat-quote-who">{m.reply_to.handle ? `@${m.reply_to.handle}` : "Earlier"}</span>
              <span className="chat-quote-body">{m.reply_to.body}</span>
            </button>
          )}
          {tag}
          {!(photo && m.body === NO_CAPTION) && (
            <div className="chat-msg-body">
              {body ?? m.body}
            </div>
          )}
          {m.attachment_url && <ChatImage url={m.attachment_url} alt="Attached photo" />}
          {m.file && <PendingImage file={m.file} sending />}
        </div>

        {!m.pending && (
          <div className="chat-msg-actions">
            {onReact && (
              <button type="button" className="chat-act" aria-label="React" aria-expanded={palette}
                data-tip="React" onClick={() => setPalette((v) => !v)}>
                <SmilePlus size={16} aria-hidden="true" />
              </button>
            )}
            {onReply && (
              <button type="button" className="chat-act" aria-label="Reply" data-tip="Reply" onClick={() => { done(); onReply(); }}>
                <Reply size={16} aria-hidden="true" />
              </button>
            )}
            {items.length > 0 && <OverflowMenu label="More" items={items} onOpen={() => setPalette(false)} />}
            {palette && (
              <div className="chat-palette" role="group" aria-label="Choose a reaction">
                {REACTION_KINDS.map((r) => {
                  const on = (m.my_reactions || []).includes(r.kind);
                  return (
                    <button key={r.kind} type="button" className={`chat-react ${on ? "on" : ""}`}
                      aria-pressed={on} aria-label={r.label} data-tip={r.label}
                      onClick={() => { done(); onReact(r.kind); }}>
                      <ReactionMark kind={r.kind} />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {given.length > 0 && (
        <div className="chat-reactions">
          {given.map((r) => {
            const on = (m.my_reactions || []).includes(r.kind);
            return (
              <button key={r.kind} type="button" className={`chat-react ${on ? "on" : ""}`}
                aria-pressed={on} aria-label={`${r.label} (${counts[r.kind]})`} data-tip={r.label}
                onClick={() => onReact?.(r.kind)}>
                <ReactionMark kind={r.kind} />
                {counts[r.kind] > 1 && <span className="chat-react-count">{counts[r.kind]}</span>}
              </button>
            );
          })}
        </div>
      )}
      {(last || m.pending) && (
        <time className="chat-msg-time" dateTime={m.created_at} aria-hidden="true">
          {m.pending ? "Sending…" : clockTime(m.created_at)}
        </time>
      )}
    </li>
  );
}

/** Close something open on a pointer-down outside `ref`, or on Escape. */
function useDismiss(ref, open, close) {
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (ref.current && !ref.current.contains(e.target)) close(); };
    const esc = (e) => { if (e.key === "Escape") close(); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [ref, open, close]);
}

/** The "…" menu: a message's own actions, a letters thread's, a room's.
 *  `items`: [{ label, onSelect, danger }]. */
export function OverflowMenu({ label = "More", items, buttonClass = "chat-act", onOpen }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  useDismiss(wrap, open, () => setOpen(false));
  return (
    <div className="chat-menu-wrap" ref={wrap}>
      <button type="button" className={buttonClass} aria-label={label} aria-haspopup="menu" aria-expanded={open}
        data-tip={label} onClick={() => { setOpen((v) => !v); onOpen?.(); }}>
        <MoreHorizontal size={16} aria-hidden="true" />
      </button>
      {open && (
        <ul className="chat-menu" role="menu">
          {items.map((it) => (
            <li key={it.label} role="none">
              <button type="button" role="menuitem" className={it.danger ? "is-danger" : ""}
                onClick={() => { setOpen(false); it.onSelect(); }}>
                {it.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Messages from one person inside this window read as one run.
const GROUP_WINDOW_MS = 5 * 60 * 1000;

/** Messages in runs, with a separator before each new day in the shared date
 *  format. `render(m, { first, last })` places each one in its run; pass
 *  `group: false` for search results, whose neighbours weren't neighbours. */
export function withDays(messages, render, { group = true } = {}) {
  const joined = (a, b) => !!(group && a && b
    && a.is_mine === b.is_mine && (a.is_mine || a.handle === b.handle)
    && localDay(a.created_at) === localDay(b.created_at)
    && new Date(b.created_at) - new Date(a.created_at) < GROUP_WINDOW_MS);
  return messages.map((m, i) => {
    const prev = messages[i - 1];
    const newDay = !prev || localDay(prev.created_at) !== localDay(m.created_at);
    return (
      <Fragment key={m.id}>
        {newDay && <li className="chat-day" role="separator"><span>{fullDate(m.created_at)}</span></li>}
        {render(m, { first: !joined(prev, m), last: !joined(m, messages[i + 1]) })}
      </Fragment>
    );
  });
}
