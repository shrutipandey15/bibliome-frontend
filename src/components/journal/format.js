export function countWords(text) {
  const t = (text || "").trim();
  return t ? t.split(/\s+/).length : 0;
}

const local = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export const longDate = (iso) =>
  local(iso).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

export const dayHeading = (iso) =>
  local(iso).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });

export const monthHeading = (iso) =>
  local(iso).toLocaleDateString(undefined, { month: "long", year: "numeric" });

export const timeOf = (ts) =>
  ts ? new Date(ts).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) : "";
