import { describe, it, expect } from "vitest";
import { notificationTarget } from "./target";

const n = (kind, payload = {}, tier = 1) => ({ id: "x", kind, payload, tier });

describe("notificationTarget — every notice lands somewhere real", () => {
  it("opens the exact echo that was replied to", () => {
    expect(notificationTarget(n("echo_reply", { echo_id: "e-42", book_title: "Piranesi" })))
      .toBe("/echoes?echo=e-42");
  });

  it("falls back to the feed when a reply notice has no echo id", () => {
    expect(notificationTarget(n("echo_reply", {}))).toBe("/echoes");
  });

  it("sends a resonance notice to its letters once there is a thread, else to the page", () => {
    // The payloads carry ids, but the API withholds handle and book until both
    // readers say yes — so there is nothing honest to deep-link to.
    expect(notificationTarget(n("resonance_reach", { match_id: "m1" }))).toBe("/resonance");
    expect(notificationTarget(n("resonance_connected", { match_id: "m1", thread_id: "t1" }))).toBe("/resonance/t1");
    expect(notificationTarget(n("resonance_message", { thread_id: "t1" }))).toBe("/resonance/t1");
  });

  it("sends a DNA shift to the DNA tab and the digest to that week's digest page", () => {
    expect(notificationTarget(n("dna_shifted", { old: "A", new: "B" }))).toBe("/?view=dna");
    expect(notificationTarget(n("weekly_digest", { period: "2026-41" }, 2))).toBe("/digest/2026-41");
    // Digests sent before the email version carry no subject but do carry a period.
    expect(notificationTarget(n("weekly_digest", {}, 2))).toBe("/");
    // A fact is complete in place and carries its own source link.
    expect(notificationTarget(n("daily_fact", { text: "x" }, 2))).toBeNull();
  });

  it("sends anything tier 0 to account security, whatever its kind", () => {
    expect(notificationTarget(n("password_reset", { message: "..." }, 0)))
      .toBe("/settings?section=security");
    expect(notificationTarget(n("some_future_security_kind", {}, 0)))
      .toBe("/settings?section=security");
  });

  it("returns null for an unknown kind rather than a button that goes nowhere", () => {
    expect(notificationTarget(n("mystery_kind"))).toBeNull();
    expect(notificationTarget(null)).toBeNull();
  });

  it("escapes the id it puts in the query string", () => {
    expect(notificationTarget(n("echo_reply", { echo_id: "a b&c" }))).toBe("/echoes?echo=a%20b%26c");
  });
});

// ── Collection chat [#6] ──
describe("collection_message", () => {
  it("deep-links into the book's room", () => {
    // It rendered as dead text before this case existed: no target meant the
    // row was not a button at all, so a notification about a conversation
    // could not open the conversation.
    expect(notificationTarget({
      kind: "collection_message",
      payload: { collection_id: "c1", book_id: "b1" },
    })).toBe("/collections/c1/discussion/b1");
  });

  it("falls back to the book list when a batch merged several books", () => {
    expect(notificationTarget({
      kind: "collection_message",
      payload: { collection_id: "c1" },
    })).toBe("/collections/c1/discussion");
  });

  it("stays unclickable rather than pointing nowhere", () => {
    expect(notificationTarget({ kind: "collection_message", payload: {} })).toBeNull();
  });
});

// ── Reactions + mentions ──
describe("chat_reaction and chat_mention", () => {
  it("sends a thread reaction to that thread", () => {
    expect(notificationTarget(n("chat_reaction", { thread_id: "t1" }))).toBe("/resonance/t1");
  });

  it("sends a collection reaction to that room's discussion", () => {
    expect(notificationTarget(n("chat_reaction", { collection_id: "c1", message_id: "m1", kind: "underlined" })))
      .toBe("/collections/c1/discussion");
  });

  it("sends a mention to the collection it happened in", () => {
    expect(notificationTarget(n("chat_mention", { collection_id: "c1", message_id: "m1" })))
      .toBe("/collections/c1/discussion");
  });

  it("stays unclickable without an id to land on", () => {
    expect(notificationTarget(n("chat_reaction", {}))).toBeNull();
    expect(notificationTarget(n("chat_mention", {}))).toBeNull();
  });
});

// ── Membership lifecycle ──
describe("collection_joined and collection_deleted", () => {
  it("sends a join notice to the room it happened in", () => {
    expect(notificationTarget(n("collection_joined", { collection_id: "c1", actors: ["mara"], count: 1 })))
      .toBe("/collections/c1/discussion");
  });

  it("never links a deletion notice — the room is already gone", () => {
    expect(notificationTarget(n("collection_deleted", { title: "Doomed Room" }))).toBeNull();
  });
});
