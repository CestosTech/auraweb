// Business and rider tools: pause or slow down orders, sales report,
// printable tickets and turn-by-turn links for couriers and drivers.
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const command = vi.hoisted(() => vi.fn());
vi.mock("../utils/commandApi", () => ({ command, apiBase: () => "https://api.example" }));
vi.mock("../firebase/config", () => ({ auth: { currentUser: { uid: "tester" } }, app: {} }));
vi.mock("../context/AuthContext", () => ({ useAuth: () => ({ user: { uid: "tester" }, logout: vi.fn() }) }));
vi.mock("./Location", () => ({
  mapsKey: "",
  MONROVIA_CENTER: { lat: 6.3156, lng: -10.8074 },
  formatDuration: (s: number) => `${Math.max(1, Math.round(s / 60))} min`,
  formatDistance: (m: number) => `${(m / 1000).toFixed(1)} km`,
  fetchGoogleRouteV2: vi.fn().mockResolvedValue(null),
  SmallMap: () => null,
  RouteDirectionsDialog: () => null,
  LocationDialog: () => null,
}));

import { Platform } from "./context";
import { Driver } from "./Rides";
import { Checkout } from "./Commerce";
import {
  AvailabilityControl,
  NavLinks,
  PrintTicketButton,
  SalesReport,
  customerAvailabilityNote,
  reportRange,
} from "./MerchantTools";

afterEach(() => {
  cleanup();
  command.mockReset();
  history.replaceState({}, "", "/");
});

const platform = {
  requireLogin: vi.fn().mockResolvedValue(true),
  toast: vi.fn(),
  confirm: vi.fn().mockResolvedValue(true),
  cart: [],
  setCart: vi.fn(),
};
const wrap = (node: React.ReactNode) => render(<Platform.Provider value={platform as any}>{node}</Platform.Provider>);
const later = Date.parse("2099-01-01T12:30:00Z");

describe("availability", () => {
  it("pauses new orders and shows until when, in Liberia time", async () => {
    command.mockResolvedValue({ availability: { mode: "paused", until: later } });
    const onChanged = vi.fn();
    render(<AvailabilityControl merchantId="kitchen-1" merchant={{ isOpen: true }} onChanged={onChanged} />);
    expect(screen.getByTestId("availability-status").textContent).toBe("Taking orders normally");
    expect(screen.queryByRole("button", { name: "Take orders normally" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Pause new orders" }));
    fireEvent.click(await screen.findByRole("button", { name: "30 minutes" }));
    await waitFor(() => expect(screen.getByTestId("availability-status").textContent).toBe("Paused until 12:30"));
    expect(command).toHaveBeenCalledWith("/v1/merchants/kitchen-1/availability", { mode: "paused", minutes: 30 });
    expect(onChanged).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Take orders normally" })).toBeTruthy();
  });

  it("marks the kitchen busy for an hour and can go back to normal", async () => {
    command.mockResolvedValueOnce({ availability: { mode: "busy", until: later, extraMinutes: 30 } }).mockResolvedValueOnce({ availability: { mode: "open" } });
    render(<AvailabilityControl merchantId="kitchen-1" merchant={{}} />);
    fireEvent.click(screen.getByRole("button", { name: "Busy: add 30 minutes" }));
    await waitFor(() =>
      expect(screen.getByTestId("availability-status").textContent).toBe("Busy until 12:30 · orders take 30 minutes longer"),
    );
    expect(command).toHaveBeenCalledWith("/v1/merchants/kitchen-1/availability", { mode: "busy", minutes: 60, extraMinutes: 30 });
    fireEvent.click(screen.getByRole("button", { name: "Take orders normally" }));
    await waitFor(() => expect(screen.getByTestId("availability-status").textContent).toBe("Taking orders normally"));
    expect(command).toHaveBeenLastCalledWith("/v1/merchants/kitchen-1/availability", { mode: "open" });
  });

  it("reads the current mode from the merchant record", () => {
    render(<AvailabilityControl merchantId="k" merchant={{ pausedUntil: later }} />);
    expect(screen.getByTestId("availability-status").textContent).toBe("Paused until 12:30");
  });

  it("tells customers when a business is paused or busy", () => {
    const now = Date.parse("2099-01-01T12:00:00Z");
    expect(customerAvailabilityNote({ pausedUntil: later }, now)).toBe("Not taking orders until 12:30");
    expect(customerAvailabilityNote({ busyUntil: later, busyExtraMinutes: 15 }, now)).toBe("Busy — orders take about 15 minutes longer");
    expect(customerAvailabilityNote({ pausedUntil: now - 1, busyUntil: now - 1, busyExtraMinutes: 15 }, now)).toBeNull();
  });

  it("checkout shows the note and the server's message when the kitchen is paused", async () => {
    command.mockImplementation(async (path: string) => {
      if (path === "/v1/order-quotes")
        throw Object.assign(new Error("QA Kitchen is not taking new orders right now. Try again after 12:30."), {
          status: 409,
          code: "MERCHANT_PAUSED",
        });
      throw Object.assign(new Error("nothing"), { status: 404 });
    });
    wrap(
      <Checkout
        lines={[{ kind: "food", item: { id: "meal", name: "Meal", restaurantId: "kitchen", price: 10 }, quantity: 1 } as any]}
        merchant={{ id: "kitchen", name: "QA Kitchen", isOpen: true, pausedUntil: later }}
        onClose={() => {}}
        onPlaced={() => {}}
      />,
    );
    expect(screen.getByText("Not taking orders until 12:30")).toBeTruthy();
    expect(await screen.findByText("QA Kitchen is not taking new orders right now. Try again after 12:30.")).toBeTruthy();
  });
});

describe("sales report", () => {
  it("asks for the last 7 days and shows totals, days and top items", async () => {
    command.mockResolvedValue({
      from: "2026-11-28",
      to: "2026-12-04",
      truncated: false,
      totals: { orders: 12, completed: 10, cancelled: 2, salesMinor: 25000, tipsMinor: 300, averageMinor: 2500 },
      days: [
        { date: "2026-12-03", orders: 4, salesMinor: 10000 },
        { date: "2026-12-04", orders: 6, salesMinor: 15000 },
      ],
      hours: [{ hour: 12, orders: 6, salesMinor: 15000 }],
      topItems: [
        { id: "jollof", name: "Jollof rice", quantity: 8, salesMinor: 16000 },
        { id: "fufu", name: "Fufu", quantity: 3, salesMinor: 9000 },
      ],
      payments: { "momo-mtn": 7, cod: 3 },
      modes: { delivery: 9, pickup: 1 },
    });
    render(<SalesReport merchantId="kitchen-1" onClose={vi.fn()} />);
    const totals = await screen.findByTestId("report-totals");
    const { from, to } = reportRange(7);
    expect(command).toHaveBeenCalledWith(`/v1/merchants/kitchen-1/report?from=${from}&to=${to}`, undefined, undefined, true);
    expect(within(totals).getByText("Sales").nextSibling?.textContent).toBe("$250");
    expect(within(totals).getByText("Average order").nextSibling?.textContent).toBe("$25");
    expect(within(totals).getByText("Cancelled").nextSibling?.textContent).toBe("2");
    expect(screen.getByText("1. Jollof rice")).toBeTruthy();
    expect(screen.getByText("$160")).toBeTruthy();
    expect(screen.getByText("12:00")).toBeTruthy();
    expect(screen.getByText("Momo Mtn")).toBeTruthy();
    expect(screen.queryByText(/too many orders/)).toBeNull();
  });

  it("switches to today", async () => {
    command.mockResolvedValue({ from: "x", to: "x", truncated: true, totals: {}, days: [], hours: [], topItems: [], payments: {}, modes: {} });
    render(<SalesReport merchantId="kitchen-1" onClose={vi.fn()} />);
    await screen.findByTestId("report-totals");
    fireEvent.click(screen.getByRole("button", { name: "Today" }));
    const { from, to } = reportRange(1);
    expect(from).toBe(to);
    await waitFor(() => expect(command).toHaveBeenLastCalledWith(`/v1/merchants/kitchen-1/report?from=${from}&to=${to}`, undefined, undefined, true));
    expect(await screen.findByText(/too many orders/)).toBeTruthy();
  });
});

describe("print ticket", () => {
  it("opens the ticket page in a tab opened during the click", async () => {
    const tab = { opener: {}, location: { href: "" }, close: vi.fn() };
    const open = vi.spyOn(window, "open").mockReturnValue(tab as unknown as Window);
    command.mockResolvedValue({ path: "/ticket/abcdefghijklmnopqrstuv" });
    render(<PrintTicketButton orderId="AU-1" />);
    fireEvent.click(screen.getByRole("button", { name: "Print" }));
    expect(open).toHaveBeenCalledWith("", "_blank");
    await waitFor(() => expect(tab.location.href).toBe("https://api.example/ticket/abcdefghijklmnopqrstuv"));
    expect(tab.opener).toBeNull();
    expect(command).toHaveBeenCalledWith("/v1/orders/AU-1/ticket", {});
    open.mockRestore();
  });

  it("closes the blank tab and explains when printing fails", async () => {
    const tab = { opener: {}, location: { href: "" }, close: vi.fn() };
    const open = vi.spyOn(window, "open").mockReturnValue(tab as unknown as Window);
    command.mockRejectedValue(Object.assign(new Error("Only the business team can do this."), { status: 403 }));
    render(<PrintTicketButton orderId="AU-1" />);
    fireEvent.click(screen.getByRole("button", { name: "Print" }));
    expect(await screen.findByText("Only the business team can do this.")).toBeTruthy();
    expect(tab.close).toHaveBeenCalled();
    open.mockRestore();
  });
});

describe("navigation links", () => {
  const hrefs = () =>
    [screen.getByRole("link", { name: "Open in Google Maps" }), screen.getByRole("link", { name: "Open in Waze" })].map((a) => [
      a.getAttribute("href"),
      a.getAttribute("target"),
      a.getAttribute("rel"),
    ]);

  it("links to Google Maps and Waze, and hides without coordinates", () => {
    const view = render(<NavLinks to={{ lat: 6.3, lng: -10.8 }} />);
    expect(hrefs()).toEqual([
      ["https://www.google.com/maps/dir/?api=1&destination=6.3,-10.8", "_blank", "noopener noreferrer"],
      ["https://waze.com/ul?ll=6.3,-10.8&navigate=yes", "_blank", "noopener noreferrer"],
    ]);
    view.unmount();
    render(<NavLinks to={null} />);
    render(<NavLinks to={{ lat: undefined, lng: -10.8 }} />);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("drivers get directions to the pickup, then the destination", async () => {
    history.replaceState({}, "", "/driver?mode=rides");
    let status = "accepted";
    command.mockImplementation(async (path: string) =>
      path === "/v1/ride-driver"
        ? {
            presence: { vehicleType: "taxi", online: true },
            ride: { id: "R1", status, version: 1, pickupAddress: "A", destinationAddress: "B", pickupCoords: { lat: 6.31, lng: -10.8 }, destinationCoords: { lat: 6.25, lng: -10.7 } },
          }
        : {},
    );
    const view = wrap(<Driver />);
    expect((await screen.findByRole("link", { name: "Open in Google Maps" })).getAttribute("href")).toContain("destination=6.31,-10.8");
    view.unmount();
    status = "in_progress";
    wrap(<Driver />);
    expect((await screen.findByRole("link", { name: "Open in Waze" })).getAttribute("href")).toBe("https://waze.com/ul?ll=6.25,-10.7&navigate=yes");
  });

  it("couriers go to the restaurant first, then the customer", async () => {
    history.replaceState({}, "", "/driver");
    let orderStatus = "plating";
    command.mockImplementation(async (path: string) => {
      if (path === "/v1/delivery-driver") return { presence: { online: true } };
      if (path === "/v1/orders?scope=driver")
        return {
          orders: [
            { id: "AU-1", orderType: "food", status: orderStatus, version: 1, restaurantName: "Mama Kitchen", restaurantCoords: { lat: 6.3, lng: -10.79 }, deliveryCoords: { lat: 6.28, lng: -10.76 } },
          ],
        };
      return {};
    });
    const view = wrap(<Driver />);
    expect((await screen.findByRole("link", { name: "Open in Google Maps" })).getAttribute("href")).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=6.3,-10.79",
    );
    expect(screen.getByText("Directions to Mama Kitchen")).toBeTruthy();
    view.unmount();
    orderStatus = "en-route";
    wrap(<Driver />);
    expect((await screen.findByRole("link", { name: "Open in Google Maps" })).getAttribute("href")).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=6.28,-10.76",
    );
  });
});
