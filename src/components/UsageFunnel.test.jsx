import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

vi.mock("../services/api", () => ({ getAdminEvents: vi.fn() }));
import UsageFunnel from "./UsageFunnel";
import { getAdminEvents } from "../services/api";

describe("UsageFunnel", () => {
  it("shows each funnel step against sign-ups, and event counts", async () => {
    getAdminEvents.mockResolvedValue({ days: 30,
      funnel: { month: null, steps: [
        { key: "signed_up", label: "Signed up", count: 20 },
        { key: "one_book", label: "1 book", count: 15 },
        { key: "week2", label: "Came back in week 2", count: 5 },
      ] },
      events: [{ name: "dna_opened", count: 42, readers: 9 }] });
    render(<UsageFunnel />);
    expect(await screen.findByText("75%")).toBeInTheDocument();
    expect(screen.getByText("15 of 20")).toBeInTheDocument();
    expect(screen.getByText("25%")).toBeInTheDocument();
    expect(screen.getByText("DNA opened")).toBeInTheDocument();
    expect(screen.getByText("42")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/signed up in/i), { target: { value: "2026-11" } });
    expect(getAdminEvents).toHaveBeenLastCalledWith("2026-11");
  });

  it("shows the first-week figures against sign-ups (G)", async () => {
    getAdminEvents.mockResolvedValue({ days: 30,
      funnel: { month: null,
        steps: [{ key: "signed_up", label: "Signed up", count: 10 }],
        first_week: [{ key: "dna_in_week", label: "Saw their DNA within 7 days", count: 3 }] },
      events: [] });
    render(<UsageFunnel />);
    expect(await screen.findByText("Saw their DNA within 7 days")).toBeInTheDocument();
    expect(screen.getByText("30%")).toBeInTheDocument();
    expect(screen.getByText("3 of 10")).toBeInTheDocument();
  });

  it("shows visits without an account, each against the step it depends on", async () => {
    getAdminEvents.mockResolvedValue({ days: 30, funnel: { month: null, steps: [] }, events: [],
      web: { visit: { landing: 60, book: 40 }, explored: { search: 25 }, saw_book: { book: 50 }, signup: { book: 5, landing: 1 } } });
    render(<UsageFunnel />);
    expect(await screen.findByText("25% of 100")).toBeInTheDocument();
    expect(screen.getByText("10% of 50")).toBeInTheDocument();
  });
});
