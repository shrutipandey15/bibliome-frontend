import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import Moments from "./Moments";

// Fix brief #8: a book with no read date has a moment with no date — it must
// not render (or crash on) the day it was logged.
describe("Moments", () => {
  it("prints a moment on an undated book without a date", () => {
    const { container } = render(<Moments moments={[
      { kind: "first", emotion: "awe", entry_id: "u", title: "Undated", date: null },
    ]} />);
    expect(screen.getByText("Undated")).toBeInTheDocument();
    expect(container.querySelector(".dna-moment-date")).toBeNull();
  });

  it("still dates a moment that has a read date", () => {
    render(<Moments moments={[
      { kind: "first", emotion: "awe", entry_id: "v", title: "Dated", date: "2026-04-02" },
    ]} />);
    expect(screen.getByText("2 Apr 2026")).toBeInTheDocument();
  });
});
