// Book page: the ways into an entry, and "‹ Shelf" bringing the shelf back as it
// was left (bibliome-read-mode-spec.md §2).
import { describe, it, expect, vi } from "vitest";
import { render as rtlRender, screen, act, renderHook } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
// The stacks carry the Collections link, so they render inside a router.
const render = (ui, o) => rtlRender(ui, { wrapper: MemoryRouter, ...o });
import { ReadingRoomFilterBar, ReadingRoomStacks } from "./App";
import useSessionState from "./hooks/useSessionState";
import EchoCard from "./components/echo/EchoCard";

const books = Array.from({ length: 60 }, (_, i) => ({
  id: `b${i}`, status: "finished", title: `Book ${String(i).padStart(2, "0")}`, author: "A", emotions: [],
}));
const pile = [{ id: "p1", status: "want_to_read", title: "Waiting", author: "B", emotions: [] }];

describe("the shelf hands every book it shows to onBookClick", () => {
  it.each(["cover", "spine"])("%s view", async (view) => {
    const onBookClick = vi.fn();
    render(<ReadingRoomStacks readEntries={books.slice(0, 3)} pileEntries={pile} view={view}
      onBookClick={onBookClick} totalCount={3} pileTotal={1} />);
    const target = view === "cover"
      ? screen.getAllByText("Book 01")[0]
      : screen.getAllByRole("button").find((b) => /Book 01/.test(b.getAttribute("aria-label") || b.textContent));
    await userEvent.click(target);
    expect(onBookClick).toHaveBeenCalledWith(expect.objectContaining({ id: "b1" }));
  });
});

describe("Back brings the shelf back as it was left", () => {
  it("useSessionState survives a remount", () => {
    const first = renderHook(() => useSessionState("k", "date"));
    act(() => first.result.current[1]("title"));
    first.unmount();
    expect(renderHook(() => useSessionState("k", "date")).result.current[0]).toBe("title");
  });

  it("the open stack and how far down it was opened survive leaving the page", async () => {
    const props = { view: "cover", onBookClick: vi.fn(), totalCount: 60, pileTotal: 1 };
    const shelf = <ReadingRoomStacks {...props} readEntries={books} pileEntries={pile} />;
    const first = render(shelf);
    await userEvent.click(screen.getByRole("button", { name: /more/i }));      // 48 → 60
    expect(screen.getAllByText(/^Book \d\d$/).length).toBeGreaterThan(48);
    first.unmount();

    render(shelf);                                                              // came Back
    expect(screen.getAllByText(/^Book \d\d$/).length).toBeGreaterThan(48);
  });

  it("the pile tab is remembered", async () => {
    const props = { view: "cover", onBookClick: vi.fn(), totalCount: 3, pileTotal: 1 };
    // The switch is in the filter row and the page keeps it, as Dashboard does.
    function Shelf() {
      const [stack, setStack] = useSessionState("bibliome_shelf_stack", "read");
      return (
        <>
          <ReadingRoomFilterBar entries={[]} filter={null} onFilter={vi.fn()} sort="date" onSort={vi.fn()}
            view="cover" onView={vi.fn()} search="" onSearch={vi.fn()} stack={stack} onStack={setStack} pileTotal={1} />
          <ReadingRoomStacks {...props} readEntries={books.slice(0, 3)} pileEntries={pile} tab={stack} setTab={setStack} />
        </>
      );
    }
    const shelf = <Shelf />;
    const first = render(shelf);
    await userEvent.click(screen.getByRole("tab", { name: /Want to read/ }));
    first.unmount();
    render(shelf);
    expect(screen.getByRole("tab", { name: /Want to read/ })).toHaveAttribute("aria-selected", "true");
  });
});

describe("an Echo's book links to the reader's own page only when the server sent the id", () => {
  const echo = { id: "x", handle: "me", body: "b", book_title: "Dune", primary_emotion: null, secondary_emotion: null,
    visibility: "community", created_at: "2026-12-01T00:00:00Z", is_mine: true, my_reactions: [], replies_preview: [] };
  it("author: a link to /book/:id", () => {
    rtlRender(<MemoryRouter><EchoCard echo={{ ...echo, entry_id: "e9" }} /></MemoryRouter>);
    expect(screen.getByRole("link", { name: "Dune" })).toHaveAttribute("href", "/book/e9");
  });
  it("anyone else: plain text", () => {
    rtlRender(<MemoryRouter><EchoCard echo={{ ...echo, is_mine: false, entry_id: null }} /></MemoryRouter>);
    expect(screen.queryByRole("link", { name: "Dune" })).toBeNull();
    expect(screen.getByText("Dune")).toBeInTheDocument();
  });
});
