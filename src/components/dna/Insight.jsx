/**
 * A single insight. [F7.2 / F7.5]
 *
 * Voice: the prose comes verbatim from hand-written backend templates filled with
 * hard data — we render `text`, we never generate or decorate it. Every insight
 * shows its BASIS ("from N books", where N is `insight.n`); the receipts are what
 * make the verdict believable. The headline insight (highest surprise) is rendered
 * larger, but it is the same shape — no special copy.
 */
// Which books `n` counts (the backend's GATE_POPULATION): said outright, so
// "from 27 books" can't read as a miscount beside "29 volumes" (UI brief).
export const BASIS = {
  arc: "finished through the three-beat flow",
  dnf_reason: "set down with a reason",
};

/** "27|with feelings logged": two insights with the same key share one basis line. */
export const basisKey = (i) => `${i?.n}|${BASIS[i?.category] || "with feelings logged"}`;

// `showBasis` false drops "from N books…" when the headline already said it
// (handoff §5: once only); "you told me" still shows.
export default function Insight({ insight, headline = false, statedFor = [], showBasis = true }) {
  if (!insight) return null;
  const n = insight.n;
  // The headline also names what the reader SAID they read for, because the
  // strongest insight class is the contradiction between that and the shelf —
  // showing both halves is what makes the claim checkable rather than clever.
  // Only passed where it's the point: the headline, or the contradiction.
  const stated = statedFor.length > 0 ? statedFor.join(", ") : null;
  return (
    <div className={`insight ${headline ? "insight--headline" : ""}`}>
      <p className="insight-text">{insight.text}</p>
      {((n != null && showBasis) || stated) && (
        <div className="insight-foot">
          <span className="insight-basis">
            {n != null && showBasis && <>from {n} {n === 1 ? "book" : "books"} {BASIS[insight.category] || "with feelings logged"}</>}
            {stated && `${n != null && showBasis ? " · " : ""}you told me: ${stated}`}
          </span>
        </div>
      )}
    </div>
  );
}
