/**
 * Where a notification goes when you click it.
 *
 * Pure and separate so the mapping can be read against the backend's `notify()`
 * call sites without mounting anything. Every route below is one the app really
 * serves, and every payload field is one the API really sends:
 *
 *   echo_reply          app/routers/echo.py       → { echo_id, book_title, actors, count }
 *   resonance_match     app/services/resonance_service → {}
 *   resonance_reach     app/routers/resonance.py  → { match_id }
 *   resonance_connected app/routers/resonance.py  → { match_id, thread_id }
 *   resonance_message   app/routers/threads.py    → { thread_id }
 *   collection_message  app/routers/profile.py    → { collection_id, book_id }
 *   chat_reaction       app/routers/threads.py,   → { thread_id } or { collection_id, message_id, kind, actors, count }
 *                       app/routers/profile.py
 *   chat_mention        app/routers/profile.py    → { collection_id, message_id, actors, count }
 *   collection_joined   app/routers/profile.py    → { collection_id, actors, count }
 *   collection_deleted  app/routers/profile.py    → { title } — the room is gone, there is nowhere to land
 *   dna_shifted         app/services/dna_service  → { old, new }
 *   weekly_digest       app/services/digest_svc   → { period, subject }
 *   tier 0 (security)   app/routers/auth.py       → { message }
 *
 * Resonance lands on the page, not on a specific card: those payloads carry a
 * match/thread id but the API deliberately exposes no handle or book until both
 * readers have said yes, so a deep link would be pointing at something the room
 * itself declines to name. The page is the honest destination.
 *
 * Returns null for anything unrecognised — an unknown notification renders as
 * plain text rather than as a button that goes nowhere.
 */

// Tier 0 is security. It is the one kind that is never disableable, and the only
// useful thing to do about it is look at your account.
const TIER_SECURITY = 0;

export function notificationTarget(n) {
  if (!n) return null;
  const p = n.payload || {};

  if (n.tier === TIER_SECURITY) return "/settings?section=security";

  switch (n.kind) {
    case "echo_reply":
      // Straight into the thread that was replied to, not just the feed.
      return p.echo_id ? `/echoes?echo=${encodeURIComponent(p.echo_id)}` : "/echoes";
    case "resonance_match":
    case "resonance_reach":
      return "/resonance";
    case "resonance_connected":
    case "resonance_message":
      // The thread has its own URL. If it has ended, the page falls back to the list.
      return p.thread_id ? `/resonance/${p.thread_id}` : "/resonance";
    case "collection_message":
      // Straight into the book's room. Both ids are in the payload, and the
      // route is membership-gated server-side, so a stale link 404s rather than
      // leaking anything.
      if (p.collection_id && p.book_id) {
        return `/collections/${p.collection_id}/discussion/${p.book_id}`;
      }
      // Batched payloads can merge several books; fall back to the book list.
      return p.collection_id ? `/collections/${p.collection_id}/discussion` : null;
    case "chat_reaction":
      // Shared by both chat surfaces — the payload shape tells them apart.
      return p.thread_id ? `/resonance/${p.thread_id}` : (p.collection_id ? `/collections/${p.collection_id}/discussion` : null);
    case "chat_mention":
    case "collection_joined":
      return p.collection_id ? `/collections/${p.collection_id}/discussion` : null;
    case "collection_deleted":
      // The room no longer exists — there is nowhere honest to send a click.
      return null;
    case "dna_shifted":
      return "/?view=dna";
    case "daily_fact":
      // Complete where it is, and it carries its own Source link; a row that
      // navigated would have to be a button, and a link can't live in one.
      return null;
    case "weekly_digest":
      // The in-app copy of that week's email, nothing held back.
      return p.period ? `/digest/${p.period}` : "/";
    default:
      return null;
  }
}
