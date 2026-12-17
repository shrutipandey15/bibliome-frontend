import { describe, it, expect, vi } from "vitest";

vi.mock("./api", () => ({ apiFetch: vi.fn(() => Promise.reject(new Error("offline"))) }));
import { trackEvent } from "./events";
import { apiFetch } from "./api";

describe("trackEvent", () => {
  it("posts only the name to our own API and swallows failures", async () => {
    expect(() => trackEvent("dna_opened")).not.toThrow();
    expect(apiFetch).toHaveBeenCalledWith("/events", { method: "POST", body: JSON.stringify({ name: "dna_opened" }) });
  });
});
