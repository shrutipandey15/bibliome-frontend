// First-party usage events (handoff E): a name only, sent to our own API. The
// server knows who and when; nothing else leaves the page. Never throws: a lost
// event is never worth an error on screen, or a broken test that mocks the API.
import * as api from "./api";

export function trackEvent(name) {
  try {
    api.apiFetch("/events", { method: "POST", body: JSON.stringify({ name }) }).catch(() => {});
  } catch { /* api mocked without apiFetch, or offline: drop it */ }
}
