import { describe, it, expect } from "vitest";
import { cellAlpha } from "./Panels";

// UI brief: the heatmap's legend and cells share one mapping — stronger is
// deeper, and a 1/10 is still visible.
describe("heatmap intensity scale", () => {
  it("rises with intensity from a visible floor to full", () => {
    const a = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(cellAlpha);
    expect(a[0]).toBe(30);
    expect(a[9]).toBe(100);
    a.slice(1).forEach((v, i) => expect(v).toBeGreaterThan(a[i]));
  });
});
