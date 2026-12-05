/**
 * Every page is a lazy route with its own stylesheet, which loads only with that
 * page. A page that borrows a class defined only in ANOTHER page's stylesheet is
 * styled only if the reader happened to open that page first.
 *
 * The digest's weekly question form used Settings' `.set-input`: opened from a
 * notification it rendered as bare 14px browser controls, 19px tall, which iOS
 * also zooms into on focus (fix brief 2, 390px pass).
 */
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PAGES = dirname(fileURLToPath(import.meta.url));
const read = (f) => readFileSync(join(PAGES, f), "utf8");

function definedClasses(css) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const out = new Set();
  for (const [, sel] of css.matchAll(/([^{}]+)\{/g)) {
    for (const [, c] of sel.matchAll(/\.([a-zA-Z][\w-]*)/g)) out.add(c);
  }
  return out;
}

function usedClasses(jsx) {
  const out = new Set();
  for (const [, a, b] of jsx.matchAll(/className=(?:"([^"]*)"|\{`([^`]*)`\})/g)) {
    for (const c of (a ?? b).replace(/\$\{[^}]*\}/g, " ").split(/\s+/)) if (c) out.add(c);
  }
  return out;
}

describe("a page's classes don't depend on which page was opened first", () => {
  it("no page uses a class defined only in another page's stylesheet", () => {
    const sheets = readdirSync(PAGES).filter((f) => f.endsWith(".css"));
    const owner = new Map(); // class -> stylesheets that define it
    for (const s of sheets) for (const c of definedClasses(read(s))) {
      owner.set(c, [...(owner.get(c) || []), s]);
    }
    // Loaded at boot (main.jsx, App.jsx), so a page may refine these freely.
    const boot = new Set(["../styles/global.css", "../App.css"].flatMap((f) => [...definedClasses(read(f))]));
    const bad = [];
    for (const page of readdirSync(PAGES).filter((f) => f.endsWith(".jsx") && !f.includes(".test."))) {
      const jsx = read(page);
      const mine = [...jsx.matchAll(/import\s+["']\.\/([\w.]+\.css)["']/g)].map((m) => m[1]);
      for (const c of usedClasses(jsx)) {
        const defs = owner.get(c);
        if (defs && !boot.has(c) && !defs.some((s) => mine.includes(s))) bad.push(`${page}: .${c} lives in ${defs.join(", ")}`);
      }
    }
    expect(bad).toEqual([]);
  });
});
