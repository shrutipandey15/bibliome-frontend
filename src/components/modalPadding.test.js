/**
 * `.modal-card` is only paper: no padding, so each sheet pads itself (Import,
 * Welcome, TBR...). "What do you read for?" is also embedded in Settings, where
 * the page pads it, and as a sheet it had none: its text ran into the edge of a
 * 390px screen (fix brief 2, 390px pass).
 *
 * For every component App.jsx opens in an `rr-modal-card`, the root element's
 * class must carry padding in that component's stylesheet.
 */
import { describe, it, expect } from "vitest";
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SRC = join(dirname(fileURLToPath(import.meta.url)), "..");
const app = readFileSync(join(SRC, "App.jsx"), "utf8");

// Every stylesheet: a component's rules may live in its parent's sheet.
function allCss(dir = SRC) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return allCss(p);
    return p.endsWith(".css") ? [readFileSync(p, "utf8").replace(/\/\*[\s\S]*?\*\//g, "")] : [];
  });
}
const CSS = allCss().join("\n");

describe("every sheet pads itself", () => {
  const opened = [...app.matchAll(/<Modal\b(?:(?!<\/Modal>)[\s\S])*?className="rr-modal-card"[\s\S]*?["}]\s*>\s*<(\w+)(?:\s+className="([\w-]+))?/g)]
    .map((m) => (/^[A-Z]/.test(m[1]) ? m[1] : `.${m[2]}`));
  const components = [...new Set(opened)];

  it("finds the sheets", () => expect(components.length).toBeGreaterThan(5));

  const padded = (css, cls) => [...css.matchAll(new RegExp(`(?<=^|[},])\\s*\\.${cls}(:not\\([^)]*\\))?\\s*\\{([^}]*)\\}`, "g"))]
    .some((m) => /(^|;|\s)padding\s*:/.test(m[2]));

  // Its two panels (.em-left, .em-right) each pad themselves.
  const PADDED_INSIDE = new Set(["EntryModal"]);

  it.each(components.filter((c) => !PADDED_INSIDE.has(c)))("%s pads its root", (name) => {
    if (name.startsWith(".")) {   // a sheet written inline in App.jsx
      expect(padded(CSS, name.slice(1)), `${name} has no padding`).toBe(true);
      return;
    }
    const imp = app.match(new RegExp(`import\\s+${name}\\b[^;]*?from\\s+["'](\\.[^"']+)["']`));
    expect(imp, `import of ${name}`).toBeTruthy();
    const path = [".jsx", "/index.jsx"].map((x) => join(SRC, imp[1] + x)).find(existsSync);
    // The root: the first element the default export returns.
    const jsx = readFileSync(path, "utf8").split("export default function")[1].replace(/\/\/.*$/gm, "");
    const root = jsx.match(/return\s*\(\s*<(?:\w+)[^>]*?className=\{?[`"]([\w-]+)/);
    expect(root, `${name}'s root class`).toBeTruthy();
    const cls = root[1];
    expect(padded(CSS, cls), `.${cls} has no padding`).toBe(true);
  });
});
