import { TableQr } from "./TableQr";
import { rememberTable, forgetTable } from "./dining-session";
import { Dining, rememberedTable } from "./Dining";
import { Social } from "./Social";
import React from "react";
import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import {
  render,
  screen,
  waitFor,
  cleanup,
  fireEvent,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
const fixture = vi.hoisted(() => ({
  user: {
    uid: "tester",
    name: "Test Buyer",
    phone: "+231770000000",
    role: "customer",
  } as any,
  auth: { currentUser: { uid: "tester" } } as any,
  command: vi.fn(),
  put: vi.fn(),
}));
vi.mock("../context/AuthContext", () => ({
  useAuth: () => ({ user: fixture.user, logout: vi.fn() }),
}));
vi.mock("../firebase/config", () => ({ auth: fixture.auth, app: {} }));
vi.mock("../utils/commandApi", () => ({ command: fixture.command }));
vi.mock("./Location", () => ({
  mapsKey: "",
  MONROVIA_CENTER: { lat: 6.3156, lng: -10.8074 },
  formatDuration: (s: number) => `${Math.max(1, Math.round(s / 60))} min`,
  formatDistance: (m: number) => `${(m / 1000).toFixed(1)} km`,
  fetchGoogleRouteV2: vi.fn().mockResolvedValue(null),
  SmallMap: () => null,
  LocationDialog: () => null,
  RouteDirectionsDialog: () => null,
}));
vi.mock("./Messages", () => ({ Inbox: () => null, putFile: fixture.put }));
vi.mock("./Notifications", () => ({
  NotificationPage: () => null,
  setPushAccount: vi.fn().mockResolvedValue(undefined),
  disablePush: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../components/LoginModal", () => ({
  LoginModal: ({ isOpen, onClose }: any) =>
    isOpen ? (
      <div role="dialog" aria-label="Test sign in">
        <button
          onClick={() => {
            fixture.auth.currentUser = { uid: "tester" };
            fixture.user = {
              uid: "tester",
              name: "Test Buyer",
              phone: "+231770000000",
              role: "customer",
            };
            onClose();
          }}
        >
          Verify test account
        </button>
        <button onClick={onClose}>Close sign in</button>
      </div>
    ) : null,
}));
import { Platform } from "./context";
import { AdminConsole } from "./AdminConsole";
import { Catalog, ItemDetail } from "./Catalog";
import { BusinessCenter } from "./Business";
import { businessShareUrl } from "./share";
import { Checkout } from "./Commerce";
import { MediaEditor } from "./EditorFields";
import WebPlatform from "./WebPlatform";
import { deal, recommend, money } from "./model";
const apiState = {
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
  render(<Platform.Provider value={apiState}>{node}</Platform.Provider>);
const item = {
  id: "meal",
  name: "Meal",
  restaurantId: "kitchen",
  price: 10,
  isAvailable: true,
  images: [],
};
const shop = { id: "kitchen", name: "Kitchen", isOpen: true };
beforeEach(() => {
  fixture.user = {
    uid: "tester",
    name: "Test Buyer",
    phone: "+231770000000",
    role: "customer",
  };
  fixture.auth.currentUser = { uid: "tester" };
  fixture.command.mockReset();
  fixture.put.mockReset().mockResolvedValue(undefined);
  localStorage.clear();
  sessionStorage.clear();
  forgetTable();
  history.replaceState({}, "", "/");
  fixture.command.mockImplementation(async (path: string) => {
    if (path === "/v1/me/delivery")
      return {
        details: {
          name: "Test Buyer",
          phone: "+231770000000",
          address: "Test address",
          area: "Sinkor",
          coords: { lat: 6.29, lng: -10.78 },
        },
      };
    if (path === "/v1/order-quotes")
      return {
        quote: {
          subtotal: 10,
          deliveryFee: 0,
          tax: 0,
          total: 10,
          amountMinor: 1000,
        },
      };
    if (path.includes("/catalog/restaurants")) return { items: [shop] };
    if (path.startsWith("/v1/catalog/")) return { items: [item] };
    if (path === "/v1/saved") return { items: [] };
    if (path === "/v1/orders") return { orders: [] };
    if (path === "/v1/conversations") return { conversations: [] };
    if (path === "/v1/notifications") return { notifications: [] };
    return {};
  });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
it("disabled, future, expired and stale-reference promotions never advertise savings", () => {
  const now = 10000,
    p = {
      enabled: true,
      type: "sale",
      startsAt: 9000,
      endsAt: 11000,
      referencePriceUsd: 10,
      salePriceUsd: 7,
    };
  expect(deal({ price: 10, promotion: p }, now).price).toBe(7);
  for (const change of [
    { enabled: false },
    { startsAt: 11000 },
    { endsAt: 10000 },
    { referencePriceUsd: 12 },
  ])
    expect(deal({ price: 10, promotion: { ...p, ...change } }, now).price).toBe(
      10,
    );
  expect(money(10)).toBe("$10");
  expect(money(10.5)).toBe("$10.50");
});
it("related items prefer category and vendor without returning the source", () => {
  const source = {
    id: "source",
    name: "Garden pizza",
    category: "Pizza",
    vendorId: "k",
    priceUsd: 10,
  };
  expect(
    recommend(
      [
        { ...source },
        {
          id: "near",
          name: "Cheese pizza",
          category: "Pizza",
          vendorId: "k",
          priceUsd: 11,
        },
        { id: "far", name: "Boot", category: "Shoes", priceUsd: 90 },
      ],
      source,
    )[0].id,
  ).toBe("near");
});
it("customer membership cannot load the application queue", async () => {
  fixture.command.mockRejectedValue(
    Object.assign(new Error("Administrator access required."), { status: 403 }),
  );
  wrap(<AdminConsole />);
  await screen.findByRole("heading", { name: "Administrator access" });
  expect(
    fixture.command.mock.calls.some(([p]) => p === "/v1/admin/applications"),
  ).toBe(false);
});
it("a delivery company waiting on a later page still shows in the approval list", async () => {
  fixture.command.mockImplementation(async (path: string) => {
    if (path === "/v1/admin/session") return { role: "admin" };
    if (path === "/v1/admin/applications")
      return {
        items: [{ id: "a", name: "Old Kitchen", kind: "restaurant", reviewStatus: "approved" }],
        nextCursor: "a",
      };
    if (path === "/v1/admin/applications?after=a")
      return {
        items: [{ id: "b", name: "Quick Riders", kind: "delivery_company", reviewStatus: "pending" }],
        nextCursor: null,
      };
    return {};
  });
  wrap(<AdminConsole />);
  await screen.findByRole("button", { name: /Quick Riders/ });
  expect(screen.queryByRole("button", { name: /Old Kitchen/ })).toBeNull();
});
it("admin approval sends the reviewed version and an idempotency key", async () => {
  fixture.command.mockImplementation(async (path: string, body: any) => {
    if (path === "/v1/admin/session") return { role: "admin" };
    if (path === "/v1/admin/applications")
      return {
        items: [
          {
            id: "shop",
            name: "Review Kitchen",
            kind: "restaurant",
            reviewStatus: "pending",
          },
        ],
      };
    if (path === "/v1/admin/applications/shop")
      return {
        application: {
          id: "shop",
          name: "Review Kitchen",
          kind: "restaurant",
          version: 4,
          profileComplete: true,
        },
        profile: { name: "Review Kitchen" },
        owner: { uid: "owner" },
      };
    if (path.endsWith("/review")) return { saved: true };
    return {};
  });
  wrap(<AdminConsole />);
  await userEvent.click(
    await screen.findByRole("button", { name: /Review Kitchen/ }),
  );
  await userEvent.click(
    await screen.findByRole("button", { name: "Save decision" }),
  );
  await waitFor(() =>
    expect(
      fixture.command.mock.calls.some(
        ([p, b, k]) =>
          p.endsWith("/review") &&
          b.expectedVersion === 4 &&
          b.action === "approve" &&
          typeof k === "string" &&
          k.length > 16,
      ),
    ).toBe(true),
  );
});
it("web admin opens operations and analytics and submits an audited rider assignment", async () => {
  const commandPath = "/v1/admin/command-center";
  fixture.command.mockImplementation(async (path: string) => {
    if (path === "/v1/admin/session") return { role: "super_admin" };
    if (path === commandPath) return {
      orders: [{ id: "food-1", restaurantName: "Test Kitchen", orderType: "food", status: "preparing", version: 3 }],
      rides: [
        { id: "ride-1", status: "searching", version: 2 },
        { id: "parcel-1", requestType: "delivery", status: "searching", version: 2 },
      ],
      drivers: [{ uid: "rider-1", name: "Test Rider", deliveryStatus: "available", rideStatus: "offline" }],
    };
    if (path === "/v1/admin/growth-metrics") return {
      webInstalls: 2, registrations: 8, activeUsers: 4, businessListings: 6, orders: 10, repeatUsers: 1,
    };
    if (path === "/v1/admin/product-insights") return {
      activeUsers: 4, appUsage: [{ app: "food", visits: 12 }],
      searches: [{ app: "food", query: "jollof", count: 8 }],
    };
    return { items: [] };
  });
  wrap(<AdminConsole />);
  await userEvent.click(await screen.findByRole("button", { name: "Orders & dispatch" }));
  expect(await screen.findByRole("heading", { name: "Manual Command Center", level: 2 })).toBeTruthy();
  await userEvent.click(await screen.findByRole("button", { name: "Packages (1)" }));
  expect(screen.getByText("Request parcel-1")).toBeTruthy();
  expect(screen.queryByText("Request ride-1")).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Food (1)" }));
  const card = within(screen.getByRole("heading", { name: "Test Kitchen" }).closest("article")!);
  await userEvent.selectOptions(card.getByLabelText("Available rider"), "rider-1");
  expect((card.getByRole("button", { name: "Assign rider" }) as HTMLButtonElement).disabled).toBe(true);
  await userEvent.type(card.getByLabelText("Manual action reason"), "Dispatch requested");
  await userEvent.click(card.getByRole("button", { name: "Assign rider" }));
  expect(fixture.command).toHaveBeenCalledWith(commandPath + "/orders/food-1/assign", {
    driverId: "rider-1", expectedVersion: 3, reason: "Dispatch requested",
  });
  await userEvent.selectOptions(card.getByLabelText("Order status"), "plating");
  await userEvent.click(card.getByRole("button", { name: "Update status" }));
  expect(fixture.command).toHaveBeenCalledWith(commandPath + "/orders/food-1/status", {
    status: "plating", expectedVersion: 3, reason: "Dispatch requested",
  });
  await userEvent.click(screen.getByRole("button", { name: "Analytics" }));
  expect(await screen.findByText("jollof")).toBeTruthy();
  expect(screen.getByText("12 visits")).toBeTruthy();
  expect(screen.getByText("Web app installs")).toBeTruthy();
  expect(screen.getByText("25% of active users visited on at least two days")).toBeTruthy();
});
it("a public business link filters the catalog to the shared seller", async () => {
  const link = new URL(businessShareUrl("lifestyle", "seller-a"));
  history.replaceState({}, "", link.pathname + link.search);
  fixture.command.mockImplementation(async (path: string) => path === "/v1/catalog/lifestyle_items" ? {
    items: [
      { id: "shirt-a", name: "Shared Seller Shirt", vendorId: "seller-a", vendorName: "Shared Seller", price: 25 },
      { id: "shirt-b", name: "Other Seller Shirt", vendorId: "seller-b", price: 20 },
    ],
  } : { items: [] });
  wrap(<Catalog kind="lifestyle" />);
  expect(await screen.findByRole("heading", { name: "Shared Seller" })).toBeTruthy();
  expect(screen.queryByText("Other Seller Shirt")).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Browse all" }));
  expect(await screen.findAllByText("Other Seller Shirt")).not.toHaveLength(0);
});
it("shopping listing editor accepts comma-separated variants and keeps contact fields in the business profile", async () => {
  fixture.command.mockImplementation(async (path: string) => {
    if (path === "/v1/portals") return { associations: [{ id: "seller", merchantId: "seller", name: "Test Store", kind: "lifestyle", status: "active", role: "owner" }] };
    if (path === "/v1/business-profiles/seller") return { profile: { name: "Test Store", address: "Sinkor", phone: "+231770000001" } };
    return { listings: [] };
  });
  wrap(<BusinessCenter initialKind="lifestyle" initialCreate />);
  const editor = within(await screen.findByRole("dialog", { name: "Create a listing" }));
  expect(editor.queryByLabelText(/^location$|^phone|^whatsapp/i)).toBeNull();
  const sizes = editor.getByLabelText("Sizes (separate with commas)") as HTMLInputElement;
  const colors = editor.getByLabelText("Colours (separate with commas)") as HTMLInputElement;
  await userEvent.type(sizes, "S, M, L");
  await userEvent.type(colors, "Cream, Navy");
  expect(sizes.value).toBe("S, M, L");
  expect(colors.value).toBe("Cream, Navy");
  await userEvent.click(editor.getByRole("button", { name: "Save item" }));
  expect(fixture.command).toHaveBeenCalledWith("/v1/listings/lifestyle", expect.objectContaining({
    availableSizes: ["S", "M", "L"], availableColors: ["Cream", "Navy"],
  }), expect.any(String));
});
it("shopping detail adds the selected color and size to the cart", async () => {
  const close = vi.fn();
  apiState.add.mockClear();
  wrap(<ItemDetail
    item={{ id: "shirt", name: "Cotton Shirt", price: 25, availableColors: ["Cream", "Custom print"], availableSizes: ["S", "M"] }}
    kind="lifestyle"
    items={[]}
    onClose={close}
    onSelect={vi.fn()}
  />);
  await userEvent.click(screen.getByRole("radio", { name: "Cream" }));
  await userEvent.click(screen.getByRole("radio", { name: "M" }));
  expect((screen.getByRole("radio", { name: "Cream" }) as HTMLInputElement).checked).toBe(true);
  await userEvent.click(screen.getByRole("button", { name: /^add to cart$/i }));
  expect(apiState.add).toHaveBeenCalledWith(expect.objectContaining({ size: "M", color: "Cream" }));
  expect(close).toHaveBeenCalledOnce();
});
it("checkout shows the canonical summary immediately and submits that reviewed total", async () => {
  const done = vi.fn();
  fixture.command.mockImplementation(async (path: string, body: any) => {
    if (path === "/v1/me/delivery")
      return body
        ? { details: body }
        : {
            details: {
              name: "Test Buyer",
              phone: "+231770000000",
              address: "Test address",
              area: "Sinkor",
              coords: { lat: 6.29, lng: -10.78 },
            },
          };
    if (path === "/v1/order-quotes")
      return {
        quote: {
          subtotal: 10,
          deliveryFee: 0,
          tax: 0,
          total: 10,
          amountMinor: 1000,
        },
      };
    if (path === "/v1/orders") return { order: { id: "new-order" } };
    return {};
  });
  wrap(
    <Checkout
      lines={[{ kind: "food", item, quantity: 1 }]}
      merchant={shop}
      onClose={() => {}}
      onPlaced={done}
    />,
  );
  await userEvent.click(
    await screen.findByRole("button", { name: "Place order · $10" }),
  );
  await waitFor(() => expect(done).toHaveBeenCalledOnce());
  const call = fixture.command.mock.calls.find(([p]) => p === "/v1/orders");
  expect(call?.[1].expectedTotalMinor).toBe(1000);
  expect(call?.[2]).toBeTruthy();
});
it("catalog media uploads preview and finish through the scoped signed URL flow", async () => {
  const change = vi.fn();
  fixture.command.mockImplementation(async (path: string) =>
    path.endsWith("/complete")
      ? { url: "https://storage.invalid/final.webp" }
      : {
          id: "upload-1",
          uploadUrl: "https://storage.invalid/staging",
          type: "image/png",
        },
  );
  vi.stubGlobal(
    "URL",
    Object.assign(URL, {
      createObjectURL: () => "blob:test",
      revokeObjectURL: vi.fn(),
    }),
  );
  const result = wrap(
    <MediaEditor
      scope="/v1/listing-workspaces/property/homes"
      value={{ images: [] }}
      onChange={change}
    />,
  );
  const input = result.container.querySelector("input[type=file]")!;
  fireEvent.change(input, {
    target: { files: [new File(["png"], "photo.png", { type: "image/png" })] },
  });
  await waitFor(() =>
    expect(change).toHaveBeenCalledWith(
      expect.objectContaining({
        images: ["https://storage.invalid/final.webp"],
      }),
    ),
  );
  expect(fixture.put).toHaveBeenCalledOnce();
  expect(fixture.command.mock.calls[0][0]).toBe(
    "/v1/listing-workspaces/property/homes/media/uploads",
  );
});
it("a guest checkout resumes after verified login rather than showing an unauthenticated summary", async () => {
  fixture.user = null;
  fixture.auth.currentUser = null;
  localStorage.setItem(
    "aura_shared_cart",
    JSON.stringify([{ kind: "food", item, quantity: 1 }]),
  );
  history.replaceState({}, "", "/food");
  const root = render(<WebPlatform />);
  await userEvent.click(
    await screen.findByRole("button", { name: /^Basket\s*1$/ }),
  );
  await userEvent.click(
    await screen.findByRole("button", { name: "Continue to checkout" }),
  );
  expect(screen.queryByRole("heading", { name: "Order summary" })).toBeNull();
  await userEvent.click(
    await screen.findByRole("button", { name: "Verify test account" }),
  );
  root.rerender(<WebPlatform />);
  await screen.findByRole("heading", { name: "Order summary" });
  expect(screen.queryByRole("dialog", { name: "Test sign in" })).toBeNull();
});

it("nested custom dropdowns close independently with Escape and release body scrolling", async () => {
  const { Dialog, Select } = await import("./ui");
  function Example() {
    const [open, setOpen] = React.useState(true);
    return open ? (
      <Dialog title="Parent dialog" onClose={() => setOpen(false)}>
        <Select
          label="Choose category"
          value=""
          options={["Pizza", "Grill"]}
          onChange={() => {}}
        />
      </Dialog>
    ) : null;
  }
  render(<Example />);
  await userEvent.click(
    screen.getByRole("button", { name: "Choose category" }),
  );
  expect(screen.getAllByRole("dialog").length).toBe(2);
  await userEvent.keyboard("{Escape}");
  expect(screen.getByRole("dialog", { name: "Parent dialog" })).toBeTruthy();
  expect(screen.queryByRole("dialog", { name: "Choose category" })).toBeNull();
  expect(document.body.style.overflow).toBe("hidden");
  await userEvent.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.body.style.overflow).not.toBe("hidden");
});

it("service worker bypasses private and cross-origin requests and keeps the push identity guard", async () => {
  const { readFileSync } = await import("node:fs");
  const { runInNewContext } = await import("node:vm");
  const handlers: Record<string, any> = {},
    deleted: string[] = [];
  const cachesMock = {
    keys: async () => [
      "aura-monrovia-v4",
      "aura-web-push",
      "another-app-cache",
    ],
    delete: async (key: string) => {
      deleted.push(key);
      return true;
    },
    open: async () => ({ addAll: async () => {}, put: async () => {} }),
    match: async () => null,
  };
  runInNewContext(readFileSync("public/sw.js", "utf8"), {
    URL,
    Response,
    console,
    caches: cachesMock,
    fetch: vi.fn(),
    self: {
      location: { origin: "https://web.invalid" },
      addEventListener: (name: string, fn: any) => (handlers[name] = fn),
      skipWaiting: () => {},
      clients: { claim: () => {} },
    },
  });
  for (const [url, authenticated] of [
    ["https://web.invalid/v1/conversations", true],
    ["https://api.invalid/v1/orders", true],
    ["https://storage.invalid/private-receipt?signature=test", false],
  ]) {
    const respondWith = vi.fn();
    handlers.fetch({
      request: {
        url,
        method: "GET",
        headers: new Headers(
          authenticated ? { Authorization: "Bearer test" } : {},
        ),
        mode: "cors",
      },
      respondWith,
    });
    expect(respondWith).not.toHaveBeenCalled();
  }
  let activation: Promise<any> | undefined;
  handlers.activate({
    waitUntil: (value: Promise<any>) => (activation = value),
  });
  await activation;
  expect(deleted).toEqual(["aura-monrovia-v4"]);
});

it("driver availability preserves saved vehicle and contact details with fresh GPS", async () => {
  history.replaceState({}, "", "/driver?mode=rides");
  const { Driver } = await import("./Rides");
  const presence = {
    vehicleType: "taxi",
    phone: "+231770000000",
    vehicleDetails: {
      make: "Toyota",
      model: "Corolla",
      color: "White",
      plate: "TEST",
    },
    pricing: { baseMinor: 100, perKmMinor: 50, minimumMinor: 200 },
    online: false,
  };
  fixture.command.mockImplementation(async () => ({ presence, ride: null }));
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: {
      getCurrentPosition: (success: any) =>
        success({
          coords: { latitude: 6.29, longitude: -10.78, accuracy: 5 },
          timestamp: Date.now(),
        }),
      watchPosition: () => 1,
      clearWatch: vi.fn(),
    },
  });
  wrap(<Driver />);
  await waitFor(() =>
    expect(
      (
        screen.getByLabelText(
          "Driver contact phone (+231...)",
        ) as HTMLInputElement
      ).value,
    ).toBe("+231770000000"),
  );
  await userEvent.click(screen.getByRole("button", { name: /^Available$/ }));
  await waitFor(() =>
    expect(
      fixture.command.mock.calls.some(
        ([path, body]) =>
          path === "/v1/ride-driver/presence" &&
          body.online &&
          body.available &&
          body.contactPhone === presence.phone &&
          body.vehicleDetails.plate === "TEST" &&
          body.location.accuracy === 5,
      ),
    ).toBe(true),
  );
});

it("footer legal links resolve to public policy pages without requiring sign in", async () => {
  fixture.user = null;
  fixture.auth.currentUser = null;
  history.replaceState({}, "", "/privacy");
  const root = render(<WebPlatform />);
  expect(
    await screen.findByRole("heading", { name: "Privacy Policy", level: 1 }),
  ).toBeTruthy();
  expect(screen.queryByRole("dialog", { name: "Test sign in" })).toBeNull();
  expect(
    screen
      .getAllByRole("link", { name: "Terms & Conditions" })
      .every((link) => link.getAttribute("href") === "/terms"),
  ).toBe(true);
  root.unmount();
  history.replaceState({}, "", "/terms");
  render(<WebPlatform />);
  expect(
    await screen.findByRole("heading", {
      name: "Terms & Conditions",
      level: 1,
    }),
  ).toBeTruthy();
  expect(
    screen
      .getAllByRole("link", { name: "Privacy Policy" })
      .every((link) => link.getAttribute("href") === "/privacy"),
  ).toBe(true);
  expect(screen.queryByRole("dialog", { name: "Test sign in" })).toBeNull();
});

it("anonymous event detail hides organiser controls and gates registration", async () => {
  fixture.user = null;
  apiState.requireLogin.mockResolvedValueOnce(false);
  const event = {
    id: "e",
    title: "Sinkor weekend",
    description: "Meet our neighbours",
    organizerName: "Host",
    status: "approved",
    images: [],
    startsAt: 1800000000000,
    endsAt: 1800007200000,
    registrationMode: "form",
    fields: [],
  };
  fixture.command.mockImplementation(async (path: string) =>
    path === "/v1/events/e" ? { item: event } : { items: [] },
  );
  wrap(<Social events id="e" />);
  expect(
    await screen.findByRole("heading", { name: "Sinkor weekend" }),
  ).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Attendees" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Edit details" })).toBeNull();
  await userEvent.click(
    screen.getByRole("button", { name: "Register for this event" }),
  );
  expect(apiState.requireLogin).toHaveBeenCalled();
  expect(screen.queryByRole("dialog")).toBeNull();
});
it("community discovery searches posts and lists only matching conversations", async () => {
  fixture.command.mockResolvedValue({
    items: [
      {
        id: "one",
        title: "Best local bakery?",
        description: "Looking for bread",
        category: "Question",
      },
      {
        id: "two",
        title: "Weekend football",
        description: "Join us",
        category: "Activity",
      },
    ],
  });
  wrap(<Social events={false} />);
  await screen.findByText("Best local bakery?");
  await userEvent.type(
    screen.getByRole("textbox", { name: "Search" }),
    "bakery",
  );
  expect(screen.getByText("Best local bakery?")).toBeTruthy();
  expect(screen.queryByText("Weekend football")).toBeNull();
});

it("table QR entry preserves the exact table for checkout without requesting GPS", async () => {
  const restaurant = {
    id: "k",
    name: "Garden Kitchen",
    isOpen: true,
    diningTables: [{ id: "t1", name: "Table 4", area: "Garden", active: true }],
  };
  fixture.command.mockImplementation(async (path: string) =>
    path === "/v1/dining/k/t1"
      ? {
          restaurant,
          table: { id: "t1", name: "Table 4", area: "Garden" },
          items: [],
        }
      : { items: [] },
  );
  wrap(<Dining merchantId="k" tableId="t1" />);
  expect(
    await screen.findByRole("heading", { name: "Garden Kitchen" }),
  ).toBeTruthy();
  await waitFor(() => expect(rememberedTable("k")).toBe("t1"));
  cleanup();
  fixture.command.mockImplementation(async (path: string) =>
    path === "/v1/order-quotes"
      ? {
          quote: {
            amountMinor: 500,
            total: 5,
            subtotal: 5,
            deliveryFee: 0,
            tax: 0,
          },
        }
      : { details: {} },
  );
  wrap(
    <Checkout
      lines={[
        {
          item: { id: "rice", name: "Rice", price: 5, restaurantId: "k" },
          kind: "food",
          quantity: 1,
        },
      ]}
      merchant={restaurant}
      onClose={() => {}}
      onPlaced={() => {}}
    />,
  );
  await waitFor(() =>
    expect(
      fixture.command.mock.calls.some(
        ([path, body]) =>
          path === "/v1/order-quotes" &&
          body.diningMode === "dine-in" &&
          body.diningTableId === "t1",
      ),
    ).toBe(true),
  );
  expect(
    screen.getByText(
      "Your table is already selected. Change it only if you move seats.",
    ),
  ).toBeTruthy();
  sessionStorage.clear();
});

it.each([true, false])(
  "public social discovery does not require login (events=%s)",
  async (events) => {
    fixture.user = null;
    fixture.auth.currentUser = null;
    apiState.requireLogin.mockClear();
    const base = events ? "/v1/events" : "/v1/community";
    fixture.command.mockResolvedValue({
      items: [
        {
          id: "public-one",
          title: "Neighbourhood gathering",
          description: "Useful local information",
          category: "Community",
          status: "approved",
          images: [],
        },
      ],
    });
    wrap(<Social events={events} />);
    await screen.findByText("Neighbourhood gathering");
    expect(fixture.command).toHaveBeenCalledWith(
      base,
      undefined,
      undefined,
      false,
    );
    expect(apiState.requireLogin).not.toHaveBeenCalled();
    expect(
      fixture.command.mock.calls.some(
        ([path]) =>
          String(path).endsWith("/mine") || String(path).endsWith("/saved"),
      ),
    ).toBe(false);
  },
);
it.each([true, false])(
  "public social details and comments do not require login (events=%s)",
  async (events) => {
    fixture.user = null;
    fixture.auth.currentUser = null;
    apiState.requireLogin.mockClear();
    const base = events ? "/v1/events" : "/v1/community";
    fixture.command.mockImplementation(async (path: string) =>
      path === base + "/public-one"
        ? {
            item: {
              id: "public-one",
              title: "Neighbourhood gathering",
              description: "Useful local information",
              category: "Community",
              status: "approved",
              images: [],
              startsAt: 1800000000000,
              endsAt: 1800007200000,
              registrationMode: "form",
              fields: [],
            },
          }
        : { items: [] },
    );
    wrap(<Social events={events} id="public-one" />);
    await screen.findByRole("heading", { name: "Neighbourhood gathering" });
    await waitFor(() =>
      expect(fixture.command).toHaveBeenCalledWith(
        base + "/public-one/comments",
        undefined,
        undefined,
        false,
      ),
    );
    expect(fixture.command).toHaveBeenCalledWith(
      base + "/public-one",
      undefined,
      undefined,
      false,
    );
    expect(apiState.requireLogin).not.toHaveBeenCalled();
    expect(
      fixture.command.mock.calls.some(([path]) =>
        String(path).endsWith("/state"),
      ),
    ).toBe(false);
  },
);

it("table QR browser ordering survives sign-in and opens the exact new order", async () => {
  fixture.user = null;
  fixture.auth.currentUser = null;
  history.replaceState({}, "", "/dine/k/t1");
  const restaurant = {
    id: "k",
    name: "Garden Kitchen",
    isOpen: true,
    diningTables: [{ id: "t1", name: "Table 4", area: "Garden", active: true }],
  };
  let status = "received";
  fixture.command.mockImplementation(async (path: string, body: any) => {
    if (path === "/v1/dining/k/t1")
      return {
        restaurant,
        table: restaurant.diningTables[0],
        items: [
          {
            id: "rice",
            name: "QR Rice",
            price: 5,
            restaurantId: "k",
            category: "Lunch",
            isAvailable: true,
          },
        ],
        nextPageToken: null,
      };
    if (path === "/v1/order-quotes")
      return {
        quote: {
          amountMinor: 500,
          total: 5,
          subtotal: 5,
          deliveryFee: 0,
          tax: 0,
        },
      };
    if (path === "/v1/me/delivery")
      return {
        details: {
          name: "Test Buyer",
          phone: "+231770000000",
          address: "Saved home address",
          area: "Sinkor",
          coords: { lat: 6.3, lng: -10.8 },
        },
      };
    if (path === "/v1/orders" && body) return { order: { id: "qr-order" } };
    if (path === "/v1/orders/qr-order")
      return {
        order: {
          id: "qr-order",
          restaurantName: "Garden Kitchen",
          status,
          diningMode: "dine-in",
          orderType: "food",
          diningTable: restaurant.diningTables[0],
          items: [],
          total: 5,
        },
      };
    return {
      items: [],
      orders: [],
      events: [],
      notifications: [],
      conversations: [],
    };
  });
  const root = render(<WebPlatform />);
  await userEvent.click(await screen.findByText("QR Rice"));
  await userEvent.click(
    await screen.findByRole("button", { name: "Add to basket" }),
  );
  expect(screen.queryByRole("dialog", { name: "Test sign in" })).toBeNull();
  await userEvent.click(
    screen.getByRole("button", { name: "View your order" }),
  );
  await userEvent.click(
    await screen.findByRole("button", { name: "Continue to checkout" }),
  );
  await userEvent.click(
    await screen.findByRole("button", { name: "Verify test account" }),
  );
  root.rerender(<WebPlatform />);
  await screen.findByRole("heading", { name: "Order summary" });
  await userEvent.click(
    await screen.findByRole("button", { name: "Place order · $5" }),
  );
  await screen.findByText("Waiting for kitchen confirmation");
  expect(location.pathname).toBe("/orders");
  expect(location.search).toBe("?order=qr-order");
  const sent = fixture.command.mock.calls.find(
    ([p, b]) => p === "/v1/orders" && b,
  );
  expect(sent?.[1]).toMatchObject({
    merchantId: "k",
    diningMode: "dine-in",
    diningTableId: "t1",
    expectedTotalMinor: 500,
  });
  expect(
    fixture.command.mock.calls.some(([p, b]) => p === "/v1/me/delivery" && b),
  ).toBe(false);
  expect(
    fixture.command.mock.calls.filter(([p]) => p === "/v1/dining/k/t1").length,
  ).toBe(1);
  status = "preparing";
  await screen.findByText(
    "Kitchen confirmed · Preparing",
    {},
    { timeout: 7000 },
  );
}, 15000);
it("expired QR sessions do not silently select dine-in", async () => {
  sessionStorage.setItem("aura_dining_merchant", "k");
  sessionStorage.setItem(
    "aura_table_session",
    JSON.stringify({ merchantId: "k", tableId: "old", until: Date.now() - 1 }),
  );
  fixture.command.mockImplementation(async (p: string) =>
    p === "/v1/order-quotes"
      ? { quote: { amountMinor: 500, total: 5 } }
      : { details: {} },
  );
  wrap(
    <Checkout
      lines={[
        {
          kind: "food",
          item: { id: "rice", name: "Rice", price: 5, restaurantId: "k" },
          quantity: 1,
        },
      ]}
      merchant={{ id: "k", name: "Kitchen" }}
      onClose={() => {}}
      onPlaced={() => {}}
    />,
  );
  expect(
    await screen.findByRole("button", { name: "How are we serving you?" }),
  ).toHaveProperty("textContent", expect.stringContaining("Delivery"));
});
it("QR table selection remains usable when Safari browser storage is blocked", () => {
  const write = vi
    .spyOn(Storage.prototype, "setItem")
    .mockImplementation(() => {
      throw new DOMException("Blocked", "SecurityError");
    });
  try {
    expect(() => rememberTable("k", "t1")).not.toThrow();
    expect(rememberedTable("k")).toBe("t1");
    expect(rememberedTable("other")).toBe("");
  } finally {
    write.mockRestore();
    forgetTable();
  }
});
it("QR menu supports search and keeps the browser-first table context visible", async () => {
  fixture.user = null;
  fixture.command.mockResolvedValue({
    restaurant: { id: "k", name: "Kitchen", isOpen: true },
    table: { id: "t1", name: "Table 4", area: "Garden" },
    items: [
      {
        id: "rice",
        name: "Rice bowl",
        price: 5,
        category: "Lunch",
        restaurantId: "k",
      },
      {
        id: "coke",
        name: "Coke",
        price: 2,
        category: "Drinks",
        restaurantId: "k",
      },
    ],
  });
  wrap(<Dining merchantId="k" tableId="t1" />);
  await screen.findByText("Rice bowl");
  await userEvent.type(
    screen.getByRole("searchbox", { name: "Search this menu" }),
    "Coke",
  );
  expect(screen.queryByText("Rice bowl")).toBeNull();
  expect(screen.getByText("Coke")).toBeTruthy();
  expect(
    screen.getByText("Your table is selected. No app download needed."),
  ).toBeTruthy();
  expect(
    screen.queryByRole("link", { name: /Open in the Aura app/ }),
  ).toBeNull();
});

it("invalid table codes never store a table or offer checkout", async () => {
  fixture.command.mockRejectedValue(
    Object.assign(new Error("This table code is no longer active."), {
      status: 409,
    }),
  );
  wrap(<Dining merchantId="k" tableId="inactive" />);
  await screen.findByText("This table code is no longer active.");
  expect(rememberedTable("k")).toBe("");
  expect(screen.queryByRole("button", { name: "View your order" })).toBeNull();
});
it("closed kitchens remain browsable but their QR ordering controls are disabled", async () => {
  fixture.command.mockResolvedValue({
    restaurant: { id: "k", name: "Closed Kitchen", isOpen: false },
    table: { id: "t1", name: "Table 4" },
    items: [
      {
        id: "rice",
        name: "Rice bowl",
        price: 5,
        category: "Lunch",
        restaurantId: "k",
      },
    ],
  });
  wrap(<Dining merchantId="k" tableId="t1" />);
  await screen.findByText("Rice bowl");
  expect(screen.getByRole("button", { name: "Kitchen closed" })).toHaveProperty(
    "disabled",
    true,
  );
  await userEvent.click(screen.getByText("Rice bowl"));
  expect(
    await screen.findByRole("button", { name: "Add to basket" }),
  ).toHaveProperty("disabled", true);
});
it("the deployed Vite host has a direct-link fallback for scanned QR routes", async () => {
  const { readFileSync } = await import("node:fs");
  const config = JSON.parse(readFileSync("vercel.json", "utf8"));
  // Unknown paths now get a real 404, so /dine/... must be listed among the
  // app routes that are served the app directly.
  const appRule = config.rewrites.find(
    (r: { source: string; destination: string }) =>
      r.destination === "/index.html" && r.source.endsWith("/:rest*"),
  );
  expect(appRule.source).toMatch(/^\/:route\((?:[^)]*\|)?dine(?:\|[^)]*)?\)\/:rest\*$/);
});

it("table QR URL stays visible and copyable when the public API is unavailable", async () => {
  fixture.user = null;
  fixture.command.mockRejectedValue(
    Object.assign(new Error("Sign in first."), { status: 401 }),
  );
  const previous = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
  try {
    wrap(<TableQr merchantId="k" tableId="t1" onClose={() => {}} />);
    const input = await screen.findByRole("textbox", {
      name: "Table web link",
    });
    const url = new URL("/dine/k/t1", location.origin).href;
    expect(input).toHaveProperty("value", url);
    await userEvent.click(
      screen.getByRole("button", { name: "Copy table link" }),
    );
    expect(writeText).toHaveBeenCalledWith(url);
    await screen.findByRole("button", { name: "Copied" });
    expect(screen.queryByText("Sign in first.")).toBeNull();
  } finally {
    if (previous) Object.defineProperty(navigator, "clipboard", previous);
    else delete (navigator as any).clipboard;
  }
});
