import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

vi.mock("../services/api", () => ({
  refreshOnce: vi.fn(),
  clearSession: vi.fn(),
  getMe: vi.fn(),
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
}));
vi.mock("./JournalKeyContext", () => ({ clearStagedSecret: vi.fn(), stageJournalSecret: vi.fn() }));

import { AuthProvider, useAuth } from "./AuthContext";
import { refreshOnce, getMe } from "../services/api";

function Who() {
  const { user, loading } = useAuth();
  return <p>{loading ? "loading" : user?.username || "nobody"}</p>;
}

describe("cold load: one round trip, not two", () => {
  beforeEach(() => vi.clearAllMocks());

  it("takes the user from /refresh and skips /auth/me", async () => {
    refreshOnce.mockResolvedValue({ access_token: "t", user: { username: "reader" } });
    render(<AuthProvider><Who /></AuthProvider>);
    await waitFor(() => expect(screen.getByText("reader")).toBeInTheDocument());
    expect(getMe).not.toHaveBeenCalled();
  });

  it("falls back to /auth/me when /refresh sends no user", async () => {
    refreshOnce.mockResolvedValue({ access_token: "t" });
    getMe.mockResolvedValue({ username: "older-server" });
    render(<AuthProvider><Who /></AuthProvider>);
    await waitFor(() => expect(screen.getByText("older-server")).toBeInTheDocument());
  });
});
