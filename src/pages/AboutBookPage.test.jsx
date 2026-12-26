import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("../services/api", async (orig) => ({ ...(await orig()), getBookAbout: vi.fn(), getBookProfile: vi.fn() }));
const journal = { entries: [], shelveBook: vi.fn() };
vi.mock("../contexts/JournalContext", async (orig) => ({ ...(await orig()), useJournal: () => journal }));

import AboutBookPage from "./AboutBookPage";
import { ApiError, getBookAbout, getBookProfile } from "../services/api";

const A = (over = {}) => ({
  id: "b1", title: "Dracula", author: "Bram Stoker", cover_url: null, published_year: "1897",
  blurb: "A count.\n\nA castle.", blurb_source: "openlibrary", blurb_url: "https://openlibrary.org/works/OL1W",
  opening: null, first_line: null, preview_url: null, preview_kind: null, complete: true, ...over,
});
const open = (state) => render(
  <MemoryRouter initialEntries={[{ pathname: "/books/b1", state }]}>
    <Routes><Route path="/books/:bookId" element={<AboutBookPage />} /></Routes>
  </MemoryRouter>,
);

beforeEach(() => {
  vi.clearAllMocks();
  journal.entries = [];
  journal.shelveBook.mockResolvedValue(true);
  getBookAbout.mockResolvedValue(A());
  getBookProfile.mockResolvedValue({ available: false });
});

describe("a book, on your shelf or not", () => {
  it("shows the whole blurb in paragraphs, with its source", async () => {
    open();
    expect(await screen.findByText("A count.")).toBeInTheDocument();
    expect(screen.getByText("A castle.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open Library" })).toHaveAttribute("href", "https://openlibrary.org/works/OL1W");
    // No preview, no opening, too few readers: those sections are absent, not empty.
    for (const h of ["Preview", "How it opens", "The first line", "How it left readers"]) {
      expect(screen.queryByRole("heading", { name: h })).not.toBeInTheDocument();
    }
    expect(screen.queryByAltText("Powered by Google")).not.toBeInTheDocument();
  });

  it("prefers the opening over the bare first line, and credits Google beside its preview", async () => {
    getBookAbout.mockResolvedValue(A({
      opening: "3 May. Bistritz.", first_line: "Left Munich.", preview_url: "https://books.google.com/books?id=x", preview_kind: "partial",
    }));
    open();
    expect(await screen.findByText("3 May. Bistritz.")).toBeInTheDocument();
    expect(screen.queryByText("Left Munich.")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /limited preview on google books/i })).toBeInTheDocument();
    expect(screen.getByAltText("Powered by Google")).toBeInTheDocument();
  });

  it("shows the title from search while the blurb is on its way", () => {
    getBookAbout.mockReturnValue(new Promise(() => {}));
    open({ book: { title: "Dracula", author: "Bram Stoker" } });
    expect(screen.getByRole("heading", { level: 1, name: "Dracula" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Finding the blurb");
  });

  it("doesn't call a source being down 'no blurb'", async () => {
    getBookAbout.mockResolvedValue(A({ blurb: null, blurb_source: null, complete: false }));
    open();
    expect(await screen.findByText(/couldn’t reach the blurb/i)).toBeInTheDocument();
  });

  it("shelves in one tap, and links to your own page when it's already there", async () => {
    const { unmount } = open();
    await userEvent.click(await screen.findByRole("button", { name: "Want to read" }));
    expect(journal.shelveBook).toHaveBeenCalledWith(expect.objectContaining({ title: "Dracula" }));
    unmount();
    journal.entries = [{ id: "e9", book_id: "b1" }];
    open();
    expect(await screen.findByRole("link", { name: "On your shelf" })).toHaveAttribute("href", "/book/e9");
  });

  it("finishes the Want to read tapped before signing up, once, after the shelf loads", async () => {
    journal.loading = true;
    const page = () => (
      <MemoryRouter initialEntries={[{ pathname: "/books/b1", state: { then: "want", book: A() } }]}>
        <Routes><Route path="/books/:bookId" element={<AboutBookPage />} /></Routes>
      </MemoryRouter>
    );
    const { rerender } = render(page());
    await screen.findByText("A count.");
    expect(journal.shelveBook).not.toHaveBeenCalled();
    journal.loading = false;
    rerender(page());
    expect(await screen.findByRole("button", { name: "On your shelf" })).toBeDisabled();
    expect(journal.shelveBook).toHaveBeenCalledTimes(1);
  });

  it("names what it did to readers, with how sure we are", async () => {
    getBookProfile.mockResolvedValue({
      confidence_label: "early readings",
      emotion_profile: { dread: { mean_strength: 8, count: 5, tagged_by_fraction: 0.9 }, nonsense: { mean_strength: 1, count: 1, tagged_by_fraction: 1 } },
    });
    open();
    expect(await screen.findByRole("heading", { name: "How it left readers" })).toBeInTheDocument();
    expect(screen.getByText("early readings")).toBeInTheDocument();
    expect(screen.queryByText("nonsense")).not.toBeInTheDocument();
  });

  it("says so when there is no such book", async () => {
    getBookAbout.mockRejectedValue(new ApiError(404, "client"));
    open();
    expect(await screen.findByText("We don’t have that book.")).toBeInTheDocument();
  });
});
