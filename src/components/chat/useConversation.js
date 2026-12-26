import { useState, useEffect, useRef, useCallback, useLayoutEffect } from "react";
import useRealtimeEvent from "../../hooks/useRealtimeEvent";
import useRealtimeStatus from "../../hooks/useRealtimeStatus";

const NEAR_BOTTOM = 80;      // px from the end that still counts as "at the newest"
const JUMP_PAGES = 10;       // how far back a jump to an old message will page
const OFFLINE_GRACE = 4000;  // the socket is always down for a moment on open

let pendingSeq = 0;

/** Union by id, oldest first, with unsent messages last. */
export function mergeMessages(have, incoming) {
  const ids = new Set(have.map((m) => m.id));
  const all = [...have, ...incoming.filter((m) => !ids.has(m.id))];
  const at = (m) => (m.pending ? Infinity : new Date(m.created_at).getTime());
  return all.sort((a, b) => { const x = at(a), y = at(b); return x === y ? 0 : x - y; });
}

/**
 * The part of a conversation that is the same for letters and for a room:
 * loading, live catch-up, paging back, reactions, sending, and where the
 * transcript is scrolled to.
 *
 *   fetchPage(params?)  one page, oldest first. Must be stable (useCallback): a
 *                       new identity means a different conversation, and reloads.
 *   post(message)       send one; resolves to the saved message.
 *   react(id, kind, on)
 *   kind                the realtime notice that means "something new here"
 *   scope               the conversation's realtime scope, for deletes and reactions
 *   pollMs              the fallback for a dropped socket
 */
export default function useConversation({ fetchPage, post, react, kind, scope, pollMs }) {
  const [messages, setMessages] = useState([]);
  const [cursor, setCursorState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [stale, setStale] = useState(false);
  const [newBelow, setNewBelow] = useState(false);
  const [offline, setOffline] = useState(false);

  // Refs hold what async code must read fresh.
  const messagesRef = useRef([]);
  const cursorRef = useRef(null);
  const latestRef = useRef(null);
  const loadSeq = useRef(0);
  const olderBusy = useRef(false);
  const outbox = useRef(Promise.resolve());
  const reacting = useRef(new Set());   // messages with a reaction call in flight

  const scrollerRef = useRef(null);
  const contentRef = useRef(null);
  const pinnedRef = useRef(true);    // is the reader at the newest message?
  const prependRef = useRef(null);   // distance from the end, held across a prepend

  const commit = (list) => { messagesRef.current = list; setMessages(list); };
  const setCursor = (page) => {
    cursorRef.current = page.next_before
      ? { before: page.next_before, beforeId: page.next_before_id } : null;
    setCursorState(cursorRef.current);
  };
  const remember = (list) => { if (list.length) latestRef.current = list[list.length - 1].created_at; };
  const patch = (id, fn) => commit(messagesRef.current.map((m) => (m.id === id ? fn(m) : m)));

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    setLoading(true);
    setFailed(false);
    try {
      const page = await fetchPage();
      if (seq !== loadSeq.current) return;
      latestRef.current = null;
      pinnedRef.current = true;
      commit(page.messages || []);
      remember(page.messages || []);
      setCursor(page);
    } catch {
      if (seq === loadSeq.current) setFailed(true);
    }
    if (seq === loadSeq.current) setLoading(false);
  }, [fetchPage]);

  useEffect(() => { load(); }, [load]);

  // Anything since the newest message we hold. The realtime notice, the poll and
  // coming back to the tab all land here.
  const catchUp = useCallback(async () => {
    if (document.visibilityState !== "visible") return;
    const seq = loadSeq.current;
    try {
      const page = await fetchPage({ after: latestRef.current || undefined });
      if (seq !== loadSeq.current) return;
      setStale(false);
      const next = mergeMessages(messagesRef.current, page.messages || []);
      if (next.length > messagesRef.current.length) {
        commit(next);
        if (!pinnedRef.current) setNewBelow(true);
      }
      remember(page.messages || []);
    } catch { setStale(true); /* the next poll tries again */ }
  }, [fetchPage]);

  /** Take a message out, and out of any reply that quotes it. */
  const remove = (id) => commit(messagesRef.current.filter((m) => m.id !== id)
    .map((m) => (m.reply_to?.id === id ? { ...m, reply_to: null } : m)));

  useRealtimeEvent("notify", (ev) => {
    if (ev.kind === kind) return catchUp();
    if (ev.scope !== scope) return undefined;
    if (ev.kind === "chat_message_deleted") remove(ev.message_id);
    // Mid-toggle, our own reply carries the final tally; an echo of its first
    // half would make the mark blink.
    if (ev.kind === "chat_reactions" && !reacting.current.has(ev.message_id)) {
      patch(ev.message_id, (m) => ({ ...m, reaction_counts: ev.reaction_counts }));
    }
    return undefined;
  });

  useEffect(() => {
    const timer = setInterval(catchUp, pollMs);
    document.addEventListener("visibilitychange", catchUp);
    window.addEventListener("focus", catchUp);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", catchUp);
      window.removeEventListener("focus", catchUp);
    };
  }, [catchUp, pollMs]);

  const connected = useRealtimeStatus();
  useEffect(() => {
    if (connected) { setOffline(false); return undefined; }
    const t = setTimeout(() => setOffline(true), OFFLINE_GRACE);
    return () => clearTimeout(t);
  }, [connected]);

  // ── Scroll ──
  const older = async () => {
    if (!cursorRef.current || olderBusy.current) return;
    olderBusy.current = true;
    const seq = loadSeq.current;
    try {
      const page = await fetchPage(cursorRef.current);
      if (seq !== loadSeq.current) return;
      const el = scrollerRef.current;
      if (el) prependRef.current = el.scrollHeight - el.scrollTop;
      pinnedRef.current = false;
      commit(mergeMessages(page.messages || [], messagesRef.current));
      setCursor(page);
    } catch { setStale(true); } finally { olderBusy.current = false; }
  };

  const toEnd = (behavior) => {
    const el = scrollerRef.current;
    if (!el) return;
    if (behavior && el.scrollTo) el.scrollTo({ top: el.scrollHeight, behavior });
    else el.scrollTop = el.scrollHeight;
  };

  useLayoutEffect(() => {
    const el = scrollerRef.current;
    if (el && prependRef.current != null) {
      el.scrollTop = el.scrollHeight - prependRef.current;   // same message under your eyes
      prependRef.current = null;
    } else if (pinnedRef.current) toEnd();
  }, [messages, loading]);

  // Things keep changing size after the messages land: a pinned line, a photo,
  // the composer growing, a keyboard. If you were at the newest, stay there.
  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => { if (pinnedRef.current) toEnd(); });
    [scrollerRef.current, contentRef.current].forEach((el) => el && ro.observe(el));
    return () => ro.disconnect();
  }, []);

  const onScroll = () => {
    const el = scrollerRef.current;
    if (!el) return;
    pinnedRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM;
    if (pinnedRef.current) setNewBelow(false);
    else if (el.scrollTop < NEAR_BOTTOM) older();
  };

  const jumpToNewest = () => {
    pinnedRef.current = true;
    setNewBelow(false);
    toEnd("smooth");
  };

  /** Scroll to one message, paging back for it if it isn't loaded yet. */
  const jumpTo = async (id) => {
    for (let i = 0; i < JUMP_PAGES && cursorRef.current && !messagesRef.current.some((m) => m.id === id); i++) {
      await older();
    }
    requestAnimationFrame(() => {
      const el = scrollerRef.current?.querySelector(`[data-mid="${id}"]`);
      if (!el) return;
      pinnedRef.current = false;
      el.scrollIntoView?.({ block: "center" });
      el.classList.add("is-found");
      setTimeout(() => el.classList.remove("is-found"), 1600);
    });
  };

  // ── Writing ──
  // The message shows the moment you send it. Sends queue, so two quick ones
  // can't arrive swapped; a refusal takes the message back out and rejects, and
  // the caller puts the words back in the box.
  const send = (message) => {
    const temp = {
      id: `pending-${++pendingSeq}`, pending: true, is_mine: true,
      created_at: new Date().toISOString(), body: message.body, file: message.file,
      reply_to: message.replyTo, book_id: message.bookId, book_title: message.bookTitle,
    };
    pinnedRef.current = true;
    setNewBelow(false);
    commit([...messagesRef.current, temp]);
    const without = () => messagesRef.current.filter((m) => m.id !== temp.id);
    const sent = outbox.current.then(() => post(message)).then(
      (saved) => { commit(mergeMessages(without(), [saved])); return saved; },
      (err) => {
        commit(without());
        // fetch says "Failed to fetch" when there is no network; say it plainly.
        throw err instanceof TypeError ? new Error("Couldn't send that. Check your connection and try again.") : err;
      },
    );
    outbox.current = sent.catch(() => {});
    return sent;
  };

  // One reaction per person per message, like a tapback. The server has no
  // "replace", so a switch is two calls: unset the old kind, then set the new.
  const toggleReaction = async (m, k) => {
    const prior = (m.my_reactions || [])[0];
    const already = prior === k;
    reacting.current.add(m.id);
    patch(m.id, (cur) => {
      const counts = { ...cur.reaction_counts };
      if (prior) {
        counts[prior] = (counts[prior] || 1) - 1;
        if (counts[prior] <= 0) delete counts[prior];
      }
      if (!already) counts[k] = (counts[k] || 0) + 1;
      return { ...cur, reaction_counts: counts, my_reactions: already ? [] : [k] };
    });
    try {
      if (prior && !already) await react(m.id, prior, false);
      const r = await react(m.id, k, !already);
      patch(m.id, (cur) => ({ ...cur, reaction_counts: r.reaction_counts, my_reactions: r.my_reactions }));
    } catch {
      patch(m.id, (cur) => ({ ...cur, reaction_counts: m.reaction_counts, my_reactions: m.my_reactions }));
    } finally { reacting.current.delete(m.id); }
  };

  return {
    messages, loading, failed, reload: load, stale, offline, hasOlder: !!cursor, older,
    newBelow, jumpToNewest, jumpTo, send, remove, toggleReaction,
    scroll: { scrollerRef, contentRef, onScroll },
  };
}
