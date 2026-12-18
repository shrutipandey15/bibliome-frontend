import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const journal = { entries: [], loading: false, editEntry: vi.fn() };
vi.mock("../../contexts/JournalContext", () => ({ useJournal: () => journal }));

import FeelingTaps, { FELT, STRONG, nextStrength } from "./FeelingTaps";
import QuickLog from "./QuickLog";
import SortShelfPage from "../../pages/SortShelfPage";
import EchoCard from "../dna/EchoCard";
import { firstFeelings, forget, sortQueue, taggedBooks, withProgress } from "../../services/firstWeek";

const felt = (id, s = 6) => ({ emotion_id: id, strength: s });
const book = (id, extra = {}) => ({ id, title: `Book ${id}`, status: "finished", emotions: [], ...extra });

beforeEach(() => {
  localStorage.clear();
  journal.entries = [];
  journal.editEntry = vi.fn(async (id, data) => {
    journal.entries = journal.entries.map((e) => (e.id === id ? { ...e, ...data } : e));
  });
});

describe("first-week helpers (G)", () => {
  it("counts books with a feeling, not books opened or wanted", () => {
    const shelf = [book("a", { emotions: [felt("grief")] }), book("b"), book("c", { status: "want_to_read", emotions: [felt("awe")] })];
    expect(taggedBooks(shelf).map((e) => e.id)).toEqual(["a"]);
  });

  it("names the commonest feelings from three books to four, and nothing outside that", () => {
    const two = [book("a", { emotions: [felt("grief")] }), book("b", { emotions: [felt("awe")] })];
    expect(firstFeelings(two)).toEqual([]);
    const three = [...two, book("c", { emotions: [felt("grief"), felt("awe", 9)] })];
    expect(firstFeelings(three).map((f) => f.id)).toEqual(["awe", "grief"]);   // tie on count, awe stronger
    const five = [...three, book("d", { emotions: [felt("joy")] }), book("e", { emotions: [felt("joy")] })];
    expect(firstFeelings(five)).toEqual([]);                                   // DNA speaks from here
  });

  it("asks about the remembered books first: loved or hated, then written about, then recent", () => {
    const shelf = [
      book("plain", { finished_at: "2026-01-01" }),
      book("old-plain", { finished_at: "2020-01-01" }),
      book("three", { imported_rating: 3 }),
      book("noted", { notes: "loved the ending" }),
      book("hated", { imported_rating: 1 }),
      book("four", { imported_rating: 4 }),
      book("loved", { imported_rating: 5 }),
      book("tagged", { emotions: [felt("joy")], imported_rating: 5 }),
      book("fine", { felt_fine: true }),
      book("pile", { status: "want_to_read" }),
      book("stopped", { status: "abandoned", imported_rating: 2 }),
      book("gone"),
    ];
    forget("gone");
    expect(sortQueue(shelf).map((e) => e.id)).toEqual(
      ["hated", "loved", "four", "stopped", "three", "noted", "plain", "old-plain"]);
  });

  it("adds the 'n of 5' only below the gate", () => {
    const echo = { entry_id: "x" };
    expect(withProgress({ echo, enough: false, tagged_count: 2, needed: 5 }).progress).toEqual({ n: 2, of: 5 });
    expect(withProgress({ echo, enough: true, tagged_count: 8 }).progress).toBeNull();
    expect(withProgress({ enough: false })).toBeNull();
  });
});

describe("FeelingTaps: two taps", () => {
  it("cycles off → felt → strongly → off", () => {
    expect([nextStrength(undefined), nextStrength(FELT), nextStrength(STRONG)]).toEqual([FELT, STRONG, null]);
  });

  it("says strongly in words, not colour alone", async () => {
    let value = [];
    const { rerender } = render(<FeelingTaps value={value} onChange={(v) => { value = v; }} />);
    const chip = screen.getByRole("button", { name: "it broke my heart" });
    await userEvent.click(chip);
    expect(value).toEqual([felt("grief", FELT)]);
    rerender(<FeelingTaps value={value} onChange={(v) => { value = v; }} />);
    await userEvent.click(screen.getByRole("button", { name: /it broke my heart, chosen/ }));
    expect(value).toEqual([felt("grief", STRONG)]);
    rerender(<FeelingTaps value={value} onChange={(v) => { value = v; }} />);
    expect(screen.getByRole("button", { name: /it broke my heart, strongly/ })).toHaveTextContent("strongly");
  });
});

describe("QuickLog", () => {
  const picked = { title: "Piranesi", author: "Susanna Clarke", cover_url: "c.jpg", isbn: "123" };

  it("saves a finished book with the feelings and their strongest as intensity", async () => {
    const onSave = vi.fn();
    render(<QuickLog book={picked} onSave={onSave} onMore={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "so vast it made me go quiet" }));
    await userEvent.click(screen.getByRole("button", { name: /so vast it made me go quiet, chosen/ }));
    await userEvent.click(screen.getByRole("button", { name: "it knew me" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith({
      title: "Piranesi", author: "Susanna Clarke", cover_url: "c.jpg", isbn: "123", status: "finished",
      emotions: [felt("awe", STRONG), felt("recognition", FELT)], intensity: STRONG,
    });
  });

  it("saves with no feeling and no invented intensity, and hands feelings to More details", async () => {
    const onSave = vi.fn();
    const onMore = vi.fn();
    render(<QuickLog book={picked} onSave={onSave} onMore={onMore} />);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave.mock.calls[0][0]).toMatchObject({ emotions: [], intensity: null });
    await userEvent.click(screen.getByRole("button", { name: "it knew me" }));
    await userEvent.click(screen.getByRole("button", { name: "More details" }));
    expect(onMore).toHaveBeenCalledWith([felt("recognition", FELT)]);
  });
});

function renderSort() {
  return render(
    <MemoryRouter initialEntries={["/sort"]}>
      <Routes>
        <Route path="/sort" element={<SortShelfPage />} />
        <Route path="/" element={<p>shelf page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("Sort your shelf", () => {
  it("saves feelings, says DNA is ready at five, and can keep going", async () => {
    journal.entries = [
      ...["t1", "t2", "t3", "t4"].map((id) => book(id, { emotions: [felt("joy")] })),
      book("loved", { imported_rating: 5, notes: "I wept on the train" }),
      book("next"),
    ];
    renderSort();
    expect(screen.getByText("4 of 5 books with a feeling. At 5, your DNA.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Book loved" })).toBeInTheDocument();
    expect(screen.getByText(/you gave it 5 stars/)).toBeInTheDocument();
    expect(screen.getByText(/I wept on the train/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: "it broke my heart" }));
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(journal.editEntry).toHaveBeenCalledWith("loved", { emotions: [felt("grief", FELT)], intensity: FELT });
    expect(await screen.findByRole("heading", { name: "Your DNA is ready." })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Keep going" }));
    expect(screen.getByRole("heading", { name: "Book next" })).toBeInTheDocument();
  });

  it("Skip comes back later, Don't remember never does, It was fine is an answer", async () => {
    journal.entries = [book("a", { imported_rating: 5 }), book("b", { imported_rating: 4 }), book("c")];
    renderSort();
    await userEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(screen.getByRole("heading", { name: "Book b" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Don’t remember" }));
    expect(screen.getByRole("heading", { name: "Book c" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "It was fine" }));
    expect(journal.editEntry).toHaveBeenCalledWith("c", { felt_fine: true });
    expect(screen.getByRole("heading", { name: "Book a" })).toBeInTheDocument();   // the skipped one, back
    expect(sortQueue(journal.entries).map((e) => e.id)).toEqual(["a"]);          // b forgotten, c answered
  });

  it("says when there is nothing left", () => {
    journal.entries = [book("a", { emotions: [felt("joy")] })];
    renderSort();
    expect(screen.getByRole("heading", { name: "That’s every book." })).toBeInTheDocument();
  });
});

describe("EchoCard below the gate", () => {
  const echo = {
    entry_id: "x", relation: "reads_like", extra: null,
    book_type: { id: "quiet_witness", name: "Quiet Witness", glyph: "◦", color: "#456" },
  };

  it("says where the reader stands and offers the next book", async () => {
    const onAddAnother = vi.fn();
    const onOpen = vi.fn();
    render(<EchoCard echo={{ ...echo, progress: { n: 2, of: 5 } }} onOpen={onOpen} onAddAnother={onAddAnother} onDone={vi.fn()} />);
    expect(screen.getByText("2 of 5 books with a feeling. At 5, your DNA.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "See your DNA" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Add another" }));
    expect(onAddAnother).toHaveBeenCalled();
  });

  it("is unchanged once DNA is running", () => {
    render(<EchoCard echo={{ ...echo, progress: null }} onOpen={vi.fn()} onAddAnother={vi.fn()} onDone={vi.fn()} />);
    expect(screen.getByRole("button", { name: "See your DNA" })).toBeInTheDocument();
    expect(screen.queryByText(/books with a feeling/)).toBeNull();
  });
});

