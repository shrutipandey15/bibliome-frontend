import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Routes, Route } from "react-router-dom";

vi.mock("../services/api", () => ({
  getDigest: vi.fn(),
  recordDigestClick: vi.fn(),
  answerQuestion: vi.fn(),
}));

vi.mock("../components/ThemeToggle", () => ({ default: () => null }));

vi.mock("../contexts/AuthContext", () => ({
  useAuth: () => ({ user: { username: "ada", display_name: "Ada" } }),
}));

const editEntry = vi.fn();
vi.mock("../contexts/JournalContext", () => ({
  useJournal: () => ({
    editEntry,
    entries: [
      { id: "e1", title: "Piranesi", status: "finished", emotions: [{ emotion_id: "grief", strength: 7 }] },
      { id: "e2", title: "Already Awed", status: "finished", emotions: [{ emotion_id: "awe", strength: 5 }] },
      { id: "e3", title: "Someday", status: "want_to_read", emotions: [] },
    ],
  }),
}));

import DigestPage from "./DigestPage";
import { answerQuestion, getDigest, recordDigestClick } from "../services/api";

const DIGEST = {
  period: "2026-41",
  subject: "Something you wrote six weeks ago",
  intro: null,
  sections: [
    { kind: "past_self", title: "a line from your past self", body: "Six weeks ago you wrote something about Piranesi.",
      link: "/digest/2026-41#past_self", data: { entry_id: "e1", book: "Piranesi" },
      reveal: { note: "the statues in the rain", finish_thought: null } },
    { kind: "emotion_of_week", title: "feeling of the week", body: "Awe is big.\nWhich book on your shelf gave you this?",
      link: "/digest/2026-41#emotion_of_week", data: { emotion: "awe" } },
    { kind: "drift", title: "the drift", body: "You've been leaning slightly more toward awe.", link: "/?view=dna", data: {} },
  ],
  action: { label: "Tag one book with awe", link: "/digest/2026-41#emotion_of_week" },
};

function renderAt(path, element, route) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes><Route path={route} element={element} /></Routes>
    </MemoryRouter>
  );
}

describe("DigestPage", () => {
  beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); editEntry.mockResolvedValue({}); });

  it("says when it was opened from the push notification", async () => {
    getDigest.mockResolvedValue(DIGEST);
    renderAt("/digest/2026-41?from=push", <DigestPage />, "/digest/:period");
    await screen.findByText("the statues in the rain");
    expect(recordDigestClick).toHaveBeenCalledWith("2026-41", "open", "push");
  });

  it("reveals what the email held back: the note itself", async () => {
    getDigest.mockResolvedValue(DIGEST);
    renderAt("/digest/2026-41", <DigestPage />, "/digest/:period");
    expect(await screen.findByText("the statues in the rain")).toBeInTheDocument();
    expect(screen.getByText("How does it feel now?")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /see your dna/i })).toHaveAttribute("href", "/?view=dna");
    expect(recordDigestClick).toHaveBeenCalledWith("2026-41", "open", "app");
    expect(screen.getByText("for Ada")).toBeInTheDocument();
    // An issue from before H still opens: its lead as the cover, the rest as
    // back pages. The contents list is gone.
    expect(screen.queryByRole("navigation", { name: /in this issue/i })).not.toBeInTheDocument();
    expect(screen.getByText("also in this issue")).toBeInTheDocument();
  });

  it("counts a tap through a section", async () => {
    getDigest.mockResolvedValue(DIGEST);
    renderAt("/digest/2026-41", <DigestPage />, "/digest/:period");
    await userEvent.click(await screen.findByRole("link", { name: /see your dna/i }));
    expect(recordDigestClick).toHaveBeenCalledWith("2026-41", "drift");
  });

  it("tags a book with the feeling of the week in one tap, keeping its other feelings", async () => {
    getDigest.mockResolvedValue(DIGEST);
    renderAt("/digest/2026-41", <DigestPage />, "/digest/:period");
    // Not offered: a book already tagged with it, and an unopened to-read.
    await screen.findByText(/which book gave you/i);
    expect(screen.queryByRole("button", { name: "Already Awed" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Someday" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Piranesi" }));
    expect(editEntry).toHaveBeenCalledWith("e1", {
      emotions: [{ emotion_id: "grief", strength: 7 }, { emotion_id: "awe", strength: 6 }],
    });
    expect(await screen.findByText((_, el) => el?.tagName === "P" && el.textContent === "Tagged Piranesi with awe.")).toBeInTheDocument();
  });

  it("says so plainly when the week has no digest", async () => {
    getDigest.mockRejectedValue(new Error("404"));
    renderAt("/digest/1999-01", <DigestPage />, "/digest/:period");
    expect(await screen.findByText(/isn't here/i)).toBeInTheDocument();
  });
});

describe("DigestPage in the installed app", () => {
  beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); });

  it("has no per-page back link: the app shell's nav is the way out (13 Dec #9)", async () => {
    getDigest.mockResolvedValue(DIGEST);
    renderAt("/digest/2026-41", <DigestPage />, "/digest/:period");
    await screen.findByText("the statues in the rain");
    expect(screen.queryByRole("link", { name: /back to shelf/i })).toBeNull();
  });

  it("offline, shows the copy it kept from last time and says so", async () => {
    getDigest.mockResolvedValueOnce(DIGEST);
    const first = renderAt("/digest/2026-41", <DigestPage />, "/digest/:period");
    await screen.findByText("the statues in the rain");
    first.unmount();

    getDigest.mockRejectedValueOnce(Object.assign(new Error("net"), { kind: "offline" }));
    renderAt("/digest/2026-41", <DigestPage />, "/digest/:period");
    expect(await screen.findByText(/offline · showing the copy/i)).toBeInTheDocument();
    expect(screen.getByText("the statues in the rain")).toBeInTheDocument();
  });

  it("offline with nothing kept, says offline rather than 'not here'", async () => {
    getDigest.mockRejectedValueOnce(Object.assign(new Error("net"), { kind: "offline" }));
    renderAt("/digest/2026-41", <DigestPage />, "/digest/:period");
    expect(await screen.findByText(/you're offline/i)).toBeInTheDocument();
    expect(screen.queryByText(/isn't here/i)).toBeNull();
  });
});

const QUESTION = {
  kind: "weekly_question", title: "the weekly question", body: "This week's question: Which book would you save from a fire?",
  link: "/digest/2026-41#weekly_question",
  data: { question: "Which book would you save from a fire?", question_period: "2026-41",
          results_question: "Which book would you reread on a rainy night?" },
  reveal: { mine: null, results: { count: 3, books: [{ title: "Piranesi", author: null, count: 2 }, { title: "Circe", author: null, count: 1 }],
                                   notes: [{ note: "a house of endless halls", book_title: "Piranesi" }] } },
};

describe("DigestPage: the weekly question", () => {
  beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); });

  it("shows last week's answers anonymously, then asks this week's", async () => {
    getDigest.mockResolvedValue({ ...DIGEST, sections: [DIGEST.sections[0], QUESTION] });
    renderAt("/digest/2026-41", <DigestPage />, "/digest/:period");
    expect(await screen.findByText(/3 readers answered/i)).toBeInTheDocument();
    const top = [...document.querySelectorAll(".dg-q-books li")].map((li) => li.textContent);
    expect(top).toEqual(["Piranesi2", "Circe1"]);
    expect(screen.getByText(/a house of endless halls/)).toBeInTheDocument();
    expect(screen.getByText("Which book would you save from a fire?")).toBeInTheDocument();
  });

  it("answers with a shelf book, sharing only if ticked", async () => {
    answerQuestion.mockResolvedValue({});
    getDigest.mockResolvedValue({ ...DIGEST, sections: [DIGEST.sections[0], QUESTION] });
    renderAt("/digest/2026-41", <DigestPage />, "/digest/:period");
    const share = await screen.findByRole("checkbox", { name: /share my answer/i });
    expect(share).not.toBeChecked();
    await userEvent.selectOptions(screen.getByRole("combobox"), "e1");
    await userEvent.click(screen.getByRole("button", { name: /^answer$/i }));
    expect(answerQuestion).toHaveBeenCalledWith("2026-41", { entry_id: "e1", book_title: null, note: null, share: false });
    expect(await screen.findByText(/it stays with you/i)).toBeInTheDocument();
  });
});

const WEEK_ISSUE = {
  period: "2026-51",
  subject: "Klara and the Sun got a ten",
  intro: null,
  sections: [
    { kind: "this_week", title: "this week", link: "/digest/2026-51#this_week",
      body: "You finished Klara and the Sun on Tuesday and gave it a ten.\nThen The Hobbit on Thursday: comfort.",
      data: { headline: "Klara and the Sun got a ten", event: "ten", older: 0, books: [
        { entry_id: "e1", title: "klara and the sun", cover_url: null, state: "finished", day: "Tuesday", emotion: "grief", strength: 10 },
        { entry_id: "e2", title: "The Hobbit", cover_url: null, state: "finished", day: "Thursday", emotion: "comfort", strength: 6 },
      ] },
      reveal: { notes: { e1: "the sun, the sun" } } },
    { kind: "change", title: "what changed", link: "/?entry=e1",
      body: "Klara and the Sun is the first book you've ever given a ten.", data: { change: "ten_first" } },
    { kind: "drift", title: "the drift", body: "You've been leaning slightly more toward awe.", link: "/?view=dna", data: {} },
  ],
  action: { label: "Give The Hobbit a feeling", link: "/?entry=e2" },
};

describe("DigestPage: an issue that knows the week", () => {
  beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); });

  it("opens on the week: its headline, the books in order with weekdays, the reader's note", async () => {
    getDigest.mockResolvedValue(WEEK_ISSUE);
    renderAt("/digest/2026-51", <DigestPage />, "/digest/:period");
    expect(await screen.findByRole("heading", { level: 1, name: "Klara and the Sun got a ten" })).toBeInTheDocument();
    expect(screen.getByText("You finished Klara and the Sun on Tuesday and gave it a ten.")).toBeInTheDocument();
    expect(screen.getByText("Then The Hobbit on Thursday: comfort.")).toBeInTheDocument();
    expect(screen.getAllByText(/^Finished · /).map((n) => n.textContent)).toEqual(["Finished · Tuesday", "Finished · Thursday"]);
    expect(screen.getByRole("link", { name: "Klara and the Sun" })).toHaveAttribute("href", "/book/e1");
    expect(screen.getByText("the sun, the sun")).toHaveClass("dg-hand");
    expect(screen.getByText("Klara and the Sun is the first book you've ever given a ten.")).toBeInTheDocument();
    expect(screen.getByText("also in this issue")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Give The Hobbit a feeling" })).toHaveAttribute("href", "/?entry=e2");
  });
});

describe("weekRange", () => {
  it("names the ISO week Monday to Sunday", async () => {
    const { weekRange } = await import("./DigestPage");
    expect(weekRange("2026-41")).toBe("5 – 11 October 2026");
    expect(weekRange("2026-44")).toBe("26 Oct – 1 Nov 2026");
    expect(weekRange("2027-01")).toBe("4 – 10 January 2027");
    expect(weekRange("nonsense")).toBeNull();
  });
});
