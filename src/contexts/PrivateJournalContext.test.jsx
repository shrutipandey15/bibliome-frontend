import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { webcrypto } from "node:crypto";

beforeAll(() => {
  if (!globalThis.crypto?.subtle) vi.stubGlobal("crypto", webcrypto);
});

// A real key, real AES-GCM, the real api.js — only the network and the key
// context are stand-ins. What's asserted is what crosses the wire.
const { createKeyBundle, decryptEntry, encryptEntry, generateRecoveryCode } = await import("../services/journalCrypto");
const { dek } = await createKeyBundle("correct horse battery staple", generateRecoveryCode());

// A new getter every render, as the real key context gives — the journal must
// not reload because of it.
vi.mock("./JournalKeyContext", () => ({
  useJournalKey: () => ({ status: "unlocked", getDek: () => dek, keyEpoch: 0 }),
}));

const { PrivateJournalProvider, usePrivateJournal, useJournalEntriesAbout } = await import("./PrivateJournalContext");
const { unpackBody } = await import("../services/journalEntryBody");

const OLD_PROSE = "Written before titles existed.";
let sent, seeded, n;

beforeEach(async () => {
  sent = [];
  n = 0;
  const old = await encryptEntry(dek, OLD_PROSE);
  seeded = [{ id: "old-1", entry_date: "2026-11-02", ...old, key_version: 1, emotions: [],
    created_at: "2026-11-02T09:00:00Z", updated_at: "2026-11-02T09:00:00Z" }];
  vi.stubGlobal("fetch", vi.fn(async (url, opts = {}) => {
    const method = opts.method || "GET";
    const body = opts.body ? JSON.parse(opts.body) : null;
    sent.push({ url: String(url), method, body });
    const reply = (status, data) => ({ ok: true, status, json: async () => data });
    if (method === "GET") return reply(200, { entries: seeded, total: seeded.length, next_cursor: null, has_more: false });
    if (method === "DELETE") return reply(204, null);
    const id = method === "POST" ? `new-${++n}` : String(url).split("/").pop();
    return reply(method === "POST" ? 201 : 200, {
      id, entry_date: body.entry_date, ciphertext: body.ciphertext, nonce: body.nonce, key_version: 1,
      emotions: body.emotions || [], created_at: `2026-12-17T10:0${n}:00Z`, updated_at: "2026-12-17T10:00:00Z",
    });
  }));
});

const setup = async () => {
  const hook = renderHook(() => ({ j: usePrivateJournal(), about: useJournalEntriesAbout("book-9") }), {
    wrapper: PrivateJournalProvider,
  });
  await waitFor(() => expect(hook.result.current.j.pages).toHaveLength(1));
  return hook;
};
const writes = () => sent.filter((r) => r.method !== "GET");

describe("the journal after F", () => {
  it("opens an entry from before F as plain prose with no title", async () => {
    const { result } = await setup();
    expect(result.current.j.pages[0]).toMatchObject({ id: "old-1", title: "", text: OLD_PROSE, book: null });
  });

  it("seals title, writing and book together; none of them crosses the wire", async () => {
    const { result } = await setup();
    await act(async () => {
      result.current.j.openDraft(null, "2026-12-01");             // a past date
      result.current.j.writeDraft({ title: "The lighthouse", text: "I cried at the end.",
        book: { id: "book-9", title: "To the Lighthouse" } });
      await result.current.j.flushNow();
    });

    const [post] = writes();
    expect(post.method).toBe("POST");
    expect(Object.keys(post.body).sort()).toEqual(["ciphertext", "emotions", "entry_date", "key_version", "nonce"]);
    expect(post.body.entry_date).toBe("2026-12-01");
    const wire = JSON.stringify(sent.map((r) => r.body));
    for (const secret of ["lighthouse", "Lighthouse", "cried", "book-9"]) expect(wire).not.toContain(secret);

    // ...and the sealed text opens back to all three.
    expect(unpackBody(await decryptEntry(dek, post.body.ciphertext, post.body.nonce)))
      .toEqual({ title: "The lighthouse", text: "I cried at the end.", book: { id: "book-9", title: "To the Lighthouse" } });
    // The book page finds it, from the decrypted entry alone.
    expect(result.current.about.map((p) => p.id)).toEqual(["new-1"]);
  });

  it("keeps several entries on one day, newest first", async () => {
    const { result } = await setup();
    for (const text of ["Morning.", "Evening."]) {
      await act(async () => {
        result.current.j.openDraft(null, "2026-12-17");
        result.current.j.writeDraft({ text });
        await result.current.j.flushNow();
      });
    }
    expect(writes().map((r) => r.method)).toEqual(["POST", "POST"]);
    expect(result.current.j.pages.map((p) => p.text)).toEqual(["Evening.", "Morning.", OLD_PROSE]);
  });

  it("creates nothing for an empty draft, and sends tags only when they change", async () => {
    const { result } = await setup();
    await act(async () => {
      result.current.j.openDraft(null);
      result.current.j.writeDraft({ text: "   " });
      await result.current.j.flushNow();
    });
    expect(writes()).toHaveLength(0);

    await act(async () => {
      result.current.j.openDraft(result.current.j.pages[0]);
      result.current.j.writeDraft({ text: `${OLD_PROSE} More.` });
      await result.current.j.flushNow();
    });
    expect(writes()[0].body).not.toHaveProperty("emotions");

    await act(async () => {
      result.current.j.writeDraft({ emotions: [{ emotion_id: "grief", strength: 7 }] });
      await result.current.j.flushNow();
    });
    expect(writes()[1].body.emotions).toEqual([{ emotion_id: "grief", strength: 7 }]);
  });

  it("deletes an entry", async () => {
    const { result } = await setup();
    await act(async () => { await result.current.j.removePage("old-1"); });
    expect(writes()).toEqual([expect.objectContaining({ method: "DELETE", url: expect.stringContaining("/journal/entries/old-1") })]);
    expect(result.current.j.pages).toHaveLength(0);
  });
});
