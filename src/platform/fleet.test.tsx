// Business command center: the live rider list and assigning waiting orders.
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const fixture = vi.hoisted(() => ({ command: vi.fn(), assigned: false }));
vi.mock("../context/AuthContext", () => ({
  useAuth: () => ({ user: { uid: "owner", role: "customer" }, logout: vi.fn() }),
}));
vi.mock("../firebase/config", () => ({ auth: { currentUser: { uid: "owner" } }, app: {} }));
vi.mock("../utils/commandApi", () => ({ command: fixture.command }));
vi.mock("./Location", () => ({ mapsKey: "", MONROVIA_CENTER: { lat: 6.3, lng: -10.8 } }));

import { FleetCommand, seenAgo } from "./Fleet";

const fleet = () => ({
  business: { id: "r1", name: "Mama Kitchen", coords: { lat: 6.3, lng: -10.8 } },
  counts: fixture.assigned ? { total: 2, delivering: 1, collecting: 1 } : { total: 3, delivering: 1, available: 1, offline: 1 },
  riders: [
    { uid: "joe", name: "Joe Kollie", phone: "+231770000001", status: "delivering", lastSeenSeconds: 4,
      location: { lat: 6.29, lng: -10.79 }, order: { id: "o1", customerName: "Amy", deliveryArea: "Sinkor" } },
    { uid: "ann", name: "Ann", status: fixture.assigned ? "collecting" : "available", lastSeenSeconds: 30, location: { lat: 6.31, lng: -10.79 }, order: null },
    ...(fixture.assigned ? [] : [{ uid: "sam", name: "Sam", status: "offline", lastSeenSeconds: 700, stale: true, location: null, order: null }]),
  ],
  waiting: fixture.assigned ? [] : [{ id: "o2", version: 4, status: "plating", customerName: "Ben", deliveryArea: "Congo Town" }],
});

afterEach(() => {
  cleanup();
  fixture.command.mockReset();
  fixture.assigned = false;
});

function serve() {
  fixture.command.mockImplementation(async (path: string) => {
    if (path.endsWith("/assign")) {
      fixture.assigned = true;
      return { order: {} };
    }
    return fleet();
  });
}

it("lists each rider with what they are doing and how fresh their location is", async () => {
  serve();
  render(<FleetCommand businessId="r1" poll={0} />);
  expect(await screen.findByText("Joe Kollie")).toBeTruthy();
  expect(screen.getByText("Delivering · Live")).toBeTruthy();
  expect(screen.getByText("Amy · Sinkor")).toBeTruthy();
  expect(screen.getByText("Offline · 12 min ago")).toBeTruthy();
  expect(screen.getByLabelText("Call Joe Kollie").getAttribute("href")).toBe("tel:+231770000001");
  expect(screen.getByText(/Waiting for a rider 1/)).toBeTruthy();
  // Staff who cannot manage do not get Assign.
  expect(screen.queryByRole("button", { name: "Assign" })).toBeNull();
  // Filtering by status narrows the list.
  await userEvent.click(screen.getByRole("button", { name: /Offline 1/ }));
  expect(screen.queryByText("Joe Kollie")).toBeNull();
  expect(screen.getByText("Sam")).toBeTruthy();
});

it("a manager sends an available rider to a waiting order", async () => {
  serve();
  render(<FleetCommand businessId="r1" canAssign poll={0} />);
  await userEvent.click(await screen.findByRole("button", { name: "Assign" }));
  const dialog = await screen.findByRole("dialog");
  expect(within(dialog).queryByText("Joe Kollie")).toBeNull();
  await userEvent.click(within(dialog).getByText("Ann"));
  await waitFor(() =>
    expect(fixture.command).toHaveBeenCalledWith("/v1/business/r1/assign", { orderId: "o2", driverId: "ann", expectedVersion: 4 }),
  );
  expect(await screen.findByText("Going to collect · 30 s ago")).toBeTruthy();
  expect(screen.queryByText("Ben")).toBeNull();
});

it("says how long ago a rider was seen", () => {
  expect(seenAgo(null)).toBe("No location yet");
  expect(seenAgo(5)).toBe("Live");
  expect(seenAgo(45)).toBe("45 s ago");
  expect(seenAgo(7300)).toBe("2 h ago");
});
