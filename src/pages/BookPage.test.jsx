import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";

vi.mock("../services/api", async (orig) => ({
  ...(await orig()),
  getEntryView: vi.fn(),
  getDNAProfile: vi.fn(),
}));
const saveRead = vi.fn();
vi.mock("../contexts/JournalContext", async (orig) => ({
  ...(await orig()),
  useJournal: () => ({
    entries: [], saveRead, finishBook: vi.fn(), removeEntry: vi.fn(), adoptProfile: vi.fn(),
  }),
}));

import BookPage from "./BookPage";
import { ApiError, getEntryView } from "../services/api";

const feeling = (slug, phrase, intensity, family = "it opened my eyes", name = slug, color = "#5A7A9A") =>
  ({ slug, phrase, intensity, family_phrase: family, name, color });

const read = (n, over = {}) => ({
  read_number: n, status: "finished", started_at: null, finished_at: "2026-12-02", set_down_at: null,
  stopped_at: null, land: null, dnf_reason: null, felt_fine: false, other_feeling: null, feelings: [],
  line: null, line_from_read: null, own_line: null, notes: null, progress: null, verdict_reason: null,
  other_feeling_family: null, arc: null, ...over,
});

const V = (over = {}) => ({
  entry: { id: "e1", title: "1984", author: "George Orwell", cover_url: null, isbn: null, status: "finished" },
  reads: [read(1)], read_count: 1, selected_read: 1, diff: null, echoes: [], firsts: [], ...over,
});

function Where() { const l = useLocation(); return <div data-testid="where">{l.pathname}{l.search}</div>; }
const open = (path = "/book/e1", state) => render(
  <MemoryRouter initialEntries={[{ pathname: path, state }]}>
    <Routes>
      <Route path="/" element={<><div>the shelf</div><Where /></>} />
      <Route path="/book/:entryId" element={<><BookPage /><Where /></>} />
    </Routes>
  </MemoryRouter>,
);

beforeEach(() => { vi.clearAllMocks(); });

describe("a full entry", () => {
  const full = V({
    reads: [read(1, {
      land: "loved", line: "Ignorance is strength.", own_line: "Ignorance is strength.",
      notes: "First paragraph.\nStill the first.\n\nSecond 😀 paragraph.",
      feelings: [feeling("insight", "it changed how I think", 9, "it opened my eyes", "insight"),
                 feeling("grief", "it broke my heart", 7, "it broke me", "heartbreak")],
    })],
    echoes: [{ id: "x1", text: "Public words.", tags: [{ slug: "insight", name: "insight", color: "#5A7A9A" }],
               created_at: "2026-12-05T10:00:00Z", reply_count: 0, read_number: 1 }],
    firsts: [{ slug: "insight", phrase: "it changed how I think", read_number: 1 }],
  });

  it("shows every section, with one h1 and h2 section labels", async () => {
    getEntryView.mockResolvedValue(full);
    open();
    expect(await screen.findByRole("heading", { level: 1, name: "1984" })).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByText("Finished 2 Dec 2026")).toBeInTheDocument();
    expect(screen.getByText("Loved it")).toBeInTheDocument();
    for (const h of ["What it did to you", "The line that lives in your head", "Your notes",
                     "What you said in public", "Firsts this book gave you"]) {
      expect(screen.getByRole("heading", { level: 2, name: h })).toBeInTheDocument();
    }
    expect(screen.getByText("9/10")).toBeInTheDocument();
    expect(screen.getByText("it broke me · heartbreak")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "it broke my heart, 7 out of 10" })).toBeInTheDocument();
    expect(screen.getByText("“Ignorance is strength.”")).toBeInTheDocument();
    expect(screen.getByText("Echo · 5 Dec 2026 · no replies")).toBeInTheDocument();
    expect(screen.getByText(/Your first “it changed how I think”/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
  });

  it("keeps paragraphs and newlines in the notes, whole", async () => {
    getEntryView.mockResolvedValue(full);
    const { container } = open();
    await screen.findByText(/First paragraph/);
    const paras = container.querySelectorAll(".bk-notes p");
    expect(paras).toHaveLength(2);
    expect(paras[0].textContent).toBe("First paragraph.\nStill the first.");
    expect(paras[1].textContent).toBe("Second 😀 paragraph.");
    expect(screen.queryByText(/read more/i)).toBeNull();
  });

  it("steps the line's size at 120 and 300 characters", async () => {
    for (const [n, px] of [[120, "28px"], [121, "20px"], [301, "16px"]]) {
      getEntryView.mockResolvedValue(V({ reads: [read(1, { line: "x".repeat(n) })] }));
      const { container, unmount } = open();
      await screen.findByText(/^“x+”$/);
      expect(container.querySelector(".bk-quote").style.fontSize).toBe(px);
      unmount();
    }
  });

  it("a reread still shows Read 1's firsts, marked with their read", async () => {
    getEntryView.mockResolvedValue(V({
      reads: [read(2), read(1)], read_count: 2, selected_read: 2,
      firsts: [{ slug: "insight", phrase: "it changed how I think", read_number: 1 },
               { slug: "joy", phrase: "it lit me up", read_number: 2 }],
    }));
    open();
    expect(await screen.findByText("· on Read 1", { exact: false })).toBeInTheDocument();
    expect(screen.getAllByText(/on Read/)).toHaveLength(1);
  });

  it("hides the firsts section when there are none", async () => {
    getEntryView.mockResolvedValue(V({ reads: [read(1, { feelings: [feeling("awe", "so vast", 5)] })] }));
    open();
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByText("Firsts this book gave you")).toBeNull();
  });
});

describe("empty states", () => {
  it("a sparse entry says so, with the way to fill each in", async () => {
    getEntryView.mockResolvedValue(V({
      entry: { id: "e1", title: "The Family Upstairs", author: "Lisa Jewell", status: "finished" },
      reads: [read(1, { finished_at: null, land: "mixed", notes: "okayish read for me.",
        feelings: [feeling("dread", "it had me scared or on edge", 4, "it hooked me", "tension")] })],
    }));
    open();
    expect(await screen.findByText("Finished · date not set")).toBeInTheDocument();
    expect(screen.getByText("Mixed")).toBeInTheDocument();
    expect(screen.getByText("No line stayed with you this time.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add one if it comes back →" })).toBeInTheDocument();
    expect(screen.getByText("You haven’t echoed this one.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Write an Echo →" })).toBeInTheDocument();
    expect(screen.queryByText("Firsts this book gave you")).toBeNull();
  });

  it("a set-down book with no feelings", async () => {
    getEntryView.mockResolvedValue(V({
      entry: { id: "e1", title: "Ulysses", author: null, status: "abandoned" },
      reads: [read(1, { status: "abandoned", finished_at: null, set_down_at: "2026-10-09",
                        dnf_reason: "lost_me", stopped_at: "p. 140" })],
    }));
    open();
    expect(await screen.findByText("Set down · Oct 2026")).toBeInTheDocument();
    expect(screen.getByText("Set down")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Why you put it down" })).toBeInTheDocument();
    expect(screen.getByText("I got lost")).toBeInTheDocument();
    expect(screen.getByText("Stopped around p. 140")).toBeInTheDocument();
    expect(screen.getByText("You didn’t log a feeling. It isn’t counted in your DNA.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add how it left you →" })).toBeInTheDocument();
    expect(screen.getByText("Nothing written.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Write a note →" })).toBeInTheDocument();
    const buttons = screen.getAllByRole("button").map((b) => b.textContent);
    expect(buttons).toContain("Pick it back up");
    expect(buttons.filter((t) => t.startsWith("Edit"))).toEqual(["Edit"]);   // one Edit, in the top bar
  });

  it("a To Read book never shows an intensity", async () => {
    getEntryView.mockResolvedValue(V({
      entry: { id: "e1", title: "Piranesi", author: "Susanna Clarke", status: "want_to_read" },
      reads: [read(1, { status: "want_to_read", finished_at: null })], read_count: 0,
    }));
    const { container } = open();
    expect(await screen.findByText("Want to read")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\/ 10/);
    expect(screen.queryByText("What it did to you")).toBeNull();
    expect(screen.queryByText("Your notes")).toBeNull();
    expect(screen.getByRole("button", { name: "Start reading" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
  });

  it("a read in progress offers Finish it", async () => {
    getEntryView.mockResolvedValue(V({
      entry: { id: "e1", title: "Dune", author: null, status: "reading" },
      reads: [read(1, { status: "reading", finished_at: null, started_at: "2026-11-01" })],
    }));
    open();
    expect(await screen.findByText("Started 1 Nov 2026")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Finish it" })).toBeInTheDocument();
  });
});

describe("a reread", () => {
  const reread = V({
    entry: { id: "e1", title: "The Hero of Ages", author: "Brandon Sanderson", status: "finished" },
    reads: [
      read(2, { finished_at: "2027-06-10", land: "loved", line: "I am the Hero.", line_from_read: 1,
                feelings: [feeling("awe", "so vast it made me go quiet", 10)] }),
      read(1, { finished_at: "2026-12-01", notes: "I have a headache from crying and I'd do it all again.",
                feelings: [feeling("shock", "I did NOT see that coming", 10)] }),
    ],
    read_count: 2, selected_read: 2,
    diff: { from_read: 1, to_read: 2, takeaway: "The shock is gone. Recognition arrived.",
            rows: [{ slug: "shock", phrase: "I did NOT see that coming", kind: "gone", from: 10, to: null },
                   { slug: "awe", phrase: "so vast it made me go quiet", kind: "changed", from: 9, to: 10 }] },
  });

  it("has a tablist, newest first and selected; the comparison and earlier read show", async () => {
    getEntryView.mockResolvedValue(reread);
    open();
    const tabs = await screen.findAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual(["Read 2 · Jun 2027", "Read 1 · Dec 2026"]);
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");
    tabs.forEach((t) => expect(t.getBoundingClientRect).toBeDefined());
    expect(screen.getByText("Read twice")).toBeInTheDocument();
    expect(screen.getByText("10 → gone")).toBeInTheDocument();
    expect(screen.getByText("9 → 10")).toBeInTheDocument();
    expect(screen.getByText("The shock is gone. Recognition arrived.")).toBeInTheDocument();
    expect(screen.getByText("Saved on Read 1")).toBeInTheDocument();
    expect(screen.getByText("What it did to you · Read 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open Read 1 →" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit Read 2" })).toBeInTheDocument();
  });

  it("works from the keyboard: arrows move and select a read", async () => {
    getEntryView.mockResolvedValue(reread);
    open();
    const [two] = await screen.findAllByRole("tab");
    two.focus();
    await userEvent.keyboard("{ArrowRight}");
    await waitFor(() => expect(getEntryView).toHaveBeenLastCalledWith("e1", 1));
    expect(screen.getByTestId("where").textContent).toBe("/book/e1?read=1");
    expect(screen.getAllByRole("tab")[1]).toHaveFocus();
  });
});

describe("editing", () => {
  const entry = V({ reads: [read(1, { notes: "mine", feelings: [feeling("awe", "so vast", 5)] })] });

  it("opens the form behind Edit, saves that read, and returns focus to Edit", async () => {
    getEntryView.mockResolvedValue(entry);
    saveRead.mockResolvedValue({ id: "e1" });
    open();
    const edit = await screen.findByRole("button", { name: "Edit" });
    await userEvent.click(edit);
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: /save changes/i }));
    await waitFor(() => expect(saveRead).toHaveBeenCalled());
    expect(saveRead.mock.calls[0][0]).toBe("e1");
    expect(saveRead.mock.calls[0][1]).toMatchObject({ read_number: 1, title: "1984" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(edit).toHaveFocus());
    expect(getEntryView.mock.calls.length).toBeGreaterThan(1);       // read mode refetched
  });

  it("cancelling returns focus to Edit too", async () => {
    getEntryView.mockResolvedValue(entry);
    open();
    const edit = await screen.findByRole("button", { name: "Edit" });
    await userEvent.click(edit);
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(edit).toHaveFocus());
    expect(saveRead).not.toHaveBeenCalled();
  });

  it("'Add how it left you' opens the same form", async () => {
    getEntryView.mockResolvedValue(V());
    open();
    await userEvent.click(await screen.findByRole("button", { name: "Add how it left you →" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });
});

describe("navigation", () => {
  it("Back with no history goes to the shelf", async () => {
    getEntryView.mockResolvedValue(V());
    open();
    await userEvent.click(await screen.findByRole("button", { name: "Shelf" }));
    expect(await screen.findByText("the shelf")).toBeInTheDocument();
  });

  it("someone else's entry (404) says so and offers the shelf", async () => {
    getEntryView.mockRejectedValue(new ApiError(404, "client"));
    open();
    expect(await screen.findByText("That book isn’t on your shelf.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to your shelf" })).toBeInTheDocument();
  });
});
