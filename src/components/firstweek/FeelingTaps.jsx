import { useMemo } from "react";
import { getEmotionFamilies } from "../../services/emotions";
import { chipStyle } from "../../services/contrast";
import "./firstweek.css";

// Two taps (G, Shruti 19 Dec): one tap is the feeling at the form's own default
// strength, a second says it landed hard, a third takes it off. No invented
// middle value: "strongly" is the reader's answer, not ours.
export const FELT = 6;      // = EntryModal's DEFAULT_STRENGTH
export const STRONG = 9;

export function nextStrength(current) {
  if (!current) return FELT;
  return current < STRONG ? STRONG : null;
}

/** `value`: [{ emotion_id, strength }]. Every feeling shown at once, by family,
 *  because the deck asks the same question many times in a row. */
export default function FeelingTaps({ value, onChange }) {
  const families = useMemo(() => getEmotionFamilies(), []);
  const strengthOf = (slug) => value.find((e) => e.emotion_id === slug)?.strength;
  const tap = (slug) => {
    const next = nextStrength(strengthOf(slug));
    const rest = value.filter((e) => e.emotion_id !== slug);
    onChange(next ? [...rest, { emotion_id: slug, strength: next }] : rest);
  };
  return (
    <div className="fw-taps" role="group" aria-label="Feelings">
      {families.map(({ family, emotions }) => (
        <div key={family} className="fw-taps-family">
          <span className="fw-taps-name">{family}</span>
          <div className="fw-taps-row">
            {emotions.map(([slug, e]) => {
              const s = strengthOf(slug);
              const strong = s >= STRONG;
              return (
                <button
                  key={slug}
                  type="button"
                  className={`chip${s ? " active" : ""}${strong ? " fw-strong" : ""}`}
                  style={chipStyle(e.color)}
                  aria-pressed={!!s}
                  aria-label={`${e.label}${s ? (strong ? ", strongly" : ", chosen") : ""}`}
                  onClick={() => tap(slug)}
                >
                  {e.label}{strong && <span className="fw-strong-mark"> · strongly</span>}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <p className="fw-fine">Tap once for a feeling, again if it hit hard.</p>
    </div>
  );
}
