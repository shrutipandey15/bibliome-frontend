import { Fragment, useEffect, useRef, useState } from "react";
import { MoreHorizontal, SmilePlus } from "lucide-react";
import { REACTION_KINDS } from "../../lib/reactions";
import { avatarColor } from "../../lib/avatar";
import { clockTime, dateTimeTitle, fullDate, localDay } from "../../services/dates";
import ChatImage from "../ChatImage";
import "./chat.css";

/**
 * One message, for both conversations (UI brief, Phase 5): Resonance letters
 * (`variant="letter"`) and collection rooms (`variant="room"`).
 *
 * - Yours are told apart at a glance (accent rule and tint, `.is-mine`).
 * - Reactions someone has given always show, with counts and their names; the
 *   palette for adding one, Reply and the "…" menu stay hidden until hover,
 *   keyboard focus, or a long press on touch.
 * - `body` is what to draw for the text (rooms pass mention-highlighted parts);
 *   `menu` is the message's own "…" items ({ label, onSelect, danger }).
 */
const LONG_PRESS_MS = 450;

export default function ChatMessage({
  m, variant = "room", grouped = false, as: Tag = "li",
  body, extraMeta, onReact, onReply, menu = [],
}) {
  const [active, setActive] = useState(false);     // touch: actions shown
  const [palette, setPalette] = useState(false);
  const press = useRef(null);
  const root = useRef(null);

  // Close the palette (and the long-press tools) on a tap elsewhere or Escape.
  useDismiss(root, palette || active, () => { setPalette(false); setActive(false); });

  const startPress = (e) => {
    if (e.pointerType !== "touch") return;
    press.current = setTimeout(() => setActive(true), LONG_PRESS_MS);
  };
  const endPress = () => clearTimeout(press.current);

  const mine = m.is_mine;
  const counts = m.reaction_counts || {};
  const given = REACTION_KINDS.filter((r) => counts[r.kind] > 0);
  const who = mine ? "You" : `@${m.handle || "a reader"}`;
  const react = (kind) => { onReact?.(kind); setPalette(false); };

  return (
    <Tag
      ref={root}
      className={`chat-msg chat-msg--${variant} ${mine ? "is-mine" : ""} ${grouped ? "is-grouped" : ""} ${active || palette ? "is-active" : ""}`}
      onPointerDown={startPress}
      onPointerUp={endPress}
      onPointerLeave={endPress}
      onContextMenu={(e) => { if (active) e.preventDefault(); }}
    >
      {!grouped && (
        <div className="chat-msg-head">
          <span
            className="chat-avatar"
            style={{ "--avatar-c": mine ? "var(--accent)" : avatarColor(m.handle || "reader") }}
            aria-hidden="true"
          >
            {mine ? "Y" : (m.handle?.[0] || "?").toUpperCase()}
          </span>
          <span className="chat-msg-who">{who}{extraMeta}</span>
          <time className="chat-msg-time" dateTime={m.created_at} title={dateTimeTitle(m.created_at)}>
            {clockTime(m.created_at)}
          </time>
        </div>
      )}

      {m.reply_to && (
        <div className="chat-quote">
          <span className="chat-quote-who">{m.reply_to.handle ? `@${m.reply_to.handle}` : "Earlier"}</span>
          <p className="chat-quote-body">{m.reply_to.body}</p>
        </div>
      )}

      <div className={`chat-msg-body ${Object.keys(counts).filter((k) => counts[k] > 0).map((k) => `chat-msg-body--${k}`).join(" ")}`}>
        {body ?? m.body}
      </div>
      {m.attachment_url && <div className="chat-msg-image"><ChatImage url={m.attachment_url} alt="Attached photo" /></div>}

      {given.length > 0 && (
        <div className="chat-reactions">
          {given.map((r) => {
            const on = (m.my_reactions || []).includes(r.kind);
            return (
              <button
                key={r.kind}
                type="button"
                className={`chat-react ${on ? "on" : ""}`}
                aria-pressed={on}
                aria-label={`${r.label} (${counts[r.kind]})`}
                data-tip={r.label}
                onClick={() => onReact?.(r.kind)}
              >
                <span aria-hidden="true">{r.mark}</span>
                <span className="chat-react-count">{counts[r.kind]}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="chat-msg-actions">
        {onReact && (
          <button type="button" className="chat-act" aria-label="React" aria-expanded={palette}
            data-tip="React" onClick={() => setPalette((v) => !v)}>
            <SmilePlus size={16} aria-hidden="true" />
          </button>
        )}
        {onReply && <button type="button" className="chat-act chat-act--text" onClick={onReply}>Reply</button>}
        {menu.length > 0 && <OverflowMenu label="More" items={menu} buttonClass="chat-act" onOpen={() => setPalette(false)} />}
        {palette && (
          <div className="chat-palette" role="group" aria-label="Choose a reaction">
            {REACTION_KINDS.map((r) => {
              const on = (m.my_reactions || []).includes(r.kind);
              return (
                <button key={r.kind} type="button" className={`chat-react ${on ? "on" : ""}`}
                  aria-pressed={on} aria-label={r.label} data-tip={r.label} onClick={() => react(r.kind)}>
                  <span aria-hidden="true">{r.mark}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </Tag>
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

/** Messages with a separator before each new day, in the shared date format. */
export function withDays(messages, render, { as: Sep = "li" } = {}) {
  let last = null;
  return messages.map((m, i) => {
    const day = localDay(m.created_at);
    const sep = day !== last;
    last = day;
    return (
      <Fragment key={m.id}>
        {sep && <Sep className="chat-day" role="separator"><span>{fullDate(m.created_at)}</span></Sep>}
        {render(m, i, sep)}
      </Fragment>
    );
  });
}
