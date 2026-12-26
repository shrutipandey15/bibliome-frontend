/**
 * Books logged without an account. They live in this browser and nowhere else
 * until the visitor signs up, when GuestShelfMove puts them on the real shelf.
 * localStorage, not sessionStorage: five books can take more than one visit.
 */
const KEY = "bibliome_guest_shelf";
export const GUEST_MAX = 10;

export function readGuest() {
  try {
    const books = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(books) ? books.filter((b) => b?.id && b.title && Array.isArray(b.emotions)) : [];
  } catch { return []; }
}

const write = (books) => {
  if (books.length) localStorage.setItem(KEY, JSON.stringify(books));
  else localStorage.removeItem(KEY);
};

/** Room for this book: logging one again replaces it, so that always fits. */
export function guestHasRoom(id) {
  const books = readGuest();
  return books.length < GUEST_MAX || books.some((b) => b.id === id);
}

/** Throws when the browser won't keep it, so nobody is told it was saved. */
export function saveGuest(id, entry) {
  if (!guestHasRoom(id)) throw new Error("guest shelf is full");
  write([{ id, ...entry }, ...readGuest().filter((b) => b.id !== id)]);
}

export function removeGuest(id) {
  try { write(readGuest().filter((b) => b.id !== id)); } catch { /* storage unavailable */ }
}

export function clearGuest() {
  try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
}
