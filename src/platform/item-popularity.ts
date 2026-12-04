// Gives every catalog item a fair turn while showing popular ones more often.
//
// Opens and favourites are counted on the server (per item only). Lists are
// then put in a weighted random order: each visitor sees a different order,
// popular items tend to come first, and no item is ever left at the bottom
// for everyone. The order stays the same while the page is open, so lists do
// not jump around as they re-render. Mirrors the mobile app's
// lib/services/item_popularity.dart.
import { useEffect, useState } from "react";

/** Catalog kinds the server counts, keyed by the names the web uses. */
export const popularityKinds: Record<string, string> = {
  food: "menu",
  menu: "menu",
  grocery: "supermarket_items",
  supermarket_items: "supermarket_items",
  property: "properties",
  properties: "properties",
  motor: "motor_listings",
  motor_listings: "motor_listings",
  lifestyle: "lifestyle_items",
  lifestyle_items: "lifestyle_items",
  service: "service_offerings",
  service_offerings: "service_offerings",
  restaurants: "restaurants",
  supermarkets: "supermarkets",
};

const THIRTY_MINUTES = 30 * 60 * 1000;

type Send = (path: string, body?: unknown) => Promise<any>;
// The app wires in its API client (WebPlatform.tsx) so this module stays free
// of the Firebase client and test-setup.ts can import it. Until then nothing
// is sent.
let appSend: Send | null = null;
export function setPopularitySender(send: Send) {
  appSend = send;
}
const defaultSend: Send = (path, body) =>
  appSend ? appSend(path, body) : Promise.reject(new Error("Not connected"));

export class ItemPopularity {
  /** Turned off in tests (see test-setup.ts): fixed order, no network. */
  static enabled = true;

  readonly seed: number;
  private scoresByKind = new Map<string, Record<string, number>>();
  private loadedAt = new Map<string, number>();
  private sent = new Map<string, number>();
  private listeners = new Set<() => void>();

  constructor(
    private send: Send = defaultSend,
    seed?: number,
    private now: () => number = Date.now,
  ) {
    this.seed = seed ?? Math.floor(Math.random() * 2 ** 31);
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  scores(kind: string): Record<string, number> {
    return this.scoresByKind.get(popularityKinds[kind] ?? kind) ?? {};
  }

  /** Loads popular items for [kind] at most every 30 minutes. */
  ensureLoaded(kind: string) {
    const k = popularityKinds[kind];
    if (!ItemPopularity.enabled || !k) return;
    const at = this.loadedAt.get(k);
    if (at !== undefined && this.now() - at < THIRTY_MINUTES) return;
    this.loadedAt.set(k, this.now());
    void (async () => {
      try {
        const r = await this.send(`/v1/items/popular/${k}`);
        const raw = r?.scores;
        if (!raw || typeof raw !== "object") return;
        const next: Record<string, number> = {};
        for (const [id, v] of Object.entries(raw))
          if (typeof v === "number" && Number.isFinite(v)) next[id] = v;
        this.scoresByKind.set(k, next);
        this.listeners.forEach((l) => l());
      } catch {
        // Popularity only changes the order; without it lists stay fair.
      }
    })();
  }

  /** Counts an item being opened. Repeats within 30 minutes are not sent. */
  opened(kind: string | undefined, id: string | undefined) {
    this.signal(kind, id, "open");
  }

  favorited(kind: string | undefined, id: string | undefined, saved: boolean) {
    this.signal(kind, id, saved ? "favorite" : "unfavorite");
  }

  private signal(kind: string | undefined, id: string | undefined, signal: string) {
    const k = kind ? popularityKinds[kind] : undefined;
    if (!ItemPopularity.enabled || !k || !id) return;
    const key = `${k}/${id}/${signal}`,
      last = this.sent.get(key);
    if (last !== undefined && this.now() - last < THIRTY_MINUTES) return;
    this.sent.set(key, this.now());
    void (async () => {
      try {
        await this.send("/v1/items/signal", { kind: k, itemId: id, signal });
      } catch {
        // Best effort; never bothers the person browsing.
      }
    })();
  }

  /**
   * [items] in a fair, popularity-weighted order for this visitor. [boost]
   * adds weight for the business's own picks (e.g. chef specials). [page]
   * keeps items from earlier pages ahead of ones loaded later, so infinite
   * scroll never pushes what the visitor already saw further down.
   */
  order<T>(
    items: readonly T[],
    id: (item: T) => string,
    options: { kind?: string; boost?: (item: T) => number; page?: (item: T) => number } = {},
  ): T[] {
    const list = [...items];
    if (!ItemPopularity.enabled || list.length < 2) return list;
    const { kind, boost, page } = options,
      popular = kind ? this.scores(kind) : {};
    const fair = fairOrder(
      list,
      id,
      (item) => 1 + Math.log(1 + Math.max(0, popular[id(item)] ?? 0)) + (boost ? boost(item) : 0),
      this.seed,
    );
    // Array sort is stable, so the fair order holds within each page.
    return page ? fair.sort((a, b) => page(a) - page(b)) : fair;
  }
}

/**
 * Remembers which load ("page") each id first appeared in. Call it with the
 * full list after every load; ids seen together share a page number.
 */
export function pageTracker() {
  const seen = new Map<string, number>();
  let next = 0;
  return (ids: readonly string[]) => {
    let fresh = false;
    for (const id of ids)
      if (!seen.has(id)) {
        seen.set(id, next);
        fresh = true;
      }
    if (fresh) next++;
    return (id: string) => seen.get(id) ?? next;
  };
}

export const itemPopularity = new ItemPopularity();

/** Re-renders when popular scores for [kind] arrive. */
export function usePopularity(kind: string) {
  const [, setVersion] = useState(0);
  useEffect(() => {
    const off = itemPopularity.subscribe(() => setVersion((n) => n + 1));
    itemPopularity.ensureLoaded(kind);
    return off;
  }, [kind]);
  return itemPopularity;
}

/**
 * Weighted random order without repeats (Efraimidis–Spirakis): each item gets
 * the key u^(1/weight) from a stable u in (0, 1), highest key first. Heavier
 * items tend to come first, but every item can.
 */
export function fairOrder<T>(
  items: readonly T[],
  id: (item: T) => string,
  weight: (item: T) => number,
  seed: number,
): T[] {
  return items
    .map((item) => {
      const itemId = id(item);
      return { item, itemId, key: Math.pow(unit(seed, itemId), 1 / Math.max(weight(item), 0.01)) };
    })
    .sort((a, b) => b.key - a.key || (a.itemId < b.itemId ? -1 : a.itemId > b.itemId ? 1 : 0))
    .map((k) => k.item);
}

/** A stable number in (0, 1) for this seed and id (FNV-1a hash). */
export function unit(seed: number, id: string) {
  let h = (0x811c9dc5 ^ seed) >>> 0;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193) >>> 0;
  // Mix the bits so similar ids spread out.
  h = (h ^ (h >>> 16)) >>> 0;
  h = Math.imul(h, 0x45d9f3b) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return (h + 1) / 4294967297;
}
