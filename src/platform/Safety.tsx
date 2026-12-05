import React, { useState } from "react";
import { Share2, ShieldAlert, Phone } from "lucide-react";
import { apiBase, command } from "../utils/commandApi";
import { friendly, useRemote } from "./hooks";
import { usePlatform } from "./context";
import { Row, money, label } from "./model";
import { Busy, Button, Dialog, Empty, Field, Notice, Select } from "./ui";
import "./order-extras.css";

// Trust and safety: delivery codes, help and refund requests, ride PINs,
// sharing a trip, SOS, and the admin tools behind them.

const usd = (minor: number) => money((Number(minor) || 0) / 100);
const when = (iso?: string) => (iso ? new Date(iso).toLocaleString() : "");
/** Dollars typed by a person, as cents. NaN when it isn't a positive amount. */
const toMinor = (text: string) => {
  const n = Number(text);
  return text.trim() && Number.isFinite(n) && n > 0 ? Math.round(n * 100) : NaN;
};

// ---- Delivery code -----------------------------------------------------------

/** The customer's 4-digit code for an active delivery. */
export function DeliveryCode({ orderId }: { orderId: string }) {
  const code = useRemote<{ code: string | null }>(`/v1/orders/${orderId}/delivery-code`);
  if (!code.data?.code) return null;
  return (
    <div className="a-card a-safety-code" data-testid="delivery-code">
      <small>Delivery code</small>
      <strong>{code.data.code}</strong>
      <p>Give this code to your rider when your order arrives.</p>
    </div>
  );
}

// ---- Help and refunds ---------------------------------------------------------

export const HELP_REASONS = [
  { value: "missing_item", label: "Something is missing" },
  { value: "wrong_item", label: "I got the wrong item" },
  { value: "damaged", label: "Damaged or spilled" },
  { value: "late", label: "It came very late" },
  { value: "not_delivered", label: "It never arrived" },
  { value: "payment", label: "A problem with payment" },
  { value: "rider", label: "A problem with the rider" },
  { value: "other", label: "Something else" },
];
const reasonText = (value: string) => HELP_REASONS.find((r) => r.value === value)?.label || label(value);

const STATUS_TEXT: Record<string, string> = {
  open: "Waiting for the business",
  refund_offered: "Refund offered",
  refund_accepted: "Refund accepted",
  declined: "The business replied",
  escalated: "Aura is looking into it",
  closed: "Closed",
};
const STEP_TEXT: Record<string, string> = {
  opened: "Asked for help",
  offer_refund: "Offered a refund",
  decline: "Replied",
  refunded: "Sent the refund",
  resolve: "Resolved",
  accept: "Accepted the refund",
  escalate: "Asked Aura to step in",
  close: "Closed the request",
};
const WHO: Record<string, string> = { customer: "Customer", business: "Business", aura: "Aura" };

/** The customer asks for help with an order, optionally for money back. */
export function HelpDialog({
  order,
  onClose,
  onDone,
}: {
  order: Row;
  onClose: () => void;
  onDone: (request: Row) => void;
}) {
  const [reason, setReason] = useState(""),
    [message, setMessage] = useState(""),
    [refund, setRefund] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null);
  const refundMinor = refund.trim() ? toMinor(refund) : null;
  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await command(`/v1/orders/${order.id}/help`, {
        reason,
        message: message.trim(),
        ...(refundMinor ? { refundMinor } : {}),
      });
      onDone(r.request);
    } catch (e: any) {
      setError(
        e?.code === "CANCEL_INSTEAD"
          ? "The business has not accepted this order yet, so you can cancel it instead. Open the order and choose Cancel order."
          : e?.code === "HELP_OPEN"
            ? "You already asked for help with this order. You can follow it under Help requests."
            : friendly(e),
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog title="Get help with this order" onClose={() => !busy && onClose()}>
      <p>
        Tell {order.restaurantName || "the business"} what went wrong. They reply here, and Aura can step in if
        you need us.
      </p>
      <Select label="What went wrong?" value={reason} options={HELP_REASONS} onChange={setReason} />
      <Field label="Tell us what happened">
        <textarea rows={4} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} />
      </Field>
      <Field label="Refund you'd like (USD, optional)" hint={order.total ? `Up to ${money(order.total)}` : undefined}>
        <input type="number" min="0.01" step="0.01" inputMode="decimal" value={refund} onChange={(e) => setRefund(e.target.value)} />
      </Field>
      <Notice error={error} />
      <Button
        style={{ width: "100%", marginTop: 12 }}
        disabled={busy || !reason || !message.trim() || Number.isNaN(refundMinor)}
        onClick={() => void send()}
      >
        {busy ? "Sending…" : "Send"}
      </Button>
    </Dialog>
  );
}

type Step = "offer_refund" | "decline" | "refunded" | "resolve" | "accept" | "escalate" | "close";

/** One help request, with the steps the viewer can take on it. */
export function HelpRequestCard({
  request: r,
  as,
  onChanged,
}: {
  request: Row;
  as: "customer" | "staff";
  onChanged: (next: Row) => void;
}) {
  const [step, setStep] = useState<Step | null>(null),
    [amount, setAmount] = useState(""),
    [note, setNote] = useState(""),
    [reference, setReference] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null);
  const s = r.status;
  const steps: [Step, string][] =
    as === "customer"
      ? [
          ...(s === "refund_offered" ? ([["accept", "Accept the refund"]] as [Step, string][]) : []),
          ...(["open", "declined", "refund_offered"].includes(s) ? ([["escalate", "Ask Aura to step in"]] as [Step, string][]) : []),
          ...(s !== "closed" ? ([["close", "Close request"]] as [Step, string][]) : []),
        ]
      : [
          ...(["open", "escalated"].includes(s)
            ? ([
                ["offer_refund", "Offer a refund"],
                ["decline", "Decline"],
              ] as [Step, string][])
            : []),
          ...(s === "refund_accepted" ? ([["refunded", "Mark refunded"]] as [Step, string][]) : []),
          ...(s !== "closed" ? ([["resolve", "Resolve"]] as [Step, string][]) : []),
        ];
  // Customer steps need nothing more; staff steps need an amount, note or reference.
  const needsForm = (x: Step) => ["offer_refund", "decline", "refunded", "resolve"].includes(x);
  const send = async (action: Step) => {
    setBusy(true);
    setError(null);
    try {
      const body: Row = { action };
      if (action === "offer_refund") body.amountMinor = toMinor(amount);
      if (action === "decline" || action === "resolve") body.note = note.trim();
      if (action === "refunded") body.reference = reference.trim();
      const res = await command(`/v1/help/${r.id}`, body);
      setStep(null);
      setAmount("");
      setNote("");
      setReference("");
      onChanged(res.request);
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };
  const ready =
    step === "offer_refund"
      ? toMinor(amount) > 0
      : step === "refunded"
        ? reference.trim().length > 0
        : note.trim().length >= 5;
  return (
    <article className="a-card a-help-card" data-testid={`help-${r.id}`}>
      <div className="a-row between">
        <strong>{as === "customer" ? r.merchantName || "Your order" : r.customerName || "Customer"}</strong>
        <span className={`a-status ${s}`}>{STATUS_TEXT[s] || label(s)}</span>
      </div>
      <small>
        Order {r.orderId} · {reasonText(r.reason)}
        {r.orderTotalMinor ? ` · order total ${usd(r.orderTotalMinor)}` : ""}
      </small>
      {r.requestedRefundMinor ? <p>Refund asked for: {usd(r.requestedRefundMinor)}</p> : null}
      {r.refundMinor ? <p>Refund offered: {usd(r.refundMinor)}</p> : null}
      {r.refundReference ? <p>Refund reference: {r.refundReference}</p> : null}
      <ol className="a-help-history">
        {(r.history || []).map((h: Row, i: number) => (
          <li key={i}>
            <strong>
              {WHO[h.by] || label(h.by)}: {STEP_TEXT[h.action] || label(h.action)}
              {h.amountMinor ? ` (${usd(h.amountMinor)})` : ""}
            </strong>
            {h.note && <p>{h.note}</p>}
            <small>{when(h.at)}</small>
          </li>
        ))}
      </ol>
      {steps.length > 0 && !step && (
        <div className="a-row" style={{ gap: 8, flexWrap: "wrap" }}>
          {steps.map(([x, text]) => (
            <Button
              key={x}
              secondary={x !== steps[0][0]}
              disabled={busy}
              onClick={() => (needsForm(x) ? setStep(x) : void send(x))}
            >
              {text}
            </Button>
          ))}
        </div>
      )}
      {step && (
        <div className="a-help-step">
          {step === "offer_refund" && (
            <Field label="Refund amount (USD)" hint={r.orderTotalMinor ? `Up to ${usd(r.orderTotalMinor)}` : undefined}>
              <input type="number" min="0.01" step="0.01" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
          )}
          {step === "refunded" && (
            <Field label="MoMo transaction ID or how the money was returned">
              <input maxLength={120} value={reference} onChange={(e) => setReference(e.target.value)} />
            </Field>
          )}
          {(step === "decline" || step === "resolve") && (
            <Field label={step === "decline" ? "Message to the customer" : "How it was resolved"} hint="At least 5 characters">
              <textarea rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
          )}
          <div className="a-row" style={{ gap: 8 }}>
            <Button disabled={busy || !ready} onClick={() => void send(step)}>
              {busy ? "Sending…" : "Send"}
            </Button>
            <Button secondary disabled={busy} onClick={() => setStep(null)}>
              Back
            </Button>
          </div>
        </div>
      )}
      <Notice error={error} />
    </article>
  );
}

/** A list of help requests: the customer's own, a business's, or all of them. */
export function HelpRequests({
  path,
  as,
  hideEmpty = false,
  title = "Help requests",
}: {
  path: string;
  as: "customer" | "staff";
  hideEmpty?: boolean;
  title?: string;
}) {
  const list = useRemote<{ requests: Row[] }>(path);
  const rows = list.data?.requests || [];
  if (hideEmpty && !rows.length && !list.error) return null;
  return (
    <section className="a-section a-help-list">
      <h2>{title}</h2>
      <Notice error={list.error} retry={list.reload} />
      {list.loading && !list.data ? (
        <Busy />
      ) : !rows.length ? (
        <Empty title="No help requests" />
      ) : (
        rows.map((r) => (
          <HelpRequestCard
            key={r.id}
            request={r}
            as={as}
            onChanged={(next) => list.setData({ requests: rows.map((x) => (x.id === next.id ? next : x)) })}
          />
        ))
      )}
    </section>
  );
}

/** For a business: its customers' help requests. */
export function MerchantHelp({ merchantId, onClose }: { merchantId: string; onClose: () => void }) {
  return (
    <Dialog title="Help requests" onClose={onClose} wide>
      <p>Reply to customers who need help with an order. Offer a refund, or explain your decision.</p>
      <HelpRequests path={`/v1/merchants/${merchantId}/help`} as="staff" title="From your customers" />
    </Dialog>
  );
}

// ---- Rides: PIN, share, SOS, rating ------------------------------------------------

const BEFORE_TRIP = ["accepted", "driver_en_route", "driver_arrived"];

function currentPlace(): Promise<{ lat: number; lng: number } | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return Promise.resolve(null);
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (fix) => resolve({ lat: fix.coords.latitude, lng: fix.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 5000, maximumAge: 30000 },
    );
  });
}

/** For the rider on an active ride: trip PIN, share the trip, SOS. */
export function RideSafety({ ride }: { ride: Row }) {
  const { confirm, toast } = usePlatform(),
    pin = useRemote<{ code: string | null }>(
      ride.codeRequired && BEFORE_TRIP.includes(ride.status) ? `/v1/rides/${ride.id}/pin` : null,
    ),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null),
    [emergency, setEmergency] = useState<string | null>(null);
  const share = async () => {
    setBusy(true);
    setError(null);
    try {
      const { token } = await command<{ token: string }>(`/v1/rides/${ride.id}/share`, {});
      const url = `${apiBase()}/trip/${token}`;
      if (typeof navigator.share === "function") {
        try {
          await navigator.share({ title: "My Aura trip", text: "Follow my trip on Aura", url });
        } catch (e: any) {
          if (e?.name !== "AbortError") throw e;
        }
      } else {
        await navigator.clipboard.writeText(url);
        toast("Trip link copied. Send it to someone you trust.");
      }
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };
  const sos = async () => {
    if (
      !(await confirm(
        "Send an SOS?",
        "Aura's team will be alerted at once with your trip and location. If you are in danger, call the emergency line too.",
        "Send SOS",
      ))
    )
      return;
    setBusy(true);
    setError(null);
    try {
      const location = await currentPlace();
      const r = await command<{ emergencyNumber: string }>(`/v1/rides/${ride.id}/sos`, location ? { location } : {});
      setEmergency(r.emergencyNumber || "911");
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="a-ride-safety">
      {pin.data?.code && (
        <div className="a-card a-safety-code" data-testid="ride-pin">
          <small>Trip PIN</small>
          <strong>{pin.data.code}</strong>
          <p>Tell your driver this PIN when you get in.</p>
        </div>
      )}
      <div className="a-row" style={{ gap: 8, flexWrap: "wrap" }}>
        <Button secondary disabled={busy} onClick={() => void share()}>
          <Share2 size={16} />
          Share trip
        </Button>
        <Button danger disabled={busy} onClick={() => void sos()}>
          <ShieldAlert size={16} />
          SOS
        </Button>
      </div>
      {emergency && (
        <div className="a-card a-sos-sent" role="alert">
          <strong>Aura's team has been alerted.</strong>
          <p>If you are in danger, call for help now.</p>
          <a className="a-button danger" href={`tel:${emergency}`}>
            <Phone size={16} />
            Call {emergency}
          </a>
        </div>
      )}
      <Notice error={error} />
    </div>
  );
}

const STAR_WORDS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

/** After a completed trip, the rider rates the driver. */
export function RateDriver({ ride, onDone, onSkip }: { ride: Row; onDone: () => void; onSkip?: () => void }) {
  const [stars, setStars] = useState(0),
    [comment, setComment] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null);
  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      await command(`/v1/rides/${ride.id}/rating`, { stars, comment: comment.trim() });
      onDone();
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };
  const name = ride.driverProfile?.name || ride.driverName || "your driver";
  return (
    <div className="a-card a-rate-driver">
      <h3>Rate your driver</h3>
      <p>How was your trip with {name}?</p>
      <div className="a-rate-stars">
        <div role="radiogroup" aria-label="Driver rating">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              type="button"
              key={n}
              role="radio"
              aria-checked={stars === n}
              aria-label={n === 1 ? "1 star" : `${n} stars`}
              className={n <= stars ? "on" : ""}
              onClick={() => setStars(n)}
            >
              ★
            </button>
          ))}
        </div>
        <small>{stars ? STAR_WORDS[stars] : "Tap a star"}</small>
      </div>
      <Field label="Comment (optional)">
        <textarea rows={2} maxLength={600} value={comment} onChange={(e) => setComment(e.target.value)} />
      </Field>
      <Notice error={error} />
      <div className="a-row" style={{ gap: 8 }}>
        <Button disabled={busy || !stars} onClick={() => void send()}>
          {busy ? "Sending…" : "Send rating"}
        </Button>
        {onSkip && (
          <Button secondary disabled={busy} onClick={onSkip}>
            Not now
          </Button>
        )}
      </div>
    </div>
  );
}

// ---- Admin -------------------------------------------------------------------

/** SOS alerts from rides. An admin calls the people involved, then resolves it. */
export function AdminSafetyAlerts() {
  const list = useRemote<{ alerts: Row[] }>("/v1/admin/safety", undefined, 15000),
    [notes, setNotes] = useState<Record<string, string>>({}),
    [busy, setBusy] = useState<string | null>(null),
    [error, setError] = useState<string | null>(null);
  const alerts = list.data?.alerts || [];
  const resolve = async (id: string) => {
    setBusy(id);
    setError(null);
    try {
      const r = await command(`/v1/admin/safety/${id}`, { note: (notes[id] || "").trim() });
      list.setData({ alerts: alerts.map((a) => (a.id === id ? r.alert : a)) });
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(null);
    }
  };
  return (
    <section className="a-section">
      <h2>Safety alerts</h2>
      <Notice error={error || list.error} retry={list.reload} />
      {list.loading && !list.data ? (
        <Busy />
      ) : !alerts.length ? (
        <Empty title="No safety alerts" />
      ) : (
        alerts.map((a) => {
          const ride = a.ride || {};
          return (
            <article className="a-card a-safety-alert" key={a.id} data-testid={`alert-${a.id}`}>
              <div className="a-row between">
                <strong>
                  <ShieldAlert size={16} /> SOS from the {a.role || "rider"}
                </strong>
                <span className={`a-status ${a.status}`}>{label(a.status)}</span>
              </div>
              <small>
                {when(a.at)} · ride {a.rideId}
              </small>
              <dl className="a-definition">
                <dt>Rider</dt>
                <dd>
                  {ride.riderName || "Rider"}
                  {ride.riderPhone && (
                    <>
                      {" · "}
                      <a href={`tel:${ride.riderPhone}`}>{ride.riderPhone}</a>
                    </>
                  )}
                </dd>
                <dt>Driver</dt>
                <dd>
                  {ride.driverName || "No driver yet"}
                  {ride.driverPhone && (
                    <>
                      {" · "}
                      <a href={`tel:${ride.driverPhone}`}>{ride.driverPhone}</a>
                    </>
                  )}
                </dd>
                <dt>Trip</dt>
                <dd>
                  {ride.pickupAddress} → {ride.destinationAddress}
                </dd>
                {a.location && (
                  <>
                    <dt>Location</dt>
                    <dd>
                      <a
                        href={`https://www.google.com/maps?q=${a.location.lat},${a.location.lng}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Open on the map
                      </a>
                    </dd>
                  </>
                )}
              </dl>
              {a.status === "resolved" ? (
                <p>Resolved: {a.note}</p>
              ) : (
                <>
                  <Field label="What was done" hint="At least 5 characters">
                    <textarea
                      rows={2}
                      maxLength={1000}
                      value={notes[a.id] || ""}
                      onChange={(e) => setNotes({ ...notes, [a.id]: e.target.value })}
                    />
                  </Field>
                  <Button
                    disabled={busy === a.id || (notes[a.id] || "").trim().length < 5}
                    onClick={() => void resolve(a.id)}
                  >
                    Mark resolved
                  </Button>
                </>
              )}
            </article>
          );
        })
      )}
    </section>
  );
}

/** All help requests; admins act as the business. */
export function AdminHelp() {
  return <HelpRequests path="/v1/admin/help" as="staff" />;
}

/** Find an account by phone or user ID, then ban it or lift a ban. */
export function AdminUsers() {
  const { confirm, toast } = usePlatform(),
    [query, setQuery] = useState(""),
    [found, setFound] = useState<Row | null>(null),
    [reason, setReason] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null);
  const lookup = async (q = query) => {
    if (!q.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const r = await command(`/v1/admin/users?q=${encodeURIComponent(q.trim())}`);
      setFound(r.user);
    } catch (e) {
      setFound(null);
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };
  const ban = async (lift: boolean) => {
    if (!found) return;
    if (
      !lift &&
      !(await confirm(
        "Ban this account?",
        `${found.name || found.phone || found.uid} will be signed out and cannot sign in again until the ban is lifted.`,
        "Ban account",
      ))
    )
      return;
    setBusy(true);
    setError(null);
    try {
      await command(`/v1/admin/users/${found.uid}/${lift ? "unban" : "ban"}`, lift ? {} : { reason: reason.trim() });
      setReason("");
      toast(lift ? "Ban lifted." : "Account banned.");
      await lookup(found.uid);
    } catch (e) {
      setError(friendly(e));
      setBusy(false);
    }
  };
  const banned = !!found?.ban || !!found?.disabled;
  return (
    <section className="a-section">
      <h2>Users</h2>
      <form
        className="a-promo-row"
        onSubmit={(e) => {
          e.preventDefault();
          void lookup();
        }}
      >
        <Field label="Phone number (+231…) or user ID">
          <input value={query} maxLength={128} onChange={(e) => setQuery(e.target.value)} />
        </Field>
        <Button type="submit" disabled={busy || !query.trim()}>
          Find
        </Button>
      </form>
      <Notice error={error} />
      {found && (
        <article className="a-card" data-testid="admin-user">
          <div className="a-row between">
            <strong>{found.name || "No name"}</strong>
            <span className={`a-status ${banned ? "suspended" : "approved"}`}>{banned ? "Banned" : "Active"}</span>
          </div>
          <small>
            {found.phone || "No phone"} · {found.uid}
          </small>
          {found.ban && (
            <p>
              Banned {when(found.ban.at)}: {found.ban.reason}
            </p>
          )}
          {banned ? (
            <Button secondary disabled={busy} onClick={() => void ban(true)}>
              Lift ban
            </Button>
          ) : (
            <>
              <Field label="Reason for the ban" hint="At least 5 characters. Kept in the decision history.">
                <textarea rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
              </Field>
              <Button danger disabled={busy || reason.trim().length < 5} onClick={() => void ban(false)}>
                Ban account
              </Button>
            </>
          )}
        </article>
      )}
    </section>
  );
}

const DOC_STATUS: Record<string, string> = {
  missing: "Not uploaded",
  submitted: "To check",
  verified: "Verified",
  rejected: "Rejected",
};

/** A driver's papers on their application: look at each, then verify or reject it. */
export function DriverDocuments({ applicationId }: { applicationId: string }) {
  const docs = useRemote(`/v1/applications/${applicationId}/documents`),
    [rejecting, setRejecting] = useState<string | null>(null),
    [note, setNote] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null);
  const data = docs.data,
    details = data?.details;
  const view = async (type: string) => {
    setError(null);
    // Open the tab now, while the click still counts, then point it at the file.
    const tab = window.open("", "_blank");
    try {
      const { url } = await command<{ url: string }>(`/v1/applications/${applicationId}/documents/${type}`);
      if (tab) {
        tab.opener = null;
        tab.location.href = url;
      } else window.open(url, "_blank", "noopener,noreferrer");
    } catch (e) {
      tab?.close();
      setError(friendly(e));
    }
  };
  const decide = async (type: string, status: "verified" | "rejected") => {
    setBusy(true);
    setError(null);
    try {
      await command(`/v1/applications/${applicationId}/documents/verify`, {
        type,
        status,
        note: status === "rejected" ? note.trim() : "",
      });
      setRejecting(null);
      setNote("");
      docs.reload();
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="a-driver-docs" data-testid="driver-documents">
      <h3>Driver documents</h3>
      <Notice error={error || docs.error} retry={docs.reload} />
      {!data ? (
        docs.loading ? <Busy /> : null
      ) : (
        <>
          <p className={data.ready ? "a-ready" : "a-warning"}>
            {data.ready
              ? "All documents are verified. You can approve this driver."
              : data.licenceExpired
                ? "The driver's licence has expired. Ask them to renew it."
                : "Verify all four documents before approving this driver."}
          </p>
          <dl className="a-definition">
            <dt>Licence number</dt>
            <dd>{details?.licenceNumber || "Not given"}</dd>
            <dt>Licence expires</dt>
            <dd>
              {details?.licenceExpiry || "Not given"}
              {data.licenceExpired ? " (expired)" : ""}
            </dd>
            <dt>Plate</dt>
            <dd>{details?.plate || "Not given"}</dd>
          </dl>
          {(data.documents || []).map((d: Row) => (
            <article className="a-driver-doc" key={d.type} data-testid={`doc-${d.type}`}>
              <div className="a-row between">
                <strong>{d.label}</strong>
                <span className={`a-status ${d.status}`}>{DOC_STATUS[d.status] || label(d.status)}</span>
              </div>
              {d.note && <small>Note: {d.note}</small>}
              {d.status !== "missing" && (
                <div className="a-row" style={{ gap: 8, flexWrap: "wrap" }}>
                  <Button secondary type="button" onClick={() => void view(d.type)} aria-label={`View ${d.label}`}>
                    View
                  </Button>
                  {d.status !== "verified" && (
                    <Button type="button" disabled={busy} onClick={() => void decide(d.type, "verified")} aria-label={`Verify ${d.label}`}>
                      Verify
                    </Button>
                  )}
                  {d.status !== "rejected" && rejecting !== d.type && (
                    <Button
                      secondary
                      danger
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setRejecting(d.type);
                        setNote("");
                      }}
                      aria-label={`Reject ${d.label}`}
                    >
                      Reject
                    </Button>
                  )}
                </div>
              )}
              {rejecting === d.type && (
                <div className="a-help-step">
                  <Field label="What is wrong? The driver sees this." hint="At least 5 characters">
                    <textarea rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
                  </Field>
                  <div className="a-row" style={{ gap: 8 }}>
                    <Button danger type="button" disabled={busy || note.trim().length < 5} onClick={() => void decide(d.type, "rejected")}>
                      Send rejection
                    </Button>
                    <Button secondary type="button" disabled={busy} onClick={() => setRejecting(null)}>
                      Back
                    </Button>
                  </div>
                </div>
              )}
            </article>
          ))}
        </>
      )}
    </section>
  );
}
