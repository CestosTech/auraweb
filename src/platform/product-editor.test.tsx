// Shopping product editor: condition choices and tap-to-add sizes and colours.
import React, { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("../utils/commandApi", () => ({ command: vi.fn(), apiBase: () => "https://api.example" }));
vi.mock("../firebase/config", () => ({ auth: { currentUser: null }, app: {} }));
vi.mock("../context/AuthContext", () => ({ useAuth: () => ({ user: null, logout: vi.fn() }) }));

import { CONDITIONS, SuggestionBadges, colourSuggestions, sizeSuggestions } from "./Business";

afterEach(cleanup);

function Harness({ start = "" }: { start?: string }) {
  const [text, setText] = useState(start);
  return (
    <>
      <output data-testid="value">{text}</output>
      <SuggestionBadges label="Suggested sizes" options={sizeSuggestions("fashion", "all")} text={text} onChange={setText} />
    </>
  );
}

describe("product editor", () => {
  it("offers the four conditions and sizes that fit the department", () => {
    expect(CONDITIONS).toEqual(["New", "Slightly used", "Old", "Some damages"]);
    expect(sizeSuggestions("fashion", "all")).toContain("XL");
    expect(sizeSuggestions("fashion", "kids")).toContain("3-4Y");
    expect(sizeSuggestions("shoes", "all")).toContain("42");
    expect(sizeSuggestions("electronics", "all")).toContain("128GB");
    expect(colourSuggestions("furniture")).toContain("Wood");
  });

  it("adds and removes a size when its badge is tapped, keeping typed ones", () => {
    render(<Harness start="Custom" />);
    fireEvent.click(screen.getByRole("button", { name: "M" }));
    fireEvent.click(screen.getByRole("button", { name: "XL" }));
    expect(screen.getByTestId("value").textContent).toBe("Custom, M, XL");
    expect(screen.getByRole("button", { name: "M" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "M" }));
    expect(screen.getByTestId("value").textContent).toBe("Custom, XL");
  });
});
