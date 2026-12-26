import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ThemeProvider } from "../contexts/ThemeContext";

vi.mock("../services/api", async (real) => ({
  ...(await real()), getPublicEchoes: vi.fn(), getPublicEchoThread: vi.fn(), getEchoThread: vi.fn(),
  postReply: vi.fn(), setEchoVisibility: vi.fn(), apiFetch: vi.fn(async () => ({ ok: true })),
}));
import { getEchoThread, getPublicEchoes, getPublicEchoThread, postReply, setEchoVisibility } from "../services/api";
import { peekReturn, peekThen } from "../services/pendingInvite";
import EchoCard from "../components/echo/EchoCard";
import EchoThread from "../components/echo/EchoThread";
import VisitorEchoesPage from "./VisitorEchoes";

const ECHO = { id: "e1", handle: "ana", book_title: "Piranesi", body: "I miss the House.", primary_emotion: "awe", created_at: "2026-12-26T10:00:00Z", replies_preview: [] };
const visit = (at) => render(
  <ThemeProvider><MemoryRouter initialEntries={[at]}><Routes>
    <Route path="/echoes" element={<VisitorEchoesPage />} /><Route path="/login" element={<p>the form</p>} />
  </Routes></MemoryRouter></ThemeProvider>);

describe("echoes without an account", () => {
  beforeEach(() => {
    vi.clearAllMocks(); sessionStorage.clear();
    getPublicEchoes.mockResolvedValue({ echoes: [ECHO], next_cursor: null, caught_up: true });
    getPublicEchoThread.mockResolvedValue({ echo: ECHO, replies: [] });
  });

  it("can be read, and a reply written; posting it asks for an account and keeps the words", async () => {
    visit("/echoes");
    expect(await screen.findByText("I miss the House.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /underlined/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /reply/ }));
    expect(screen.getByText(/Anyone on the internet can read replies here/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/Your reply/), "Me too.");
    await userEvent.click(screen.getByRole("button", { name: "Sign in to post" }));
    expect(screen.getByText("the form")).toBeInTheDocument();
    expect(postReply).not.toHaveBeenCalled();
    expect(peekReturn()).toBe("/echoes?echo=e1");
    expect(peekThen()).toEqual({ then: "reply", echoId: "e1", body: "Me too." });
  });

  it("opens one from its own link, and says so when it isn't open to everyone", async () => {
    getPublicEchoThread.mockResolvedValue(null);
    visit("/echoes?echo=e9");
    expect(await screen.findByText(/isn’t open to everyone/)).toBeInTheDocument();
    expect(getPublicEchoThread).toHaveBeenCalledWith("e9");
    expect(getEchoThread).not.toHaveBeenCalled();
  });

  it("puts the words back in the box after signing up, for them to post", async () => {
    getEchoThread.mockResolvedValue({ echo: { ...ECHO, visibility: "public" }, replies: [] });
    postReply.mockResolvedValue({ id: "r1", handle: "bo", body: "Me too." });
    render(<MemoryRouter><EchoThread echoId="e1" draft="Me too." /></MemoryRouter>);
    expect(await screen.findByLabelText("Your reply")).toHaveValue("Me too.");
    expect(postReply).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Reply" }));
    expect(postReply).toHaveBeenCalledWith("e1", "Me too.");
  });

  it("lets the author, and only the author, open and close their echo", async () => {
    setEchoVisibility.mockResolvedValue();
    const { rerender } = render(<MemoryRouter><EchoCard echo={{ ...ECHO, is_mine: true, visibility: "community" }} /></MemoryRouter>);
    expect(screen.getByText(/Only signed-in readers/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Open it to anyone" }));
    expect(setEchoVisibility).toHaveBeenCalledWith("e1", "public");
    expect(await screen.findByText(/Anyone on the internet can read this/)).toBeInTheDocument();
    rerender(<MemoryRouter><EchoCard key="2" echo={{ ...ECHO, is_mine: false, visibility: "public" }} /></MemoryRouter>);
    expect(screen.queryByRole("button", { name: /Close it|Open it/ })).not.toBeInTheDocument();
  });
});
