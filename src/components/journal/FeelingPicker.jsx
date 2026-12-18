import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { getEmotionFamilies } from "../../services/emotions";

/**
 * Optional feelings on an entry, never prompted (VISION §6: tagging is never a
 * gate). The twenty-one feelings arrive collapsed into their six families.
 * Twenty-one options at once is a menu; five is a question.
 *
 * These go to the server in plaintext, the deliberate half of the split
 * (contract §2): DNA runs on tags, never on prose. The editor says so beside
 * the picker.
 */
export default function FamilyPicker({ selected, onToggle }) {
  const families = useMemo(() => getEmotionFamilies(), []);
  const [open, setOpen] = useState(null);

  return (
    <div className="jr-families">
      {families.map(({ family, emotions }) => {
        const isOpen = open === family;
        const chosen = emotions.filter(([slug]) => selected.includes(slug));
        return (
          <div key={family} className="jr-family">
            <button
              type="button"
              className="jr-family-head"
              aria-expanded={isOpen}
              onClick={() => setOpen(isOpen ? null : family)}
            >
              {isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
              <span>{family}</span>
              {chosen.length > 0 && !isOpen && (
                <span className="jr-family-chosen">
                  {chosen.map(([, e]) => e.label).join(", ")}
                </span>
              )}
            </button>
            {isOpen && (
              <div className="jr-family-body">
                {emotions.map(([slug, e]) => (
                  <button
                    key={slug}
                    type="button"
                    className={`jr-emo${selected.includes(slug) ? " is-on" : ""}`}
                    style={{ "--tag": e.color }}
                    onClick={() => onToggle(slug)}
                  >
                    {e.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
