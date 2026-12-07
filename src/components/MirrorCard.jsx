import { useState, useEffect } from "react";
import { getInsight, getWeeklyMemory } from "../services/api";
import "./MirrorCard.css";

/**
 * The Mirror — a weekly insight + a resurfaced memory. [F2.5 / B2.6]
 *
 * Calm, personal, and HONEST: the backend returns null when there isn't enough
 * to say yet, and we render nothing rather than inventing a sentence. No numbers,
 * no comparison — just the app noticing something true about your reading.
 */
export default function MirrorCard() {
  const [insight, setInsight] = useState(null);
  const [memory, setMemory] = useState(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    Promise.all([getInsight(), getWeeklyMemory()])
      .then(([i, m]) => {
        if (!alive) return;
        setInsight(i?.sentence || null);
        setMemory(m?.memory || null);
      })
      .finally(() => { if (alive) setLoaded(true); });
    return () => { alive = false; };
  }, []);

  // Honest empty: if there's genuinely nothing to surface, render nothing.
  if (!loaded || (!insight && !memory)) return null;

  // One line on the shelf (ui brief 4): the insight, or the resurfaced memory
  // when there is no insight this week.
  return (
    <aside className="mirror" aria-label="The Mirror">
      <span className="label mirror-eyebrow">the mirror</span>
      <p className="mirror-insight">{insight || memory}</p>
    </aside>
  );
}
