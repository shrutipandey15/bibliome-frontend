import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const j = vi.hoisted(() => ({ value: null }));
vi.mock("../../contexts/PrivateJournalContext", () => ({
  usePrivateJournal: () => j.value,
  todayISO: () => "2026-12-17",
}));
vi.mock("../../contexts/JournalContext", () => ({
  useJournal: () => ({ entries: [{ id: 7, title: "Stoner" }, { id: 8, title: "Beloved" }] }),
}));

const { default: JournalList } = await import("./JournalList");
const { default: JournalEntry } = await import("./JournalEntry");
const { default: JournalEditor } = await import("./JournalEditor");

const page = (id, entry_date, text, extra = {}) => ({
  id, entry_date, text, title: "", book: null, emotions: [], created_at: `${entry_date}T10:00:00Z`, ...extra,
});
// Newest first, as the context gives them.
const PAGES = [
  page("c", "2026-12-17", "Evening thoughts\nabout the rain", { title: "" }),
  page("b", "2026-12-17", "Morning.", { title: "Before work", book: { id: "7", title: "Stoner" } }),
  page("a", "2026-11-30", "Last month."),
];

const at = (path, ui) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/journal" element={<JournalList />} />
      <Route path="/journal/new" element={<JournalEditor />} />
      <Route path="/journal/:id" element={<JournalEntry />} />
      <Route path="/journal/:id/edit" element={<JournalEditor />} />
    </Routes>
    {ui}
  </MemoryRouter>,
);

beforeEach(() => {
  j.value = {
    pages: PAGES, loading: false, unreadable: [], saveState: "idle", saveError: null,
    search: (q) => PAGES.filter((p) => (p.title + p.text + (p.book?.title || "")).toLowerCase().includes(q.toLowerCase())),
    removePage: vi.fn(async () => {}),
    openDraft: vi.fn((p) => (p
      ? { date: p.entry_date, title: p.title, text: p.text, book: p.book, emotions: p.emotions }
      : { date: "2026-12-17", title: "", text: "", book: null, emotions: [] })),
    writeDraft: vi.fn(),
    flushNow: vi.fn(async () => {}),
    draftId: () => "c",
  };
});

describe("journal list", () => {
  it("groups by month then day, several entries on one day, newest first", () => {
    at("/journal");
    const months = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(months).toHaveLength(2);
    const rows = screen.getAllByRole("link").filter((a) => a.getAttribute("href")?.match(/^\/journal\/[abc]$/));
    expect(rows.map((a) => a.getAttribute("href"))).toEqual(["/journal/c", "/journal/b", "/journal/a"]);
    // No title → the first line is the heading and the preview starts after it.
    expect(within(rows[0]).getByText("Evening thoughts")).toBeTruthy();
    expect(within(rows[0]).getByText("about the rain")).toBeTruthy();
    expect(within(rows[1]).getByText(/Stoner/)).toBeTruthy();
  });

  it("searches on the device and marks the match", () => {
    at("/journal");
    fireEvent.change(screen.getByLabelText("Search your journal"), { target: { value: "rain" } });
    const marks = document.querySelectorAll("mark");
    expect([...marks].map((m) => m.textContent)).toEqual(["rain"]);
    expect(screen.queryByText("Last month.")).toBeNull();
  });
});

describe("journal entry", () => {
  it("deletes only after one confirmation", async () => {
    at("/journal/b");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Before work");
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete…" }));
    expect(j.value.removePage).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toMatch(/can.t be undone/);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(j.value.removePage).toHaveBeenCalledWith("b"));
  });

  it("links to the entries either side", () => {
    at("/journal/b");
    expect(screen.getByRole("link", { name: /Older/ }).getAttribute("href")).toBe("/journal/a");
    expect(screen.getByRole("link", { name: /Newer/ }).getAttribute("href")).toBe("/journal/c");
  });
});

describe("journal editor", () => {
  it("writes for any past date, with optional title and book, then Done opens the entry", async () => {
    at("/journal/new");
    fireEvent.change(screen.getByLabelText("Writing for"), { target: { value: "2026-12-01" } });
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Rain" } });
    fireEvent.change(screen.getByLabelText("About a book?"), { target: { value: "8" } });
    expect(j.value.writeDraft.mock.calls.map(([p]) => p)).toEqual([
      { date: "2026-12-01" }, { title: "Rain" }, { book: { id: "8", title: "Beloved" } },
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(j.value.flushNow).toHaveBeenCalled());
  });

  it("opens an existing entry with its fields", () => {
    at("/journal/b/edit");
    expect(j.value.openDraft).toHaveBeenCalledWith(PAGES[1]);
    expect(screen.getByLabelText("Title").value).toBe("Before work");
    expect(screen.getByLabelText("About a book?").value).toBe("7");
  });
});
