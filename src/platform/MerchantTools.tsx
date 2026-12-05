import React, { useState } from "react";
import { apiBase, command } from "../utils/commandApi";
import { friendly, useRemote } from "./hooks";
import { Row, money, label } from "./model";
import { Busy, Button, Dialog, Notice } from "./ui";
import "./merchant-tools.css";

// Tools for kitchens and shops (pause or slow down new orders, sales report,
// printable tickets) and navigation links for couriers and drivers.

const DAY = 86400000;
const usd = (minor: number) => money((minor ?? 0) / 100);
/** Liberia is on GMT all year, so a clock time is the UTC time. */
export const gmtClock = (ms: number) => new Date(ms).toISOString().slice(11, 16);
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export type Availability = { mode: "open" | "busy" | "paused"; until?: number; extraMinutes?: number };

/** Whether a business is taking orders, from its pausedUntil / busyUntil. */
export function availabilityOf(m: Row | null | undefined, now = Date.now()): Availability {
  if (Number(m?.pausedUntil) > now) return { mode: "paused", until: Number(m!.pausedUntil) };
  if (Number(m?.busyUntil) > now)
    return { mode: "busy", until: Number(m!.busyUntil), extraMinutes: Math.min(90, Math.max(0, Number(m!.busyExtraMinutes) || 0)) };
  return { mode: "open" };
}

/** What a customer should know before ordering, or null. */
export function customerAvailabilityNote(m: Row | null | undefined, now = Date.now()) {
  const a = availabilityOf(m, now);
  if (a.mode === "paused") return `Not taking orders until ${gmtClock(a.until!)}`;
  if (a.mode === "busy" && a.extraMinutes) return `Busy — orders take about ${a.extraMinutes} minutes longer`;
  return null;
}

export function AvailabilityNote({ merchant, className = "a-availability-note" }: { merchant: Row | null | undefined; className?: string }) {
  const note = customerAvailabilityNote(merchant);
  return note ? (
    <p className={className} role="status">
      {note}
    </p>
  ) : null;
}

function statusText(a: Availability) {
  if (a.mode === "paused") return `Paused until ${gmtClock(a.until!)}`;
  if (a.mode === "busy") return `Busy until ${gmtClock(a.until!)} · orders take ${a.extraMinutes} minutes longer`;
  return "Taking orders normally";
}

/** Owners and managers pause new orders or add prep time for a while. */
export function AvailabilityControl({
  merchantId,
  merchant,
  onChanged,
}: {
  merchantId: string;
  merchant: Row | null | undefined;
  onChanged?: () => void;
}) {
  const [saved, setSaved] = useState<Availability | null>(null),
    [pausing, setPausing] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null);
  // The server's answer wins until the merchant record catches up.
  const fromRecord = availabilityOf(merchant);
  const current = saved && (saved.mode === "open" || Number(saved.until) > Date.now()) ? saved : fromRecord;
  const set = async (body: Row) => {
    setBusy(true);
    setError(null);
    try {
      const r = await command<{ availability: Availability }>(`/v1/merchants/${merchantId}/availability`, body);
      setSaved(r.availability);
      setPausing(false);
      onChanged?.();
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={`a-card a-availability ${current.mode}`}>
      <div>
        <p className="a-eyebrow">New orders</p>
        <strong data-testid="availability-status">{statusText(current)}</strong>
      </div>
      <div className="a-row" style={{ gap: 8, flexWrap: "wrap" }}>
        <Button secondary disabled={busy} onClick={() => setPausing(true)}>
          Pause new orders
        </Button>
        {[15, 30].map((extra) => (
          <Button key={extra} secondary disabled={busy} onClick={() => void set({ mode: "busy", minutes: 60, extraMinutes: extra })}>
            Busy: add {extra} minutes
          </Button>
        ))}
        {current.mode !== "open" && (
          <Button disabled={busy} onClick={() => void set({ mode: "open" })}>
            Take orders normally
          </Button>
        )}
      </div>
      {!pausing && <Notice error={error} />}
      {pausing && (
        <Dialog title="Pause new orders" onClose={() => !busy && setPausing(false)}>
          <p>Customers can't place new orders until the time is up. Orders you already have are not affected.</p>
          <div className="a-availability-picks">
            {[15, 30, 60, 120].map((minutes) => (
              <Button key={minutes} secondary disabled={busy} onClick={() => void set({ mode: "paused", minutes })}>
                {minutes < 60 ? `${minutes} minutes` : minutes === 60 ? "1 hour" : "2 hours"}
              </Button>
            ))}
          </div>
          <Notice error={error} />
        </Dialog>
      )}
    </div>
  );
}

const RANGES = [
  { key: "today", label: "Today", days: 1 },
  { key: "7", label: "7 days", days: 7 },
  { key: "30", label: "30 days", days: 30 },
];

/** A from/to pair of Liberia dates ending today. */
export function reportRange(days: number, now = Date.now()) {
  return { from: isoDay(now - (days - 1) * DAY), to: isoDay(now) };
}

function Bars({ rows }: { rows: { name: string; value: number; text: string }[] }) {
  const top = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="a-report-bars">
      {rows.map((r) => (
        <div className="a-report-bar" key={r.name}>
          <span>{r.name}</span>
          <div>
            <i style={{ width: `${(r.value / top) * 100}%` }} />
          </div>
          <strong>{r.text}</strong>
        </div>
      ))}
    </div>
  );
}

function Counts({ title, counts }: { title: string; counts?: Record<string, number> }) {
  const rows = Object.entries(counts || {}).sort((a, b) => b[1] - a[1]);
  return (
    <div>
      <h3>{title}</h3>
      {!rows.length && <p>None yet.</p>}
      {rows.map(([k, n]) => (
        <div className="a-row between a-money-line" key={k}>
          <span>{label(k)}</span>
          <strong>{n}</strong>
        </div>
      ))}
    </div>
  );
}

function downloadCsv(report: Row) {
  const lines = ["Date,Completed orders,Sales (USD)", ...(report.days || []).map((d: Row) => `${d.date},${d.orders},${(d.salesMinor / 100).toFixed(2)}`)];
  const url = URL.createObjectURL(new Blob([lines.join("\n") + "\n"], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `sales-${report.from}-to-${report.to}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Sales between two dates: totals, days, busiest hours and top items. */
export function SalesReport({ merchantId, onClose }: { merchantId: string; onClose: () => void }) {
  const [range, setRange] = useState("7");
  const { from, to } = reportRange(RANGES.find((r) => r.key === range)!.days);
  const report = useRemote(`/v1/merchants/${merchantId}/report?from=${from}&to=${to}`);
  const r = report.data,
    t = r?.totals || {};
  return (
    <Dialog title="Sales report" onClose={onClose} wide>
      <div className="a-chips" role="group" aria-label="Report period">
        {RANGES.map((x) => (
          <button key={x.key} type="button" className={range === x.key ? "active" : ""} aria-pressed={range === x.key} onClick={() => setRange(x.key)}>
            {x.label}
          </button>
        ))}
      </div>
      <Notice error={report.error} retry={report.reload} />
      {!r ? (
        report.error ? null : <Busy />
      ) : (
        <>
          <p className="a-muted">
            {r.from === r.to ? r.from : `${r.from} to ${r.to}`} · sales count completed orders only
          </p>
          {r.truncated && <p className="a-warning">This period has too many orders to count them all. Choose a shorter period.</p>}
          <div className="a-money-figures" data-testid="report-totals">
            {[
              ["Orders", String(t.orders ?? 0)],
              ["Completed", String(t.completed ?? 0)],
              ["Cancelled", String(t.cancelled ?? 0)],
              ["Sales", usd(t.salesMinor)],
              ["Average order", usd(t.averageMinor)],
              ["Tips", usd(t.tipsMinor)],
            ].map(([k, v]) => (
              <div key={k}>
                <small>{k}</small>
                <strong>{v}</strong>
              </div>
            ))}
          </div>
          <div className="a-row between">
            <h3>By day</h3>
            <Button secondary onClick={() => downloadCsv(r)}>
              Download CSV
            </Button>
          </div>
          <Bars rows={(r.days || []).map((d: Row) => ({ name: d.date.slice(5), value: d.salesMinor, text: `${usd(d.salesMinor)} · ${d.orders}` }))} />
          <h3>Busiest hours</h3>
          {!r.hours?.length && <p>No completed orders in this period.</p>}
          <Bars
            rows={[...(r.hours || [])]
              .sort((a: Row, b: Row) => b.orders - a.orders || a.hour - b.hour)
              .slice(0, 6)
              .map((h: Row) => ({ name: `${String(h.hour).padStart(2, "0")}:00`, value: h.orders, text: `${h.orders} orders` }))}
          />
          <h3>Top items</h3>
          {!r.topItems?.length && <p>No items sold in this period.</p>}
          {(r.topItems || []).map((i: Row, n: number) => (
            <div className="a-row between a-money-line" key={i.id}>
              <span>
                {n + 1}. {i.name || i.id}
                <small>{i.quantity} sold</small>
              </span>
              <strong>{usd(i.salesMinor)}</strong>
            </div>
          ))}
          <div className="a-two">
            <Counts title="Payment methods" counts={r.payments} />
            <Counts title="Order types" counts={r.modes} />
          </div>
        </>
      )}
    </Dialog>
  );
}

/** Opens a printable kitchen ticket in a new tab; the page prints itself. */
export function PrintTicketButton({ orderId }: { orderId: string }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null);
  const print = async () => {
    // Open the tab during the click so pop-up blockers allow it.
    const tab = window.open("", "_blank");
    setBusy(true);
    setError(null);
    try {
      const { path } = await command<{ path: string }>(`/v1/orders/${orderId}/ticket`, {});
      const url = `${apiBase()}${path}`;
      if (tab) {
        tab.opener = null;
        tab.location.href = url;
      } else window.open(url, "_blank", "noopener,noreferrer");
    } catch (e) {
      tab?.close();
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button secondary disabled={busy} onClick={() => void print()}>
        Print
      </Button>
      <Notice error={error} />
    </>
  );
}

type Point = { lat?: number; lng?: number } | null | undefined;
const valid = (p: Point): p is { lat: number; lng: number } =>
  !!p && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng)) && !(Number(p.lat) === 0 && Number(p.lng) === 0);
export const googleMapsUrl = (p: { lat: number; lng: number }) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
export const wazeUrl = (p: { lat: number; lng: number }) => `https://waze.com/ul?ll=${p.lat},${p.lng}&navigate=yes`;

/** Turn-by-turn links to the next stop. Hidden without coordinates. */
export function NavLinks({ to, place }: { to: Point; place?: string }) {
  if (!valid(to)) return null;
  const p = { lat: Number(to.lat), lng: Number(to.lng) };
  return (
    <div className="a-nav-links">
      {place && <small>Directions to {place}</small>}
      <a className="a-button secondary" href={googleMapsUrl(p)} target="_blank" rel="noopener noreferrer">
        Open in Google Maps
      </a>
      <a className="a-button secondary" href={wazeUrl(p)} target="_blank" rel="noopener noreferrer">
        Open in Waze
      </a>
    </div>
  );
}
