import { useState, useEffect } from "react";
import { getResonanceMatches } from "../../services/api";
import { hasUnseen, hasLive } from "./signal";

/**
 * Whether Resonance has anything to show: null (nothing, so it appears nowhere),
 * "live" (an open conversation) or "new" (something is waiting).
 * [F: quiet entry point]
 *
 * It used to be a mark of its own in the header. Since §11 item 1 it is a row in
 * the avatar menu, with a dot on the avatar when something is new. The rule is
 * the same as it was: with no match there is no row, no greyed-out control,
 * nothing a reader could learn to check.
 */
export function useResonanceSignal() {
  // null = nothing to show at all · "new" = something is waiting · "live" = no
  // news, but there's an open conversation to get back to.
  const [state, setState] = useState(null);

  useEffect(() => {
    let alive = true;
    // Best-effort and silent: if this fails the row simply doesn't appear.
    getResonanceMatches()
      .then((data) => {
        if (!alive) return;
        const matches = data?.matches || [];
        setState(hasUnseen(matches) ? "new" : hasLive(matches) ? "live" : null);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  return state;
}
