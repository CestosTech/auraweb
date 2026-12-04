import React, { useRef, useState } from "react";
import { command } from "../utils/commandApi";
import { friendly, useRemote } from "./hooks";
import { Row, money, label } from "./model";
import { Busy, Button, Dialog, Empty, Field, Notice, Select } from "./ui";
import "./order-extras.css";

// Payments are manual for now: customers pay the merchant directly (MoMo to
// the merchant's number, or cash), and Aura keeps the ledger.
const usd = (minor: number) => money((minor ?? 0) / 100);
const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString() : "");

/** An ordinary MoMo order that the merchant has not marked paid yet. */
export const momoToCheck = (o: Row) =>
  !o.liveSessionId &&
  !!o.manualPayment &&
  o.paymentStatus !== "confirmed_manual" &&
  !["completed", "cancelled"].includes(o.status);

/** The customer still has to pay an ordinary MoMo order. */
export const needsMomoPayment = (o: Row) =>
  !o.liveSessionId &&
  !!o.manualPayment &&
  o.status !== "cancelled" &&
  ["pending", "receipt_rejected"].includes(o.paymentStatus);

/** The merchant checks the receipt (or their MoMo account) and confirms. */
export function MomoPaymentCheck({
  order: o,
  onClose,
  onDone,
}: {
  order: Row;
  onClose: () => void;
  onDone: () => void;
}) {
  const [receipt, setReceipt] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null);
  const act = async (action: "confirm" | "reject" | "mark_paid") => {
    setBusy(true);
    setError(null);
    try {
      await command(`/v1/orders/${o.id}/review`, {
        action,
        receiptId: o.receiptId,
        expectedVersion: o.version,
      });
      onDone();
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog title="Check MoMo payment" onClose={() => !busy && onClose()}>
      <p>
        <strong>{money(o.total)}</strong> · reference{" "}
        <strong>{o.paymentReference}</strong>
      </p>
      <p>
        Paid to {o.manualPayment?.recipientName} ({o.manualPayment?.number}) by{" "}
        {label(o.paymentMethod)}. A screenshot is not proof: check that the
        money arrived in your MoMo account.
      </p>
      <span className="a-status">{label(o.paymentStatus)}</span>
      <Notice error={error} />
      {o.paymentStatus === "receipt_uploaded" && (
        <>
          {receipt ? (
            <img
              src={receipt}
              alt="Customer payment receipt"
              style={{ maxWidth: "100%", maxHeight: 360, margin: "12px 0" }}
            />
          ) : (
            <Button
              secondary
              disabled={busy}
              onClick={async () => {
                try {
                  setReceipt((await command(`/v1/orders/${o.id}/receipt`)).url);
                } catch (e) {
                  setError(friendly(e));
                }
              }}
            >
              Open the receipt
            </Button>
          )}
          <div className="a-row" style={{ gap: 8, marginTop: 12 }}>
            <Button disabled={busy || !receipt} onClick={() => void act("confirm")}>
              Money received
            </Button>
            <Button secondary disabled={busy} onClick={() => void act("reject")}>
              Can't verify it
            </Button>
          </div>
        </>
      )}
      {["pending", "receipt_rejected"].includes(o.paymentStatus) && (
        <Button
          style={{ marginTop: 12 }}
          disabled={busy}
          onClick={() => void act("mark_paid")}
        >
          I checked my MoMo account — mark as paid
        </Button>
      )}
    </Dialog>
  );
}

function Figures({ items }: { items: [string, string][] }) {
  return (
    <div className="a-money-figures">
      {items.map(([k, v]) => (
        <div key={k}>
          <small>{k}</small>
          <strong>{v}</strong>
        </div>
      ))}
    </div>
  );
}

/** A business's sales, Aura's commission and what Aura funded. */
export function MerchantMoney({
  merchantId,
  onClose,
}: {
  merchantId: string;
  onClose: () => void;
}) {
  const statement = useRemote(`/v1/merchants/${merchantId}/statement`);
  const a = statement.data?.account || {},
    balance = Number(a.balanceMinor ?? 0);
  return (
    <Dialog title="Money" onClose={onClose}>
      <Notice error={statement.error} retry={statement.reload} />
      {!statement.data ? (
        <Busy />
      ) : (
        <>
          <p className="a-eyebrow">
            {balance > 0 ? "You owe Aura" : balance < 0 ? "Aura owes you" : "All settled"}
          </p>
          <h2 data-testid="money-balance">{usd(Math.abs(balance))}</h2>
          <Figures
            items={[
              ["Orders", String(a.orders ?? 0)],
              ["Sales", usd(a.salesMinor)],
              ["Aura commission", usd(a.commissionMinor)],
              ["Promos & points", usd(a.auraFundedMinor)],
              ["Owed to riders", usd(a.riderOwedMinor)],
            ]}
          />
          <p>
            Customers pay you directly. Aura charges its commission on the food
            and pays you back for promo codes and Aura Points it funded.
            Delivery fees and tips belong to the rider.
          </p>
          <h3>Completed orders</h3>
          {!statement.data.entries?.length && <p>Completed orders will show here.</p>}
          {(statement.data.entries || []).map((e: Row) => (
            <div className="a-row between a-money-line" key={e.orderId}>
              <span>
                {e.orderId}
                <small>
                  {day(e.at)} · commission {usd(e.commissionMinor)}
                  {e.auraFundedMinor > 0 ? ` · Aura paid ${usd(e.auraFundedMinor)}` : ""}
                </small>
              </span>
              <strong>{usd(e.saleMinor)}</strong>
            </div>
          ))}
          <h3>Settlements</h3>
          {!statement.data.settlements?.length && <p>No settlements recorded yet.</p>}
          {(statement.data.settlements || []).map((s: Row) => (
            <div className="a-row between a-money-line" key={s.id}>
              <span>
                {s.label}
                <small>
                  {day(s.at)} · {s.reference}
                </small>
              </span>
              <strong>{usd(s.amountMinor)}</strong>
            </div>
          ))}
        </>
      )}
    </Dialog>
  );
}

/** What a rider has earned and what has been paid out. */
export function RiderEarnings() {
  const earnings = useRemote("/v1/me/earnings");
  const a = earnings.data?.account || {};
  return (
    <section className="a-page narrow">
      <h1>My earnings</h1>
      <Notice error={earnings.error} retry={earnings.reload} />
      {!earnings.data ? (
        <Busy />
      ) : (
        <>
          <div className="a-card">
            <p className="a-eyebrow">Still to be paid</p>
            <h2 data-testid="earnings-owed">{usd(a.balanceMinor)}</h2>
            <Figures
              items={[
                ["Deliveries", String(a.deliveries ?? 0)],
                ["Fees", usd(a.feesMinor)],
                ["Tips", usd(a.tipsMinor)],
                ["Paid to you", usd(a.paidMinor)],
              ]}
            />
            <p>
              The business collects the delivery fee and tip from the customer.
              Aura records each delivery here and marks payouts when they are
              made.
            </p>
          </div>
          <h2>Recent deliveries</h2>
          {!earnings.data.deliveries?.length && (
            <Empty title="No deliveries yet">Completed deliveries will show here.</Empty>
          )}
          {(earnings.data.deliveries || []).map((d: Row) => (
            <div className="a-row between a-money-line" key={d.orderId}>
              <span>
                {d.merchantName || "Delivery"}
                <small>
                  {day(d.at)} · fee {usd(d.feeMinor)}
                  {d.tipMinor > 0 ? ` · tip ${usd(d.tipMinor)}` : ""}
                </small>
              </span>
              <strong>{usd(d.feeMinor + d.tipMinor)}</strong>
            </div>
          ))}
          <h2>Payouts</h2>
          {!earnings.data.payouts?.length && <p>No payouts recorded yet.</p>}
          {(earnings.data.payouts || []).map((p: Row) => (
            <div className="a-row between a-money-line" key={p.id}>
              <span>
                {day(p.at)}
                <small>{p.reference}</small>
              </span>
              <strong>{usd(p.amountMinor)}</strong>
            </div>
          ))}
        </>
      )}
    </section>
  );
}

const KINDS = [
  { value: "rider_paid", label: "Rider was paid" },
  { value: "merchant_paid_aura", label: "Merchant paid Aura" },
  { value: "aura_paid_merchant", label: "Aura paid the merchant" },
];

/** Admin: balances, hand-recorded settlements and the commission rate. */
export function AdminMoney() {
  const overview = useRemote("/v1/admin/money");
  const [kind, setKind] = useState("rider_paid"),
    [account, setAccount] = useState(""),
    [amount, setAmount] = useState(""),
    [reference, setReference] = useState(""),
    [rates, setRates] = useState<Record<string, string>>({}),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null),
    [saved, setSaved] = useState<string | null>(null);
  const key = useRef(crypto.randomUUID());
  const data = overview.data;
  const riderKind = kind === "rider_paid";
  const accounts: Row[] = (riderKind ? data?.riders : data?.merchants) || [];
  const run = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      await work();
      setSaved(done);
      overview.reload();
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="a-admin-money">
      <Notice error={overview.error || error} retry={overview.reload} />
      {saved && <p role="status">{saved}</p>}
      {!data ? (
        <Busy />
      ) : (
        <>
          <div className="a-card">
            <h2>Record a settlement</h2>
            <p>
              Customers pay merchants directly. Record cash or MoMo transfers
              here once they have happened.
            </p>
            <Select
              label="What was paid"
              value={kind}
              onChange={(v) => {
                setKind(v);
                setAccount("");
              }}
              options={KINDS}
            />
            <Select
              label={riderKind ? "Rider" : "Business"}
              value={account}
              onChange={setAccount}
              options={[
                { value: "", label: "Choose…" },
                ...accounts.map((a) => ({
                  value: riderKind ? a.uid : a.merchantId,
                  label: riderKind
                    ? `${a.uid} · owed ${usd(a.balanceMinor)}`
                    : `${a.merchantName || a.merchantId} · ${a.balanceMinor >= 0 ? "owes Aura" : "Aura owes"} ${usd(Math.abs(a.balanceMinor))}`,
                })),
              ]}
            />
            <Field label="Amount (USD)">
              <input
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </Field>
            <Field label="MoMo transaction ID or note">
              <input value={reference} maxLength={120} onChange={(e) => setReference(e.target.value)} />
            </Field>
            <Button
              disabled={busy || !account || !(Number(amount) > 0) || reference.trim().length < 3}
              onClick={() =>
                void run(async () => {
                  await command(
                    "/v1/admin/settlements",
                    { kind, accountId: account, amountMinor: Math.round(Number(amount) * 100), reference: reference.trim() },
                    key.current,
                  );
                  key.current = crypto.randomUUID();
                  setAmount("");
                  setReference("");
                }, "Settlement recorded.")
              }
            >
              Record settlement
            </Button>
          </div>
          <div className="a-card">
            <h2>Commission</h2>
            <p>Aura's share of the food subtotal, copied onto each new order.</p>
            {(["food", "supermarket", "lifestyle"] as const).map((type) => (
              <div className="a-row a-money-rate" key={type}>
                <Field label={`${label(type)} (%)`}>
                  <input
                    inputMode="decimal"
                    value={rates[type] ?? String((data.commission?.[type] ?? 0) / 100)}
                    onChange={(e) => setRates({ ...rates, [type]: e.target.value })}
                  />
                </Field>
                <Button
                  secondary
                  disabled={busy || rates[type] == null}
                  onClick={() =>
                    void run(
                      () =>
                        command(`/v1/admin/commission/${type}`, {
                          basisPoints: Math.round(Number(rates[type]) * 100),
                        }),
                      "Commission saved.",
                    )
                  }
                >
                  Save
                </Button>
              </div>
            ))}
          </div>
          <div className="a-card">
            <h2>Businesses</h2>
            {!data.merchants?.length && <p>No completed orders yet.</p>}
            {(data.merchants || []).map((m: Row) => (
              <div className="a-row between a-money-line" key={m.merchantId}>
                <span>
                  {m.merchantName || m.merchantId}
                  <small>
                    {m.orders} orders · sales {usd(m.salesMinor)} · commission {usd(m.commissionMinor)} · Aura funded {usd(m.auraFundedMinor)}
                  </small>
                </span>
                <strong>
                  {m.balanceMinor >= 0 ? "Owes Aura " : "Aura owes "}
                  {usd(Math.abs(m.balanceMinor))}
                </strong>
              </div>
            ))}
          </div>
          <div className="a-card">
            <h2>Riders</h2>
            {!data.riders?.length && <p>No deliveries yet.</p>}
            {(data.riders || []).map((r: Row) => (
              <div className="a-row between a-money-line" key={r.uid}>
                <span>
                  {r.uid}
                  <small>
                    {r.deliveries} deliveries · fees {usd(r.feesMinor)} · tips {usd(r.tipsMinor)} · paid {usd(r.paidMinor)}
                  </small>
                </span>
                <strong>Owed {usd(r.balanceMinor)}</strong>
              </div>
            ))}
          </div>
          <div className="a-card">
            <h2>Recent settlements</h2>
            {!data.settlements?.length && <p>None recorded yet.</p>}
            {(data.settlements || []).map((s: Row) => (
              <div className="a-row between a-money-line" key={s.id}>
                <span>
                  {s.label} · {s.accountId}
                  <small>
                    {day(s.at)} · {s.reference}
                  </small>
                </span>
                <strong>{usd(s.amountMinor)}</strong>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
