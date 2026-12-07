import { describe, it, expect } from "vitest";
import { fullDate, feedDate } from "./dates";

describe("dates (ui brief 2.3)", () => {
  it("formats a bare date without a timezone shift", () => {
    expect(fullDate("2026-12-05")).toBe("5 Dec 2026");
    expect(fullDate("")).toBe("");
    expect(fullDate("nonsense")).toBe("");
  });
  it("is relative under a week, then the full date", () => {
    const now = new Date(2026, 11, 10, 12, 0).getTime();
    const ago = (ms) => new Date(now - ms).toISOString();
    expect(feedDate(ago(20e3), now)).toBe("just now");
    expect(feedDate(ago(5 * 60e3), now)).toBe("5 min ago");
    expect(feedDate(ago(60 * 60e3), now)).toBe("1 hour ago");
    expect(feedDate(ago(2 * 86400e3), now)).toBe("2 days ago");
    expect(feedDate(new Date(2026, 11, 1, 12).toISOString(), now)).toBe("1 Dec 2026");
  });
});
