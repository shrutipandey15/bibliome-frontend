import { useState, useEffect } from "react";

/**
 * `useState` that survives leaving the page and coming Back (sessionStorage, so
 * a new tab starts fresh). The shelf's filter, search, sort and view live in the
 * Dashboard, which unmounts when a book opens; this is what makes "‹ Shelf" bring
 * the shelf back the way it was left.
 */
export default function useSessionState(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const raw = sessionStorage.getItem(key);
      return raw === null ? initial : JSON.parse(raw);
    } catch { return initial; }
  });
  useEffect(() => {
    try { sessionStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ }
  }, [key, value]);
  return [value, setValue];
}
