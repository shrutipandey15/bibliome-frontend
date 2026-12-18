import { describe, expect, it } from "vitest";
import { entryHeading, packBody, unpackBody } from "./journalEntryBody";

describe("what's sealed inside a journal entry", () => {
  it("round-trips title, writing and book", () => {
    const body = { title: "Rain", text: "It rained.", book: { id: "42", title: "Stoner" } };
    expect(unpackBody(packBody(body))).toEqual(body);
  });

  it("reads an entry from before F as all prose", () => {
    expect(unpackBody("Just words.")).toEqual({ title: "", text: "Just words.", book: null });
    // Prose that happens to be JSON is still prose.
    const json = '{"text":"not an envelope"}';
    expect(unpackBody(json)).toEqual({ title: "", text: json, book: null });
  });

  it("calls an entry by its title, else its first line", () => {
    expect(entryHeading({ title: " Rain ", text: "x" })).toBe("Rain");
    expect(entryHeading({ title: "", text: "\n First line \nsecond" })).toBe("First line");
    expect(entryHeading({ title: "", text: "" })).toBe("Untitled");
  });
});
