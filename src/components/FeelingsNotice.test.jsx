import { beforeEach, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

const auth = { user: { feelings_public: null }, refreshUser: vi.fn() };
vi.mock("../contexts/AuthContext", () => ({ useAuth: () => auth }));
vi.mock("../services/api", () => ({ updateSettings: vi.fn(async () => ({})) }));
import FeelingsNotice from "./FeelingsNotice";
import { updateSettings } from "../services/api";

const show = () => render(<MemoryRouter><FeelingsNotice /></MemoryRouter>);
beforeEach(() => { vi.clearAllMocks(); auth.user = { feelings_public: null }; });

it.each([["Got it", true], ["leave mine out", false]])("%s is saved, and it goes", async (name, value) => {
  show();
  await userEvent.click(screen.getByRole("button", { name }));
  expect(updateSettings).toHaveBeenCalledWith({ feelings_public: value });
  expect(screen.queryByRole("region")).not.toBeInTheDocument();
});

it("stays when the answer didn't save", async () => {
  updateSettings.mockRejectedValueOnce(new Error("offline"));
  show();
  await userEvent.click(screen.getByRole("button", { name: "leave mine out" }));
  expect(screen.getByRole("alert")).toBeInTheDocument();
});

it.each([true, false, undefined])("isn't shown once answered, or by an older server (%s)", (v) => {
  auth.user = { feelings_public: v };
  show();
  expect(screen.queryByRole("region")).not.toBeInTheDocument();
});
