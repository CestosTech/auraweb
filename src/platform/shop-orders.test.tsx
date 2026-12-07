// Business workspaces: shop orders, enquiries and order chat status.
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const command = vi.hoisted(() => vi.fn());
vi.mock("../utils/commandApi", () => ({ command, apiBase: () => "https://api.example" }));
vi.mock("../firebase/config", () => ({ auth: { currentUser: { uid: "seller" } }, app: {} }));
vi.mock("../context/AuthContext", () => ({ useAuth: () => ({ user: { uid: "seller" }, logout: vi.fn() }) }));

import { Platform } from "./context";
import { Enquiries, OrderRequestStatus, ShopOrders, newRequestCount, useShopOrders } from "./ShopOrders";
import { MessageCustomerButton } from "./Business";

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
const request = (id: string, status: string, extra = {}) => ({
  id, reference: id, status, version: 1, customerName: `Buyer ${id}`, conversationId: `chat-${id}`,
  createdAt: Date.now(), totalMinor: 2500, currency: "USD",
  items: [{ itemId: "shirt", name: "Shirt", quantity: 1, size: "M", color: "Blue", lineTotalMinor: 2500, image: "" }],
  ...extra,
});

function Orders() {
  const remote = useShopOrders("shop");
  return <ShopOrders remote={remote} renderLiveOrder={(o) => <p>Live {o.id}</p>} />;
}

describe("shop orders", () => {
  it("lists new orders, confirms one and opens its chat", async () => {
    let requests = [request("LS-1", "requested"), request("LS-2", "confirmed"), request("LS-3", "completed")];
    command.mockImplementation(async (path: string, body?: any) => {
      if (path === "/v1/business/shop/order-requests") return { requests, liveOrders: [] };
      if (path === "/v1/lifestyle-requests/LS-1/status") {
        requests = requests.map((r) => (r.id === "LS-1" ? { ...r, status: body.status, version: 2 } : r));
        return { request: requests[0] };
      }
      throw new Error(`unexpected ${path}`);
    });
    expect(newRequestCount(requests)).toBe(1);
    wrap(<Orders />);
    const card = within(await screen.findByTestId("request-LS-1"));
    expect(card.getByText("Buyer LS-1")).toBeTruthy();
    expect(card.getByText("M · Blue")).toBeTruthy();
    expect(screen.queryByTestId("request-LS-2")).toBeNull();
    fireEvent.click(card.getByRole("button", { name: "Confirm order" }));
    await waitFor(() =>
      expect(command).toHaveBeenCalledWith("/v1/lifestyle-requests/LS-1/status", { status: "confirmed", expectedVersion: 1, reason: "" }),
    );
    fireEvent.click(screen.getByRole("button", { name: /In progress/ }));
    const active = within(await screen.findByTestId("request-LS-2"));
    expect(active.getByRole("button", { name: "Mark as sent" })).toBeTruthy();
    fireEvent.click(active.getByRole("button", { name: /Open chat/ }));
    expect(location.pathname).toBe("/messages/chat-LS-2");
  });

  it("asks for a reason before declining", async () => {
    command.mockImplementation(async (path: string) =>
      path.endsWith("/order-requests") ? { requests: [request("LS-9", "requested")], liveOrders: [] } : { request: {} });
    wrap(<Orders />);
    const card = within(await screen.findByTestId("request-LS-9"));
    fireEvent.click(card.getByRole("button", { name: "Decline" }));
    const confirm = screen.getAllByRole("button", { name: "Decline order" }).at(-1)!;
    expect((confirm as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByPlaceholderText(/sold out/), { target: { value: "Sold out" } });
    fireEvent.click(confirm);
    await waitFor(() =>
      expect(command).toHaveBeenCalledWith("/v1/lifestyle-requests/LS-9/status", { status: "declined", expectedVersion: 1, reason: "Sold out" }),
    );
  });
});

describe("enquiries and order chats", () => {
  it("shows chats about this business's listings only", async () => {
    command.mockResolvedValue({
      conversations: [
        { id: "c1", kind: "property", listingId: "home1", lastMessage: "Is it available?", unread: true, updatedAt: Date.now() },
        { id: "c2", kind: "property", listingId: "other", lastMessage: "Not mine" },
        { id: "c3", kind: "motor", listingId: "home1", lastMessage: "Wrong kind" },
      ],
    });
    wrap(<Enquiries kind="property" listings={[{ id: "home1", title: "Sinkor flat" }]} />);
    expect(await screen.findByText("Is it available?")).toBeTruthy();
    expect(screen.getByText("About Sinkor flat")).toBeTruthy();
    expect(screen.queryByText("Not mine")).toBeNull();
    expect(screen.queryByText("Wrong kind")).toBeNull();
    fireEvent.click(screen.getByText("Is it available?"));
    expect(location.pathname).toBe("/messages/c1");
  });

  it("opens a chat with an order's customer", async () => {
    command.mockResolvedValue({ conversation: { id: "order-chat" } });
    wrap(<MessageCustomerButton orderId="AU-1" />);
    fireEvent.click(screen.getByRole("button", { name: /Message customer/ }));
    await waitFor(() => expect(location.pathname).toBe("/messages/order-chat"));
    expect(command).toHaveBeenCalledWith("/v1/orders/AU-1/conversation", {});
  });

  it("lets the customer cancel a new order from the chat", async () => {
    command.mockResolvedValue({ request: {} });
    wrap(<OrderRequestStatus reference="LS-5" status="requested" mine />);
    expect(screen.getByText("New")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel order" }));
    expect(await screen.findByText("Cancelled")).toBeTruthy();
    expect(command).toHaveBeenCalledWith("/v1/lifestyle-requests/LS-5/status", { status: "cancelled", expectedVersion: undefined, reason: "" });
    cleanup();
    wrap(<OrderRequestStatus reference="LS-6" status="confirmed" mine={false} />);
    expect(screen.getByText("Confirmed")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
