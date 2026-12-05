// Go live dialog: recent lives tab, opening on the last business and reusing a past setup.
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const fixture = vi.hoisted(() => ({
  command: vi.fn(),
  user: { uid: "host", name: "Host", role: "customer" } as any,
}));
vi.mock("../utils/commandApi", () => ({ command: fixture.command, apiBase: () => "https://api.example" }));
vi.mock("../firebase/config", () => ({ auth: { currentUser: { uid: "host" } }, app: {} }));
vi.mock("../context/AuthContext", () => ({ useAuth: () => ({ user: fixture.user }) }));
vi.mock("./Messages", () => ({ putFile: vi.fn() }));

import { Platform } from "./context";
import { LiveMarket, lastLiveFor } from "./LiveMarket";

const businesses = [
  { merchantId: "shop-a", name: "Shop A", kind: "supermarket", status: "active" },
  { merchantId: "shop-b", name: "Shop B", kind: "lifestyle", status: "active" },
];
const catalogs: Record<string, any[]> = {
  "shop-a": [
    { id: "a1", name: "Rice", priceUsd: 5 },
    { id: "a2", name: "Oil", priceUsd: 3 },
  ],
  "shop-b": [
    { id: "b1", name: "Dress", priceUsd: 20 },
    { id: "b2", name: "Shoes", priceUsd: 30 },
  ],
};
let sessions: any[] = [];
let setups: Record<string, any> = {};
const emptySetup = { momoNumber: "", recipientName: "", network: "momo-mtn", title: "", itemIds: [], productLine: "" };

const platform = {
  requireLogin: vi.fn().mockResolvedValue(true),
  toast: vi.fn(),
  saved: new Set<string>(),
  cart: [],
  theme: "light" as const,
};
const open = async () => {
  render(
    <Platform.Provider value={platform as any}>
      <LiveMarket />
    </Platform.Provider>,
  );
  fireEvent.click(screen.getAllByRole("button", { name: /Go live/ })[0]);
  await screen.findByRole("dialog");
};

beforeEach(() => {
  sessions = [];
  setups = {};
  fixture.command.mockImplementation(async (path: string, body?: any) => {
    if (path === "/v1/live") return { sessions: [] };
    if (path === "/v1/live/mine") return { sessions };
    if (path === "/v1/portals") return { associations: businesses };
    if (path === "/v1/live/studio") return { setup: { ...emptySetup, ...setups[body.merchantId] } };
    if (path === "/v1/live/catalog") return { items: catalogs[body.merchantId] || [] };
    throw new Error(`unexpected ${path}`);
  });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Go live dialog", () => {
  it("finds the newest live for a business", () => {
    const lives = [
      { id: "2", merchantId: "a" },
      { id: "1", merchantId: "a" },
    ];
    expect(lastLiveFor(lives, "a")?.id).toBe("2");
    expect(lastLiveFor(lives, "b")).toBeUndefined();
  });

  it("shows an empty recent lives tab", async () => {
    await open();
    fireEvent.click(screen.getByRole("tab", { name: "Recent lives" }));
    expect(await screen.findByText("No lives yet")).toBeTruthy();
  });

  it("opens on the business of the last live and fills in its setup", async () => {
    sessions = [
      { id: "l2", merchantId: "shop-b", title: "Summer drop", itemIds: ["b2", "gone"], status: "ended", confirmedPayments: 3 },
      { id: "l1", merchantId: "shop-a", title: "Rice day", itemIds: ["a1"], status: "ended", confirmedPayments: 1 },
    ];
    await open();
    const title = (await screen.findByLabelText("Live title")) as HTMLInputElement;
    expect(title.value).toBe("Summer drop");
    expect(screen.getByText("Filled in from your last live")).toBeTruthy();
    expect((screen.getByRole("checkbox", { name: /Shoes/ }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole("checkbox", { name: /Dress/ }) as HTMLInputElement).checked).toBe(false);
    expect(screen.getByRole("tab", { name: "Recent lives (2)" })).toBeTruthy();
  });

  it("keeps a saved setup instead of the last live", async () => {
    sessions = [{ id: "l1", merchantId: "shop-a", title: "Rice day", itemIds: ["a1"], status: "ended" }];
    setups["shop-a"] = { title: "Saved title", itemIds: ["a2"] };
    await open();
    const title = (await screen.findByLabelText("Live title")) as HTMLInputElement;
    expect(title.value).toBe("Saved title");
    expect(screen.queryByText("Filled in from your last live")).toBeNull();
  });

  it("reuses a past live from another business", async () => {
    sessions = [
      { id: "l2", merchantId: "shop-b", title: "Summer drop", itemIds: ["b2"], status: "ended", confirmedPayments: 3 },
      { id: "l1", merchantId: "shop-a", title: "Rice day", itemIds: ["a1", "missing"], status: "ended", confirmedPayments: 1 },
    ];
    await open();
    await screen.findByLabelText("Live title");
    fireEvent.click(screen.getByRole("tab", { name: "Recent lives (2)" }));
    expect(screen.getByText("Shop A · Ended · 1 payments confirmed")).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "Use this setup again" })[1]);
    await waitFor(() =>
      expect((screen.getByLabelText("Live title") as HTMLInputElement).value).toBe("Rice day"),
    );
    expect(screen.getByRole("tab", { name: "Go live" }).getAttribute("aria-selected")).toBe("true");
    expect((screen.getByRole("checkbox", { name: /Rice/ }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole("checkbox", { name: /Oil/ }) as HTMLInputElement).checked).toBe(false);
    expect(fixture.command).toHaveBeenCalledWith("/v1/live/catalog", { merchantId: "shop-a", kind: "supermarket" });
  });

  it("selects the only business when there are no past lives", async () => {
    businesses.splice(1, 1);
    try {
      await open();
      await screen.findByLabelText("Live title");
      expect(fixture.command).toHaveBeenCalledWith("/v1/live/studio", { merchantId: "shop-a", kind: "supermarket" });
    } finally {
      businesses.push({ merchantId: "shop-b", name: "Shop B", kind: "lifestyle", status: "active" });
    }
  });
});
