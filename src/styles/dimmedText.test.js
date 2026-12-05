// Dimmed text is still readable (fix brief 2, #38/#44; extends #18).
//
// #18 checked the feeling colours drawn as text. The same failure hid in the
// app's own quiet styles: "--ink-ghost" (1.64:1 on Vellum, 2.56:1 on Lamplight)
// was the colour of an Echo's second feeling, "No replies…", DNA's "never
// recorded" rows and ~25 other lines, and text faded with `opacity` lost the
// rest of its contrast. This reads every stylesheet and checks every rule whose
// text is dimmed — a dimmed ink token, a translucent colour, or opacity below 1
// — against every surface of both themes, at WCAG AA (4.5:1).
//
// Not checked here: full-strength accents (brass, oxblood) — not dimmed, and
// listed for a design decision in the brief's report.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { contrast, SURFACES } from "../services/contrast";

const SRC = join(dirname(fileURLToPath(import.meta.url)), "..");
const AA = 4.5;

// Rules that dim something that isn't text, or text WCAG exempts. Each says why.
// A new dimmed rule fails until it is readable or listed here with a reason.
const NOT_TEXT = {
  "App.css .rr-fab.is-hidden": "opacity 0: hidden, not dim",
  "components/notifications/NotificationCenter.css .nc-item-go": "opacity 0 until hover/focus, which sets 1",
  "components/profile/CollectionChat.css .cc-msg-del": "opacity 0 until hover/focus, which sets 1",
  "components/card/ShareSheet.css .share-format input": "visually hidden radio; the label is the control",
  "components/EntryModal.css .em-emo-row-tap .swatch": "colour swatch",
  "components/ErrorBoundary.css .eb-glyph": "decorative glyph, aria-hidden",
  "components/FinishFlow.css .ff-dot.done": "progress dot",
  "components/Panels.css .hm-blind-dot": "heatmap dot",
  "components/Panels.css .hmc-head": "heatmap colour bar",
  "components/Panels.css .st-most-circle": "decorative circle behind the figure",
  "components/dna/DNAView.css .dna-contradiction-frame": "decorative frame",
  "components/dna/DNAView.css .evo-spark-bar": "sparkline bar",
  "components/dna/DNAView.css .dna-gate-glyph": "decorative glyph, aria-hidden",
  "components/journal/journal.css .jr-sheet::before": "paper texture",
  "pages/DigestPage.css .dg-art-blur-glyph": "blurred cover art",
  "pages/EchoesPage.css .ep-notice-glyph": "decorative glyph, aria-hidden",
  "pages/JoinCollectionPage.css .join-glyph": "decorative glyph",
  "pages/ProfilePage.css .pf-open-cover--none": "cover placeholder block",
  "pages/ProfilePage.css .pf-shelf-cover--none": "cover placeholder block",
  "pages/ResonancePage.css .rm-emo-bar.theirs": "bar in a chart",
  "pages/LandingPage.css .lrr-arch-glyph": "decorative glyph behind the card",
  "pages/LandingPage.css .lrr-stickycta": "opacity 0 until the reader scrolls, then 1",
  "App.css .rr-stacks-title-sep": "the slash between the two shelf titles, aria-hidden",
  "components/dna/DNAView.css .evo-comp-leader": "dotted leader line",
  "pages/DigestPage.css .dg-cover::after": "paper grain",
  "pages/EchoesPage.css .ep-rail-write-mark": "glyph inside a labelled button, aria-hidden",
  "styles/global.css .book-cover .cf-glyph": "watermark glyph",
  "styles/global.css .book-spine .spine-mark": "spine ornament",
  "styles/global.css .shelf-plank::before": "shelf texture",
  "styles/global.css .chat-image-hint": "over a photo, on its own dark scrim; a photo can't be computed",
  "pages/ResonancePage.css .rp-empty-glyph": "decorative glyph, aria-hidden",
  "styles/global.css .pending-image.is-sending": "image being uploaded",
  "components/echo/EchoCard.css .eco-act-mark": "glyph beside a labelled action",
  "pages/ResetPassword.css .rp-col.dim": "illustration column",
};

// Rules whose text sits on a background of their own rather than the page.
const OWN_SURFACE = {
  // The sign-in page's walnut panel (--walnut / --walnut-mid in each theme).
  "pages/AuthPage.css": { selector: /^\.auth-rr-(dek|foot)$/, surfaces: { light: ["#2e1a0c", "#4a2c17"], dark: ["#1a0d04", "#2a1707"] } },
};

// OPEN, not exempt: text on a book's own feeling colour (spine, cover fallback,
// the book form's left panel, Resonance's book plate). Cream text there fails AA
// on most of the 21 feeling colours even at full strength (joy's spine title is
// 1.8:1), so fixing the opacity alone would change nothing. Choosing the text
// colour per spine is a design decision, written up in fix brief 2's report.
// Pinned: this list may only shrink.
const OPEN = new Set([
  "styles/global.css .book-spine",
  "styles/global.css .book-spine .spine-author",
  "styles/global.css .book-cover .cf-author",
  "pages/ResonancePage.css .rm-plate-author",
  "components/EntryModal.css .em-left-eyebrow",
  "components/EntryModal.css .em-left-author",
  "components/EntryModal.css .em-left-int-label",
  "components/EntryModal.css .em-left-int-of",
  "components/EntryModal.css .em-left-int-word",
  "pages/LandingPage.css .lrr-arch-no",           // on the archetype's colour band
]);

// Custom properties set from inkOf (services/contrast.js): readable by
// construction, and checked colour by colour in services/contrast.test.js.
const INK_OF = new Set(["tag-ink", "chip-ink"]);

const files = [];
const walk = (d) => readdirSync(d).forEach((f) => {
  const p = join(d, f);
  if (statSync(p).isDirectory()) walk(p);
  else if (p.endsWith(".css")) files.push(p);
});
walk(SRC);

const global = readFileSync(join(SRC, "styles/global.css"), "utf8");
const darkAt = global.indexOf('[data-theme="dark"]');
const tokens = (css) => Object.fromEntries(
  [...css.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\b/g)].map((m) => [m[1], m[2]]));
const TOKENS = { light: tokens(global.slice(0, darkAt)) };
TOKENS.dark = { ...TOKENS.light, ...tokens(global.slice(darkAt)) };

const DIMMED = /var\(--ink-(quiet|faint|ghost)\b|rgba\(|color-mix\([^;]*transparent/;
const declared = (body, prop) => (new RegExp(`(?:^|[;{\\s])${prop}:\\s*([^;]+)`).exec(body) || [])[1]?.trim();

function dimmedRules() {
  const out = [];
  for (const f of files) {
    const css = readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const sel = m[1].trim().split("\n").pop().trim();
      if (/^(from|to|\d+%)/.test(sel) || /disabled/.test(sel)) continue;   // keyframes; disabled is exempt (WCAG 1.4.3)
      // Gradient-clipped text (`background-clip: text`) is transparent by design.
      const raw = declared(m[2], "color")?.replace(/\s*!important$/, "");
      const color = raw === "transparent" && /background-clip:\s*text/.test(m[2]) ? undefined : raw;
      const opacity = parseFloat(declared(m[2], "opacity") ?? "1");
      if (opacity < 1 || (color && DIMMED.test(color))) out.push({ file: relative(SRC, f), sel, color, opacity });
    }
  }
  return out;
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const over = (fg, alpha, bg) => hex(rgb(fg).map((v, i) => v * alpha + rgb(bg)[i] * (1 - alpha)));

// The colour a rule's text is drawn in, per theme, as [hex, alpha] — or a reason it can't be read.
function ink(color, theme) {
  if (!color) return { why: "dims text whose colour it doesn't set; set the colour instead of opacity" };
  const v = /^var\(--([a-z0-9-]+)(?:,\s*(.+))?\)$/.exec(color);
  if (v && TOKENS[theme][v[1]]) return { hex: TOKENS[theme][v[1]], alpha: 1 };
  if (v && INK_OF.has(v[1])) return v[2] ? ink(v[2], theme) : { readable: true };
  if (/^#[0-9a-f]{6}$/i.test(color)) return { hex: color, alpha: 1 };
  const a = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([0-9.]+)\)$/.exec(color);
  if (a) return { hex: hex(a.slice(1, 4).map(Number)), alpha: Number(a[4]) };
  return { why: `colour "${color}" can't be checked; use a token` };
}

describe("dimmed text clears WCAG AA in both themes (#38/#44)", () => {
  const rules = dimmedRules();

  it("finds the dimmed rules (the scan isn't vacuous)", () => {
    expect(rules.length).toBeGreaterThan(50);
  });

  it("--ink-ghost is never a text colour", () => {
    const ghost = rules.filter((r) => /var\(--ink-ghost\)/.test(r.color || "")).map((r) => `${r.file} ${r.sel}`);
    expect(ghost).toEqual([]);
  });

  it("every dimmed text rule is readable on every surface", () => {
    const failures = [];
    for (const r of rules) {
      const key = `${r.file} ${r.sel}`;
      if (NOT_TEXT[key] || OPEN.has(key)) continue;
      const own = OWN_SURFACE[r.file];
      for (const theme of ["light", "dark"]) {
        const c = ink(r.color, theme);
        if (c.why) { failures.push(`${key}: ${c.why}`); break; }
        if (c.readable) continue;
        const surfaces = own && own.selector.test(r.sel) ? own.surfaces[theme] : SURFACES[theme];
        const worst = Math.min(...surfaces.map((bg) => contrast(over(c.hex, c.alpha * r.opacity, bg), bg)));
        if (worst < AA) failures.push(`${key} [${theme}] ${worst.toFixed(2)}:1`);
      }
    }
    expect(failures).toEqual([]);
  });

  it("every exemption and open item still names a rule that exists", () => {
    const keys = new Set(rules.map((r) => `${r.file} ${r.sel}`));
    expect([...Object.keys(NOT_TEXT), ...OPEN].filter((k) => !keys.has(k))).toEqual([]);
  });
});

// The other half of #38: a feeling's colour drawn as text in a style attribute.
// An Echo's feeling ("catharsis", 1.74:1 on Vellum) skipped inkOf this way.
describe("inline feeling colours as text go through inkOf", () => {
  const jsx = [];
  const walkJsx = (d) => readdirSync(d).forEach((f) => {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walkJsx(p);
    else if (p.endsWith(".jsx") && !p.includes(".test.")) jsx.push(p);
  });
  walkJsx(SRC);
  // Colours that aren't a feeling's: tokens, or values already passed through inkOf.
  const SAFE = /^(inkOf\(|"var\(--|'var\(--|s\.color \|\| "var\(--ink\)"$)/;
  // Exact attribute values, so an exemption can't cover anything else in the file.
  const NOT_FEELINGS = {
    "pages/AuthPage.jsx: color: strength.color": "password-strength accents, listed with the brass/oxblood findings",
    'pages/LandingPage.jsx: color: it.x ? "var(--ink-faint)" : "var(--brass)"': "tokens, not a feeling",
    // OPEN, same decision as the spines: numerals on feeling-coloured heatmap cells.
    'components/Panels.jsx: color: v >= 6 ? "rgba(255': "OPEN: numerals on feeling-coloured cells",
  };

  it("no raw colour is used as an inline text colour", () => {
    const raw = [];
    for (const p of jsx) {
      const file = relative(SRC, p);
      const src = readFileSync(p, "utf8");
      for (const m of src.matchAll(/style=\{\{([^}]*(?:\}[^}])*[^}]*)\}\}/g)) {
        // `color` as a key (or shorthand), not `em.color` inside another value.
        for (const c of m[1].matchAll(/(?:^|,)\s*color\s*(?::\s*([^,]+?))?\s*(?=,|$)/g)) {
          const value = (c[1] || "color").trim();
          const key = `${file}: color: ${value}`;
          if (!SAFE.test(value) && !NOT_FEELINGS[key]) raw.push(key);
        }
      }
    }
    expect(raw).toEqual([]);
  });
});
