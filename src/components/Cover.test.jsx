import { describe, it, expect } from "vitest";
import { render, fireEvent } from "@testing-library/react";
import Cover, { authorCase } from "./Cover";

describe("Cover (ui brief 2.4)", () => {
  it("title-cases authors for display only", () => {
    expect(authorCase("Catriona ward")).toBe("Catriona Ward");
    expect(authorCase("Cormac McCarthy")).toBe("Cormac McCarthy");
  });
  it("falls back to the typographic cover when the scan fails", () => {
    const { container } = render(<Cover url="x.jpg" title="the trial" author="franz kafka" />);
    fireEvent.error(container.querySelector("img"));
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector(".cover-title").textContent).toBe("The Trial");
    expect(container.querySelector(".cover-author").textContent).toBe("Franz Kafka");
  });
});
