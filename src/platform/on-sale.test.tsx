// Business workspace "On sale" tab: offers grouped by where they stand.
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { OnSaleManager, saleCount, saleState } from "./OnSale";

afterEach(cleanup);
const now = Date.now(), day = 86400000;
const offer = (over: Record<string, unknown> = {}) => ({
  enabled: true, type: "sale", referencePriceUsd: 10, salePriceUsd: 8,
  startsAt: now - day, endsAt: now + day, ...over,
});
const items = [
  { id: "live", name: "Jollof rice", price: 10, promotion: offer() },
  { id: "soon", name: "Pepper soup", price: 10, promotion: offer({ startsAt: now + day, endsAt: now + 3 * day }) },
  { id: "ended", name: "Palm butter", price: 10, promotion: offer({ startsAt: now - 3 * day, endsAt: now - day }) },
  { id: "moved", title: "Sofa", priceUsd: 12, promotion: offer() },
  { id: "plain", name: "Fried plantain", price: 4 },
];

describe("On sale", () => {
  it("knows where each offer stands", () => {
    expect(items.map((i) => saleState(i, now))).toEqual(["live", "scheduled", "ended", "price_changed", null]);
    expect(saleCount(items)).toBe(4);
  });

  it("groups offers, flags the ones that need attention and opens the editor", () => {
    const onManage = vi.fn();
    render(<OnSaleManager items={items} canManage onManage={onManage} />);
    expect(screen.getByText("need attention").parentElement?.textContent).toContain("2");
    const live = within(screen.getByTestId("sale-live"));
    expect(live.getByText("Live")).toBeTruthy();
    expect(live.getByText("-20%")).toBeTruthy();
    expect(within(screen.getByTestId("sale-moved")).getByText(/regular price changed/)).toBeTruthy();
    fireEvent.click(within(screen.getByTestId("sale-ended")).getByRole("button", { name: "Fix sale" }));
    expect(onManage).toHaveBeenLastCalledWith(items[2]);
    fireEvent.click(screen.getByRole("button", { name: /Put on sale/ }));
    expect(onManage).toHaveBeenLastCalledWith(items[4]);
  });

  it("invites the first offer when nothing is on sale, and hides editing for staff who cannot manage", () => {
    render(<OnSaleManager items={[items[4]]} canManage={false} onManage={vi.fn()} />);
    expect(screen.getByText(/Nothing is on sale yet/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Put on sale/ })).toBeNull();
  });
});
