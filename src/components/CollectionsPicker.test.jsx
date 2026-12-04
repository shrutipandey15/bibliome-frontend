// Fix brief #20: collections were reachable only from /me. The book form now
// lets a reader put the book into their collections directly.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

vi.mock("../services/api", () => ({
  getMyProfile: vi.fn(),
  addCollectionItem: vi.fn().mockResolvedValue(undefined),
  removeCollectionItem: vi.fn().mockResolvedValue(undefined),
}));
import { getMyProfile, addCollectionItem, removeCollectionItem } from "../services/api";
import CollectionsPicker from "./CollectionsPicker";

const PROFILE = { collections: [
  { id: "c1", title: "Comfort reads", books: [{ entry_id: "e1" }] },
  { id: "c2", title: "Wrecked me", books: [] },
] };

const wrap = (ui) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe("CollectionsPicker", () => {
  beforeEach(() => { vi.clearAllMocks(); getMyProfile.mockResolvedValue(PROFILE); });

  it("shows which collections an existing book is in, and toggles them straight away", async () => {
    wrap(<CollectionsPicker entryId="e1" />);
    const inComfort = await screen.findByRole("button", { name: /comfort reads/i });
    expect(inComfort).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: /wrecked me/i }));
    expect(addCollectionItem).toHaveBeenCalledWith("c2", "e1");
    await userEvent.click(inComfort);
    expect(removeCollectionItem).toHaveBeenCalledWith("c1", "e1");
  });

  it("for a new book, remembers the choice for after it is shelved", async () => {
    const onPending = vi.fn();
    wrap(<CollectionsPicker entryId={null} onPendingChange={onPending} />);
    await userEvent.click(await screen.findByRole("button", { name: /wrecked me/i }));
    expect(addCollectionItem).not.toHaveBeenCalled();
    expect(onPending).toHaveBeenLastCalledWith(["c2"]);
  });

  it("points to where collections are made when there are none", async () => {
    getMyProfile.mockResolvedValue({ collections: [] });
    wrap(<CollectionsPicker entryId="e1" />);
    await waitFor(() => expect(screen.getByRole("link", { name: /make a collection/i }))
      .toHaveAttribute("href", "/me?tab=lists"));
  });
});
