// No unread book shows an intensity, on any view (fix brief 2, #36).
//
// A want_to_read book can still carry one: shelved with feelings tagged, or a
// finished book moved back to To Read keeps its tags. Nobody has read it, so no
// view may print "7/10", fill a bar, or size a spine by it.
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import BookCard from "./BookCard";
import { SpineBook } from "./Shelf";
import { readingFigures, shownIntensity } from "../services/shelfFigures";

const feelings = [{ emotion_id: "grief", strength: 9 }];
const unread = { id: "t1", title: "Unread Tome", author: "A. Writer", status: "want_to_read", intensity: 9, emotions: feelings };
const read = { ...unread, id: "r1", title: "Read Tome", status: "finished" };
const spineHeight = (entry) => {
  const { unmount } = render(<SpineBook entry={entry} />);
  const h = screen.getByRole("button", { name: new RegExp(entry.title) }).style.height;
  unmount();
  return h;
};

describe("unread books carry no intensity on screen (#36)", () => {
  it("the helper gives one only for a book read", () => {
    expect(shownIntensity(unread)).toBeNull();
    expect(shownIntensity(read)).toBe(9);
    expect(shownIntensity({ ...read, intensity: null })).toBeNull();
  });

  it("card (shelf grid and the To Read pile): no n/10, empty bar", () => {
    const { container } = render(<BookCard entry={unread} />);
    expect(screen.queryByText(/\/10/)).toBeNull();
    expect(container.querySelector(".int-fill").style.width).toBe("0%");
  });

  it("card still shows a read book's intensity", () => {
    const { container } = render(<BookCard entry={read} />);
    expect(screen.getByText("9/10")).toBeInTheDocument();
    expect(container.querySelector(".int-fill").style.width).toBe("90%");
  });

  it("spine: an unread book stands at the height of a book with no intensity", () => {
    const untaggedRead = { ...read, id: "u1", title: "Untagged Tome", intensity: null, emotions: [] };
    expect(spineHeight(unread)).toBe(spineHeight(untaggedRead));
    expect(spineHeight(unread)).not.toBe(spineHeight(read));
  });

  it("/me and the shelf header average leave it out", () => {
    expect(readingFigures([unread, { ...read, intensity: 6 }]).avgIntensity).toBe(6);
  });
});
