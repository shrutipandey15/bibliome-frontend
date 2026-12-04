// Fix brief #18: "haunted" (#3D2B3D) was dark purple on the dark page, selected
// or not. Every feeling colour that is drawn as text must clear WCAG AA (4.5:1)
// on every surface of both themes.
import { describe, it, expect } from "vitest";
import { EMO_LIST } from "./emotions";
import { contrast, inkOf, readable, SURFACES } from "./contrast";

const inks = (css) => /light-dark\((#[0-9a-f]{6}), (#[0-9a-f]{6})\)/i.exec(css).slice(1);

describe("feeling colours as text", () => {
  it("the raw colours do fail AA somewhere — haunted on the dark page among them", () => {
    expect(contrast("#3D2B3D", SURFACES.dark[0])).toBeLessThan(2);
    const failing = EMO_LIST.filter(([, e]) =>
      [...SURFACES.light, ...SURFACES.dark].some((bg) => contrast(e.color, bg) < 4.5));
    expect(failing.length).toBeGreaterThan(0);
  });

  it("every feeling's ink clears 4.5:1 on every surface of both themes", () => {
    for (const [id, e] of EMO_LIST) {
      const [light, dark] = inks(inkOf(e.color));
      for (const bg of SURFACES.light) expect(contrast(light, bg), `${id} light on ${bg}`).toBeGreaterThanOrEqual(4.5);
      for (const bg of SURFACES.dark) expect(contrast(dark, bg), `${id} dark on ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("leaves a colour that already passes alone", () => {
    expect(readable("#1a140e", SURFACES.light)).toBe("#1a140e");
  });
});
