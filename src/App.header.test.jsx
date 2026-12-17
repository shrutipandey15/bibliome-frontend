// Fix brief #21: on Journal, Resonance, Settings and /me the logo and the Add
// Book button disappeared — those routes only drew the tab ribbon.
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { within } from "@testing-library/react";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";

vi.mock("./contexts/AuthContext", () => ({ useAuth: () => ({ user: { display_name: "Shruti" }, authed: true }) }));
vi.mock("./components/notifications/NotificationCenter", () => ({ default: () => null }));
const resonance = vi.hoisted(() => ({ state: null }));
vi.mock("./components/resonance/ResonanceMark", () => ({ useResonanceSignal: () => resonance.state }));
// The add form searches books and lists collections over the network.
vi.mock("./services/api", async (orig) => ({ ...(await orig()), searchBooks: vi.fn().mockResolvedValue([]), getMyProfile: vi.fn(() => new Promise(() => {})) }));
import { RouteRibbon } from "./App";
import { JournalContext } from "./contexts/JournalContext";
import { ThemeProvider } from "./contexts/ThemeContext";

function Where() { const l = useLocation(); return <div data-testid="where">{l.pathname + l.search}</div>; }

const at = (path) => render(
  <ThemeProvider>
    <JournalContext.Provider value={{ entries: [] }}>
      <MemoryRouter initialEntries={[path]}>
        <RouteRibbon />
        <Routes><Route path="*" element={<Where />} /></Routes>
      </MemoryRouter>
    </JournalContext.Provider>
  </ThemeProvider>,
);

describe("the header on every page", () => {
  for (const path of ["/journal", "/resonance", "/settings", "/me"]) {
    it(`${path} has the logo and the one Add book`, () => {
      at(path);
      expect(screen.getByText("Biblio", { exact: false })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /^add book$/i })).toBeInTheDocument();
      // §11 item 2: Want to read lives inside Add book's search now.
      expect(screen.queryByRole("button", { name: /add to read/i })).not.toBeInTheDocument();
    });
  }

  it("Add Book opens the search in place, without leaving the page (ui brief 3)", async () => {
    at("/journal");
    await userEvent.click(screen.getByRole("button", { name: /^add book$/i }));
    expect(screen.getByLabelText(/search books/i)).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent("/journal");
  });

  it("…and Add it by hand opens the full form there too", async () => {
    at("/journal");
    await userEvent.click(screen.getByRole("button", { name: /^add book$/i }));
    await userEvent.click(screen.getByRole("button", { name: /add it by hand/i }));
    expect(screen.queryByLabelText(/search books/i)).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Add a book" })).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent("/journal");
  });

  it("Shelf stays the active tab on a book page", () => {
    at("/book/abc");
    expect(screen.getByRole("link", { name: /shelf/i })).toHaveAttribute("aria-current", "page");
  });

  it("the avatar opens one menu: Profile, Collections, Settings, theme — no Resonance without a match", async () => {
    resonance.state = null;
    at("/journal");
    expect(screen.queryByRole("button", { name: /^settings$/i })).not.toBeInTheDocument();   // no header gear
    await userEvent.click(screen.getByRole("button", { name: "Menu" }));
    const menu = screen.getByRole("dialog", { name: "Menu" });
    const rows = within(menu).getAllByRole("button").map((b) => b.textContent);
    expect(rows).toEqual(expect.arrayContaining(["Profile", "Collections", "Settings"]));
    expect(rows.some((r) => /resonance/i.test(r))).toBe(false);
    await userEvent.click(within(menu).getByRole("button", { name: "Collections" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/collections");
  });

  it("Resonance joins the menu once matched, and the avatar says when a letter waits", async () => {
    resonance.state = "new";
    at("/journal");
    await userEvent.click(screen.getByRole("button", { name: /a resonance letter is waiting/i }));
    await userEvent.click(within(screen.getByRole("dialog", { name: "Menu" })).getByRole("button", { name: /resonance/i }));
    expect(screen.getByTestId("where")).toHaveTextContent("/resonance");
    resonance.state = null;
  });
});
