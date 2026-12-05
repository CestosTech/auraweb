// Fair, popularity-weighted catalog order and the signals that feed it.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ItemPopularity, fairOrder, pageTracker, popularityKinds, unit } from "./item-popularity";

const items = Array.from({ length: 20 }, (_, i) => ({ id: `item-${i}` }));
const id = (r: { id: string }) => r.id;
const even = () => 1;
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  ItemPopularity.enabled = true;
});
afterEach(() => {
  // test-setup.ts keeps it off for every other test.
  ItemPopularity.enabled = false;
});

describe("fairOrder", () => {
  it("returns every item exactly once", () => {
    for (const seed of [0, 1, 42, 123456789]) {
      const out = fairOrder(items, id, even, seed);
      expect(out).toHaveLength(items.length);
      expect([...out].sort((a, b) => a.id.localeCompare(b.id))).toEqual(
        [...items].sort((a, b) => a.id.localeCompare(b.id)),
      );
    }
  });

  it("is stable for the same seed and differs between seeds", () => {
    const a = fairOrder(items, id, even, 7).map(id);
    expect(fairOrder(items, id, even, 7).map(id)).toEqual(a);
    expect(fairOrder([...items].reverse(), id, even, 7).map(id)).toEqual(a);
    const orders = new Set([1, 2, 3, 4, 5].map((s) => fairOrder(items, id, even, s).map(id).join()));
    expect(orders.size).toBeGreaterThan(1);
  });

  it("hashes to a number strictly between 0 and 1", () => {
    for (const s of [0, 1, 2 ** 31 - 1])
      for (const v of ["", "a", "item-1", "Crème"]) {
        const u = unit(s, v);
        expect(u).toBeGreaterThan(0);
        expect(u).toBeLessThan(1);
      }
  });

  it("puts a popular item in the top 3 far more often across seeds", () => {
    const weight = (r: { id: string }) => (r.id === "item-13" ? 1 + Math.log(1 + 500) : 1);
    let popularTop = 0,
      plainTop = 0;
    for (let seed = 0; seed < 400; seed++) {
      const top = fairOrder(items, id, weight, seed).slice(0, 3).map(id);
      if (top.includes("item-13")) popularTop++;
      if (top.includes("item-4")) plainTop++;
    }
    expect(popularTop).toBeGreaterThan(plainTop * 2);
    // Others still get a turn at the top.
    expect(plainTop).toBeGreaterThan(0);
  });
});

describe("ItemPopularity", () => {
  it("keeps the natural order when turned off", () => {
    ItemPopularity.enabled = false;
    const p = new ItemPopularity(vi.fn(), 3);
    expect(p.order(items, id).map(id)).toEqual(items.map(id));
  });

  it("keeps earlier pages ahead of items loaded later", () => {
    const p = new ItemPopularity(vi.fn(), 9),
      track = pageTracker();
    const first = items.slice(0, 10);
    track(first.map(id));
    const pageOf = track(items.map(id));
    const out = p.order(items, id, { page: (r) => pageOf(r.id) }).map(id);
    expect(out.slice(0, 10).sort()).toEqual(first.map(id).sort());
  });

  it("loads scores once per kind, ranks with them and tells listeners", async () => {
    const send = vi.fn().mockResolvedValue({ scores: { "item-5": 1e9, bad: "x" } });
    const p = new ItemPopularity(send, 11),
      listener = vi.fn();
    p.subscribe(listener);
    p.ensureLoaded("food");
    p.ensureLoaded("menu");
    await flush();
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith("/v1/items/popular/menu");
    expect(listener).toHaveBeenCalledTimes(1);
    expect(p.scores("food")).toEqual({ "item-5": 1e9 });
    expect(p.order(items, id, { kind: "menu" })[0].id).toBe("item-5");
  });

  it("never throws when scores fail to load", async () => {
    const p = new ItemPopularity(vi.fn().mockRejectedValue(new Error("offline")), 1);
    expect(() => p.ensureLoaded("grocery")).not.toThrow();
    await flush();
    expect(p.scores("grocery")).toEqual({});
  });

  it("sends signals with the server's collection name, deduped for 30 minutes", async () => {
    let now = 1_000_000;
    const send = vi.fn().mockResolvedValue({ ok: true });
    const p = new ItemPopularity(send, 1, () => now);
    p.opened("property", "h1");
    p.opened("properties", "h1");
    p.favorited("supermarket_items", "g1", true);
    p.favorited("supermarket_items", "g1", true);
    p.favorited("supermarket_items", "g1", false);
    p.opened("unknown", "x");
    p.opened("motor", "");
    await flush();
    expect(send.mock.calls).toEqual([
      ["/v1/items/signal", { kind: "properties", itemId: "h1", signal: "open" }],
      ["/v1/items/signal", { kind: "supermarket_items", itemId: "g1", signal: "favorite" }],
      ["/v1/items/signal", { kind: "supermarket_items", itemId: "g1", signal: "unfavorite" }],
    ]);
    now += 31 * 60 * 1000;
    p.opened("property", "h1");
    await flush();
    expect(send).toHaveBeenCalledTimes(4);
  });

  it("swallows signal failures and sends nothing when turned off", async () => {
    const send = vi.fn().mockRejectedValue(new Error("rate limited"));
    const p = new ItemPopularity(send, 1);
    expect(() => p.opened("food", "d1")).not.toThrow();
    await flush();
    ItemPopularity.enabled = false;
    p.opened("food", "d2");
    p.ensureLoaded("food");
    await flush();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("maps every web catalog kind to a server collection", () => {
    expect(popularityKinds).toMatchObject({
      food: "menu",
      grocery: "supermarket_items",
      property: "properties",
      motor: "motor_listings",
      lifestyle: "lifestyle_items",
      service: "service_offerings",
    });
  });
});
