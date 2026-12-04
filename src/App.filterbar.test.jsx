import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ReadingRoomFilterBar } from "./App";
import { EMO_LIST } from "./services/emotions";

// Fix brief #10: the chip row was capped at the first nine feelings in
// vocabulary order (up to "joy"), so a shelf with desire, awe, longing,
// recognition, swoon, laughter and insight couldn't filter by any of them.
describe("filter by feeling", () => {
  it("offers a chip for every feeling on the shelf", () => {
    const entries = EMO_LIST.map(([id], i) => ({
      id: `e${i}`, status: "finished", emotions: [{ emotion_id: id, strength: 7 }],
    }));
    render(
      <MemoryRouter>
        <ReadingRoomFilterBar entries={entries} filter={null} onFilter={vi.fn()} sort="date"
          onSort={vi.fn()} view="cover" onView={vi.fn()} search="" onSearch={vi.fn()} />
      </MemoryRouter>,
    );
    const row = document.querySelector(".rr-chiprow");
    for (const [, e] of EMO_LIST) {
      expect(row.textContent).toContain(e.name);
    }
    expect(row.querySelectorAll("button.chip")).toHaveLength(EMO_LIST.length + 1);   // + "all"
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
  it("links to the collections tab on /me", () => {
    render(
      <MemoryRouter>
        <ReadingRoomFilterBar entries={[]} filter={null} onFilter={vi.fn()} sort="date"
          onSort={vi.fn()} view="cover" onView={vi.fn()} search="" onSearch={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: /collections/i })).toHaveAttribute("href", "/me?tab=lists");
  });
});
