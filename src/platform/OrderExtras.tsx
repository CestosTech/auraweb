import React, { useState } from "react";
import { Star } from "lucide-react";
import { command } from "../utils/commandApi";
import { friendly } from "./hooks";
import { Button, Dialog, Field, Notice } from "./ui";

/** Tip amounts offered at checkout, in cents. The server allows up to $100. */
export const TIP_CHOICES = [0, 50, 100, 200, 300];
export const tipLabel = (minor: number) =>
  minor === 0 ? "No tip" : minor % 100 === 0 ? `$${minor / 100}` : `$${(minor / 100).toFixed(2)}`;

export function TipPicker({
  value,
  onChange,
}: {
  value: number;
  onChange: (minor: number) => void;
}) {
  return (
    <div className="a-chips" role="group" aria-label="Tip your rider">
      {TIP_CHOICES.map((minor) => (
        <button
          type="button"
          key={minor}
          className={value === minor ? "active" : ""}
          aria-pressed={value === minor}
          onClick={() => onChange(minor)}
        >
          {tipLabel(minor)}
        </button>
      ))}
    </div>
  );
}

/** Collects a promo code; the server decides whether it's valid. */
export function PromoField({
  applied,
  saving,
  error,
  onApply,
  onRemove,
}: {
  applied: string | null;
  saving?: string | null;
  error?: string | null;
  onApply: (code: string) => void;
  onRemove: () => void;
}) {
  const [code, setCode] = useState("");
  if (applied)
    return (
      <div className="a-promo-applied" role="status">
        <span>
          <strong>{applied}</strong> applied{saving ? ` · saves ${saving}` : ""}
        </span>
        <button type="button" className="a-link" onClick={onRemove}>
          Remove
        </button>
      </div>
    );
  const apply = () => {
    const clean = code.trim().toUpperCase();
    if (clean) onApply(clean);
  };
  return (
    <div className="a-promo">
      <div className="a-promo-row">
        <Field label="Promo code">
          <input
            value={code}
            autoComplete="off"
            maxLength={24}
            onChange={(e) => setCode(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                apply();
              }
            }}
          />
        </Field>
        <Button secondary type="button" disabled={!code.trim()} onClick={apply}>
          Apply
        </Button>
      </div>
      {error && (
        <p className="a-field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

const WORDS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

function Stars({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="a-rate-stars">
      <strong>{label}</strong>
      <div role="radiogroup" aria-label={label}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            type="button"
            key={n}
            role="radio"
            aria-checked={value === n}
            aria-label={`${label}: ${n === 1 ? "1 star" : `${n} stars`}`}
            className={n <= value ? "on" : ""}
            onClick={() => onChange(n)}
          >
            <Star size={30} fill={n <= value ? "currentColor" : "none"} />
          </button>
        ))}
      </div>
      <small>{value ? WORDS[value] : "Tap a star"}</small>
    </div>
  );
}

/** After a completed order: the business (and the rider) get stars. */
export function RateOrderDialog({
  order,
  onClose,
  onRated,
}: {
  order: {
    id: string;
    restaurantName?: string;
    assignedDriverId?: string | null;
    diningMode?: string;
    items?: { menuItem?: { id?: string; name?: string } }[];
  };
  onClose: () => void;
  onRated: (stars: number) => void;
}) {
  const rider = (order.diningMode ?? "delivery") === "delivery" && !!order.assignedDriverId;
  // Each dish or product once, by its catalog ID.
  const items = Array.from(
    new Map(
      (order.items ?? [])
        .filter((line) => line.menuItem?.id)
        .map((line) => [line.menuItem!.id!, line.menuItem!.name || "Item"] as const),
    ),
  );
  const [business, setBusiness] = useState(0),
    [riderStars, setRiderStars] = useState(0),
    [comment, setComment] = useState(""),
    [itemStars, setItemStars] = useState<Record<string, number>>({}),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null);
  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      await command(`/v1/orders/${order.id}/rating`, {
        merchantStars: business,
        merchantComment: comment.trim(),
        ...(rider && riderStars ? { riderStars } : {}),
        ...(Object.keys(itemStars).length ? { itemStars } : {}),
      });
      onRated(business);
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog title="Rate your order" onClose={() => !busy && onClose()}>
      <p>Your review shows with your first name and initial.</p>
      <Stars label={order.restaurantName || "The food"} value={business} onChange={setBusiness} />
      {rider && <Stars label="Your rider (optional)" value={riderStars} onChange={setRiderStars} />}
      {items.length > 0 && (
        <div className="a-item-stars">
          <p>Rate what you ordered (optional)</p>
          {items.map(([itemId, name]) => (
            <Stars
              key={itemId}
              label={name}
              value={itemStars[itemId] ?? 0}
              onChange={(n) => setItemStars((all) => ({ ...all, [itemId]: n }))}
            />
          ))}
        </div>
      )}
      <Field label="Your review (optional)">
        <textarea
          rows={3}
          maxLength={600}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="What did you enjoy? Anything to improve?"
        />
      </Field>
      <Notice error={error} />
      <Button style={{ width: "100%", marginTop: 12 }} disabled={busy || !business} onClick={() => void send()}>
        {busy ? "Sending…" : "Send rating"}
      </Button>
    </Dialog>
  );
}
