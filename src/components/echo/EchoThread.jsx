import { Link } from "react-router-dom";
import { useState, useEffect } from "react";
import { EMOTIONS } from "../../services/emotions";
import { inkOf } from "../../services/contrast";
import { getEchoThread, getPublicEchoThread, postReply, reactToEcho } from "../../services/api";
import ReplyNote from "./ReplyNote";
import "./EchoCard.css";
import "./EchoThread.css";
import { titleCase } from "../../utils/titleCase";
import { feedDate, dateTimeTitle } from "../../services/dates";

/**
 * Echo thread: the echo + its replies + a reply box. [F3.4 / B3.4]
 *
 * Replies are shown BEFORE any reaction affordance — conversation is the point.
 * Reactions are private (the viewer never sees a count; only the author can, via
 * a separate endpoint), so here they are just silent personal toggles. [B3.5]
 *
 * `onSignInToReply` as on EchoCard: the viewer has no account. `draft` is the reply
 * they had written when we asked for one, back in the box for them to post.
 */
const REACTIONS = [
  { kind: "felt_this",        label: "underlined",         mark: "⌇" },
  { kind: "adding_to_list",   label: "to my shelf",        mark: "+", requiresBook: true },
  { kind: "changed_my_mind",  label: "made me reconsider", mark: "↻" },
];

const MAX_REPLY = 500;


export default function EchoThread({ echoId, onReport, onClose, onSignInToReply, draft = "" }) {
  const [thread, setThread] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reply, setReply] = useState(draft);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState("");
  const [myReactions, setMyReactions] = useState({});

  const visitor = !!onSignInToReply;
  useEffect(() => {
    let alive = true;
    (visitor ? getPublicEchoThread : getEchoThread)(echoId)
      .then((t) => {
        if (!alive) return;
        setThread(t);
        // Seed from the viewer's own toggles. Without this the thread always opened
        // with every reaction unset, so a reaction set on the card looked undone —
        // and pressing it again would toggle it OFF.
        const mine = t?.echo?.my_reactions;
        if (Array.isArray(mine)) setMyReactions(Object.fromEntries(mine.map((k) => [k, true])));
        else if (mine) setMyReactions({ ...mine });
      })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [echoId, visitor]);

  const submitReply = async () => {
    if (!reply.trim() || posting) return;
    if (visitor) { onSignInToReply(echoId, reply.trim()); return; }
    setError("");
    setPosting(true);
    try {
      const saved = await postReply(echoId, reply.trim());
      setThread((t) => ({ ...t, replies: [...(t?.replies || []), saved] }));
      setReply("");
    } catch (err) {
      setError(err.message || "Couldn't post your reply.");
    }
    setPosting(false);
  };

  const toggleReaction = async (kind) => {
    const on = !myReactions[kind];
    setMyReactions((r) => ({ ...r, [kind]: on })); // optimistic, silent
    try { await reactToEcho(echoId, kind, on); }
    catch { setMyReactions((r) => ({ ...r, [kind]: !on })); }
  };

  if (loading) return <div className="et et-loading">loading…</div>;
  if (!thread?.echo) return <div className="et et-loading">{visitor ? "This echo isn’t open to everyone, or it’s gone. Sign in to check." : "This echo is no longer available."}</div>;

  const echo = thread.echo;
  const emo = echo.primary_emotion ? EMOTIONS[echo.primary_emotion] : null;
  const sec = echo.secondary_emotion ? EMOTIONS[echo.secondary_emotion] : null;
  const color = emo?.color || "var(--ink)";
  // Stated by the backend; the thread route now answers it too (it previously
  // passed no viewer, so ownership was unanswerable here). You cannot react to
  // yourself, but you can still reply in your own thread.
  const isMine = echo.is_mine ?? (echo.reaction_counts != null);
  const hasBook = !!echo.book_title;

  return (
    <div className="et" style={{ "--eco-c": color }}>
      <button type="button" className="et-phone-close" onClick={onClose}>
        <span className="et-phone-grab" aria-hidden="true" />
        <span className="et-phone-back">‹ Echo</span>
      </button>

      {/* THE ECHO — with its actions attached, the way the card has them. The
          reaction row used to sit at the very bottom, below the reply box, which
          put it after the conversation it belongs to. */}
      <article className="et-echo">
        <div className="et-emos">
          {emo && <span className="et-emo" style={{ color: inkOf(color) }}>◉ {emo.label.toLowerCase()}</span>}
          {sec && <span className="et-emo et-emo-sec">{sec.label.toLowerCase()}</span>}
        </div>
        <p className="et-body">{echo.body}</p>
        <div className="et-foot">
          {hasBook && (echo.entry_id
            ? <Link className="et-book" to={`/book/${echo.entry_id}`}>{titleCase(echo.book_title)}</Link>
            : <span className="et-book">{titleCase(echo.book_title)}</span>)}
          <span className="et-handle">@{echo.handle}</span>
          <span className="et-date" title={dateTimeTitle(echo.created_at)}>{feedDate(echo.created_at)}</span>
        </div>
        {!isMine && !visitor && (
          <div className="et-reactions" role="group" aria-label="Private reactions">
            {REACTIONS.map((r) => {
              if (r.requiresBook && !hasBook) return null;
              const on = !!myReactions[r.kind];
              return (
                <button
                  key={r.kind}
                  type="button"
                  aria-pressed={on}
                  className={`et-react ${on ? "active" : ""}`}
                  onClick={() => toggleReaction(r.kind)}
                >
                  <span className="et-react-mark" aria-hidden="true">{r.mark}</span>
                  {r.label}
                </button>
              );
            })}
          </div>
        )}
      </article>

      {/* REPLIES — one thread beneath the echo, chronological, on its own ground. */}
      <div className="et-replies">
        <div className="et-replies-label">Replies</div>
        {thread.replies.length === 0 ? (
          <div className="et-empty">Nothing back yet.</div>
        ) : (
          <ul className="et-reply-list">
            {thread.replies.map((r) => (
              <li key={r.id} className="et-reply">
                <div className="et-reply-head">
                  <span className="et-handle">@{r.handle}</span>
                  <span className="et-date" title={dateTimeTitle(r.created_at)}>{feedDate(r.created_at)}</span>
                  {onReport && (
                    <button className="et-reply-report" onClick={() => onReport(r)}>report</button>
                  )}
                </div>
                <p className="et-reply-body">{r.body}</p>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* The reply box closes the thread — the last thing under the conversation. */}
      <div className="et-replybox">
        <textarea
          className="et-reply-input"
          placeholder="Say something true…"
          value={reply}
          maxLength={MAX_REPLY}
          onChange={(e) => setReply(e.target.value)}
          rows={2}
          aria-label="Your reply"
        />
        <ReplyNote signIn={visitor} open={echo.visibility === "public"} />
        {error && <div className="et-error" role="alert" aria-live="assertive">{error}</div>}
        <div className="et-replybox-foot">
          <span className="et-count">{reply.length} / {MAX_REPLY}</span>
          <button className="btn brass" onClick={submitReply} disabled={!reply.trim() || posting}>
            {posting ? "Posting…" : visitor ? "Sign in to post" : "Reply"}
          </button>
        </div>
      </div>
    </div>
  );
}
