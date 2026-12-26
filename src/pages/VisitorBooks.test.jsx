import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("../services/api", async (orig) => ({ ...(await orig()), getPublicBook: vi.fn(), searchPublicBooks: vi.fn(), getBookProfile: vi.fn() }));
vi.mock("../contexts/ThemeContext", () => ({ useTheme: () => ({ theme: "light", toggleTheme() {} }) }));

import { VisitorBookPage, VisitorSearchPage } from "./VisitorBooks";
import { ApiError, getBookProfile, getPublicBook, searchPublicBooks } from "../services/api";
import { takeReturn, takeThen } from "../services/pendingInvite";

const BOOK = { id: "b1", title: "Dracula", author: "Bram Stoker", cover_url: null, published_year: "1897" };
const visit = (url) => render(
  <MemoryRouter initialEntries={[url]}>
    <Routes>
      <Route path="/books" element={<VisitorSearchPage />} />
      <Route path="/books/:bookId" element={<VisitorBookPage />} />
      <Route path="/login" element={<p>sign-up form</p>} />
    </Routes>
  </MemoryRouter>,
);

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  getPublicBook.mockResolvedValue({ ...BOOK, blurb: "A count.", blurb_source: "openlibrary", complete: true,
    opening: "3 May. Bistritz.", feelings: ["dread", "not-a-feeling"] });
  searchPublicBooks.mockResolvedValue({ results: [BOOK], everywhere: false });
});

describe("books without an account", () => {
  it("asks only our own catalog while typing, and everyone when Search is pressed", async () => {
    visit("/books");
    await userEvent.type(screen.getByRole("searchbox"), "dracula");
    expect(await screen.findByRole("link", { name: /Dracula/ })).toHaveAttribute("href", "/books/b1");
    expect(searchPublicBooks.mock.calls.every(([, everywhere]) => !everywhere)).toBe(true);
    searchPublicBooks.mockResolvedValue({ results: [], everywhere: true });
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(await screen.findByText("Nothing found.")).toBeInTheDocument();
    expect(searchPublicBooks).toHaveBeenLastCalledWith("dracula", true);
  });

  it("doesn't say 'nothing found' when it couldn't look further", async () => {
    searchPublicBooks.mockResolvedValue({ results: [], everywhere: false });
    visit("/books?q=obscure");
    await screen.findByText(/not one we have yet/i);
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(await screen.findByText(/couldn’t look further/i)).toBeInTheDocument();
  });

  it("opens the book, and comes back to it after signing up", async () => {
    visit("/books/b1");
    expect(await screen.findByText("A count.")).toBeInTheDocument();
    expect(getBookProfile).not.toHaveBeenCalled();
    // What it did to readers comes before the excerpt, which can run to a page.
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent))
      .toEqual(["What it’s about", "How it left readers", "How it opens"]);
    expect(screen.queryByText("not-a-feeling")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Want to read" }));
    expect(screen.getByText("sign-up form")).toBeInTheDocument();
    expect(takeReturn()).toBe("/books/b1");
    expect(takeThen()).toMatchObject({ then: "want", book: { id: "b1", title: "Dracula" } });
    expect(takeThen()).toBeNull();
  });

  it("Sign in comes back to the same search", async () => {
    visit("/books?q=dracula");
    await waitFor(() => expect(searchPublicBooks).toHaveBeenCalled());
    await userEvent.click(screen.getByRole("link", { name: "Sign in" }));
    expect(takeReturn()).toBe("/books?q=dracula");
  });

  it("says so when there is no such book", async () => {
    getPublicBook.mockRejectedValue(new ApiError(404, "client"));
    visit("/books/b1");
    expect(await screen.findByText("We don’t have that book.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Look up another book" })).toHaveAttribute("href", "/books");
  });
});

it("Back from a book finds the same list without asking again", async () => {
  searchPublicBooks.mockResolvedValue({ results: [BOOK], everywhere: true });
  const { unmount } = visit("/books?q=stoker");
  await userEvent.click(screen.getByRole("button", { name: "Search" }));
  await screen.findByRole("link", { name: /Dracula/ });
  const asked = searchPublicBooks.mock.calls.length;
  unmount();
  visit("/books?q=stoker");
  expect(screen.getByRole("link", { name: /Dracula/ })).toBeInTheDocument();
  await new Promise((r) => setTimeout(r, 500));
  expect(searchPublicBooks).toHaveBeenCalledTimes(asked);
});

describe("a book page the server already wrote", () => {
  const put = (book) => { const el = document.createElement("script"); el.type = "application/json"; el.id = "book-data"; el.textContent = JSON.stringify(book); document.body.append(el); return el; };
  const robots = () => document.querySelector('meta[name="robots"]').content;

  it("starts from it without asking again, and agrees with its tags", async () => {
    const el = put({ ...BOOK, blurb: "Sent along.", complete: true, feelings: [], listed: true });
    visit("/books/b1");
    expect(screen.getByText("Sent along.")).toBeInTheDocument();
    expect(getPublicBook).not.toHaveBeenCalled();
    expect(document.title).toBe("Dracula by Bram Stoker — Bibliome");
    expect(document.querySelector('link[rel="canonical"]').href).toBe("https://bibliome.app/books/b1");
    expect(robots()).toBe("index, follow");
    el.remove();
  });

  it("ignores another book's, and isn't offered to search unless the server says so", async () => {
    const el = put({ ...BOOK, id: "other", blurb: "Not this one." });
    visit("/books/b1");
    expect(await screen.findByText("A count.")).toBeInTheDocument();
    expect(screen.queryByText("Not this one.")).not.toBeInTheDocument();
    expect(robots()).toBe("noindex, follow");
    el.remove();
  });
});
