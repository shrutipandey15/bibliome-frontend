import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

vi.mock("../services/api", async (orig) => ({ ...(await orig()), searchPublicBooks: vi.fn(), apiFetch: vi.fn().mockResolvedValue({ ok: true }) }));
vi.mock("../contexts/ThemeContext", () => ({ useTheme: () => ({ theme: "light", toggleTheme() {} }) }));

import LandingPage from "./LandingPage";
import { looksLikeVisitor } from "../components/SignedOutRoot";
import { routeByPath } from "../data/pageHtml";
import { searchPublicBooks } from "../services/api";

const open = () => render(<MemoryRouter><LandingPage onGetStarted={() => {}} /></MemoryRouter>);
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); history.replaceState(null, "", "/"); });

describe("landing page", () => {
  it("finds a book right there, and opens its page", async () => {
    searchPublicBooks.mockResolvedValue({ results: [{ id: "b1", title: "Dracula", author: "Bram Stoker", cover_url: null }], everywhere: false });
    open();
    await userEvent.type(screen.getByRole("searchbox"), "drac");
    expect(await screen.findByRole("link", { name: /Bram Stoker/ })).toHaveAttribute("href", "/books/b1");
  });

  it("searches without our code too: a plain form to /books?q=", () => {
    open();
    expect(screen.getByRole("search")).toHaveAttribute("action", "/books");
    expect(screen.getByRole("searchbox")).toHaveAttribute("name", "q");
  });

  it("says what the chosen example book did", async () => {
    open();
    await userEvent.click(screen.getByRole("button", { name: "Emma" }));
    expect(screen.getByRole("link", { name: "Emma" }).parentElement).toHaveTextContent("it made me laugh");
  });

  it("every link to a prerendered page leads to one", () => {
    open();
    const links = screen.getAllByRole("link").map((a) => a.getAttribute("href")).filter((h) => /^\/(archetypes|vs|reading-dna)/.test(h));
    expect(links.length).toBeGreaterThan(6);
    for (const h of links) expect(routeByPath(h), h).toBeTruthy();
  });

  it("shows before we know who it is, only to someone with no shelf here", () => {
    expect(looksLikeVisitor()).toBe(true);
    history.replaceState(null, "", "/?utm_source=insta");
    expect(looksLikeVisitor()).toBe(true);
    history.replaceState(null, "", "/?view=dna");
    expect(looksLikeVisitor()).toBe(false);
    history.replaceState(null, "", "/");
    localStorage.setItem("bibliome_entries", "[]");
    expect(looksLikeVisitor()).toBe(false);
  });
});
