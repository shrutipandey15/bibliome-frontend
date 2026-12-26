import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

const auth = { login: vi.fn(), register: vi.fn() };
vi.mock("../contexts/AuthContext", () => ({ useAuth: () => auth }));

vi.mock("../services/api", async (orig) => ({ ...(await orig()), apiFetch: vi.fn(async () => ({})) }));

import { apiFetch } from "../services/api";
import AuthPage from "./AuthPage";
import { stashReturn } from "../services/pendingInvite";

const open = (url = "/login?mode=register") => render(<MemoryRouter initialEntries={[url]}><AuthPage /></MemoryRouter>);
const fill = async (email) => {
  await userEvent.type(screen.getByPlaceholderText("you@example.com"), email);
  await userEvent.type(screen.getByPlaceholderText("min 8 chars"), "hunter2pass");
};

beforeEach(() => { vi.clearAllMocks(); sessionStorage.clear(); });

describe("signing up", () => {
  it("asks for an email and a password, nothing else", async () => {
    const { container } = open();
    expect(container.querySelectorAll("input")).toHaveLength(2);
    await fill("A@Example.com");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(auth.register).toHaveBeenCalledWith("a@example.com", "hunter2pass", { via: "landing" });
  });

  it("names the book they were saving, and forgets it for the next destination", () => {
    stashReturn("/books/b1", { then: "want", book: { id: "b1", title: "Dracula" } });
    const { unmount } = open();
    expect(screen.getByRole("heading", { name: "Save Dracula to your shelf." })).toBeInTheDocument();
    unmount();
    stashReturn("/settings");
    open();
    expect(screen.getByRole("heading", { name: /^Create account/ })).toBeInTheDocument();
  });

  it("asks once about a mistyped address, then takes their word for it", async () => {
    open();
    await fill("a@gmial.com{Enter}");
    expect(auth.register).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "a@gmail.com" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(auth.register).toHaveBeenCalledWith("a@gmial.com", "hunter2pass", expect.anything());
  });

  it("counts the form once per tab, by the kind of page that led to it", async () => {
    stashReturn("/books/b1", { then: "want", book: { id: "b1", title: "Dracula" } });
    const { unmount } = open();
    await fill("a@example.com");
    unmount();
    open();
    expect(apiFetch.mock.calls.map(([, o]) => JSON.parse(o.body))).toEqual([
      { what: "form_shown", page: "book" }, { what: "form_started", page: "book" }]);
  });
});
