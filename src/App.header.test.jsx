// Fix brief #21: on Journal, Resonance, Settings and /me the logo and the Add
// Book / To Read buttons disappeared — those routes only drew the tab ribbon.
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";

vi.mock("./contexts/AuthContext", () => ({ useAuth: () => ({ user: { display_name: "Shruti" }, authed: true }) }));
vi.mock("./components/notifications/NotificationCenter", () => ({ default: () => null }));
vi.mock("./components/resonance/ResonanceMark", () => ({ default: () => null }));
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
    it(`${path} has the logo and the add buttons`, () => {
      at(path);
      expect(screen.getByText("Biblio", { exact: false })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /\+ add book/i })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /\+ to read/i })).toBeInTheDocument();
    });
  }

  it("Add Book there opens the form on the shelf", async () => {
    at("/journal");
    await userEvent.click(screen.getByRole("button", { name: /\+ add book/i }));
    expect(screen.getByTestId("where")).toHaveTextContent("/?add=book");
  });
});
