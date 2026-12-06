import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { contrast } from "../services/contrast";

// The book page's text colours clear WCAG AA (4.5:1) on the surfaces they sit on,
// in both themes (spec 7). Brass text has its own page-local token because the
// light theme's --brass fails as text.
const here = dirname(fileURLToPath(import.meta.url));
const global = readFileSync(join(here, "global.css"), "utf8");
const page = readFileSync(join(here, "../pages/BookPage.css"), "utf8");
const dark = global.indexOf('[data-theme="dark"]');
const blocks = { light: global.slice(0, dark), dark: global.slice(dark) };
const tok = (block, name) => block.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`))[1];

const brassText = {
  light: page.match(/\.bk \{[^}]*--bk-brass-text:\s*(#[0-9a-fA-F]{6})/)[1],
  dark: page.match(/\[data-theme="dark"\] \.bk \{[^}]*--bk-brass-text:\s*(#[0-9a-fA-F]{6})/)[1],
};

describe.each(["light", "dark"])("%s theme", (theme) => {
  const b = blocks[theme];
  const surfaces = ["bg-page", "bg-card"].map((n) => tok(b, n));
  it.each(["ink", "ink-soft", "ink-quiet", "ink-faint"])("--%s", (name) => {
    for (const s of surfaces) expect(contrast(tok(b, name), s)).toBeGreaterThanOrEqual(4.5);
  });
  it("brass text", () => {
    for (const s of surfaces) expect(contrast(brassText[theme], s)).toBeGreaterThanOrEqual(4.5);
  });
  it("text on a filled brass pill or button", () => {
    expect(contrast(tok(b, "bg-card"), tok(b, "brass"))).toBeGreaterThanOrEqual(4.5);
  });
});
