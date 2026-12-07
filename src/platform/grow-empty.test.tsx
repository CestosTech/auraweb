// Empty sections invite people to list or to invite someone who should.
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const fixture = vi.hoisted(() => ({ command: vi.fn() }));
vi.mock("../utils/commandApi", () => ({ command: fixture.command, apiBase: () => "https://api.example" }));
vi.mock("../firebase/config", () => ({ auth: { currentUser: null }, app: {} }));
vi.mock("../context/AuthContext", () => ({ useAuth: () => ({ user: null, logout: vi.fn(), syncCurrentUser: vi.fn() }) }));
vi.mock("./Location", () => ({
  mapsKey: "",
  MONROVIA_CENTER: { lat: 6.3156, lng: -10.8074 },
  SmallMap: () => null,
  RouteDirectionsDialog: () => null,
  LocationDialog: () => null,
}));
vi.mock("./Messages", () => ({ Inbox: () => null, putFile: vi.fn() }));

import { Platform } from "./context";
import { GROW, GrowEmpty, type GrowKind } from "./GrowEmpty";
import { Catalog } from "./Catalog";
import { LANG_KEY, setLang } from "./i18n";

const platform = {
  requireLogin: vi.fn().mockResolvedValue(true),
  toast: vi.fn(),
  cart: [] as any[],
  saved: new Set<string>(),
  toggleSaved: vi.fn(),
};
const wrap = (node: React.ReactNode) =>
  render(<Platform.Provider value={platform as any}>{node}</Platform.Provider>);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.removeItem(LANG_KEY);
  setLang("en");
  // @ts-expect-error test cleanup
  delete navigator.share;
});

describe("GrowEmpty", () => {
  it("has full copy for every section in English and French", () => {
    for (const [kind, section] of Object.entries(GROW)) {
      for (const copy of [section.en, section.fr]) {
        expect(copy.title, kind).toBeTruthy();
        expect(copy.create, kind).toBeTruthy();
        expect(copy.invite, kind).toBeTruthy();
        expect(copy.inviteText.length, kind).toBeGreaterThan(30);
        expect(copy.perks, kind).toHaveLength(3);
      }
      expect(section.path.startsWith("/"), kind).toBe(true);
    }
  });

  it("homes: list your property opens the portal, invite shares an agent message", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    const pushed = vi.spyOn(history, "pushState");
    wrap(<GrowEmpty kind="property" />);
    expect(screen.getByRole("heading", { name: "Homes are coming to Aura" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /List your property/ }));
    await waitFor(() => expect(pushed).toHaveBeenCalled());
    expect(String(pushed.mock.calls.at(-1)?.[2])).toContain("/portal?kind=property&create=1");
    fireEvent.click(screen.getByRole("button", { name: /Invite a property agent/ }));
    await waitFor(() => expect(share).toHaveBeenCalled());
    const sent = share.mock.calls[0][0];
    expect(sent.text).toContain("property agent or landlord");
    expect(sent.url).toContain("/portal?kind=property&create=1");
  });

  it("copies the invitation when the browser cannot share", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    wrap(<GrowEmpty kind="restaurant" />);
    fireEvent.click(screen.getByRole("button", { name: /Invite a restaurant/ }));
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    expect(writeText.mock.calls[0][0]).toContain("kitchen or restaurant");
    expect(platform.toast).toHaveBeenCalledWith("Invitation copied. Paste it in WhatsApp or SMS.");
  });

  it("uses a custom create action and speaks French", () => {
    setLang("fr");
    const onCreate = vi.fn();
    wrap(<GrowEmpty kind={"service" as GrowKind} onCreate={onCreate} />);
    fireEvent.click(screen.getByRole("button", { name: /Proposer un service/ }));
    expect(onCreate).toHaveBeenCalled();
  });
});

describe("Catalog with nothing listed", () => {
  it("shows the homes invitation instead of 'no items match'", async () => {
    fixture.command.mockResolvedValue({ items: [], nextCursor: null });
    wrap(<Catalog kind="property" />);
    expect(await screen.findByRole("button", { name: /Invite a property agent/ })).toBeTruthy();
    expect(screen.queryByText(/Reset filters/i)).toBeNull();
  });
});
