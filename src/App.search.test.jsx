// Shelf search (fix brief 2, #34/#35): accents, case, and what a search that
// finds nothing says.
import { describe, it, expect, vi } from "vitest";
import { useState } from "react";
import { render as rtlRender, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
// The stacks carry the Collections link, so they render inside a router.
const render = (ui, o) => rtlRender(ui, { wrapper: MemoryRouter, ...o });
import userEvent from "@testing-library/user-event";
import { filterShelf, ReadingRoomStacks } from "./App";

const shelf = [
  { id: "1", status: "finished", title: "Cien años de soledad", author: "Gabriel García Márquez" },
  { id: "2", status: "finished", title: "Kafka on the Shore", author: "Haruki Murakami" },
  { id: "3", status: "finished", title: "Either/Or", author: "Søren Kierkegaard" },
  { id: "4", status: "want_to_read", title: "The Guest List", author: "Lucy Foley" },
  { id: "5", status: "finished", title: "गोदान", author: "प्रेमचंद" },
  { id: "6", status: "finished", title: "The Forty Rules of Love", author: "Elif Şafak" },
];
const ids = (query) => filterShelf(shelf, { query }).map((e) => e.id);

describe("shelf search matches the way people type", () => {
  it("finds an accented name typed without its accents", () => {
    expect(ids("garcia marquez")).toEqual(["1"]);
    expect(ids("anos de soledad")).toEqual(["1"]);
    expect(ids("soren")).toEqual(["3"]);
    expect(ids("safak")).toEqual(["6"]);     // the report's case (#35)
    expect(ids("şafak")).toEqual(["6"]);
  });

  it("finds a plain name typed with accents", () => {
    expect(ids("Murakámi")).toEqual(["2"]);
  });

  it("ignores case either way", () => {
    expect(ids("KAFKA on THE shore")).toEqual(["2"]);
    expect(ids("gUEST")).toEqual(["4"]);
  });

  it("keeps non-Latin titles searchable, and only matching ones", () => {
    expect(ids("गोदान")).toEqual(["5"]);
    expect(ids("प्रेमचंद")).toEqual(["5"]);
  });

  it("matches nothing for a query nothing contains", () => {
    expect(ids("zzqx")).toEqual([]);
  });
});

describe("a search that finds nothing says so", () => {
  const props = { view: "cover", onBookClick: vi.fn(), totalCount: 4, pileTotal: 1 };

  it("does not tell a reader with books that they have read nothing", () => {
    render(<ReadingRoomStacks {...props} readEntries={[]} pileEntries={[]} filtering="zzqx" />);
    expect(screen.queryByText(/Nothing read yet/)).toBeNull();
    expect(screen.getByText(/Nothing on the shelf matches “zzqx”/)).toBeInTheDocument();
  });

  it("the report's case: \"acotar\" on a shelf without it (#34)", () => {
    render(<ReadingRoomStacks {...props} readEntries={filterShelf(shelf, { query: "acotar" })} pileEntries={[]} filtering="acotar" />);
    expect(screen.getByText(/Nothing on the shelf matches “acotar”/)).toBeInTheDocument();
  });

  it("points to the other stack when the match is there", async () => {
    const pile = filterShelf(shelf, { query: "guest" }).filter((e) => e.status === "want_to_read");
    // The tab lives with the page now (it is switched from the filter row).
    function Page() {
      const [tab, setTab] = useState("read");
      return <ReadingRoomStacks {...props} readEntries={[]} pileEntries={pile} filtering="guest" tab={tab} setTab={setTab} />;
    }
    render(<Page />);
    await userEvent.click(screen.getByRole("button", { name: /1 in Want to read/ }));
    expect(screen.getAllByText("The Guest List").length).toBeGreaterThan(0);
  });

  it("still shows the empty-shelf line when nothing is filtered", () => {
    render(<ReadingRoomStacks {...props} totalCount={0} readEntries={[]} pileEntries={[]} filtering={null} />);
    expect(screen.getByText(/Nothing read yet/)).toBeInTheDocument();
  });
});

describe("alphabetical sort ignores a leading article (#40)", () => {
  it("files The Bell Jar under B, before Rhythm of War", () => {
    const books = [
      { id: "r", status: "finished", title: "Rhythm of War" },
      { id: "b", status: "finished", title: "The Bell Jar" },
      { id: "a", status: "finished", title: "An Absolutely Remarkable Thing" },
      { id: "c", status: "finished", title: "A Court of Thorns and Roses" },
      { id: "t", status: "finished", title: "Theory of Bastards" },
    ];
    expect(filterShelf(books, { sort: "title" }).map((e) => e.title)).toEqual([
      "An Absolutely Remarkable Thing", "The Bell Jar", "A Court of Thorns and Roses",
      "Rhythm of War", "Theory of Bastards",
    ]);
  });

  it("puts 2 before 10 in titles with numbers (found in the desktop check)", () => {
    const books = ["Catch-22", "1984", "Book 10", "Book 2", "2001: A Space Odyssey"]
      .map((title, i) => ({ id: String(i), status: "finished", title }));
    expect(filterShelf(books, { sort: "title" }).map((e) => e.title)).toEqual([
      "1984", "2001: A Space Odyssey", "Book 2", "Book 10", "Catch-22",
    ]);
  });
});
