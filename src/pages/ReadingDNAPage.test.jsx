import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("../services/api", async (orig) => ({ ...(await orig()), searchPublicBooks: vi.fn(), getAllEntries: vi.fn(), createEntry: vi.fn() }));
vi.mock("../contexts/ThemeContext", () => ({ useTheme: () => ({ theme: "light", toggleTheme() {} }) }));
const auth = { authed: false };
vi.mock("../contexts/AuthContext", () => ({ useAuth: () => auth }));

import ReadingDNAPage from "./ReadingDNAPage";
import GuestShelfMove from "../components/GuestShelfMove";
import { JournalContext } from "../contexts/JournalContext";
import { createEntry, getAllEntries, searchPublicBooks } from "../services/api";
import { GUEST_MAX, guestHasRoom, readGuest, saveGuest } from "../services/guestShelf";
import { takeReturn } from "../services/pendingInvite";

const entry = (title, ...slugs) => ({ title, author: "A", status: "finished", emotions: slugs.map((s) => ({ emotion_id: s, strength: 6 })) });
const open = () => render(
  <MemoryRouter initialEntries={["/reading-dna/"]}>
    <Routes>
      <Route path="/reading-dna" element={<ReadingDNAPage />} />
      <Route path="/login" element={<p>sign-up form</p>} />
    </Routes>
  </MemoryRouter>,
);

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  auth.authed = false;
  searchPublicBooks.mockResolvedValue({ results: [{ id: "b1", title: "Dracula", author: "Bram Stoker", cover_url: null }], everywhere: false });
});

describe("Reading DNA without an account", () => {
  it("logs a book into this browser and sends it nowhere", async () => {
    open();
    await userEvent.type(screen.getByRole("searchbox"), "dracula");
    await userEvent.click(await screen.findByRole("button", { name: /Dracula/ }));
    expect(screen.queryByRole("button", { name: "More details" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "it had me scared or on edge" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/1 book with a feeling/)).toBeInTheDocument();
    expect(readGuest()).toMatchObject([{ id: "b1", title: "Dracula", status: "finished", emotions: [{ emotion_id: "dread" }] }]);
    expect(createEntry).not.toHaveBeenCalled();
  });

  it("names only feelings that came up twice, from three books, and never an archetype", async () => {
    saveGuest("1", entry("One", "grief", "awe"));
    saveGuest("2", entry("Two", "grief"));
    const { unmount } = open();
    expect(screen.queryByText("What comes up most so far")).not.toBeInTheDocument();
    unmount();
    saveGuest("3", entry("Three", "joy"));
    open();
    const said = within(screen.getByRole("heading", { name: "What comes up most so far" }).parentElement);
    expect(said.getByText("it broke my heart")).toBeInTheDocument();
    expect(said.queryByText("it made me so happy")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Keep these books" }));
    expect(screen.getByText("sign-up form")).toBeInTheDocument();
    expect(takeReturn()).toBe("/?view=dna");
  });

  it("stops at the limit, but a book already there can be logged again", () => {
    for (let i = 0; i < GUEST_MAX; i++) saveGuest(`${i}`, entry(`B${i}`, "joy"));
    expect(guestHasRoom("new")).toBe(false);
    expect(() => saveGuest("new", entry("New"))).toThrow();
    saveGuest("0", entry("B0", "awe"));
    expect(readGuest()).toHaveLength(GUEST_MAX);
    open();
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
  });

  it("points a signed-in reader at their own DNA", () => {
    auth.authed = true;
    open();
    expect(screen.getByRole("link", { name: "Open your Reading DNA" })).toHaveAttribute("href", "/?view=dna");
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
  });
});

describe("moving them to the shelf", () => {
  const loadEntries = vi.fn();
  const signIn = () => render(<JournalContext.Provider value={{ loadEntries }}><GuestShelfMove /></JournalContext.Provider>);
  beforeEach(() => { saveGuest("1", entry("One", "grief")); saveGuest("2", entry("Two", "awe")); createEntry.mockResolvedValue({ id: "e" }); });

  it("fills an empty shelf, then forgets them here", async () => {
    getAllEntries.mockResolvedValue({ entries: [] });
    signIn();
    expect(await screen.findByText("2 books added to your shelf.")).toBeInTheDocument();
    expect(createEntry.mock.calls.every(([e]) => !("id" in e))).toBe(true);
    expect(loadEntries).toHaveBeenCalled();
    expect(readGuest()).toEqual([]);
  });

  it("asks first when the shelf has books, and skips what is there already", async () => {
    getAllEntries.mockResolvedValue({ entries: [{ id: "x", title: "One", author: "A" }] });
    signIn();
    const add = await screen.findByRole("button", { name: "Add them" });
    expect(createEntry).not.toHaveBeenCalled();
    await userEvent.click(add);
    expect(await screen.findByText("1 book added to your shelf. 1 book was there already.")).toBeInTheDocument();
    expect(createEntry).toHaveBeenCalledTimes(1);
  });

  it("keeps a book the server didn't take", async () => {
    getAllEntries.mockResolvedValue({ entries: [] });
    createEntry.mockRejectedValueOnce(new Error("no"));
    signIn();
    expect(await screen.findByText(/Couldn’t add 1 book/)).toBeInTheDocument();
    expect(readGuest()).toHaveLength(1);
  });

  it("moves nothing when the shelf can't be read", async () => {
    getAllEntries.mockRejectedValue(new Error("offline"));
    signIn();
    await waitFor(() => expect(getAllEntries).toHaveBeenCalled());
    expect(createEntry).not.toHaveBeenCalled();
    expect(readGuest()).toHaveLength(2);
  });
});
