// Not found page, cookie consent and consent-gated analytics.
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const fixture = vi.hoisted(() => ({ command: vi.fn() }));
vi.mock("../utils/commandApi", () => ({ command: fixture.command, apiBase: () => "https://api.example" }));
vi.mock("../firebase/config", () => ({ auth: { currentUser: null }, app: {} }));
vi.mock("../context/AuthContext", () => ({
  useAuth: () => ({ user: null, logout: vi.fn(), syncCurrentUser: vi.fn() }),
}));
vi.mock("./Location", () => ({
  mapsKey: "",
  MONROVIA_CENTER: { lat: 6.3156, lng: -10.8074 },
  formatDuration: () => "1 min",
  formatDistance: () => "1 km",
  fetchGoogleRouteV2: vi.fn().mockResolvedValue(null),
  SmallMap: () => null,
  LocationDialog: () => null,
  RouteDirectionsDialog: () => null,
}));
vi.mock("./Notifications", () => ({
  NotificationPage: () => null,
  setPushAccount: vi.fn().mockResolvedValue(undefined),
  disablePush: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../components/LoginModal", () => ({ LoginModal: () => null }));

import WebPlatform from "./WebPlatform";
import { NotFound } from "./NotFound";
import { ConsentBanner } from "./ConsentBanner";
import { CONSENT_KEY, getConsent, openConsentSettings, resetConsentForTests } from "./consent";
import { useProductAnalytics } from "./useProductAnalytics";
import { setLang } from "./i18n";

beforeEach(() => {
  fixture.command.mockReset();
  fixture.command.mockImplementation(async () => ({ items: [], orders: [], notifications: [], conversations: [] }));
  localStorage.clear();
  resetConsentForTests();
});
afterEach(() => {
  cleanup();
  setLang("en");
  localStorage.clear();
  history.replaceState({}, "", "/");
});

describe("Not found page", () => {
  it("unknown paths show Not found with links home and a search, and are not indexed", async () => {
    // Something is listed, so the home page has its search bar.
    fixture.command.mockImplementation(async (path: string) =>
      String(path).startsWith("/v1/catalog/")
        ? { items: [{ id: "bag-1", name: "Market bag", price: 10, images: [] }] }
        : { items: [], orders: [], notifications: [], conversations: [] });
    history.replaceState({}, "", "/this-page-does-not-exist");
    render(<WebPlatform />);
    expect(await screen.findByRole("heading", { level: 1, name: "We couldn't find that page" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Go to the home page" }).getAttribute("href")).toBe("/");
    expect(document.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe("noindex, nofollow");
    const search = screen.getByRole("search");
    fireEvent.change(within(search).getByRole("searchbox", { name: "Search Aura" }), { target: { value: "jollof rice" } });
    fireEvent.click(within(search).getByRole("button", { name: "Search" }));
    await waitFor(() => expect(location.pathname + location.search).toBe("/?q=jollof%20rice"));
    // The home page opens with that search typed in.
    expect(((await screen.findByRole("searchbox", { name: /Search/ })) as HTMLInputElement).value).toBe("jollof rice");
  });

  it("deep links the app handles never show Not found", async () => {
    for (const path of ["/", "/groceries", "/terms", "/events"]) {
      history.replaceState({}, "", path);
      const { unmount } = render(<WebPlatform />);
      await screen.findByRole("navigation", { name: "Main apps" });
      expect(screen.queryByRole("heading", { name: "We couldn't find that page" }), path).toBeNull();
      unmount();
    }
  });

  it("section links go to the main pages", () => {
    render(<NotFound />);
    const links = screen.getAllByRole("listitem").map((li) => within(li).getByRole("link").getAttribute("href"));
    expect(links).toEqual(["/", "/groceries", "/lifestyle", "/homes", "/motors", "/services", "/events", "/community"]);
  });

  it("is translated into French", () => {
    setLang("fr");
    render(<NotFound />);
    expect(screen.getByRole("heading", { level: 1, name: "Page introuvable" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Aller à l'accueil" })).toBeTruthy();
  });
});

describe("cookie consent", () => {
  it("asks once, remembers Decline, and can be reopened from the footer", async () => {
    render(<WebPlatform />);
    const banner = await screen.findByRole("region", { name: "Cookie choices" });
    expect(within(banner).getByRole("link", { name: "Privacy Policy" }).getAttribute("href")).toBe("/privacy");
    fireEvent.click(within(banner).getByRole("button", { name: "Decline non-essential" }));
    expect(screen.queryByRole("region", { name: "Cookie choices" })).toBeNull();
    expect(localStorage.getItem(CONSENT_KEY)).toBe("declined");

    fireEvent.click(within(screen.getByRole("contentinfo")).getByRole("button", { name: "Cookie settings" }));
    const reopened = await screen.findByRole("region", { name: "Cookie choices" });
    await waitFor(() => expect(document.activeElement).toBe(reopened));
    fireEvent.click(within(reopened).getByRole("button", { name: "Accept analytics" }));
    expect(localStorage.getItem(CONSENT_KEY)).toBe("accepted");
    expect(getConsent()).toBe("accepted");
  });

  it("does not show again after a choice was saved", () => {
    localStorage.setItem(CONSENT_KEY, "accepted");
    resetConsentForTests();
    render(<ConsentBanner />);
    expect(screen.queryByRole("region", { name: "Cookie choices" })).toBeNull();
    act(() => openConsentSettings());
    expect(screen.getByRole("region", { name: "Cookie choices" })).toBeTruthy();
  });

  it("speaks French", () => {
    setLang("fr");
    render(<ConsentBanner />);
    expect(screen.getByRole("button", { name: "Refuser le non essentiel" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Accepter les statistiques" })).toBeTruthy();
  });
});

describe("analytics wait for consent", () => {
  function Probe() {
    useProductAnalytics("groceries", "user-1");
    return <input type="search" aria-label="Search groceries" defaultValue="rice" />;
  }
  const analyticsCalls = () =>
    fixture.command.mock.calls.filter(([path]) => String(path).startsWith("/v1/analytics"));

  it("sends nothing before consent or after Decline, and starts after Accept", async () => {
    render(<main><Probe /></main>);
    fireEvent.keyDown(screen.getByRole("searchbox"), { key: "Enter" });
    expect(analyticsCalls()).toHaveLength(0);

    act(() => {
      localStorage.setItem(CONSENT_KEY, "declined");
      resetConsentForTests();
    });
    fireEvent.keyDown(screen.getByRole("searchbox"), { key: "Enter" });
    expect(analyticsCalls()).toHaveLength(0);

    act(() => {
      localStorage.setItem(CONSENT_KEY, "accepted");
      resetConsentForTests();
    });
    await waitFor(() => expect(analyticsCalls().map(([p]) => p)).toContain("/v1/analytics/usage"));
    fireEvent.keyDown(screen.getByRole("searchbox"), { key: "Enter" });
    expect(analyticsCalls().some(([p, body]) => p === "/v1/analytics/searches" && body.query === "rice")).toBe(true);
  });

  it("Decline removes the analytics device id", () => {
    localStorage.setItem("aura_installation_id", "abc");
    render(<ConsentBanner />);
    fireEvent.click(screen.getByRole("button", { name: "Decline non-essential" }));
    expect(localStorage.getItem("aura_installation_id")).toBeNull();
  });
});
