import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Moments from "./Moments";

// Titles link to the book page, so the rows need a router.
const inRouter = (ui) => <MemoryRouter>{ui}</MemoryRouter>;

// Fix brief #8: a book with no read date has a moment with no date — it must
// not render (or crash on) the day it was logged.
describe("Moments", () => {
  it("prints a moment on an undated book without a date", () => {
    const { container } = render(inRouter(<Moments moments={[
      { kind: "first", emotion: "awe", entry_id: "u", title: "Undated", date: null },
    ]} />));
    expect(screen.getByText("Undated")).toBeInTheDocument();
    expect(container.querySelector(".dna-moment-date")).toBeNull();
  });

  it("still dates a moment that has a read date", () => {
    render(inRouter(<Moments moments={[
      { kind: "first", emotion: "awe", entry_id: "v", title: "Dated", date: "2026-04-02" },
    ]} />));
    expect(screen.getByText("2 Apr 2026")).toBeInTheDocument();
  });

  it("links a moment's book to its page", () => {
    render(inRouter(<Moments moments={[
      { kind: "first", emotion: "awe", entry_id: "v", title: "Dated", date: "2026-04-02" },
    ]} />));
    expect(screen.getByRole("link", { name: "Dated" })).toHaveAttribute("href", "/book/v");
  });
});
