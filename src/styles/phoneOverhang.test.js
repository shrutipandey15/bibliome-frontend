/**
 * A glow drawn as a pseudo-element that hangs a percentage past its column
 * (`left: -6%; right: -6%`) reaches past the screen on a phone, where the column
 * runs edge to edge, and the whole page scrolls sideways. The letters page
 * (ResonancePage) had it fixed; the collection discussion room copied the glow
 * without the fix and was 8px wider than a 390px screen (fix brief 2, 390px pass).
 *
 * jsdom has no layout, so this reads the CSS: every such overhang needs a
 * phone-width rule (max-width media query) pulling the same selector back in.
 */
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const SRC = join(dirname(fileURLToPath(import.meta.url)), "..");

function cssFiles(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? cssFiles(p) : p.endsWith(".css") ? [p] : [];
  });
}

const OVERHANG = /(?:^|[;{\s])(left|right)\s*:\s*-\d*\.?\d+%/;

/** [{selector, body, phone}] for every rule, phone = inside a max-width @media. */
function rules(css) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const out = [];
  const re = /(@media[^{]*max-width[^{]*)\{((?:[^{}]*\{[^{}]*\})*)[^{}]*\}|([^{}@]+)\{([^{}]*)\}/g;
  for (let m; (m = re.exec(css)); ) {
    if (m[1]) {
      for (const [, sel, body] of m[2].matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        out.push({ selector: sel.trim(), body, phone: true });
      }
    } else out.push({ selector: m[3].trim(), body: m[4], phone: false });
  }
  return out;
}

describe("no glow hangs past the screen on a phone", () => {
  it("every percentage overhang on a pseudo-element is pulled in at phone width", () => {
    const bad = [];
    for (const file of cssFiles(SRC)) {
      const all = rules(readFileSync(file, "utf8"));
      for (const r of all) {
        if (r.phone || !/::?(before|after)/.test(r.selector) || !OVERHANG.test(r.body)) continue;
        const sides = [...r.body.matchAll(/(?:^|[;{\s])(left|right)\s*:\s*-\d*\.?\d+%/g)].map((m) => m[1]);
        const pulled = (side) => all.some((p) => p.phone
          && p.selector.split(",").map((s) => s.trim()).includes(r.selector)
          && new RegExp(`(?:^|[;{\\s])${side}\\s*:\\s*(0|\\d)`).test(p.body));
        for (const side of sides) {
          if (!pulled(side)) bad.push(`${relative(SRC, file)}  ${r.selector}  ${side}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });
});
