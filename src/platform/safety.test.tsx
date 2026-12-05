import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const command = vi.hoisted(() => vi.fn());
vi.mock("../utils/commandApi", () => ({ command, apiBase: () => "https://api.example" }));
vi.mock("../firebase/config", () => ({ auth: { currentUser: { uid: "tester" } }, app: {} }));
vi.mock("../context/AuthContext", () => ({ useAuth: () => ({ user: { uid: "tester" } }) }));
vi.mock("./Location", () => ({ SmallMap: () => null, LocationDialog: () => null }));

import { Platform, PlatformState } from "./context";
import { OrderDetail } from "./Commerce";
import { RateOrderDialog } from "./OrderExtras";
import { AdminUsers, DriverDocuments, HelpRequestCard, RateDriver, RideSafety } from "./Safety";

afterEach(() => {
  cleanup();
  command.mockReset();
  vi.unstubAllGlobals();
});

const platform = (over: Partial<PlatformState> = {}) =>
  ({ confirm: vi.fn(async () => true), toast: vi.fn(), requireLogin: vi.fn(async () => true), ...over }) as unknown as PlatformState;
const withPlatform = (ui: React.ReactElement, value = platform()) => (
  <Platform.Provider value={value}>{ui}</Platform.Provider>
);
const fail = (code: string, message: string) => Object.assign(new Error(message), { status: 409, code });

const order = {
  id: "AU-9",
  version: 2,
  customerId: "tester",
  restaurantName: "Mama Kitchen",
  status: "en-route",
  diningMode: "delivery",
  codeRequired: true,
  total: 12,
  items: [{ quantity: 1, itemTotal: 12, menuItem: { id: "jollof", name: "Jollof rice" } }],
};

const orderApi = (o: object, extra: (path: string, body?: any) => any = () => ({})) =>
  command.mockImplementation(async (path: string, body?: any) => {
    if (path === "/v1/orders/AU-9") return { order: o };
    if (path === "/v1/orders/AU-9/events") return { events: [] };
    if (path === "/v1/orders/AU-9/delivery-code") return { code: "4821" };
    return extra(path, body);
  });

describe("delivery code", () => {
  it("shows the customer their code while the delivery is on its way", async () => {
    orderApi(order);
    render(withPlatform(<OrderDetail id="AU-9" onClose={vi.fn()} />));
    expect((await screen.findByTestId("delivery-code")).textContent).toContain("4821");
    expect(screen.getByText("Give this code to your rider when your order arrives.")).toBeTruthy();
  });

  it("is not shown once the order is completed", async () => {
    orderApi({ ...order, status: "completed" });
    render(withPlatform(<OrderDetail id="AU-9" onClose={vi.fn()} />));
    expect(await screen.findByText("Mama Kitchen")).toBeTruthy();
    expect(screen.queryByTestId("delivery-code")).toBeNull();
    expect(command).not.toHaveBeenCalledWith("/v1/orders/AU-9/delivery-code", undefined, undefined, true);
  });
});

describe("help and refunds", () => {
  it("lets the customer ask for help with a refund", async () => {
    const toast = vi.fn();
    orderApi(order, (path) => (path === "/v1/orders/AU-9/help" ? { request: { id: "HELP-AU-9", status: "open" } } : {}));
    render(withPlatform(<OrderDetail id="AU-9" onClose={vi.fn()} />, platform({ toast })));
    fireEvent.click(await screen.findByRole("button", { name: /Get help/ }));
    fireEvent.click(screen.getByLabelText("What went wrong?"));
    fireEvent.click(await screen.findByRole("button", { name: "Something is missing" }));
    fireEvent.change(screen.getByLabelText("Tell us what happened"), { target: { value: " No drink in the bag " } });
    fireEvent.change(screen.getByLabelText(/^Refund you'd like/), { target: { value: "2.5" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith("Request sent. The business will reply here."));
    expect(command).toHaveBeenCalledWith("/v1/orders/AU-9/help", {
      reason: "missing_item",
      message: "No drink in the bag",
      refundMinor: 250,
    });
  });

  it("tells the customer to cancel an order that was not accepted yet", async () => {
    orderApi({ ...order, status: "received" }, (path) => {
      if (path === "/v1/orders/AU-9/help") throw fail("CANCEL_INSTEAD", "This order has not been accepted yet.");
      return {};
    });
    render(withPlatform(<OrderDetail id="AU-9" onClose={vi.fn()} />));
    fireEvent.click(await screen.findByRole("button", { name: /Get help/ }));
    fireEvent.click(screen.getByLabelText("What went wrong?"));
    fireEvent.click(await screen.findByRole("button", { name: "It came very late" }));
    fireEvent.change(screen.getByLabelText("Tell us what happened"), { target: { value: "Still waiting" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByText(/you can cancel it instead/)).toBeTruthy();
  });

  it("hides Get help from the business looking at the order", async () => {
    orderApi({ ...order, customerId: "someone-else" });
    render(withPlatform(<OrderDetail id="AU-9" onClose={vi.fn()} />));
    expect(await screen.findByText("Mama Kitchen")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Get help/ })).toBeNull();
    expect(screen.queryByTestId("delivery-code")).toBeNull();
  });

  const request = {
    id: "HELP-AU-9",
    orderId: "AU-9",
    customerName: "Seth",
    merchantName: "Mama Kitchen",
    reason: "missing_item",
    status: "open",
    orderTotalMinor: 1200,
    requestedRefundMinor: 250,
    history: [{ by: "customer", action: "opened", note: "No drink in the bag", at: "2026-12-01T10:00:00Z" }],
  };

  it("lets the business offer a refund in dollars", async () => {
    command.mockResolvedValue({ request: { ...request, status: "refund_offered", refundMinor: 250 } });
    const onChanged = vi.fn();
    render(<HelpRequestCard request={request} as="staff" onChanged={onChanged} />);
    expect(screen.getByText("Refund asked for: $2.50")).toBeTruthy();
    expect(screen.getByText("No drink in the bag")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Offer a refund" }));
    fireEvent.change(screen.getByLabelText(/^Refund amount \(USD\)/), { target: { value: "2.50" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(command).toHaveBeenCalledWith("/v1/help/HELP-AU-9", { action: "offer_refund", amountMinor: 250 });
  });

  it("asks the business to explain a decline", () => {
    render(<HelpRequestCard request={request} as="staff" onChanged={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Decline" }));
    const send = screen.getByRole("button", { name: "Send" }) as HTMLButtonElement;
    fireEvent.change(screen.getByLabelText(/^Message to the customer/), { target: { value: "No" } });
    expect(send.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/^Message to the customer/), { target: { value: "The drink was in the bag" } });
    expect(send.disabled).toBe(false);
  });

  it("lets the customer accept an offered refund", async () => {
    command.mockResolvedValue({ request: { ...request, status: "refund_accepted" } });
    render(
      <HelpRequestCard request={{ ...request, status: "refund_offered", refundMinor: 250 }} as="customer" onChanged={vi.fn()} />,
    );
    expect(screen.queryByRole("button", { name: "Offer a refund" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Accept the refund" }));
    await waitFor(() => expect(command).toHaveBeenCalledWith("/v1/help/HELP-AU-9", { action: "accept" }));
  });

  it("only offers Mark refunded after the customer accepted", () => {
    render(<HelpRequestCard request={{ ...request, status: "refund_accepted", refundMinor: 250 }} as="staff" onChanged={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Offer a refund" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Mark refunded" }));
    expect(screen.getByLabelText("MoMo transaction ID or how the money was returned")).toBeTruthy();
  });
});

describe("ratings", () => {
  it("sends optional stars for each item in the order", async () => {
    command.mockResolvedValue({ rating: {} });
    const onRated = vi.fn();
    render(
      <RateOrderDialog
        order={{ id: "AU-9", restaurantName: "Mama Kitchen", diningMode: "pickup", items: order.items }}
        onClose={vi.fn()}
        onRated={onRated}
      />,
    );
    fireEvent.click(screen.getByRole("radio", { name: "Mama Kitchen: 4 stars" }));
    fireEvent.click(screen.getByRole("radio", { name: "Jollof rice: 5 stars" }));
    fireEvent.click(screen.getByRole("button", { name: "Send rating" }));
    await waitFor(() => expect(onRated).toHaveBeenCalledWith(4));
    expect(command).toHaveBeenCalledWith("/v1/orders/AU-9/rating", {
      merchantStars: 4,
      merchantComment: "",
      itemStars: { jollof: 5 },
    });
  });

  it("lets the rider rate the driver after a trip", async () => {
    command.mockResolvedValue({ rating: { stars: 5 } });
    const onDone = vi.fn();
    render(<RateDriver ride={{ id: "ride-1", driverProfile: { name: "Musa" } }} onDone={onDone} />);
    expect(screen.getByText("How was your trip with Musa?")).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "5 stars" }));
    fireEvent.click(screen.getByRole("button", { name: "Send rating" }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(command).toHaveBeenCalledWith("/v1/rides/ride-1/rating", { stars: 5, comment: "" });
  });
});

describe("ride safety", () => {
  const ride = { id: "ride-1", status: "driver_arrived", codeRequired: true };

  it("shows the trip PIN and sends an SOS after confirming", async () => {
    command.mockImplementation(async (path: string) =>
      path === "/v1/rides/ride-1/pin" ? { code: "0193" } : { alertId: "SOS-1", emergencyNumber: "911" },
    );
    const confirm = vi.fn(async () => true);
    render(withPlatform(<RideSafety ride={ride} />, platform({ confirm })));
    expect((await screen.findByTestId("ride-pin")).textContent).toContain("0193");
    expect(screen.getByText("Tell your driver this PIN when you get in.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "SOS" }));
    const call = await screen.findByRole("link", { name: /Call 911/ });
    expect(call.getAttribute("href")).toBe("tel:911");
    expect(confirm).toHaveBeenCalled();
    expect(command).toHaveBeenCalledWith("/v1/rides/ride-1/sos", {});
  });

  it("does not send an SOS when the rider backs out", async () => {
    command.mockResolvedValue({ code: null });
    const confirm = vi.fn(async () => false);
    render(withPlatform(<RideSafety ride={{ ...ride, status: "in_progress" }} />, platform({ confirm })));
    fireEvent.click(screen.getByRole("button", { name: "SOS" }));
    await waitFor(() => expect(confirm).toHaveBeenCalled());
    expect(command).not.toHaveBeenCalledWith("/v1/rides/ride-1/sos", expect.anything());
    expect(screen.queryByTestId("ride-pin")).toBeNull();
  });

  it("copies the trip link when the browser cannot share", async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal("navigator", { ...navigator, share: undefined, clipboard: { writeText } });
    command.mockResolvedValue({ token: "tok_abcdefghijklmnop" });
    const toast = vi.fn();
    render(withPlatform(<RideSafety ride={{ ...ride, codeRequired: false }} />, platform({ toast })));
    fireEvent.click(screen.getByRole("button", { name: "Share trip" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("https://api.example/trip/tok_abcdefghijklmnop"));
    expect(toast).toHaveBeenCalled();
    expect(command).toHaveBeenCalledWith("/v1/rides/ride-1/share", {});
  });
});

describe("admin", () => {
  it("bans an account only after confirming", async () => {
    let banned = false;
    command.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/admin/users?q=")) {
        return {
          user: { uid: "u-7", phone: "+231770000000", name: "Rex", disabled: banned, ban: banned ? { reason: "Fake orders", at: "2026-12-01T10:00:00Z" } : null },
        };
      }
      banned = true;
      return { banned: true };
    });
    const confirm = vi.fn(async () => true);
    render(withPlatform(<AdminUsers />, platform({ confirm })));
    fireEvent.change(screen.getByLabelText("Phone number (+231…) or user ID"), { target: { value: "+231 770 000 000" } });
    fireEvent.click(screen.getByRole("button", { name: "Find" }));
    expect(await screen.findByText("Rex")).toBeTruthy();
    expect(command).toHaveBeenCalledWith(`/v1/admin/users?q=${encodeURIComponent("+231 770 000 000")}`);
    const ban = screen.getByRole("button", { name: "Ban account" }) as HTMLButtonElement;
    expect(ban.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/^Reason for the ban/), { target: { value: "Fake orders" } });
    fireEvent.click(ban);
    expect(await screen.findByText("Banned")).toBeTruthy();
    expect(confirm).toHaveBeenCalledWith("Ban this account?", expect.stringContaining("Rex"), "Ban account");
    expect(command).toHaveBeenCalledWith("/v1/admin/users/u-7/ban", { reason: "Fake orders" });
    expect(screen.getByRole("button", { name: "Lift ban" })).toBeTruthy();
  });

  it("does not ban when the admin cancels", async () => {
    command.mockResolvedValue({ user: { uid: "u-7", phone: "", name: "Rex", disabled: false, ban: null } });
    const confirm = vi.fn(async () => false);
    render(withPlatform(<AdminUsers />, platform({ confirm })));
    fireEvent.change(screen.getByLabelText("Phone number (+231…) or user ID"), { target: { value: "u-7" } });
    fireEvent.click(screen.getByRole("button", { name: "Find" }));
    await screen.findByText("Rex");
    fireEvent.change(screen.getByLabelText(/^Reason for the ban/), { target: { value: "Fake orders" } });
    fireEvent.click(screen.getByRole("button", { name: "Ban account" }));
    await waitFor(() => expect(confirm).toHaveBeenCalled());
    expect(command).not.toHaveBeenCalledWith("/v1/admin/users/u-7/ban", expect.anything());
  });

  const documents = {
    documents: [
      { type: "licence", label: "Driver's licence", status: "submitted", note: "" },
      { type: "id", label: "National ID or passport", status: "verified", note: "" },
      { type: "vehicle", label: "Vehicle registration papers", status: "missing", note: "" },
      { type: "photo", label: "A clear photo of your face", status: "submitted", note: "" },
    ],
    details: { licenceNumber: "LB-12345", licenceExpiry: "2028-01-31", plate: "A 1234" },
    ready: false,
    missing: ["licence", "vehicle", "photo"],
    licenceExpired: false,
  };

  it("verifies a driver document", async () => {
    command.mockImplementation(async (path: string) => (path.endsWith("/documents") ? documents : { saved: true }));
    render(<DriverDocuments applicationId="app-1" />);
    expect(await screen.findByText("LB-12345")).toBeTruthy();
    expect(screen.getByText("Verify all four documents before approving this driver.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "View Vehicle registration papers" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Verify Driver's licence" }));
    await waitFor(() =>
      expect(command).toHaveBeenCalledWith("/v1/applications/app-1/documents/verify", { type: "licence", status: "verified", note: "" }),
    );
  });

  it("needs a note to reject a document", async () => {
    command.mockImplementation(async (path: string) => (path.endsWith("/documents") ? documents : { saved: true }));
    render(<DriverDocuments applicationId="app-1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Reject A clear photo of your face" }));
    const send = screen.getByRole("button", { name: "Send rejection" }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/^What is wrong\?/), { target: { value: "Too blurry" } });
    fireEvent.click(send);
    await waitFor(() =>
      expect(command).toHaveBeenCalledWith("/v1/applications/app-1/documents/verify", { type: "photo", status: "rejected", note: "Too blurry" }),
    );
  });

  it("opens a document in a new tab", async () => {
    const tab = { opener: {}, location: { href: "" }, close: vi.fn() };
    const open = vi.spyOn(window, "open").mockReturnValue(tab as unknown as Window);
    command.mockImplementation(async (path: string) =>
      path.endsWith("/documents") ? documents : { url: "https://storage.example/licence.jpg" },
    );
    render(<DriverDocuments applicationId="app-1" />);
    fireEvent.click(await screen.findByRole("button", { name: "View Driver's licence" }));
    await waitFor(() => expect(tab.location.href).toBe("https://storage.example/licence.jpg"));
    expect(tab.opener).toBeNull();
    expect(command).toHaveBeenCalledWith("/v1/applications/app-1/documents/licence");
    open.mockRestore();
  });
});
