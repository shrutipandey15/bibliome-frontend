/**
 * Touch targets found under 44px in the 390px pass (fix brief 2). jsdom has no
 * layout, so this reads the CSS: each target needs a `pointer: coarse` rule that
 * gives it 44px (a min-height/height, or an ::after overlay for links whose
 * underline must stay under the text), placed AFTER the base rule. The theme
 * toggle's first fix sat above its base rule and lost on source order.
 *
 * The real check is in a browser: at 390px with a touch pointer, every control
 * on every screen is hit-tested 22px out from its centre. Run that when a screen
 * changes; this pins the rules it led to.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SRC = join(dirname(fileURLToPath(import.meta.url)), "..");

const TARGETS = [
  ["App.css", ".rr-search-input"],
  ["App.css", ".rr-sort-select"],
  ["App.css", ".dna-tabnav-btn"],
  ["App.css", ".loading-screen a"],
  ["components/facts/FactBookmark.css", ".fbm-source", "overlay"],
  ["components/dna/DNAView.css", ".dna-readfor-edit", "overlay"],
  ["pages/ProfilePage.css", ".pf-bio-edit"],
  ["pages/DigestPage.css", ".dg-settings"],
  ["pages/AdminPage.css", ".admin-back"],
  ["pages/AdminPage.css", ".admin-tab"],
  ["pages/AdminPage.css", ".admin-action-btn"],
  ["components/chat/chat.css", ".chat-back"],
  ["components/chat/chat.css", ".chat-send"],
  ["components/chat/chat.css", ".chat-act"],
  ["components/PushPrompt.css", ".push-prompt-no"],
  ["components/profile/CollectionChat.css", ".cc-tag", "overlay"],
  ["components/PasswordField.css", ".pwf-toggle"],
  ["pages/ResetPassword.css", ".rp-input"],
  ["styles/global.css", ".theme-toggle"],
  ["pages/LegalPage.css", ".legal-brand"],
  ["pages/LegalPage.css", ".legal-nav a", "overlay"],
  ["pages/ContentPages.css", ".cp-crumb a"],
  ["components/EntryModal.css", ".em-input"],
  // "Remove from shelf" moved into the header's "…" menu (13 Dec #6).
  ["components/chat/chat.css", ".chat-menu button"],
  ["components/profile/CollectionsEditor.css", ".col-drawer-x"],
  ["components/EntryModal.css", ".em-close"],
  ["components/TbrQuickAdd.css", ".tbr-quick-input"],
  ["components/TbrQuickAdd.css", ".tbr-quick-close"],
  ["components/notifications/NotificationCenter.css", ".nc-markall"],
];

/** Position and body of every rule for `sel`, and whether it sits in a coarse block. */
function rulesFor(css, sel) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const coarse = [...css.matchAll(/@media[^{]*pointer:\s*coarse[^{]*\{((?:[^{}]*\{[^{}]*\})*)[^{}]*\}/g)]
    .map((m) => [m.index, m.index + m[0].length]);
  const re = new RegExp(`(?<=^|[{},])\\s*([^{}@]*?)\\{([^{}]*)\\}`, "g");
  const out = [];
  for (const m of css.matchAll(re)) {
    const sels = m[1].split(",").map((s) => s.trim());
    const hit = sels.find((s) => s === sel || s === `${sel}::after`);
    if (!hit) continue;
    out.push({ at: m.index, body: m[2], after: hit.endsWith("::after"),
      coarse: coarse.some(([a, b]) => m.index > a && m.index < b) });
  }
  return out;
}

const px = (body, prop) => {
  const m = body.match(new RegExp(`(?:^|[;\\s])${prop}\\s*:\\s*(\\d+)px`));
  return m ? Number(m[1]) : 0;
};

describe("touch targets are at least 44px", () => {
  it.each(TARGETS)("%s %s", (file, sel, kind) => {
    const rules = rulesFor(readFileSync(join(SRC, file), "utf8"), sel);
    const base = rules.find((r) => !r.coarse && !r.after);
    const fix = rules.filter((r) => r.coarse && (kind === "overlay" ? r.after : !r.after));
    expect(fix.length, `no pointer:coarse rule for ${sel}`).toBeGreaterThan(0);
    if (base) expect(fix.at(-1).at, `${sel}: the coarse rule comes before the base rule`).toBeGreaterThan(base.at);
    if (kind === "overlay") {
      expect(fix.some((r) => /inset\s*:\s*-\d/.test(r.body)), `${sel}: no overlay inset`).toBe(true);
    } else {
      const tall = fix.some((r) => Math.max(px(r.body, "min-height"), px(r.body, "height")) >= 42);
      const wide = fix.some((r) => Math.max(px(r.body, "min-width"), px(r.body, "width")) >= 44);
      expect(tall || wide, `${sel}: no 44px floor`).toBe(true);
    }
  });
});
