// Customer polish: search, itemised receipts, scheduled orders and rides,
// offline banner, English/French and accessible names.
import React from "react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const fixture = vi.hoisted(() => ({
  command: vi.fn(),
  places: [] as any[],
  user: { uid: "tester", name: "Test Buyer", phone: "+231770000000", role: "customer" } as any,
}));
vi.mock("../utils/commandApi", () => ({ command: fixture.command, apiBase: () => "https://api.example" }));
vi.mock("../firebase/config", () => ({ auth: { currentUser: { uid: "tester" } }, app: {} }));
vi.mock("../context/AuthContext", () => ({ useAuth: () => ({ user: fixture.user, logout: vi.fn(), syncCurrentUser: vi.fn() }) }));
vi.mock("./Location", () => ({
  mapsKey: "",
  MONROVIA_CENTER: { lat: 6.3156, lng: -10.8074 },
  formatDuration: (s: number) => `${Math.max(1, Math.round(s / 60))} min`,
  formatDistance: (m: number) => `${(m / 1000).toFixed(1)} km`,
  fetchGoogleRouteV2: vi.fn().mockResolvedValue(null),
  SmallMap: () => null,
  RouteDirectionsDialog: () => null,
  LocationDialog: ({ onChoose }: any) => <button onClick={() => onChoose(fixture.places.shift())}>Choose place</button>,
}));
vi.mock("./Messages", () => ({ Inbox: () => null, putFile: vi.fn() }));
vi.mock("./Notifications", () => ({
  NotificationPage: () => null,
  setPushAccount: vi.fn().mockResolvedValue(undefined),
  disablePush: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../components/LoginModal", () => ({ LoginModal: () => null }));

import { Platform } from "./context";
import { Catalog } from "./Catalog";
import { CartSheet, Checkout, OrderDetail } from "./Commerce";
import { Rides } from "./Rides";
import WebPlatform from "./WebPlatform";
import { OfflineBanner, scheduleSlots, scheduledLabel } from "./CustomerPolish";
import { LANG_KEY, setLang } from "./i18n";

const platform = {
  requireLogin: vi.fn().mockResolvedValue(true),
  toast: vi.fn(),
  confirm: vi.fn().mockResolvedValue(true),
  cart: [] as any[],
  setCart: vi.fn(),
  add: vi.fn(),
  saved: new Set<string>(),
  toggleSaved: vi.fn(),
  openChat: vi.fn(),
  theme: "light" as const,
  setTheme: vi.fn(),
};
const wrap = (node: React.ReactNode, value: Partial<typeof platform> = {}) =>
  render(<Platform.Provider value={{ ...platform, ...value } as any}>{node}</Platform.Provider>);
const notFound = () => Object.assign(new Error("nothing"), { status: 404 });
const friday7pm = Date.parse("2099-01-02T19:00:00Z");

beforeEach(() => {
  fixture.command.mockReset();
  fixture.places = [];
  Object.defineProperty(navigator, "geolocation", { configurable: true, value: undefined });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  setLang("en");
  localStorage.clear();
  history.replaceState({}, "", "/");
});

describe("search", () => {
  const menu = [
    { id: "jollof", name: "Jollof rice", restaurantId: "k1", price: 5, category: "Mains" },
    { id: "chicken", name: "Fried chicken", restaurantId: "k2", price: 7, category: "Grill" },
  ];
  const kitchens = [
    { id: "k1", name: "Mama Jollof Kitchen", cuisine: "Liberian" },
    { id: "k2", name: "Chicken Shack", cuisine: "Grill" },
  ];
  beforeEach(() => {
    fixture.command.mockImplementation(async (path: string) => {
      if (path === "/v1/catalog/menu") return { items: menu };
      if (path === "/v1/catalog/restaurants") return { items: kitchens };
      return { items: [] };
    });
  });

  it("groups places and dishes in labelled lists, offers a spelling fix and says when nothing matches", async () => {
    wrap(<Catalog kind="food" />);
    const box = await screen.findByRole("searchbox", { name: "Search dishes and kitchens" });
    await screen.findAllByText("Jollof rice");
    fireEvent.change(box, { target: { value: "JOLLOF" } });
    const results = await screen.findByRole("region", { name: "Search results" });
    const places = within(results).getByRole("list", { name: /Places/ });
    expect(within(places).getByText("Mama Jollof Kitchen")).toBeTruthy();
    expect(within(places).queryByText("Chicken Shack")).toBeNull();
    const dishes = within(results).getByRole("list", { name: /Dishes/ });
    expect(within(dishes).getAllByRole("listitem")).toHaveLength(1);
    expect(within(dishes).getByText("Jollof rice")).toBeTruthy();

    fireEvent.change(box, { target: { value: "chiken" } });
    fireEvent.click(await screen.findByRole("button", { name: "Did you mean “chicken”?" }));
    expect((box as HTMLInputElement).value).toBe("chicken");
    expect(screen.queryByRole("button", { name: /Did you mean/ })).toBeNull();

    fireEvent.change(box, { target: { value: "pizza" } });
    expect(await screen.findByText("No results for “pizza”")).toBeTruthy();
  });
});

describe("itemised receipts", () => {
  const order = {
    id: "AU-1",
    version: 2,
    customerId: "tester",
    restaurantName: "Mama Kitchen",
    orderType: "food",
    diningMode: "pickup",
    status: "completed",
    items: [{ quantity: 2, menuItem: { name: "Jollof rice" }, itemTotal: 20 }],
    subtotal: 20,
    deliveryFee: 3,
    tax: 1,
    discount: 5,
    promo: { code: "SAVE5" },
    pointsDiscount: 2,
    pointsSpent: 200,
    tip: 1,
    total: 18,
    paymentMethod: "momo-mtn",
    paymentStatus: "confirmed_manual",
    paymentReference: "PAY-1",
    refund: { amountMinor: 400, status: "paid", reference: "RF-1" },
    scheduledFor: friday7pm,
  };
  const serve = (o: any) =>
    fixture.command.mockImplementation(async (path: string) => {
      if (path === "/v1/orders/AU-1") return { order: o };
      if (path === "/v1/orders/AU-1/events") return { events: [] };
      if (path === "/v1/orders/AU-1/receipt-link") return { path: "/receipt/abcdefghijklmnopqrstuv" };
      throw notFound();
    });

  it("shows every fee and saving, payment and refund, and opens the receipt in a new tab", async () => {
    serve(order);
    const tab = { opener: {}, location: { href: "" }, close: vi.fn() };
    const open = vi.spyOn(window, "open").mockReturnValue(tab as any);
    wrap(<OrderDetail id="AU-1" onClose={() => {}} />);
    const box = await screen.findByTestId("order-breakdown");
    const rows = within(box)
      .getAllByRole("term")
      .map((dt) => `${dt.textContent} ${dt.nextElementSibling?.textContent}`);
    expect(rows).toEqual([
      "Subtotal $20",
      "Delivery $3",
      "Tax $1",
      "Promo SAVE5 −$5",
      "Aura Points (200) −$2",
      "Rider tip $1",
      "Total $18",
    ]);
    expect(within(box).getByText("Payment: MTN MoMo · Paid · Ref PAY-1")).toBeTruthy();
    expect(within(box).getByText("Refund sent: $4 (RF-1)")).toBeTruthy();
    expect(screen.getByTestId("scheduled-note").textContent).toBe("Scheduled for Fri 19:00 GMT");

    fireEvent.click(screen.getByRole("button", { name: "Receipt" }));
    await waitFor(() => expect(tab.location.href).toBe("https://api.example/receipt/abcdefghijklmnopqrstuv"));
    expect(open).toHaveBeenCalledWith("", "_blank");
    expect(tab.opener).toBeNull();
    expect(fixture.command).toHaveBeenCalledWith("/v1/orders/AU-1/receipt-link", {});
  });

  it("keeps the short total for the business team, with the scheduled time", async () => {
    serve({ ...order, customerId: "someone-else" });
    wrap(<OrderDetail id="AU-1" onClose={() => {}} printable />);
    expect(await screen.findByText("Scheduled for Fri 19:00 GMT")).toBeTruthy();
    expect(screen.queryByTestId("order-breakdown")).toBeNull();
    expect(screen.queryByRole("button", { name: "Receipt" })).toBeNull();
    expect(screen.getByRole("button", { name: "Print" })).toBeTruthy();
  });
});

describe("scheduled orders", () => {
  const lines = [{ kind: "food", item: { id: "meal", name: "Meal", restaurantId: "kitchen", price: 10 }, quantity: 1 } as any];
  const merchant = { id: "kitchen", name: "QA Kitchen", isOpen: true };
  const routes = (quote: (body: any) => any) =>
    fixture.command.mockImplementation(async (path: string, body: any) => {
      if (path === "/v1/me/delivery")
        return body ? { saved: true } : { details: { name: "Ama", phone: "0770000000", address: "Sinkor", coords: { lat: 6.29, lng: -10.78 } } };
      if (path === "/v1/aura-points") return { balance: 0 };
      if (path === "/v1/order-quotes") return quote(body);
      if (path === "/v1/orders") return { order: { id: "AU-9" } };
      throw notFound();
    });

  it("offers times from 30 minutes to 7 days ahead in 15-minute steps, in GMT", () => {
    const now = Date.parse("2099-01-02T10:07:00Z");
    const slots = scheduleSlots(now, 30);
    expect(new Date(slots[0]).toISOString()).toBe("2099-01-02T10:45:00.000Z");
    expect(slots.every((t, i) => i === 0 || t - slots[i - 1] === 15 * 60000)).toBe(true);
    // Today and the next six days only.
    expect(new Date(slots.at(-1)!).toISOString()).toBe("2099-01-08T23:45:00.000Z");
    expect(scheduledLabel(friday7pm)).toBe("Scheduled for Fri 19:00 GMT");
    expect(scheduledLabel(friday7pm, "fr")).toBe("Prévue pour ven. 19:00 GMT");
  });

  it("sends scheduledFor in both the quote and the order", async () => {
    routes(() => ({ quote: { subtotal: 10, deliveryFee: 0, tax: 0, total: 10, amountMinor: 1000 } }));
    const onPlaced = vi.fn();
    wrap(<Checkout lines={lines} merchant={merchant} onClose={() => {}} onPlaced={onPlaced} />);
    await screen.findByRole("button", { name: "Place order · $10" });
    expect(screen.getByRole("button", { name: "As soon as possible" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Schedule" }));
    const time = screen.getByLabelText("Time (GMT)") as HTMLSelectElement;
    expect(screen.getByLabelText("Day")).toBeTruthy();
    const chosen = Number(time.options[time.options.length - 1].value);
    fireEvent.change(time, { target: { value: String(chosen) } });
    await waitFor(() =>
      expect(fixture.command.mock.calls.some(([p, b]) => p === "/v1/order-quotes" && b?.scheduledFor === chosen)).toBe(true),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Place order · $10" }));
    await waitFor(() => expect(onPlaced).toHaveBeenCalledWith("AU-9"));
    const create = fixture.command.mock.calls.find(([p]) => p === "/v1/orders")!;
    expect(create[1]).toMatchObject({ scheduledFor: chosen, diningMode: "delivery" });
    expect(platform.toast).toHaveBeenCalledWith("Order scheduled. You can track it in Orders.");
  });

  it("explains when the business is closed at the chosen time", async () => {
    routes((body) => {
      if (body.scheduledFor)
        throw Object.assign(new Error("QA Kitchen is closed at that time. Choose another time."), { status: 409, code: "MERCHANT_CLOSED" });
      return { quote: { subtotal: 10, tax: 0, total: 10, amountMinor: 1000 } };
    });
    wrap(<Checkout lines={lines} merchant={merchant} onClose={() => {}} onPlaced={() => {}} />);
    await screen.findByRole("button", { name: "Place order · $10" });
    fireEvent.click(screen.getByRole("button", { name: "Schedule" }));
    expect(await screen.findByText("QA Kitchen is closed at that time. Choose another time.")).toBeTruthy();
  });

  it("is not offered for live orders", async () => {
    fixture.command.mockImplementation(async (path: string) => {
      if (path === "/v1/live/live-1/quote") return { quote: { subtotal: 10, tax: 0, total: 10, amountMinor: 1000 } };
      if (path === "/v1/me/delivery") return { details: null };
      throw notFound();
    });
    wrap(<Checkout lines={lines} merchant={merchant} liveId="live-1" network="momo-mtn" onClose={() => {}} onPlaced={() => {}} />);
    await screen.findByRole("button", { name: "Place order · $10" });
    expect(screen.queryByRole("button", { name: "Schedule" })).toBeNull();
  });
});

describe("scheduled rides", () => {
  const trip = {
    id: "RI-1",
    status: "scheduled",
    version: 4,
    scheduledFor: friday7pm,
    pickupAddress: "Sinkor",
    destinationAddress: "Airport",
  };

  it("lists upcoming trips apart from the active ride and cancels one", async () => {
    fixture.command.mockImplementation(async (path: string, body: any) => {
      if (path === "/v1/rides") return { active: null, rides: [trip, { ...trip, id: "RI-0", status: "completed" }] };
      if (path === "/v1/places/saved") return { places: [] };
      if (path === "/v1/rides/RI-1/action") return { ride: { ...trip, status: "cancelled" } };
      throw notFound();
    });
    wrap(<Rides />);
    const list = await screen.findByRole("region", { name: "Upcoming trips" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(1);
    expect(within(list).getByText("Fri 19:00 GMT · Scheduled")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Where to?" })).toBeTruthy();
    fireEvent.click(within(list).getByRole("button", { name: "Cancel trip: Sinkor → Airport" }));
    await waitFor(() =>
      expect(fixture.command).toHaveBeenCalledWith("/v1/rides/RI-1/action", { action: "cancel", expectedVersion: 4 }),
    );
    expect(platform.confirm).toHaveBeenCalled();
  });

  it("books a trip for later with the quote", async () => {
    const now = Date.now();
    fixture.command.mockImplementation(async (path: string, body: any) => {
      if (path === "/v1/rides") return body ? { ride: { id: "RI-2", status: "scheduled" } } : { active: null, rides: [] };
      if (path === "/v1/places/saved") return { places: [] };
      if (path === "/v1/rides/quote")
        return {
          quote: {
            id: "RQ-12345678", fareMinor: 350, lowMinor: 325, highMinor: 400, multiplier: 1, reasons: [],
            tripSeconds: 780, pickupSeconds: 240, arrivalAt: now + 1020000, serverNow: now, expiresAt: now + 300000,
            route: { distanceMeters: 4200, duration: "780s" },
          },
        };
      throw notFound();
    });
    fixture.places = [
      { address: "Tubman Blvd, Sinkor", coords: { lat: 6.29, lng: -10.78 } },
      { address: "ELWA Junction", coords: { lat: 6.24, lng: -10.7 } },
    ];
    wrap(<Rides />);
    await userEvent.click(screen.getByRole("button", { name: /Pickup/ }));
    await userEvent.click(screen.getByRole("button", { name: "Choose place" }));
    await userEvent.click(screen.getByRole("button", { name: /Destination/ }));
    await userEvent.click(screen.getByRole("button", { name: "Choose place" }));
    expect(screen.getByRole("button", { name: "Ride now" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Schedule" }));
    const time = screen.getByLabelText("Time (GMT)") as HTMLSelectElement;
    const chosen = Number(time.value);
    expect(chosen - Date.now()).toBeGreaterThanOrEqual(20 * 60000 - 1000);
    await userEvent.click(await screen.findByRole("button", { name: "Schedule Keke · $3.50" }));
    await waitFor(() => {
      const call = fixture.command.mock.calls.find(([p, b]) => p === "/v1/rides" && b);
      expect(call?.[1]).toMatchObject({ quoteId: "RQ-12345678", scheduledFor: chosen });
    });
    expect(platform.toast).toHaveBeenCalledWith("Trip scheduled.");
  });
});

describe("offline banner", () => {
  it("appears when the connection drops and hides when it is back", () => {
    render(<OfflineBanner />);
    const banner = screen.getByTestId("offline-banner");
    expect(banner.getAttribute("role")).toBe("status");
    expect(banner.getAttribute("aria-live")).toBe("polite");
    expect(banner.textContent).toBe("");
    act(() => {
      window.dispatchEvent(new Event("offline"));
    });
    expect(banner.textContent).toBe("You're offline. Some things may not load.");
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    expect(banner.textContent).toBe("");
  });
});

describe("English and French", () => {
  it("switches the app to French from the footer, saves it and sets the page language", async () => {
    fixture.command.mockImplementation(async () => ({ items: [], orders: [], notifications: [], conversations: [] }));
    history.replaceState({}, "", "/food");
    render(<WebPlatform />);
    const nav = await screen.findByRole("navigation", { name: "Main apps" });
    // Shopping is the home page and comes before Food and Groceries.
    expect(within(nav).getAllByRole("button").map((b) => b.textContent).slice(2, 5)).toEqual(["Shopping", "Food", "Groceries"]);
    expect(within(nav).getByRole("button", { name: "Groceries" })).toBeTruthy();
    // Icon-only header buttons have names.
    for (const name of ["Saved items", "Messages", "Notifications", "Business workspace", "Account"])
      expect(within(screen.getByRole("banner")).getByRole("button", { name })).toBeTruthy();
    expect(document.documentElement.lang).toBe("en");

    const footer = screen.getByRole("contentinfo");
    fireEvent.click(within(footer).getByRole("button", { name: "Français" }));

    const navFr = screen.getByRole("navigation", { name: "Applications principales" });
    expect(within(navFr).getByRole("button", { name: "Épicerie" })).toBeTruthy();
    expect(within(navFr).getByRole("button", { name: "Repas" })).toBeTruthy();
    for (const name of ["Favoris", "Messages", "Notifications", "Espace professionnel", "Compte"])
      expect(within(screen.getByRole("banner")).getByRole("button", { name })).toBeTruthy();
    // With no kitchens yet, Food shows only the invitation card, in French.
    expect(screen.getByRole("heading", { name: "Amenez votre cuisine sur Aura" })).toBeTruthy();
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(within(footer).getByRole("button", { name: "Pour les entreprises" })).toBeTruthy();
    expect(within(footer).getByRole("button", { name: "Français" }).getAttribute("aria-pressed")).toBe("true");
    expect(document.documentElement.lang).toBe("fr");
    expect(localStorage.getItem(LANG_KEY)).toBe("fr");
  });

  it("shows checkout, the When choice and the basket in French", async () => {
    setLang("fr");
    fixture.command.mockImplementation(async (path: string) => {
      if (path === "/v1/order-quotes") return { quote: { subtotal: 10, tax: 0, total: 10, amountMinor: 1000 } };
      if (path === "/v1/aura-points") return { balance: 0 };
      if (path === "/v1/me/delivery") return { details: null };
      throw notFound();
    });
    const lines = [{ kind: "food", item: { id: "meal", name: "Riz jollof", restaurantId: "kitchen", price: 10 }, quantity: 1 } as any];
    wrap(<Checkout lines={lines} merchant={{ id: "kitchen", name: "QA" }} onClose={() => {}} onPlaced={() => {}} />);
    expect(await screen.findByRole("button", { name: "Commander · $10" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Récapitulatif de la commande" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Dès que possible" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Programmer" }));
    expect(screen.getByLabelText("Heure (GMT)")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Fermer la fenêtre" })).toBeTruthy();
  });
});

describe("basket accessibility", () => {
  it("names the quantity buttons after the item", () => {
    const cart = [{ kind: "food", item: { id: "meal", name: "Jollof rice", restaurantId: "k1", price: 5 }, quantity: 2 }];
    wrap(<CartSheet kind="food" onClose={() => {}} />, { cart });
    expect(screen.getByRole("button", { name: "Reduce quantity of Jollof rice" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Increase quantity of Jollof rice" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Close dialog" })).toBeTruthy();
  });
});
