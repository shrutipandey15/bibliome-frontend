// Readable text in a feeling's colour (fix brief #18).
//
// The feeling colours are the backend's (served by GET /emotions) and are chosen
// as colours, not as text: drawn as text, several fail WCAG AA — "haunted"
// #3D2B3D is under 2:1 on the dark page, the yellows are faint on cream. So
// anywhere a feeling's colour is used FOR TEXT it goes through `inkOf`, which
// keeps the hue and moves it toward black (light theme) or white (dark theme)
// just far enough to clear 4.5:1 on every surface of that theme. `light-dark()`
// picks the variant by the `color-scheme` each theme sets (styles/global.css).

// Every background feeling text can sit on, per theme (styles/global.css).
export const SURFACES = {
  light: ["#ece2cf", "#f6ecd6", "#faf2dd", "#fbf5e3", "#e3d6bd", "#fffdf6"],
  dark: ["#0c0805", "#14100a", "#1b160e", "#1a140c", "#080604", "#221b12"],
};
const AA = 4.5;

const rgb = (hex) => {
  const h = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
};
const toHex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const lum = (hex) => {
  const [r, g, b] = rgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export function contrast(a, b) {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// A chip fills itself with 8% of its feeling's colour (.chip in styles/global.css),
// so its text has to clear AA on that tint too, not only on the bare surface.
export const CHIP_TINT = 0.08;
const tint = (hex, bg, a) => toHex(rgb(hex).map((v, i) => v * a + rgb(bg)[i] * (1 - a)));

/** The colour, moved toward black or white only as far as AA on every `surfaces`
 *  and on every surface under a chip's tint of the colour. */
export function readable(hex, surfaces) {
  const toward = lum(surfaces[0]) > 0.5 ? [0, 0, 0] : [255, 255, 255];
  const from = rgb(hex);
  const under = surfaces.flatMap((bg) => [bg, tint(hex, bg, CHIP_TINT)]);
  for (let t = 0; t <= 1.0001; t += 0.02) {
    const c = toHex(from.map((v, i) => v + (toward[i] - v) * t));
    if (under.every((bg) => contrast(c, bg) >= AA)) return c;
  }
  return toHex(toward);
}

const memo = new Map();
/** CSS colour for text in a feeling's colour, readable in either theme. */
export function inkOf(color) {
  if (!color || !/^#[0-9a-f]{6}$/i.test(color)) return color;
  if (!memo.has(color)) {
    memo.set(color, `light-dark(${readable(color, SURFACES.light)}, ${readable(color, SURFACES.dark)})`);
  }
  return memo.get(color);
}

/** Inline style for a feeling chip: the colour itself, and its readable ink. */
export const chipStyle = (color) => ({ "--chip-c": color, "--chip-ink": inkOf(color) });
