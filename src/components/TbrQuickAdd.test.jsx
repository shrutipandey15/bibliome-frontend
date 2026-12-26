import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("../services/api", () => ({ searchBooks: vi.fn(), resolveBook: vi.fn() }));

import TbrQuickAdd from "./TbrQuickAdd";
import { resolveBook, searchBooks } from "../services/api";
import { JournalContext } from "../contexts/JournalContext";

const BOOK = { title: "Piranesi", author: "Susanna Clarke", cover_url: null, isbn: null };

function renderWith({ shelveBook = vi.fn().mockResolvedValue(true), entries = [] } = {}) {
  const onLog = vi.fn();
  const onManual = vi.fn();
  const onOpen = vi.fn();
  render(
    <JournalContext.Provider value={{ entries, shelveBook }}>
      <TbrQuickAdd onClose={vi.fn()} onOpen={onOpen} onLog={onLog} onManual={onManual} />
    </JournalContext.Provider>
  );
  return { shelveBook, onLog, onManual, onOpen };
}

// The row's Want to read button (its label follows its state); Log it is the other.
const want = () => screen.getAllByRole("button", { name: /piranesi/i })
  .find((b) => !/^(log it|about)/i.test(b.getAttribute("aria-label")));

async function search(term = "piranesi") {
  await userEvent.type(screen.getByLabelText(/search books/i), term);
  return waitFor(() => screen.getByText("Piranesi"), { timeout: 3000 });
}

describe("Add book search: Want to read [B2.2] and Log it [§11 item 2]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    searchBooks.mockResolvedValue([BOOK]);
  });

  it("shelves in one tap, with no form to fill in", async () => {
    const { shelveBook } = renderWith();
    await search();

    await userEvent.click(want());

    await waitFor(() => expect(shelveBook).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Piranesi", author: "Susanna Clarke" })
    ));
    // The whole point of the feature: no intensity, no emotions, no save step.
    expect(screen.queryByRole("slider")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^save$/i })).not.toBeInTheDocument();
  });

  it("opens the book's own page from its cover or title", async () => {
    resolveBook.mockResolvedValue("b1");
    const { onOpen, shelveBook } = renderWith();
    await search();
    await userEvent.click(screen.getByRole("button", { name: "About Piranesi" }));
    await waitFor(() => expect(onOpen).toHaveBeenCalledWith("b1", BOOK));
    expect(shelveBook).not.toHaveBeenCalled();
  });

  it("stays open after an add, so shelving three books is one search", async () => {
    renderWith();
    await search();
    await userEvent.click(want());

    await screen.findByText(/^added$/i);
    expect(screen.getByLabelText(/search books/i)).toBeInTheDocument();
  });

  it("says 'already there' rather than falsely confirming an add", async () => {
    // The server reports created:false for a book already on the shelf; the row
    // must reflect that instead of claiming a new add.
    renderWith({ shelveBook: vi.fn().mockResolvedValue(false) });
    await search();
    await userEvent.click(want());

    expect(await screen.findByText(/already there/i)).toBeInTheDocument();
    expect(screen.queryByText(/^added$/i)).not.toBeInTheDocument();
  });

  it("pre-marks a book already on the shelf before it is tapped", async () => {
    const { shelveBook } = renderWith({
      entries: [{ id: "1", title: "Piranesi", author: "Susanna Clarke", status: "finished" }],
    });
    await search();

    expect(screen.getByText(/already there/i)).toBeInTheDocument();
    await userEvent.click(want());
    expect(shelveBook).not.toHaveBeenCalled();
  });

  it("does not fire twice when the row is tapped twice quickly", async () => {
    // A one-tap surface invites double taps; the guard is here as well as on the
    // server so the second tap never becomes a second request.
    let resolve;
    const shelveBook = vi.fn(() => new Promise((r) => { resolve = r; }));
    renderWith({ shelveBook });
    await search();

    const row = want();
    await userEvent.click(row);
    await userEvent.click(row);
    resolve(true);

    await waitFor(() => expect(shelveBook).toHaveBeenCalledTimes(1));
  });

  it("surfaces a failure instead of pretending the book was shelved", async () => {
    renderWith({ shelveBook: vi.fn().mockRejectedValue(new Error("offline")) });
    await search();
    await userEvent.click(want());

    expect(await screen.findByText(/try again/i)).toBeInTheDocument();
  });

  it("Log it hands the book to the full form, and shelves nothing", async () => {
    const { shelveBook, onLog } = renderWith();
    await search();
    await userEvent.click(screen.getByRole("button", { name: "Log it: Piranesi" }));
    expect(onLog).toHaveBeenCalledWith(BOOK);
    expect(shelveBook).not.toHaveBeenCalled();
  });

  it("offers adding a book by hand, found or not", async () => {
    searchBooks.mockResolvedValue([]);
    const { onManual } = renderWith();
    await userEvent.type(screen.getByLabelText(/search books/i), "zzzz");
    expect(await screen.findByText("Nothing found.", {}, { timeout: 3000 })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /add it by hand/i }));
    expect(onManual).toHaveBeenCalled();
  });
});
