// "On sale" tab of a business workspace: every offer in one place, with what
// needs attention first, and a quick way to put more items on sale. Offers are
// edited with the existing PromotionEditor (same server rules as before).
import React, { useState } from "react";
import { CalendarClock, CircleAlert, Search, Tag, TimerOff } from "lucide-react";
import { Row, money, imageOf, nameOf } from "./model";
import { Photo } from "./ui";
import "./on-sale.css";

export type SaleState = "live" | "scheduled" | "ended" | "price_changed";

const cents = (v: unknown) => Math.round(Number(v) * 100);
export const regularPrice = (item: Row) => Number(item.priceUsd ?? item.price ?? 0);

/** Where an item's offer stands, or null when it has none. */
export function saleState(item: Row, now = Date.now()): SaleState | null {
  const p = item.promotion;
  if (!p || p.enabled === false || !Number.isFinite(Number(p.salePriceUsd))) return null;
  if (Number(p.endsAt) <= now) return "ended";
  if (cents(p.referencePriceUsd) !== cents(regularPrice(item))) return "price_changed";
  if (Number(p.startsAt) > now) return "scheduled";
  return "live";
}

const when = (ms: unknown) =>
  new Date(Number(ms)).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

const percentOff = (item: Row) => {
  const regular = cents(item.promotion?.referencePriceUsd), sale = cents(item.promotion?.salePriceUsd);
  return regular > 0 ? Math.floor(((regular - sale) * 100) / regular) : 0;
};

const NOTE: Record<SaleState, (item: Row) => string> = {
  live: (r) => `Ends ${when(r.promotion.endsAt)}`,
  scheduled: (r) => `Starts ${when(r.promotion.startsAt)}`,
  ended: (r) => `Ended ${when(r.promotion.endsAt)}. Restart it or end it.`,
  price_changed: () => "The regular price changed, so the offer is paused. Save it again to use the new price.",
};
const BADGE: Record<SaleState, string> = {
  live: "Live",
  scheduled: "Starting soon",
  ended: "Ended",
  price_changed: "Paused",
};

function SaleRow({ item, state, canManage, onManage }: { item: Row; state: SaleState; canManage: boolean; onManage: (item: Row) => void }) {
  const p = item.promotion;
  return (
    <article className={`a-sale-row ${state}`} data-testid={`sale-${item.id}`}>
      <Photo src={imageOf(item)} alt={nameOf(item)} className="a-sale-photo" />
      <div className="a-sale-body">
        <div className="a-sale-title">
          <h3>{nameOf(item)}</h3>
          <span className={`a-sale-badge ${state}`}>{p.type === "black_friday" && state === "live" ? "Black Friday" : BADGE[state]}</span>
        </div>
        <p className="a-sale-prices">
          <strong>{money(Number(p.salePriceUsd))}</strong>
          <s>{money(regularPrice(item))}</s>
          {state !== "price_changed" && percentOff(item) > 0 && <em>-{percentOff(item)}%</em>}
        </p>
        <p className="a-sale-note">{NOTE[state](item)}</p>
      </div>
      {canManage && (
        <button type="button" className="a-button secondary" onClick={() => onManage(item)}>
          {state === "live" || state === "scheduled" ? "Edit sale" : "Fix sale"}
        </button>
      )}
    </article>
  );
}

export function OnSaleManager({
  items,
  canManage,
  onManage,
}: {
  items: Row[];
  canManage: boolean;
  onManage: (item: Row) => void;
}) {
  const [query, setQuery] = useState("");
  const now = Date.now();
  const withState = items.map((item) => ({ item, state: saleState(item, now) }));
  const of = (...states: SaleState[]) => withState.filter((r) => r.state && states.includes(r.state));
  const live = of("live"), scheduled = of("scheduled"), attention = of("ended", "price_changed");
  const others = withState
    .filter((r) => !r.state && nameOf(r.item).toLowerCase().includes(query.trim().toLowerCase()))
    .map((r) => r.item);
  const plain = withState.filter((r) => !r.state).length;
  const section = (title: string, icon: React.ReactNode, rows: typeof live) =>
    rows.length > 0 && (
      <section className="a-sale-section">
        <h3>{icon}{title} <span>{rows.length}</span></h3>
        {rows.map(({ item, state }) => (
          <SaleRow key={item.id} item={item} state={state!} canManage={canManage} onManage={onManage} />
        ))}
      </section>
    );
  return (
    <div className="a-on-sale">
      <div className="a-sale-head">
        <div>
          <h2>On sale</h2>
          <p>Customers see the sale price and how long is left while an offer is live.</p>
        </div>
        <div className="a-sale-stats" aria-label="Offer summary">
          <span><b>{live.length}</b> live</span>
          <span><b>{scheduled.length}</b> starting soon</span>
          <span className={attention.length ? "warn" : ""}><b>{attention.length}</b> need attention</span>
        </div>
      </div>
      {!items.length && <p className="a-sale-empty">Add items first, then put them on sale here.</p>}
      {items.length > 0 && !live.length && !scheduled.length && !attention.length && (
        <div className="a-sale-empty">
          <Tag size={22} aria-hidden="true" />
          <p><strong>Nothing is on sale yet.</strong> Pick an item below to offer it for less for a few days.</p>
        </div>
      )}
      {section("Needs attention", <CircleAlert size={17} aria-hidden="true" />, attention)}
      {section("Live now", <Tag size={17} aria-hidden="true" />, live)}
      {section("Starting soon", <CalendarClock size={17} aria-hidden="true" />, scheduled)}
      {canManage && plain > 0 && (
        <section className="a-sale-section">
          <h3><TimerOff size={17} aria-hidden="true" />Put more items on sale <span>{plain}</span></h3>
          {plain > 6 && (
            <label className="a-sale-search">
              <Search size={16} aria-hidden="true" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find an item" aria-label="Find an item to put on sale" />
            </label>
          )}
          <div className="a-sale-pick">
            {others.map((item) => (
              <div className="a-sale-pick-row" key={item.id}>
                <Photo src={imageOf(item)} alt="" className="a-sale-photo small" />
                <span>{nameOf(item)}<small>{money(regularPrice(item))}</small></span>
                <button type="button" className="a-button secondary" onClick={() => onManage(item)}>
                  <Tag size={15} aria-hidden="true" />Put on sale
                </button>
              </div>
            ))}
            {!others.length && <p className="a-muted">No items match.</p>}
          </div>
        </section>
      )}
    </div>
  );
}

/** How many offers are live or need attention, for the tab label. */
export const saleCount = (items: Row[]) => items.filter((r) => saleState(r) !== null).length;
