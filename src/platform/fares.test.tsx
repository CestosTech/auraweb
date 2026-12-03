// Aura-quoted ride fares, arrival times and neighbourhood delivery fees on
// the web. See aura-mobile "DYNAMIC PRICING AND ETAS.md".
import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const fixture = vi.hoisted(() => ({
  user: { uid: "tester", name: "Test Buyer", role: "customer" } as any,
  command: vi.fn(),
  places: [] as any[],
}));
vi.mock("../context/AuthContext", () => ({
  useAuth: () => ({ user: fixture.user, logout: vi.fn() }),
}));
vi.mock("../firebase/config", () => ({ auth: { currentUser: { uid: "tester" } }, app: {} }));
vi.mock("../utils/commandApi", () => ({ command: fixture.command }));
vi.mock("./Location", () => ({
  mapsKey: "",
  MONROVIA_CENTER: { lat: 6.3156, lng: -10.8074 },
  formatDuration: (s: number) => `${Math.max(1, Math.round(s / 60))} min`,
  formatDistance: (m: number) => `${(m / 1000).toFixed(1)} km`,
  fetchGoogleRouteV2: vi.fn().mockResolvedValue(null),
  SmallMap: () => null,
  RouteDirectionsDialog: () => null,
  // The picker hands back the next prepared place.
  LocationDialog: ({ onChoose }: any) => (
    <button onClick={() => onChoose(fixture.places.shift())}>Choose place</button>
  ),
}));

import { Platform } from "./context";
import { Rides, Driver, rideEtaText } from "./Rides";
import { Checkout, orderArrivalText } from "./Commerce";
import { KitchenDeliveryPills } from "./DeliveryEstimate";

const platform = {
  requireLogin: vi.fn().mockResolvedValue(true),
  toast: vi.fn(),
  confirm: vi.fn().mockResolvedValue(true),
  cart: [],
  setCart: vi.fn(),
  add: vi.fn(),
  saved: new Set<string>(),
  toggleSaved: vi.fn(),
  openChat: vi.fn(),
  theme: "light" as const,
  setTheme: vi.fn(),
};
const wrap = (node: React.ReactNode) =>
  render(<Platform.Provider value={platform as any}>{node}</Platform.Provider>);

const quote = (id: string, fareMinor: number, reasons: string[] = []) => {
  const now = Date.now();
  return {
    quote: {
      id, fareMinor, lowMinor: 325, highMinor: 400, multiplier: 1, reasons,
      tripSeconds: 780, pickupSeconds: 240, arrivalAt: now + 1020000,
      serverNow: now, expiresAt: now + 300000,
      route: { distanceMeters: 4200, duration: "780s" },
    },
  };
};
const notFound = () => Object.assign(new Error("nothing"), { status: 404 });

beforeEach(() => {
  fixture.user = { uid: "tester", name: "Test Buyer", role: "customer" };
  fixture.command.mockReset();
  fixture.places = [];
  Object.defineProperty(navigator, "geolocation", { configurable: true, value: undefined });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

async function chooseTrip() {
  fixture.places = [
    { address: "Tubman Blvd, Sinkor", coords: { lat: 6.29, lng: -10.78 } },
    { address: "ELWA Junction", coords: { lat: 6.24, lng: -10.7 } },
  ];
  await userEvent.click(screen.getByRole("button", { name: /Pickup/ }));
  await userEvent.click(screen.getByRole("button", { name: "Choose place" }));
  await userEvent.click(screen.getByRole("button", { name: /Destination/ }));
  await userEvent.click(screen.getByRole("button", { name: "Choose place" }));
}

it("riders see Aura's fare, pickup and arrival before booking, and book with that quote", async () => {
  let fare = 350;
  fixture.command.mockImplementation(async (path: string, body: any) => {
    if (path === "/v1/rides") {
      if (body) return { ride: { id: "R1" } };
      return { rides: [], active: null };
    }
    if (path === "/v1/rides/quote") return quote(`RQ-${fare}`, fare);
    if (path === "/v1/places/saved") return { places: [] };
    throw notFound();
  });
  wrap(<Rides />);
  await chooseTrip();
  const card = await screen.findByTestId("fare-card");
  expect(card.textContent).toContain("$3.50");
  expect(card.textContent).toContain("Similar trips cost $3.25–$4");
  expect(card.textContent).toContain("Pickup in about 4 min");
  expect(card.textContent).toContain("Arrive around");
  expect(screen.queryByText(/review and confirm your driver/i)).toBeNull();
  const quoteCall = fixture.command.mock.calls.find(([p]) => p === "/v1/rides/quote")!;
  expect(quoteCall[1]).toMatchObject({ vehicleType: "kekeh", requestType: "passenger" });

  // A different vehicle is priced again.
  fare = 600;
  await userEvent.click(screen.getByRole("radio", { name: /Taxi/ }));
  await screen.findByRole("button", { name: "Book Taxi · $6" });
  expect(fixture.command.mock.calls.filter(([p]) => p === "/v1/rides/quote").at(-1)?.[1].vehicleType).toBe("taxi");

  await userEvent.click(screen.getByRole("button", { name: "Book Taxi · $6" }));
  await waitFor(() =>
    expect(fixture.command.mock.calls.some(([p, b]) => p === "/v1/rides" && b?.quoteId === "RQ-600")).toBe(true),
  );
});

it("a fare that changed is shown again before the rider can book", async () => {
  let fare = 350, refuse = true;
  fixture.command.mockImplementation(async (path: string, body: any) => {
    if (path === "/v1/rides") {
      if (!body) return { rides: [], active: null };
      if (refuse) {
        refuse = false;
        fare = 425;
        throw Object.assign(new Error("The fare has changed."), { status: 409, code: "QUOTE_EXPIRED" });
      }
      return { ride: { id: "R1" } };
    }
    if (path === "/v1/rides/quote") return quote(`RQ-${fare}`, fare, fare > 350 ? ["High demand nearby"] : []);
    if (path === "/v1/places/saved") return { places: [] };
    throw notFound();
  });
  wrap(<Rides />);
  await chooseTrip();
  await userEvent.click(await screen.findByRole("button", { name: "Book Keke · $3.50" }));
  await screen.findByText("The fare changed. Check the new fare, then book.");
  await screen.findByRole("button", { name: "Book Keke · $4.25" });
  expect(screen.getByText("High demand nearby")).toBeTruthy();
});

it("guests are asked to sign in before they see a fare", async () => {
  fixture.user = null;
  fixture.command.mockImplementation(async () => {
    throw notFound();
  });
  wrap(<Rides />);
  await chooseTrip();
  expect(await screen.findByRole("button", { name: "Sign in to see your fare" })).toBeTruthy();
  expect(fixture.command.mock.calls.some(([p]) => p === "/v1/rides/quote")).toBe(false);
});

it("drivers see the quoted fare and accept it; they no longer set prices", async () => {
  history.replaceState({}, "", "/driver?mode=rides");
  const ride = {
    id: "R1", status: "driver_notified", version: 3, pickupAddress: "A", destinationAddress: "B",
    distanceMeters: 4200, tripSeconds: 780, quotedFareMinor: 450,
  };
  fixture.command.mockImplementation(async (path: string) => {
    if (path === "/v1/ride-driver") return { presence: { vehicleType: "taxi", online: true }, ride };
    return {};
  });
  wrap(<Driver />);
  expect((await screen.findByTestId("offer-fare")).textContent).toContain("$4.50");
  expect(screen.queryByText(/Base price/)).toBeNull();
  expect(screen.queryByText(/Proposed fare/)).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Accept ride" }));
  await waitFor(() =>
    expect(fixture.command).toHaveBeenCalledWith("/v1/rides/R1/respond", { action: "accept", expectedVersion: 3 }),
  );
});

it("arrival text counts from the server clock", () => {
  const now = Date.now();
  expect(rideEtaText({ status: "driver_en_route", eta: { pickupSeconds: 250 } })).toBe("Driver arrives in about 5 min");
  expect(rideEtaText({ status: "in_progress", eta: { arrivalAt: now + 600000, pickupSeconds: null }, serverNow: now })).toMatch(/^You arrive around /);
  expect(rideEtaText({ status: "searching" })).toBeNull();
  expect(orderArrivalText({ arrivalAt: now + 25 * 60000, serverNow: now })).toMatch(/about 25 min$/);
  expect(orderArrivalText({ arrivalAt: now + 1000, serverNow: now })).toBe("Arriving now");
});

const meal = { id: "meal", name: "Meal", restaurantId: "kitchen", price: 10, isAvailable: true, images: [] };
const kitchen = { id: "kitchen", name: "QA Kitchen", isOpen: true };
const details = { name: "Test Buyer", phone: "+231770000000", address: "Test address", area: "Sinkor", coords: { lat: 6.29, lng: -10.78 } };

it("checkout sends the pin, shows the neighbourhood fee and arrival window, and offers pickup where the kitchen does not deliver", async () => {
  let served = true;
  fixture.command.mockImplementation(async (path: string, body: any) => {
    if (path === "/v1/me/delivery") return { details };
    if (path === "/v1/order-quotes") {
      if (body.diningMode === "delivery" && !served)
        throw Object.assign(new Error("Not served"), { status: 422, code: "AREA_NOT_SERVED" });
      return {
        quote: { subtotal: 10, deliveryFee: body.diningMode === "delivery" ? 1.5 : 0, tax: 0, total: 11.5, amountMinor: 1150,
          ...(body.diningMode === "delivery" ? { deliveryZone: { id: "sinkor-lower", name: "Sinkor" } } : {}) },
        estimate: body.diningMode === "delivery" ? { minMinutes: 25, maxMinutes: 35 } : null,
      };
    }
    throw notFound();
  });
  const view = wrap(<Checkout lines={[{ kind: "food", item: meal, quantity: 1 } as any]} merchant={kitchen} onClose={() => {}} onPlaced={() => {}} />);
  await screen.findByText("Delivery to Sinkor");
  expect((await screen.findByTestId("checkout-eta")).textContent).toContain("25–35 min");
  await waitFor(() =>
    expect(fixture.command.mock.calls.some(([p, b]) => p === "/v1/order-quotes" && b.deliveryCoords?.lat === 6.29)).toBe(true),
  );
  view.unmount();

  served = false;
  wrap(<Checkout lines={[{ kind: "food", item: meal, quantity: 1 } as any]} merchant={kitchen} onClose={() => {}} onPlaced={() => {}} />);
  await userEvent.click(await screen.findByRole("button", { name: "Pick it up instead" }));
  await waitFor(() =>
    expect(fixture.command.mock.calls.some(([p, b]) => p === "/v1/order-quotes" && b.diningMode === "pickup")).toBe(true),
  );
  await waitFor(() => expect(screen.queryByTestId("checkout-eta")).toBeNull());
});

it("a kitchen page shows the fee and time for the saved address, or that it does not deliver there", async () => {
  let estimate: any = { served: true, feeMinor: 150, zoneName: "Sinkor", minMinutes: 25, maxMinutes: 35 };
  fixture.command.mockImplementation(async (path: string, body: any) => {
    if (path === "/v1/me/delivery") return { details };
    if (path === "/v1/food/estimates") {
      expect(body).toMatchObject({ orderType: "food", merchantIds: ["kitchen"], coords: details.coords });
      return { estimates: { kitchen: estimate } };
    }
    throw notFound();
  });
  const view = wrap(<KitchenDeliveryPills kitchen={{ ...kitchen, deliveryFeeUsd: 1.5 }} />);
  await screen.findByText("Delivery $1.50 to Sinkor");
  expect(screen.getByTestId("delivery-time").textContent).toContain("25–35 min");
  view.unmount();

  estimate = { served: false, feeMinor: null };
  wrap(<KitchenDeliveryPills kitchen={{ ...kitchen, deliveryFeeUsd: 1.5 }} />);
  expect(await screen.findByTestId("delivery-unserved")).toBeTruthy();
});

it("guests see the kitchen's lowest fee as a starting price", () => {
  fixture.user = null;
  wrap(<KitchenDeliveryPills kitchen={{ ...kitchen, deliveryFeeUsd: 1.5 }} />);
  expect(screen.getByTestId("delivery-fee").textContent).toBe("Delivery from $1.50");
  expect(fixture.command).not.toHaveBeenCalled();
});
