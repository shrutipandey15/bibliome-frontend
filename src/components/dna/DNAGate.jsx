import { MIN_BOOKS } from "./constants";

/**
 * The honest empty state, shown below the data gate. [F7.1]
 *
 * This is NOT a failure screen — it is anticipation, and the most trustworthy
 * thing the product ever says. We show the real count and the real requirement,
 * and NEVER fabricate an insight at low n. When the backend supplies its own
 * server-authored `message`, we lead with that; otherwise we render an honest
 * fallback from the count.
 */
const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven"];
const spell = (n) => (n >= 0 && n < WORDS.length ? WORDS[n] : String(n));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export default function DNAGate({ bookCount = 0, minBooks = MIN_BOOKS, message, firstFeelings = [] }) {
  // `bookCount` is books WITH A FEELING — what the mirror counts (G). Untagged
  // and imported books don't move it, so the words say so.
  const remaining = Math.max(1, minBooks - bookCount);
  const bookWord = bookCount === 1 ? "book" : "books";

  return (
    <section className="dna-gate" aria-labelledby="dna-gate-title">
      <h1 id="dna-gate-title" className="dna-gate-head">
        {cap(spell(bookCount))} {bookWord} with a feeling.
      </h1>
      <p className="dna-gate-promise">
        {message || `The mirror needs ${spell(minBooks)} before it can say anything true about you. (Your raw counts are below — those work from book one.)`}
      </p>
      <p className="dna-gate-sub">
        {cap(spell(remaining))} more {remaining === 1 ? "book" : "books"} with a feeling and it begins.
      </p>
      {/* From three books: the feelings that come up most, counted, never an
          archetype. Below five the engine abstains, and a label this early
          would be a guess (G). */}
      {firstFeelings.length > 0 && (
        <p className="dna-gate-sub dna-gate-early">
          So far, what comes up most on your shelf: {list(firstFeelings.map((f) => f.label))}. Early, and it will move.
        </p>
      )}
      {/* A quiet promise, not a lockout — no countdown, no progress-urgency. */}
      <div className="dna-gate-note">
        Nothing here is invented. When there's enough to say something only true of
        <em> you</em>, it will appear — and not a book sooner.
      </div>
    </section>
  );
}

function list(xs) {
  return xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
}
