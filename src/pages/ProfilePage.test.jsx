import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("react-router-dom", () => ({ useNavigate: () => vi.fn(), useSearchParams: () => [new URLSearchParams()] }));
vi.mock("../contexts/JournalContext", () => ({ useJournal: () => ({ entries: [] }) }));
vi.mock("../components/DNACard", () => ({ default: () => <div data-testid="dnacard" /> }));
vi.mock("../services/api", () => ({
  getMyProfile: vi.fn(),
  updateMyProfile: vi.fn(),
  getInsight: vi.fn().mockResolvedValue(null),
  createCollection: vi.fn(), deleteCollection: vi.fn(),
  addCollectionItem: vi.fn(), removeCollectionItem: vi.fn(), reorderCollection: vi.fn(),
  addCollectionBook: vi.fn(), removeCollectionBook: vi.fn(),
  // The page now also lists collections you JOINED [#5/#6], and the collection
  // drawer carries sharing + a discussion link. All read on mount.
  getJoinedCollections: vi.fn().mockResolvedValue([]),
  getCollectionMembers: vi.fn().mockResolvedValue([]),
  createCollectionInvite: vi.fn(), revokeCollectionInvite: vi.fn(), leaveCollection: vi.fn(),
}));

import ProfilePage from "./ProfilePage";
import { getMyProfile, updateMyProfile, getInsight } from "../services/api";

const profile = {
  handle: "alice", display_name: "Alice", bio: null, profile_visibility: "private",
  personality_type: "The Grief Romantic", is_self: true, signature: null,
  member_since: "2024-03-01T00:00:00+00:00",
  now_reading: [{ entry_id: "n1", title: "Reading Now", author: "A", dominant_emotion: "grief", status: "reading" }],
  collections: [],
  // The Register (milestones + DNA gates) renders on the DNA tab now, not here —
  // see components/profile/Register.test.jsx and App's DNA tab.
  milestones: [
    { kind: "first_book", label: "Logged your first book", achieved: true, achieved_at: "2024-11-02T00:00:00+00:00" },
  ],
  register: null,
  book_count: 5,
  registers_felt: 4,
  avg_intensity: 6.2,
  set_down: 1,
  margins: [],
  recent: [{ entry_id: "r1", title: "Recent Book", author: "B", dominant_emotion: "awe", status: "finished" }],
};

describe("ProfilePage self-view [F2.8]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getInsight.mockResolvedValue(null);
  });

  it("renders the identity strip, Now and history", async () => {
    getMyProfile.mockResolvedValue(profile);
    const { container } = render(<ProfilePage />);
    await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());
    expect(screen.getByText("@alice")).toBeInTheDocument();
    expect(screen.getByText("The Grief Romantic")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reading Now" })).toBeInTheDocument();
    expect(screen.getByText("Recent Book", { selector: ".pf-shelf-title" })).toBeInTheDocument();
    // The Register moved to the DNA tab — the profile no longer carries it.
    expect(container.textContent).not.toMatch(/the register|fig\. 04/i);
    // Still no social metrics of any kind — the rule that matters. [F2.8]
    expect(container.textContent).not.toMatch(/follower|following|profile views/i);
  });

  it("shows only figures the shelf can actually count", async () => {
    getMyProfile.mockResolvedValue({ ...profile, avg_intensity: null, set_down: 0 });
    render(<ProfilePage />);
    await waitFor(() => screen.getByText("Alice"));

    expect(screen.getByText("registers felt")).toBeInTheDocument();
    // An empty shelf has no average; the figure is absent, never a fabricated 0.
    expect(screen.queryByText("avg intensity")).not.toBeInTheDocument();
  });

  it("renders the lines you kept, and expanding is reversible", async () => {
    getMyProfile.mockResolvedValue({
      ...profile,
      // Eight kept lines: six show, the last two wait behind "+2 more".
      margins: Array.from({ length: 8 }, (_, i) => ({
        entry_id: `m${i + 1}`,
        title: `Book ${i + 1}`,
        quote: `kept-line-${i + 1}`,
        at: "2025-01-01",
        dominant_emotion: "awe",
      })),
    });
    render(<ProfilePage />);
    await waitFor(() => screen.getByText("Alice"));

    expect(screen.getByText(/kept-line-1/)).toBeInTheDocument();
    expect(screen.queryByText(/kept-line-8/)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /more from your margins/i }));
    expect(screen.getByText(/kept-line-8/)).toBeInTheDocument();

    // …and back again. Expanding used to be a one-way door.
    await userEvent.click(screen.getByRole("button", { name: /show fewer/i }));
    expect(screen.queryByText(/kept-line-8/)).not.toBeInTheDocument();
  });

  it("says nothing when the shelf has noticed nothing", async () => {
    getMyProfile.mockResolvedValue(profile);
    render(<ProfilePage />);
    await waitFor(() => screen.getByText("Alice"));
    expect(screen.queryByText(/the shelf says/i)).not.toBeInTheDocument();
  });

  it("shows the shelf's observation when there is a real one", async () => {
    getMyProfile.mockResolvedValue(profile);
    getInsight.mockResolvedValue({ sentence: "You have started four Gothic novels since March." });
    render(<ProfilePage />);
    await waitFor(() => expect(screen.getByText(/four Gothic novels/)).toBeInTheDocument());
  });

  it("tells a brand-new reader what will live here, and counts nothing", async () => {
    getMyProfile.mockResolvedValue({
      ...profile, book_count: 0, registers_felt: 0, avg_intensity: null, set_down: 0,
      now_reading: [], recent: [], margins: [], milestones: [], collections: [],
    });
    render(<ProfilePage />);
    await waitFor(() => screen.getByText("Alice"));

    expect(screen.getByText(/nothing shelved yet/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /log your first book/i })).toBeInTheDocument();
    // No figure quad on an empty shelf — not even zeroes.
    expect(screen.queryByText("registers felt")).not.toBeInTheDocument();
    // And no shelf-naming offer before there is a book to put on one.
    expect(screen.queryByText(/start a shelf/i)).not.toBeInTheDocument();
  });

  it("says how far off the signature is rather than faking a card", async () => {
    getMyProfile.mockResolvedValue({ ...profile, book_count: 2, signature: null });
    render(<ProfilePage />);
    await waitFor(() => screen.getByText("Alice"));

    expect(screen.getByText(/3 more books/i)).toBeInTheDocument();
    expect(screen.queryByTestId("dnacard")).not.toBeInTheDocument();
  });

  it("draws a progress bar only for a book whose reader placed it", async () => {
    getMyProfile.mockResolvedValue({
      ...profile,
      now_reading: [
        { entry_id: "n1", title: "Placed", author: "A", dominant_emotion: "grief", status: "reading", progress: 41 },
        { entry_id: "n2", title: "Unplaced", author: "B", dominant_emotion: "awe", status: "reading", progress: null },
      ],
    });
    render(<ProfilePage />);
    await waitFor(() => screen.getByRole("button", { name: "Placed" }));

    const bars = screen.getAllByRole("progressbar");
    expect(bars).toHaveLength(1);
    expect(bars[0]).toHaveAttribute("aria-valuenow", "41");
  });

  it("edits the bio via inline editor", async () => {
    getMyProfile.mockResolvedValue(profile);
    updateMyProfile.mockResolvedValue({ ...profile, bio: "reads for catharsis" });
    render(<ProfilePage />);
    await waitFor(() => screen.getByText("Alice"));

    await userEvent.click(screen.getByRole("button", { name: /\+ add/i }));
    await userEvent.type(screen.getByLabelText(/your bio/i), "reads for catharsis");
    await userEvent.click(screen.getByRole("button", { name: /^save$/i }));

    expect(updateMyProfile).toHaveBeenCalledWith({ bio: "reads for catharsis" });
    await waitFor(() => expect(screen.getByText("reads for catharsis")).toBeInTheDocument());
  });

  it("renders the signature card only when a DNA profile exists", async () => {
    getMyProfile.mockResolvedValue({ ...profile, signature: { personality: { name: "X" } } });
    render(<ProfilePage />);
    await waitFor(() => expect(screen.getByTestId("dnacard")).toBeInTheDocument());
  });
});

describe("logging since (fix brief #23, 13 Dec #5)", () => {
  it("takes month and year from the date itself, not from local midnight of a UTC parse", async () => {
    // new Date("2026-01-01") is UTC midnight: west of UTC, getFullYear() said 2025.
    const tz = process.env.TZ;
    process.env.TZ = "America/New_York";
    try {
      getInsight.mockResolvedValue(null);
      getMyProfile.mockResolvedValue({ ...profile, shelf_since: "2026-01-01" });
      render(<ProfilePage />);
      await waitFor(() => expect(screen.getByText(/Logging since Jan 2026\b/)).toBeInTheDocument());
    } finally {
      process.env.TZ = tz;
    }
  });
});
