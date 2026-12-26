import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, waitFor, act, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("../../services/api", () => ({
  getCollectionConversations: vi.fn(),
  getCollectionMessages: vi.fn(),
  sendCollectionMessage: vi.fn(),
  sendCollectionImageMessage: vi.fn(),
  deleteCollectionMessage: vi.fn(),
  reactToCollectionMessage: vi.fn(),
  reportCollectionConversation: vi.fn(),
  getCollectionSparks: vi.fn(),
  getCollectionMembers: vi.fn(),
  getCollectionPinned: vi.fn(),
  setCollectionPinned: vi.fn(),
  getChatAttachment: vi.fn(),
}));

let rtHandlers = [];
vi.mock("../../hooks/useRealtimeEvent", () => ({
  default: (_filter, handler) => { rtHandlers.push(handler); },
}));

import CollectionChat from "./CollectionChat";
import {
  getCollectionConversations, getCollectionMessages, sendCollectionMessage, sendCollectionImageMessage,
  deleteCollectionMessage, reactToCollectionMessage, reportCollectionConversation, getCollectionSparks,
  getCollectionMembers, getCollectionPinned, setCollectionPinned, getChatAttachment,
} from "../../services/api";

const BOOKS = [
  { book_id: "b1", title: "Beach Read", author: "Emily Henry" },
  { book_id: "b2", title: "Iron Flame", author: "Rebecca Yarros" },
];

const msg = (o = {}) => ({
  id: "m1", book_id: null, book_title: null, handle: "mara", is_mine: false,
  body: "the statues", created_at: new Date().toISOString(), crisis: null,
  reply_to: null, reaction_counts: {}, my_reactions: [], ...o,
});

const page = (messages = [], over = {}) =>
  ({ messages, next_before: null, next_before_id: null, ...over });

async function mount() {
  render(<CollectionChat collectionId="c1" />);
  // The box is usable before the messages land; the tests want both.
  await waitFor(() => expect(screen.queryByText("Opening…")).toBeNull());
  return screen.findByLabelText(/your message/i);
}

describe("CollectionChat — one room per collection [#6]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    rtHandlers = [];
    getCollectionConversations.mockResolvedValue(BOOKS);
    getCollectionSparks.mockResolvedValue({ sparks: [] });
    getCollectionMessages.mockResolvedValue(page([msg()]));
    getCollectionMembers.mockResolvedValue([]);
    getCollectionPinned.mockResolvedValue({ pinned: null });
  });
  afterEach(() => vi.useRealTimers());

  it("opens straight into the conversation — no book-list step", async () => {
    // The old shape made you pick a book first, past a wall of "start it" rows.
    await mount();
    expect(screen.getByText("the statues")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /start it/i })).not.toBeInTheDocument();
  });

  it("sends with Enter and keeps Shift+Enter for a newline", async () => {
    sendCollectionMessage.mockResolvedValue(msg({ id: "m2", is_mine: true, body: "hi" }));
    const input = await mount();

    await userEvent.type(input, "line one{Shift>}{Enter}{/Shift}");
    expect(sendCollectionMessage).not.toHaveBeenCalled();   // newline, not a send

    await userEvent.type(input, "hi{Enter}");
    await waitFor(() => expect(sendCollectionMessage).toHaveBeenCalledTimes(1));
  });

  it("posts without a book — a general remark needs no anchor", async () => {
    sendCollectionMessage.mockResolvedValue(msg({ id: "m2", is_mine: true, body: "hello" }));
    const input = await mount();

    await userEvent.type(input, "hello{Enter}");
    await waitFor(() => expect(sendCollectionMessage).toHaveBeenCalledWith("c1", "hello", null, null));
  });

  it("closes the tools menu on outside click or Escape, without picking anything", async () => {
    await mount();

    await userEvent.click(screen.getByRole("button", { name: /more options/i }));
    expect(screen.getByRole("button", { name: /attach a photo/i })).toBeInTheDocument();

    await userEvent.click(document.body);
    expect(screen.queryByRole("button", { name: /attach a photo/i })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /more options/i }));
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("button", { name: /attach a photo/i })).not.toBeInTheDocument();
  });

  it("can attach a book to a message", async () => {
    sendCollectionMessage.mockResolvedValue(msg({ id: "m2", is_mine: true }));
    const input = await mount();

    await userEvent.click(screen.getByRole("button", { name: /more options/i }));
    await userEvent.click(screen.getByRole("button", { name: "Beach Read" }));
    await userEvent.type(input, "about this one{Enter}");

    await waitFor(() => expect(sendCollectionMessage)
      .toHaveBeenCalledWith("c1", "about this one", "b1", null));
  });

  it("catches up immediately on a realtime collection_message event", async () => {
    // The fast path: a message pushes a "notify" event and the room refetches
    // without waiting for the fallback poll.
    await mount();

    getCollectionMessages.mockResolvedValue(page([msg({ id: "rt1", body: "pushed in" })]));

    await act(async () => {
      await Promise.all(rtHandlers.map((h) => h({ type: "notify", kind: "collection_message" })));
    });

    expect(await screen.findByText("pushed in")).toBeInTheDocument();
  });

  it("drops a message someone else deleted, and its quote, and follows their reactions", async () => {
    getCollectionMessages.mockResolvedValue(page([
      msg({ id: "a", body: "regrettable" }),
      msg({ id: "b", body: "wait what", reply_to: { id: "a", handle: "mara", body: "regrettable" } }),
    ]));
    await mount();
    const event = (ev) => act(async () => {
      await Promise.all(rtHandlers.map((h) => h({ type: "notify", scope: "collection:c1", ...ev })));
    });
    await event({ kind: "chat_reactions", message_id: "b", reaction_counts: { love: 2 } });
    expect(screen.getByRole("button", { name: "love (2)" })).toBeInTheDocument();
    await event({ kind: "chat_message_deleted", message_id: "b", scope: "collection:other" });
    expect(screen.getByText("wait what")).toBeInTheDocument(); // another room's news
    await event({ kind: "chat_message_deleted", message_id: "a" });
    expect(screen.queryByText("regrettable")).toBeNull();
    expect(screen.getByText("wait what")).toBeInTheDocument();
  });

  it("refetches the pinned banner on a realtime collection_pinned nudge", async () => {
    // This event is never a stored notification (see the backend test) — it's
    // a live-only nudge so another open tab doesn't wait ~20s for the poll or
    // need a reload to see a pin someone else just set.
    await mount();
    expect(getCollectionPinned).toHaveBeenCalledTimes(1);

    getCollectionPinned.mockResolvedValue({ pinned: { id: "m9", handle: "mara", body: "read this by Friday" } });
    await act(async () => {
      await Promise.all(rtHandlers.map((h) => h({ type: "notify", kind: "collection_pinned" })));
    });

    expect(await screen.findByText("read this by Friday", { selector: ".cc-pinned-body" })).toBeInTheDocument();
  });

  it("shows a jump-to-latest pill for a message that arrives while scrolled up in history", async () => {
    await mount();
    const scroller = document.querySelector(".chat-log");
    Object.defineProperty(scroller, "scrollHeight", { value: 1000, configurable: true });
    Object.defineProperty(scroller, "clientHeight", { value: 300, configurable: true });
    Object.defineProperty(scroller, "scrollTop", { value: 0, configurable: true, writable: true });
    fireEvent.scroll(scroller); // now reading history, not pinned to the bottom

    getCollectionMessages.mockResolvedValue(page([msg({ id: "rt2", body: "while you were reading" })]));
    await act(async () => {
      await Promise.all(rtHandlers.map((h) => h({ type: "notify", kind: "collection_message" })));
    });

    await screen.findByRole("button", { name: /new messages/i });

    // Scrolling back to the bottom yourself clears it just as tapping it would.
    scroller.scrollTop = 700; // scrollHeight - clientHeight: fully caught up
    fireEvent.scroll(scroller);
    await waitFor(() => expect(screen.queryByRole("button", { name: /new messages/i })).not.toBeInTheDocument());

    // Scroll away again and use the pill itself this time.
    scroller.scrollTop = 0;
    fireEvent.scroll(scroller);
    getCollectionMessages.mockResolvedValue(page([msg({ id: "rt3", body: "one more while away" })]));
    await act(async () => {
      await Promise.all(rtHandlers.map((h) => h({ type: "notify", kind: "collection_message" })));
    });
    await userEvent.click(await screen.findByRole("button", { name: /new messages/i }));
    expect(screen.queryByRole("button", { name: /new messages/i })).not.toBeInTheDocument();
  });

  it("still polls for other people's messages while visible (socket-down fallback)", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await mount();

    getCollectionMessages.mockResolvedValue(page([msg({ id: "m9", body: "arrived later" })]));
    await act(async () => { vi.advanceTimersByTime(21000); });

    expect(await screen.findByText("arrived later")).toBeInTheDocument();
  });

  it("shows your message at once, and keeps two quick ones in order", async () => {
    const release = [];
    sendCollectionMessage.mockImplementation((_c, body) => new Promise((ok) => {
      release.push(() => ok(msg({ id: `s-${body}`, is_mine: true, body, created_at: new Date().toISOString() })));
    }));
    const input = await mount();
    await userEvent.type(input, "first{Enter}second{Enter}");
    // Both are on screen before the server has answered either.
    expect(screen.getByText("first")).toBeInTheDocument();
    expect(screen.getByText("second")).toBeInTheDocument();
    expect(input).toHaveValue("");
    await waitFor(() => expect(sendCollectionMessage).toHaveBeenCalledTimes(1)); // the second waits its turn
    await act(async () => release[0]());
    await waitFor(() => expect(sendCollectionMessage).toHaveBeenCalledTimes(2));
    await act(async () => release[1]());
    await waitFor(() => expect(document.querySelectorAll(".is-pending")).toHaveLength(0));
    expect([...document.querySelectorAll(".chat-msg-body")].map((e) => e.textContent)).toEqual(["the statues", "first", "second"]);
  });

  it("does not duplicate a message it already holds", async () => {
    // Our own send appends locally and the poll sees it again.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await mount();

    getCollectionMessages.mockResolvedValue(page([msg()]));   // same id as on screen
    await act(async () => { vi.advanceTimersByTime(21000); });

    expect(screen.getAllByText("the statues")).toHaveLength(1);
  });

  it("groups consecutive messages from one person under a single name", async () => {
    const now = Date.now();
    getCollectionMessages.mockResolvedValue(page([
      msg({ id: "a", body: "one", created_at: new Date(now - 2000).toISOString() }),
      msg({ id: "b", body: "two", created_at: new Date(now - 1000).toISOString() }),
    ]));
    await mount();

    // Two messages, one attribution.
    expect(screen.getAllByText("@mara")).toHaveLength(1);
    expect(screen.getByText("one")).toBeInTheDocument();
    expect(screen.getByText("two")).toBeInTheDocument();
  });

  it("reacts optimistically and reconciles with the server's counts", async () => {
    reactToCollectionMessage.mockResolvedValue({
      my_reactions: ["exactly"], reaction_counts: { exactly: 3 },
    });
    await mount();

    // The palette is hidden until asked for (UI brief): React, then the kind.
    await userEvent.click(screen.getByRole("button", { name: "React" }));
    await userEvent.click(screen.getByRole("button", { name: /exactly/i }));
    expect(reactToCollectionMessage).toHaveBeenCalledWith("c1", "m1", "exactly", true);
    // Reconciled count from the server response, not just the optimistic +1.
    expect(await screen.findByText("3")).toBeInTheDocument();
  });

  it("switching to a different reaction replaces the old one", async () => {
    getCollectionMessages.mockResolvedValue(page([
      msg({ id: "m1", reaction_counts: { exactly: 1 }, my_reactions: ["exactly"] }),
    ]));
    reactToCollectionMessage.mockResolvedValue({
      my_reactions: ["love"], reaction_counts: { love: 1 },
    });
    await mount();

    await userEvent.click(screen.getByRole("button", { name: "React" }));
    await userEvent.click(screen.getByRole("button", { name: /^love$/i }));
    expect(reactToCollectionMessage.mock.calls).toEqual([["c1", "m1", "love", true]]);
  });

  it("gives love on a double tap, and never takes it back that way", async () => {
    reactToCollectionMessage.mockResolvedValue({ my_reactions: ["love"], reaction_counts: { love: 1 } });
    await mount();
    const tap = () => {
      const e = new MouseEvent("pointerup", { bubbles: true });
      Object.defineProperty(e, "pointerType", { value: "touch" });
      fireEvent(screen.getByText("the statues"), e);
    };
    tap();
    expect(reactToCollectionMessage).not.toHaveBeenCalled();
    tap();
    expect(reactToCollectionMessage.mock.calls).toEqual([["c1", "m1", "love", true]]);
    await screen.findByRole("button", { name: "love (1)" });
    tap(); tap();
    expect(reactToCollectionMessage).toHaveBeenCalledTimes(1);
  });

  it("rolls back a reaction if the server refuses it", async () => {
    reactToCollectionMessage.mockRejectedValue(new Error("nope"));
    await mount();

    await userEvent.click(screen.getByRole("button", { name: "React" }));
    await userEvent.click(screen.getByRole("button", { name: /exactly/i }));
    // Rolled back: nothing shown as given.
    await waitFor(() => expect(screen.queryByRole("button", { name: /^exactly \(/ })).toBeNull());
  });

  it("lets you reply to a message, shows the quote strip, and clears it on send", async () => {
    sendCollectionMessage.mockResolvedValue(msg({
      id: "m2", is_mine: true, body: "same here",
      reply_to: { id: "m1", handle: "mara", body: "the statues" },
    }));
    const input = await mount();

    await userEvent.click(screen.getByRole("button", { name: /^reply$/i }));
    expect(screen.getByText(/replying to @mara/i)).toBeInTheDocument();

    await userEvent.type(input, "same here{Enter}");
    await waitFor(() => expect(sendCollectionMessage).toHaveBeenCalledWith("c1", "same here", null, "m1"));
    expect(screen.queryByText(/replying to @mara/i)).not.toBeInTheDocument();

    // The sent reply carries its quote into the transcript.
    expect(await screen.findByText("the statues", { selector: ".chat-quote-body" })).toBeInTheDocument();
  });

  it("offers sparks when the room is empty, and they fill the box rather than posting", async () => {
    // A silent room is the hardest moment in a group chat — but the words stay
    // yours, so tapping one drafts it instead of sending it.
    getCollectionMessages.mockResolvedValue(page([]));
    getCollectionSparks.mockResolvedValue({
      sparks: [{ kind: "question", text: "Which one has the best first line?" }],
    });
    const input = await mount();

    await userEvent.click(await screen.findByRole("button", { name: /best first line/i }));
    expect(input).toHaveValue("Which one has the best first line?");
    expect(sendCollectionMessage).not.toHaveBeenCalled();
  });

  it("narrows the same room by book rather than opening another", async () => {
    await mount();
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    await userEvent.selectOptions(screen.getByLabelText(/which books to show|showing/i), "b1");

    await waitFor(() => expect(getCollectionMessages)
      .toHaveBeenCalledWith("c1", expect.objectContaining({ bookId: "b1" })));
  });

  it("tells the sender plainly when a message was refused, and keeps the draft", async () => {
    sendCollectionMessage.mockRejectedValue(new Error("That message can't be sent here."));
    const input = await mount();

    await userEvent.type(input, "refused thing{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent(/can't be sent/i);
    expect(input).toHaveValue("refused thing");
  });

  it("only offers delete on your own messages", async () => {
    await mount();
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    expect(screen.queryByRole("menuitem", { name: /delete/i })).not.toBeInTheDocument();
  });

  it("cancelling the delete confirm keeps the message", async () => {
    getCollectionMessages.mockResolvedValue(page([msg({ is_mine: true })]));
    const ask = vi.spyOn(window, "confirm").mockReturnValue(false);
    await mount();
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Delete…" }));
    expect(deleteCollectionMessage).not.toHaveBeenCalled();
    expect(screen.getByText("the statues")).toBeInTheDocument();
    ask.mockRestore();
  });

  it("surfaces a refused delete rather than dropping the row locally", async () => {
    getCollectionMessages.mockResolvedValue(page([msg({ is_mine: true })]));
    deleteCollectionMessage.mockRejectedValue(new Error("Couldn't delete that just now"));
    await mount();

    // Delete lives in the message's "…" menu and asks first (UI brief).
    const ask = vi.spyOn(window, "confirm").mockReturnValue(true);
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Delete…" }));
    expect(ask).toHaveBeenCalled();
    ask.mockRestore();
    expect(await screen.findByRole("alert")).toHaveTextContent(/couldn't delete/i);
    expect(screen.getByText("the statues")).toBeInTheDocument();
  });

  it("says reporting changes nothing for anyone else", async () => {
    reportCollectionConversation.mockResolvedValue({ status: "received" });
    await mount();

    await userEvent.click(screen.getByRole("button", { name: "Room options" }));
    await userEvent.click(screen.getByRole("menuitem", { name: /report this conversation/i }));
    await userEvent.click(screen.getByRole("button", { name: /^spam$/i }));
    expect(reportCollectionConversation).toHaveBeenCalledWith("c1", "spam");
    expect(await screen.findByText(/nothing here changes for anyone else/i)).toBeInTheDocument();
  });

  it("offers a matching member and inserts the full handle on Enter", async () => {
    getCollectionMembers.mockResolvedValue([
      { user_id: "u1", handle: "mara", role: "owner" },
      { user_id: "u2", handle: "marcus", role: "member" },
    ]);
    const input = await mount();
    await waitFor(() => expect(getCollectionMembers).toHaveBeenCalled());

    await userEvent.type(input, "hey @mar");
    expect(await screen.findByRole("button", { name: "@mara" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "@marcus" })).toBeInTheDocument();

    await userEvent.keyboard("{Enter}");
    // The first match wins on Enter, and Enter here completes the mention
    // rather than sending — sendCollectionMessage must not have fired.
    expect(input).toHaveValue("hey @mara ");
    expect(sendCollectionMessage).not.toHaveBeenCalled();
  });

  it("highlights an @mention of a real member but not a stray @word", async () => {
    getCollectionMessages.mockResolvedValue(page([
      msg({ id: "m1", body: "hey @mara look at this, also @nobody" }),
    ]));
    getCollectionMembers.mockResolvedValue([{ user_id: "u1", handle: "mara", role: "member" }]);
    await mount();

    await waitFor(() => expect(screen.getByText("@mara", { selector: ".cc-mention" })).toBeInTheDocument());
    expect(screen.getByText(/also @nobody/)).not.toHaveClass("cc-mention");
  });

  it("filters the visible room by a search query", async () => {
    getCollectionMessages.mockResolvedValue(page([
      msg({ id: "m1", body: "let's talk about the ending" }),
      msg({ id: "m2", body: "unrelated chatter" }),
    ]));
    await mount();

    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    await userEvent.type(screen.getByLabelText(/search messages/i), "ending");
    expect(screen.getByText("let's talk about the ending")).toBeInTheDocument();
    expect(screen.queryByText("unrelated chatter")).not.toBeInTheDocument();
  });

  it("pins a message and shows it in the banner, then unpins it", async () => {
    getCollectionMessages.mockResolvedValue(page([msg({ id: "m1", body: "the schedule" })]));
    setCollectionPinned.mockResolvedValue({ pinned: { id: "m1", handle: "mara", body: "the schedule" } });
    await mount();

    await userEvent.click(screen.getByRole("button", { name: "More" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Pin" }));
    expect(setCollectionPinned).toHaveBeenCalledWith("c1", "m1");
    expect(await screen.findByText("the schedule", { selector: ".cc-pinned-body" })).toBeInTheDocument();

    setCollectionPinned.mockResolvedValue({ pinned: null });
    // Two "unpin" controls exist once pinned — the banner's clear button and
    // the per-message toggle — click the banner's specifically.
    await userEvent.click(document.querySelector(".cc-pinned-clear"));
    expect(setCollectionPinned).toHaveBeenCalledWith("c1", null);
    await waitFor(() => expect(screen.queryByText("the schedule", { selector: ".cc-pinned-body" })).not.toBeInTheDocument());
  });

  it("starts a page citation in the draft without sending it", async () => {
    const input = await mount();
    await userEvent.click(screen.getByRole("button", { name: /more options/i }));
    await userEvent.click(screen.getByRole("button", { name: /cite a page/i }));
    expect(input).toHaveValue("p. ");
    expect(sendCollectionMessage).not.toHaveBeenCalled();
  });

  it("attaches a photo and sends it through the image endpoint", async () => {
    sendCollectionImageMessage.mockResolvedValue(msg({
      id: "m2", is_mine: true, body: "look", attachment_url: "/collections/c1/messages/m2/attachment",
    }));
    getChatAttachment.mockResolvedValue({ url: "blob:fake", type: "image/png" });
    const input = await mount();

    const file = new File(["fake"], "page.png", { type: "image/png" });
    const fileInput = document.querySelector('input[type="file"]');
    await userEvent.upload(fileInput, file);
    expect(await screen.findByText(/page\.png/)).toBeInTheDocument();

    await userEvent.type(input, "look{Enter}");

    await waitFor(() => expect(sendCollectionImageMessage).toHaveBeenCalledWith("c1", "look", file, null, null));
    expect(sendCollectionMessage).not.toHaveBeenCalled();
    expect(await screen.findByAltText("Attached photo")).toBeInTheDocument();
  });
});
