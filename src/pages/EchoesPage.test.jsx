import { describe, it, expect, beforeEach, vi } from "vitest";
import { render as rtlRender, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider } from "../contexts/ThemeContext";

// Every surface mounts under the app's ThemeProvider (App.jsx wraps the router).
// Rendering a page without it is a test-only condition, so supply it here rather
// than making `useTheme` tolerate being called outside its provider — a toggle
// that silently does nothing is the bug this provider exists to prevent.
const render = (ui, opts) => rtlRender(ui, { wrapper: ThemeProvider, ...opts });

vi.mock("react-router-dom", () => ({
  useNavigate: () => vi.fn(),
  Link: ({ to, children, ...p }) => <a href={to} {...p}>{children}</a>,
  // Deep links (?echo=, ?section=) are read on mount; default to none.
  useSearchParams: () => [new URLSearchParams(), vi.fn()],
}));
vi.mock("../services/api", () => ({
  getEchoFeed: vi.fn(),
  blockHandle: vi.fn(),
  muteHandle: vi.fn(),
  reportEcho: vi.fn(),
  reportReply: vi.fn(),
}));

// The rail ranks the reader's own feelings; the shelf comes from the journal.
const journal = { entries: [] };
vi.mock("../contexts/JournalContext", () => ({ useJournal: () => journal }));

import EchoesPage, { MINE_FILTER_SUPPORTED } from "./EchoesPage";
import { getEchoFeed, blockHandle } from "../services/api";

const feed = {
  echoes: [
    { id: "e1", handle: "reader_one", body: "first echo", primary_emotion: "grief", created_at: "2026-07-01T10:00:00Z" },
    { id: "e2", handle: "reader_two", body: "second echo", primary_emotion: "awe", created_at: "2026-07-02T10:00:00Z" },
  ],
  next_cursor: null,
  caught_up: true,
};

// The toggle is hidden until the backend honours `?mine=true` — see the flag in
// EchoesPage.jsx. These tests are kept intact and gated on the same constant, so
// the day the param lands the suite that proves it works comes back with it.
describe.runIf(!MINE_FILTER_SUPPORTED)("EchoesPage — 'your echoes' is withheld", () => {
  beforeEach(() => vi.clearAllMocks());

  it("does not offer a view it cannot actually filter", async () => {
    getEchoFeed.mockResolvedValue(feed);
    render(<EchoesPage />);
    await waitFor(() => expect(screen.getByText("first echo")).toBeInTheDocument());

    // A feed labelled "yours" that silently returns everyone's echoes is worse
    // than no toggle at all: it invites the author to reread in public.
    expect(screen.queryByRole("button", { name: /your echoes/i })).toBeNull();
    expect(screen.queryByRole("group", { name: /whose echoes/i })).toBeNull();
    expect(getEchoFeed).toHaveBeenLastCalledWith(expect.objectContaining({ mine: false }));
  });
});

describe.skipIf(!MINE_FILTER_SUPPORTED)("EchoesPage — your echoes [B: ?mine=true]", () => {
  beforeEach(() => vi.clearAllMocks());

  it("requests only your own echoes when the view is switched", async () => {
    getEchoFeed.mockResolvedValue(feed);
    render(<EchoesPage />);
    await waitFor(() => expect(screen.getByText("first echo")).toBeInTheDocument());
    expect(getEchoFeed).toHaveBeenLastCalledWith(expect.objectContaining({ mine: false }));

    await userEvent.click(screen.getByRole("button", { name: /your echoes/i }));
    await waitFor(() =>
      expect(getEchoFeed).toHaveBeenLastCalledWith(expect.objectContaining({ mine: true }))
    );
  });

  it("composes 'yours' WITH a feeling anchor rather than replacing it", async () => {
    getEchoFeed.mockResolvedValue(feed);
    render(<EchoesPage />);
    await waitFor(() => screen.getByText("first echo"));

    await userEvent.click(screen.getByRole("button", { name: /your echoes/i }));
    await userEvent.click(screen.getByRole("button", { name: /^heartbreak$/i }));
    await waitFor(() =>
      expect(getEchoFeed).toHaveBeenLastCalledWith(
        expect.objectContaining({ mine: true, emotion: "grief" })
      )
    );
  });

  it("does not tell the author to go first among their own echoes", async () => {
    getEchoFeed.mockResolvedValue({ echoes: [], next_cursor: null, caught_up: true });
    render(<EchoesPage />);
    await waitFor(() => expect(screen.getByText(/^empty\.$/i)).toBeInTheDocument());
    expect(screen.getByText(/go first/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /your echoes/i }));
    await waitFor(() =>
      expect(screen.getByText(/you haven't said anything yet/i)).toBeInTheDocument()
    );
    expect(screen.queryByText(/go first/i)).toBeNull();
  });

  it("states the privacy promise where the private counts appear", async () => {
    getEchoFeed.mockResolvedValue(feed);
    render(<EchoesPage />);
    await waitFor(() => screen.getByText("first echo"));
    expect(screen.queryByText(/nobody else sees these numbers/i)).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: /your echoes/i }));
    expect(await screen.findByText(/nobody else sees these numbers/i)).toBeInTheDocument();
  });
});

describe("EchoesPage feed [F3.3]", () => {
  beforeEach(() => vi.clearAllMocks());

  it("renders a chronological feed that ENDS with an explicit 'caught up'", async () => {
    getEchoFeed.mockResolvedValue(feed);
    render(<EchoesPage />);
    await waitFor(() => expect(screen.getByText("first echo")).toBeInTheDocument());
    expect(screen.getByText(/you're caught up/i)).toBeInTheDocument();
    // Terminus, not infinite scroll: no "load older" button when caught up.
    expect(screen.queryByRole("button", { name: /load older/i })).toBeNull();
  });

  it("blocking a handle removes their echoes from the feed", async () => {
    getEchoFeed.mockResolvedValue(feed);
    blockHandle.mockResolvedValue(undefined);
    render(<EchoesPage />);
    await waitFor(() => expect(screen.getByText("first echo")).toBeInTheDocument());

    const firstCard = screen.getByText("first echo").closest("article");
    await userEvent.click(within(firstCard).getByRole("button", { name: /safety actions/i }));
    await userEvent.click(screen.getByRole("menuitem", { name: /block @reader_one/i }));

    await waitFor(() => expect(blockHandle).toHaveBeenCalledWith("reader_one"));
    await waitFor(() => expect(screen.queryByText("first echo")).toBeNull());
    // The other author's echo remains.
    expect(screen.getByText("second echo")).toBeInTheDocument();
  });

  it("shows a load-more control (feed does not auto-infinite-scroll) when more remain", async () => {
    getEchoFeed.mockResolvedValue({ ...feed, next_cursor: "c2", caught_up: false });
    render(<EchoesPage />);
    await waitFor(() => expect(screen.getByText("first echo")).toBeInTheDocument());
    expect(screen.getByRole("button", { name: /load older echoes/i })).toBeInTheDocument();
    expect(screen.queryByText(/you're caught up/i)).toBeNull();
  });

  it("makes all 21 feelings reachable in the feeling rail [F6.3 / P5-5]", async () => {
    getEchoFeed.mockResolvedValue(feed);
    render(<EchoesPage />);
    await waitFor(() => expect(screen.getByText("first echo")).toBeInTheDocument());
    // The rail groups the vocabulary by family rather than laying it out as a
    // flat chip wall, but every one of them is still one click away — nothing is
    // behind a "more…" reveal.
    const rail = screen.getByRole("complementary", { name: /filter by feeling/i });
    // 21 canonical feelings + "any feeling" + the write button = 23 controls.
    expect(within(rail).getAllByRole("button")).toHaveLength(23);
  });

  it("renders NO public count anywhere across the feed cards [F6.5]", async () => {
    getEchoFeed.mockResolvedValue(feed);
    const { container } = render(<EchoesPage />);
    await waitFor(() => expect(screen.getByText("first echo")).toBeInTheDocument());
    expect(container.textContent).not.toMatch(/\d+\s*(likes?|replies|reactions?|underlined|added|echoes)/i);
  });

  it("does not let a slow response for an earlier filter overwrite a faster one for the current filter", async () => {
    // Tapping "grief" then "awe" fires two requests; if grief's response is
    // slower, it must not land on top of awe's once awe is the active filter.
    let resolveFirst;
    const firstCall = new Promise((resolve) => { resolveFirst = resolve; });
    const griefFeed = { echoes: [{ id: "g1", handle: "r", body: "grief echo", primary_emotion: "grief", created_at: "2026-07-01T10:00:00Z" }], next_cursor: null, caught_up: true };
    const aweFeed = { echoes: [{ id: "a1", handle: "r", body: "awe echo", primary_emotion: "awe", created_at: "2026-07-02T10:00:00Z" }], next_cursor: null, caught_up: true };

    getEchoFeed.mockResolvedValueOnce(feed); // initial mount load
    render(<EchoesPage />);
    await waitFor(() => expect(screen.getByText("first echo")).toBeInTheDocument());

    getEchoFeed.mockImplementationOnce(() => firstCall); // grief: doesn't resolve yet
    await userEvent.click(screen.getByRole("button", { name: /^heartbreak$/i }));

    getEchoFeed.mockResolvedValueOnce(aweFeed); // awe: resolves immediately
    await userEvent.click(screen.getByRole("button", { name: /^awe$/i }));
    await waitFor(() => expect(screen.getByText("awe echo")).toBeInTheDocument());

    resolveFirst(griefFeed); // the stale grief response finally lands
    await waitFor(() => expect(getEchoFeed).toHaveBeenCalledTimes(3));

    expect(screen.getByText("awe echo")).toBeInTheDocument();
    expect(screen.queryByText("grief echo")).toBeNull();
  });
});

describe("EchoesPage — the feeling rail", () => {
  beforeEach(() => { vi.clearAllMocks(); getEchoFeed.mockResolvedValue(feed); });
  const tagged = (...ids) => ({ emotions: ids.map((emotion_id) => ({ emotion_id })) });

  it("shows the reader's six most-tagged feelings, most first, and folds the rest behind More", async () => {
    journal.entries = [
      tagged("grief", "awe"), tagged("grief", "awe"), tagged("grief"),
      tagged("joy"), tagged("dread"), tagged("tenderness"), tagged("longing"), tagged("hope"),
    ];
    const { container } = render(<EchoesPage />);
    await waitFor(() => expect(screen.getByText("first echo")).toBeInTheDocument());
    const rail = container.querySelector(".ep-rail");
    const names = [...rail.querySelectorAll(".ep-feel:not(.ep-feel-any):not(.ep-feel-more)")].map((b) => b.textContent);
    expect(names).toHaveLength(6);
    expect(names.slice(0, 2)).toEqual(["heartbreak", "awe"]); // grief is shown as heartbreak

    const more = within(rail).getByRole("button", { name: /^More \(\d+\)$/ });
    await userEvent.click(more);
    expect(rail.querySelectorAll(".ep-fam-name").length).toBeGreaterThan(1);
    expect(rail.textContent).not.toMatch(/on your shelf most/);   // the top six aren't repeated
    await userEvent.click(within(rail).getByRole("button", { name: "Show fewer" }));
    expect(within(rail).getByRole("button", { name: /^More \(\d+\)$/ })).toBeInTheDocument();
  });

  it("shows the whole index when nothing is tagged yet", async () => {
    journal.entries = [];
    const { container } = render(<EchoesPage />);
    await waitFor(() => expect(screen.getByText("first echo")).toBeInTheDocument());
    const rail = container.querySelector(".ep-rail");
    expect(within(rail).queryByRole("button", { name: /^More/ })).toBeNull();
    expect(rail.querySelectorAll(".ep-fam-name").length).toBeGreaterThan(1);
  });
});
