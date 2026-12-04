import React, { useEffect, useId, useState } from "react";
import { WifiOff } from "lucide-react";
import { apiBase, command } from "../utils/commandApi";
import { friendly } from "./hooks";
import { Row, label, money } from "./model";
import { Button, Empty, Field, Notice } from "./ui";
import { Key, Lang, hasKey, setLang, translate, useLang, useT } from "./i18n";
import "./customer-polish.css";

// Customer polish: offline banner, language switch, "When" picker for
// scheduled orders and rides, itemised receipts and grouped search results.

const MINUTE = 60000,
  DAY = 86400000,
  STEP = 15 * MINUTE;

/** Banner shown while the browser has no connection. */
export function OfflineBanner() {
  const tr = useT(),
    [offline, setOffline] = useState(() => typeof navigator !== "undefined" && navigator.onLine === false);
  useEffect(() => {
    const down = () => setOffline(true),
      up = () => setOffline(false);
    window.addEventListener("offline", down);
    window.addEventListener("online", up);
    return () => {
      window.removeEventListener("offline", down);
      window.removeEventListener("online", up);
    };
  }, []);
  // The live region stays in the page so the change is announced.
  return (
    <div className={offline ? "a-offline" : "a-offline is-hidden"} role="status" aria-live="polite" data-testid="offline-banner">
      {offline && (
        <>
          <WifiOff size={16} aria-hidden="true" />
          {tr("offline")}
        </>
      )}
    </div>
  );
}

/** English / Français. */
export function LanguageSwitch({ className = "" }: { className?: string }) {
  const lang = useLang(),
    tr = useT();
  return (
    <div className={`a-lang-switch ${className}`} role="group" aria-label={tr("lang.label")}>
      {(
        [
          ["en", "English"],
          ["fr", "Français"],
        ] as [Lang, string][]
      ).map(([value, name]) => (
        <button key={value} type="button" lang={value} aria-pressed={lang === value} className={lang === value ? "active" : ""} onClick={() => setLang(value)}>
          {name}
        </button>
      ))}
    </div>
  );
}

// Liberia is on GMT all year, so times are built and shown in UTC.
const WEEKDAYS: Record<Lang, string[]> = {
  en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  fr: ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."],
};
const MONTHS: Record<Lang, string[]> = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  fr: ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."],
};
const clock = (ms: number) => new Date(ms).toISOString().slice(11, 16);
const dayKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** "Fri 19:00 GMT". */
export function scheduleWhen(ms: number, lang: Lang = "en") {
  return `${WEEKDAYS[lang][new Date(ms).getUTCDay()]} ${clock(ms)} GMT`;
}

/** "Scheduled for Fri 19:00 GMT". */
export function scheduledLabel(ms: number, lang: Lang = "en") {
  return translate(lang, "when.scheduledFor", { when: scheduleWhen(ms, lang) });
}

/** Every 15-minute time from `minMinutes` ahead to 7 days ahead, today to 6 days on. */
export function scheduleSlots(now: number, minMinutes: number) {
  const first = Math.ceil((now + minMinutes * MINUTE) / STEP) * STEP,
    last = now + 7 * DAY,
    lastDay = dayKey(now + 6 * DAY),
    slots: number[] = [];
  for (let t = first; t <= last && dayKey(t) <= lastDay; t += STEP) slots.push(t);
  return slots;
}

/** Shows the scheduled time on an order or trip, if it has one. */
export function ScheduledNote({ at, className = "" }: { at?: number | null; className?: string }) {
  const lang = useLang();
  if (!Number(at)) return null;
  return (
    <p className={`a-scheduled-note ${className}`} data-testid="scheduled-note">
      {scheduledLabel(Number(at), lang)}
    </p>
  );
}

/**
 * "When: As soon as possible / Schedule". The value is the chosen time in
 * ms since epoch, or null for now.
 */
export function SchedulePicker({
  value,
  onChange,
  minMinutes,
  nowLabel,
  disabled = false,
}: {
  value: number | null;
  onChange: (at: number | null) => void;
  minMinutes: number;
  nowLabel: Key;
  disabled?: boolean;
}) {
  const tr = useT(),
    lang = useLang(),
    [now, setNow] = useState(() => Date.now());
  // Refresh the list every minute so past times drop off.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), MINUTE);
    return () => clearInterval(timer);
  }, []);
  const slots = scheduleSlots(now, minMinutes),
    days = [...new Set(slots.map(dayKey))],
    today = dayKey(now),
    tomorrow = dayKey(now + DAY),
    selectedDay = value ? dayKey(value) : days[0],
    times = slots.filter((t) => dayKey(t) === selectedDay);
  const dayName = (key: string) => {
    if (key === today) return tr("when.today");
    if (key === tomorrow) return tr("when.tomorrow");
    const d = new Date(`${key}T00:00:00Z`);
    return `${WEEKDAYS[lang][d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[lang][d.getUTCMonth()]}`;
  };
  const pickDay = (key: string) => {
    const same = value ? slots.find((t) => dayKey(t) === key && clock(t) === clock(value)) : undefined;
    onChange(same ?? slots.find((t) => dayKey(t) === key) ?? null);
  };
  return (
    <fieldset className="a-when" disabled={disabled}>
      <legend>{tr("when.label")}</legend>
      <div className="a-chips a-when-mode" role="group" aria-label={tr("when.label")}>
        <button type="button" className={value == null ? "active" : ""} aria-pressed={value == null} onClick={() => onChange(null)}>
          {tr(nowLabel)}
        </button>
        <button
          type="button"
          className={value != null ? "active" : ""}
          aria-pressed={value != null}
          disabled={!slots.length}
          onClick={() => value == null && onChange(slots[0] ?? null)}
        >
          {tr("when.schedule")}
        </button>
      </div>
      {value != null && (
        <div className="a-two">
          <Field label={tr("when.day")}>
            <select value={selectedDay} onChange={(e) => pickDay(e.target.value)}>
              {days.map((d) => (
                <option key={d} value={d}>
                  {dayName(d)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={tr("when.time")}>
            <select value={times.includes(value) ? String(value) : ""} onChange={(e) => onChange(Number(e.target.value))}>
              {!times.includes(value) && <option value="">—</option>}
              {times.map((t) => (
                <option key={t} value={t}>
                  {clock(t)}
                </option>
              ))}
            </select>
          </Field>
        </div>
      )}
      {value != null && !times.length && <p className="a-field-error">{tr("when.none")}</p>}
    </fieldset>
  );
}

/** Opens the customer's printable receipt in a new tab. */
export function ReceiptButton({ orderId }: { orderId: string }) {
  const tr = useT(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null);
  const open = async () => {
    // Open the tab during the click so pop-up blockers allow it.
    const tab = window.open("", "_blank");
    setBusy(true);
    setError(null);
    try {
      const { path } = await command<{ path: string }>(`/v1/orders/${orderId}/receipt-link`, {});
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
      <Button secondary disabled={busy} onClick={() => void open()}>
        {busy ? tr("receipt.opening") : tr("receipt.button")}
      </Button>
      <Notice error={error} />
    </>
  );
}

const minus = (v: number) => `−${money(v)}`;

/** Every fee and saving on a customer's order, then how it was paid. */
export function OrderBreakdown({ order: o }: { order: Row }) {
  const tr = useT(),
    rows: [string, string, boolean?][] = [[tr("receipt.subtotal"), money(o.subtotal)]];
  if (Number(o.deliveryFee)) rows.push([tr("checkout.delivery"), money(o.deliveryFee)]);
  if (Number(o.tax)) rows.push([tr("checkout.tax"), money(o.tax)]);
  if (Number(o.discount))
    rows.push([o.promo?.code ? tr("checkout.promo", { code: o.promo.code }) : tr("checkout.discount"), minus(Number(o.discount)), true]);
  if (Number(o.pointsDiscount)) rows.push([tr("checkout.points", { n: o.pointsSpent ?? 0 }), minus(Number(o.pointsDiscount)), true]);
  if (Number(o.tip)) rows.push([tr("receipt.tip"), money(o.tip)]);
  const named = (prefix: string, value: unknown) => {
    const key = `${prefix}.${value}`;
    return !value ? "" : hasKey(key) ? tr(key) : label(value);
  };
  const method = named("pay", o.paymentMethod),
    status = named("paid", o.paymentStatus),
    refundMinor = Number(o.refund?.amountMinor) || 0;
  return (
    <section className="a-receipt" aria-label={tr("receipt.button")} data-testid="order-breakdown">
      <dl>
        {rows.map(([name, value, saving]) => (
          <div className="a-row between" key={name}>
            <dt>{name}</dt>
            <dd className={saving ? "a-negative" : undefined}>{value}</dd>
          </div>
        ))}
        <div className="a-row between a-receipt-total">
          <dt>{tr("checkout.total")}</dt>
          <dd>{money(o.total)}</dd>
        </div>
      </dl>
      {(method || status) && (
        <p className="a-receipt-pay">
          {tr("receipt.payment", {
            details: [method, status, o.paymentReference ? tr("receipt.ref", { ref: o.paymentReference }) : ""]
              .filter(Boolean)
              .join(" · "),
          })}
        </p>
      )}
      {refundMinor > 0 && (
        <p className="a-receipt-refund">
          {tr(o.refund.status === "paid" ? "receipt.refundSent" : "receipt.refundAgreed", { amount: money(refundMinor / 100) })}
          {o.refund.reference ? ` (${o.refund.reference})` : ""}
        </p>
      )}
    </section>
  );
}

export type SearchGroup = { key: string; title: string; items: Row[]; render: (item: Row) => React.ReactNode };

/** Results grouped as Places / Dishes / Groceries…, or "No results for X". */
export function SearchResults({
  query,
  groups,
  suggestion,
  onSuggest,
}: {
  query: string;
  groups: SearchGroup[];
  suggestion?: string;
  onSuggest: (text: string) => void;
}) {
  const tr = useT(),
    id = useId(),
    shown = groups.filter((g) => g.items.length);
  return (
    <section className="a-section a-search-results" aria-label={tr("search.results")}>
      {suggestion && (
        <p className="a-search-suggest">
          <button type="button" className="a-link" onClick={() => onSuggest(suggestion)}>
            {tr("search.didYouMean", { s: suggestion })}
          </button>
        </p>
      )}
      {!shown.length ? (
        <Empty title={tr("search.none", { q: query.trim() })}>
          <p>{tr("search.noneHint")}</p>
        </Empty>
      ) : (
        shown.map((g) => (
          <section className="a-search-group" key={g.key}>
            <div className="a-section-heading">
              <h2 id={`${id}-${g.key}`}>
                {g.title} <small>{g.items.length}</small>
              </h2>
            </div>
            <ul className="a-grid a-search-list" aria-labelledby={`${id}-${g.key}`}>
              {g.items.map((item) => (
                <li key={item.id}>{g.render(item)}</li>
              ))}
            </ul>
          </section>
        ))
      )}
    </section>
  );
}
