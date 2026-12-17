import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { ReadingRoomFilterBar } from "./App";
import { EMO_LIST } from "./services/emotions";

// Fix brief #10: the chip row was capped at the first nine feelings in
// vocabulary order (up to "joy"), so a shelf with desire, awe, longing,
// recognition, swoon, laughter and insight couldn't filter by any of them.
describe("filter by feeling", () => {
  it("shows the six most-used feelings, and every feeling behind More (ui brief 4)", async () => {
    // Feeling i appears on i+1 books, so the last six in vocabulary order are the most used.
    const entries = EMO_LIST.flatMap(([id], i) => Array.from({ length: i + 1 }, (_, k) => ({
      id: `e${i}-${k}`, status: "finished", emotions: [{ emotion_id: id, strength: 7 }],
    })));
    render(
      <MemoryRouter>
        <ReadingRoomFilterBar entries={entries} filter={null} onFilter={vi.fn()} sort="date"
          onSort={vi.fn()} view="cover" onView={vi.fn()} search="" onSearch={vi.fn()} />
      </MemoryRouter>,
    );
    const row = document.querySelector(".rr-chiprow");
    const top = EMO_LIST.slice(-6).map(([, e]) => e.name);
    for (const name of top) expect(row.textContent).toContain(name);
    expect(row.querySelectorAll("button.chip")).toHaveLength(6 + 2);   // + "all" + "More"
    await userEvent.click(screen.getByRole("button", { name: /^more/i }));
    for (const [, e] of EMO_LIST) expect(row.textContent).toContain(e.name);
    expect(row.querySelectorAll("button.chip")).toHaveLength(EMO_LIST.length + 2);
  });
});

describe("feeling chips are readable (fix brief #18)", () => {
  it("draws each chip's text in its readable ink, not the raw colour", () => {
    const entries = [{ id: "h", status: "finished", emotions: [{ emotion_id: "haunted", strength: 7 }] }];
    render(
      <MemoryRouter>
        <ReadingRoomFilterBar entries={entries} filter={null} onFilter={vi.fn()} sort="date"
          onSort={vi.fn()} view="cover" onView={vi.fn()} search="" onSearch={vi.fn()} />
      </MemoryRouter>,
    );
    const chip = [...document.querySelectorAll(".rr-chiprow button.chip")].find((b) => b.textContent.includes("haunted"));
    expect(chip.style.getPropertyValue("--chip-ink")).toMatch(/^light-dark\(#[0-9a-f]{6}, #[0-9a-f]{6}\)$/);
  });
});

describe("collections from the shelf (fix brief #20)", () => {
  it("links to the Collections page from the filter row", () => {
    render(
      <MemoryRouter>
        <ReadingRoomFilterBar entries={[]} filter={null} onFilter={vi.fn()} sort="date"
          onSort={vi.fn()} view="cover" onView={vi.fn()} search="" onSearch={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: /collections/i })).toHaveAttribute("href", "/collections");
  });
});

describe("the Read / Want to read switch sits in the filter row (handoff D)", () => {
  it("switches the stack it belongs to", async () => {
    const onStack = vi.fn();
    render(
      <MemoryRouter>
        <ReadingRoomFilterBar entries={[]} filter={null} onFilter={vi.fn()} sort="date"
          onSort={vi.fn()} view="cover" onView={vi.fn()} search="" onSearch={vi.fn()}
          stack="read" onStack={onStack} pileTotal={3} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("tab", { name: "Read" })).toHaveAttribute("aria-selected", "true");
    await userEvent.click(screen.getByRole("tab", { name: /Want to read/ }));
    expect(onStack).toHaveBeenCalledWith("pile");
  });
});
