import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const fixture = vi.hoisted(() => ({ command: vi.fn() }));
vi.mock("../context/AuthContext", () => ({
  useAuth: () => ({ user: { uid: "tester", role: "customer" }, logout: vi.fn() }),
}));
vi.mock("../firebase/config", () => ({ auth: { currentUser: { uid: "tester" } }, app: {} }));
vi.mock("../utils/commandApi", () => ({ command: fixture.command }));

import { centsFrom, DeliveryFeesEditor, RidePricingPanel, NeighbourhoodsPanel } from "./Pricing";

const apiError = (code: string, message: string, status = 400) =>
  Object.assign(new Error(message), { code, status });

const zones = Array.from({ length: 10 }, (_, i) => ({
  id: `zone-${i + 1}`,
  name: `Zone ${i + 1}`,
  distanceMeters: 1000 + i * 350,
  suggestedFeeMinor: 125 + i * 25,
  enabled: true,
  feeMinor: null,
}));

const policy = {
  vehicles: {
    motorbike: { baseMinor: 50, perKmMinor: 25, perMinuteMinor: 3, minimumMinor: 100 },
    kekeh: { baseMinor: 75, perKmMinor: 30, perMinuteMinor: 4, minimumMinor: 125 },
    taxi: { baseMinor: 100, perKmMinor: 50, perMinuteMinor: 6, minimumMinor: 200 },
    suv: { baseMinor: 200, perKmMinor: 90, perMinuteMinor: 10, minimumMinor: 400 },
  },
  parcelMinor: { small: 0, medium: 50, large: 150 },
  bookingFeeMinor: 0,
  demandEnabled: false,
  demandCap: 1.8,
  quoteSeconds: 300,
};

beforeEach(() => {
  fixture.command.mockReset();
});
afterEach(() => cleanup());

describe("centsFrom", () => {
  it("accepts whole cents within range only", () => {
    expect(centsFrom("1.75", 50)).toBe(175);
    expect(centsFrom("$2", 50)).toBe(200);
    expect(centsFrom("0", 50)).toBe(0);
    expect(centsFrom("50.01", 50)).toBeNull();
    expect(centsFrom("1.255", 50)).toBeNull();
    expect(centsFrom("", 50)).toBeNull();
    expect(centsFrom("-1", 50)).toBeNull();
  });
});

describe("Kitchen delivery fees by neighbourhood", () => {
  it("loads the 10 nearest neighbourhoods and saves fees, an off row and an other-areas fee", async () => {
    const saved = vi.fn();
    fixture.command.mockImplementation(async (path: string, body?: any) => {
      if (path !== "/v1/business/kitchen-1/delivery-zones") throw new Error(`Unexpected ${path}`);
      return body ? { ok: true } : { configured: false, otherAreasFeeMinor: null, zones };
    });
    const onClose = vi.fn();
    render(<DeliveryFeesEditor merchantId="kitchen-1" onClose={onClose} onSaved={saved} />);
    const dialog = await screen.findByRole("dialog", { name: "Delivery fees by neighbourhood" });
    await within(dialog).findByText("Zone 1");
    for (const z of zones) expect(within(dialog).getByRole("switch", { name: `Deliver to ${z.name}` })).toBeTruthy();
    expect(within(dialog).getAllByRole("switch")).toHaveLength(11);
    expect(within(dialog).getByText("1.0 km away · suggested $1.25")).toBeTruthy();
    expect(within(dialog).getByText("4.2 km away · suggested $3.50")).toBeTruthy();
    expect((within(dialog).getByLabelText("Fee for Zone 2 (USD)") as HTMLInputElement).value).toBe("1.50");

    // Zone 3 off: its fee field disappears.
    fireEvent.click(within(dialog).getByRole("switch", { name: "Deliver to Zone 3" }));
    expect(within(dialog).queryByLabelText("Fee for Zone 3 (USD)")).toBeNull();
    // Change Zone 1's fee.
    const zone1 = within(dialog).getByLabelText("Fee for Zone 1 (USD)");
    fireEvent.change(zone1, { target: { value: "2.25" } });
    // Turn on other areas at $6.
    expect(within(dialog).queryByLabelText("Fee for other areas (USD)")).toBeNull();
    fireEvent.click(within(dialog).getByRole("switch", { name: "Deliver to other areas" }));
    fireEvent.change(within(dialog).getByLabelText("Fee for other areas (USD)"), { target: { value: "6" } });

    fireEvent.click(within(dialog).getByRole("button", { name: "Save delivery fees" }));
    await waitFor(() => expect(fixture.command).toHaveBeenCalledTimes(2));
    const [path, body] = fixture.command.mock.calls[1];
    expect(path).toBe("/v1/business/kitchen-1/delivery-zones");
    expect(body.otherAreasFeeMinor).toBe(600);
    expect(body.zones).toHaveLength(10);
    expect(body.zones[0]).toEqual({ zoneId: "zone-1", enabled: true, feeMinor: 225 });
    expect(body.zones[1]).toEqual({ zoneId: "zone-2", enabled: true, feeMinor: 150 });
    expect(body.zones[2]).toEqual({ zoneId: "zone-3", enabled: false, feeMinor: null });
    expect(body.zones[9]).toEqual({ zoneId: "zone-10", enabled: true, feeMinor: 350 });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(saved).toHaveBeenCalled();
  });

  it("rejects a fee over $50 without saving", async () => {
    fixture.command.mockResolvedValue({ configured: true, otherAreasFeeMinor: 500, zones });
    render(<DeliveryFeesEditor merchantId="kitchen-1" onClose={vi.fn()} />);
    const fee = await screen.findByLabelText("Fee for Zone 4 (USD)");
    fireEvent.change(fee, { target: { value: "50.50" } });
    fireEvent.click(screen.getByRole("button", { name: "Save delivery fees" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Enter a fee between $0 and $50 for Zone 4.");
    expect(fixture.command).toHaveBeenCalledTimes(1);
    // Other areas already configured shows its fee.
    expect((screen.getByLabelText("Fee for other areas (USD)") as HTMLInputElement).value).toBe("5.00");
  });

  it("asks for a map pin first when the business has no location", async () => {
    fixture.command.mockRejectedValue(apiError("LOCATION_REQUIRED", "Choose your business address on the map first.", 409));
    render(<DeliveryFeesEditor merchantId="kitchen-1" onClose={vi.fn()} />);
    expect((await screen.findByRole("alert")).textContent).toContain("Set your business address on the map first");
    expect(screen.queryByRole("button", { name: "Save delivery fees" })).toBeNull();
  });

  it("explains that only managers can save", async () => {
    fixture.command.mockImplementation(async (_path: string, body?: any) => {
      if (body) throw apiError("FORBIDDEN", "Forbidden", 403);
      return { configured: true, otherAreasFeeMinor: null, zones };
    });
    render(<DeliveryFeesEditor merchantId="kitchen-1" onClose={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Save delivery fees" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Only managers can change delivery fees.");
  });
});

describe("Command Center ride pricing", () => {
  const pricingResponse = { policy, defaults: policy, customised: false, updatedAt: null, demand: [
    { area: "sinkor", at: Date.now(), vehicles: { taxi: { demand: 2, supply: 4, multiplier: 1 } } },
    { area: "congotown", at: Date.now(), vehicles: { taxi: { demand: 9, supply: 3, multiplier: 1.4 } } },
  ] };

  it("refuses to save without a reason", async () => {
    fixture.command.mockResolvedValue(pricingResponse);
    render(<RidePricingPanel />);
    fireEvent.click(await screen.findByRole("button", { name: "Save ride pricing" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Add a reason of at least 5 characters.");
    expect(fixture.command).toHaveBeenCalledTimes(1);
  });

  it("lists busy areas first and saves the policy with a reason", async () => {
    fixture.command.mockImplementation(async (_path: string, body?: any) =>
      body ? { ...pricingResponse, policy: body.policy, customised: true, updatedAt: Date.now() } : pricingResponse);
    render(<RidePricingPanel />);
    const taxiBase = await screen.findByLabelText("Taxi base");
    expect((taxiBase as HTMLInputElement).value).toBe("1.00");
    const areas = screen.getAllByRole("listitem").map((li) => li.textContent || "");
    expect(areas[0]).toContain("Congotown");
    expect(areas[0]).toContain("1.4×");

    fireEvent.change(taxiBase, { target: { value: "1.25" } });
    fireEvent.change(screen.getByLabelText("Large parcel charge"), { target: { value: "2" } });
    const demand = screen.getByRole("switch", { name: "Demand pricing" });
    expect(demand.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(demand);
    expect(screen.getByText("Demand pricing is on")).toBeTruthy();
    const cap = screen.getByLabelText("Demand cap (1.0–3.0×)");
    await userEvent.clear(cap);
    await userEvent.type(cap, "1.5");
    await userEvent.type(screen.getByLabelText(/Reason for this change/), "Fuel prices went up");
    fireEvent.click(screen.getByRole("button", { name: "Save ride pricing" }));
    await waitFor(() => expect(fixture.command).toHaveBeenCalledTimes(2));
    const [path, body] = fixture.command.mock.calls[1];
    expect(path).toBe("/v1/admin/pricing/rides");
    expect(body.reason).toBe("Fuel prices went up");
    expect(body.policy.vehicles.taxi).toEqual({ baseMinor: 125, perKmMinor: 50, perMinuteMinor: 6, minimumMinor: 200 });
    expect(body.policy.vehicles.suv.minimumMinor).toBe(400);
    expect(body.policy.parcelMinor).toEqual({ small: 0, medium: 50, large: 200 });
    expect(body.policy.bookingFeeMinor).toBe(0);
    expect(body.policy.demandEnabled).toBe(true);
    expect(body.policy.demandCap).toBe(1.5);
    expect((await screen.findByRole("status")).textContent).toContain("Ride pricing saved");
  });

  it("rejects a demand cap outside 1.0–3.0", async () => {
    fixture.command.mockResolvedValue(pricingResponse);
    render(<RidePricingPanel />);
    const cap = await screen.findByLabelText("Demand cap (1.0–3.0×)");
    fireEvent.change(cap, { target: { value: "3.5" } });
    fireEvent.change(screen.getByLabelText(/Reason for this change/), { target: { value: "Testing the cap" } });
    fireEvent.click(screen.getByRole("button", { name: "Save ride pricing" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Demand cap must be between 1.0 and 3.0.");
    expect(fixture.command).toHaveBeenCalledTimes(1);
  });
});

describe("Command Center neighbourhoods", () => {
  it("edits, adds and saves neighbourhoods with a reason", async () => {
    const list = [
      { id: "sinkor", name: "Sinkor", center: { lat: 6.29, lng: -10.78 }, radiusMeters: 1500, county: "Montserrado", active: true },
      { id: "congotown", name: "Congotown", center: { lat: 6.27, lng: -10.75 }, radiusMeters: 2000, county: "Montserrado", active: true },
    ];
    fixture.command.mockImplementation(async (_path: string, body?: any) =>
      body ? { zones: body.zones, active: body.zones, customised: true } : { zones: list, active: list, customised: false });
    render(<NeighbourhoodsPanel />);
    const radius = await screen.findByLabelText("Reach of sinkor in metres");
    fireEvent.change(radius, { target: { value: "1800" } });
    fireEvent.click(screen.getByRole("switch", { name: "Congotown active" }));
    fireEvent.click(screen.getByRole("button", { name: "Add a neighbourhood" }));
    fireEvent.change(screen.getByLabelText("Id (lowercase-dashes)"), { target: { value: "old-road" } });
    fireEvent.change(screen.getByLabelText("Neighbourhood name"), { target: { value: "Old Road" } });
    fireEvent.change(screen.getByLabelText("Centre latitude"), { target: { value: "6.28" } });
    fireEvent.change(screen.getByLabelText("Centre longitude"), { target: { value: "-10.77" } });
    fireEvent.change(screen.getByLabelText("Reach in metres (200–10,000)"), { target: { value: "50" } });
    fireEvent.click(screen.getByRole("button", { name: "Add to list" }));
    expect((await screen.findByRole("alert")).textContent).toContain("between 200 m and 10,000 m");
    fireEvent.change(screen.getByLabelText("Reach in metres (200–10,000)"), { target: { value: "1200" } });
    fireEvent.click(screen.getByRole("button", { name: "Add to list" }));
    expect(screen.getByLabelText("Name of old-road")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Save neighbourhoods" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Add a reason");
    fireEvent.change(screen.getByLabelText(/Reason for this change/), { target: { value: "Add Old Road" } });
    fireEvent.click(screen.getByRole("button", { name: "Save neighbourhoods" }));
    await waitFor(() => expect(fixture.command).toHaveBeenCalledTimes(2));
    const [path, body] = fixture.command.mock.calls[1];
    expect(path).toBe("/v1/admin/delivery-zones");
    expect(body.reason).toBe("Add Old Road");
    expect(body.zones).toEqual([
      { id: "sinkor", name: "Sinkor", center: { lat: 6.29, lng: -10.78 }, radiusMeters: 1800, county: "Montserrado", active: true },
      { id: "congotown", name: "Congotown", center: { lat: 6.27, lng: -10.75 }, radiusMeters: 2000, county: "Montserrado", active: false },
      { id: "old-road", name: "Old Road", center: { lat: 6.28, lng: -10.77 }, radiusMeters: 1200, county: "Montserrado", active: true },
    ]);
  });

  it("shows the server's INVALID_ZONES message", async () => {
    const list = [{ id: "sinkor", name: "Sinkor", center: { lat: 6.29, lng: -10.78 }, radiusMeters: 1500, county: "", active: true }];
    fixture.command.mockImplementation(async (_path: string, body?: any) => {
      if (body) throw apiError("INVALID_ZONES", "Name neighbourhood sinkor.");
      return { zones: list, active: list, customised: true };
    });
    render(<NeighbourhoodsPanel />);
    await screen.findByLabelText("Name of sinkor");
    fireEvent.change(screen.getByLabelText(/Reason for this change/), { target: { value: "Tidy names" } });
    fireEvent.click(screen.getByRole("button", { name: "Save neighbourhoods" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Check the neighbourhoods: Name neighbourhood sinkor.");
  });
});
