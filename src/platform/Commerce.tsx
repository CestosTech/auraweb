import { rememberedTable } from "./dining-session";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ShoppingBasket,
  MapPin,
  MessageCircle,
  Clock,
  ChevronRight,
  Store,
  Trash2,
  LifeBuoy,
} from "lucide-react";
import { command } from "../utils/commandApi";
import { useAuth } from "../context/AuthContext";
import { usePlatform, go, Line } from "./context";
import { useRemote, friendly } from "./hooks";
import { Kind, Row, money, nameOf, imageOf, deal, label } from "./model";
import {
  Dialog,
  Photo,
  Button,
  Field,
  Select,
  Notice,
  Empty,
  Busy,
} from "./ui";
import { LocationDialog, SmallMap } from "./Location";
import { RoomPlan } from "./Tables";
import "./fares.css";
import "./order-extras.css";
import { PromoField, RateOrderDialog, TipPicker } from "./OrderExtras";
import { needsMomoPayment } from "./Money";
import { DeliveryCode, HelpDialog, HelpRequests } from "./Safety";
import { AvailabilityNote, PrintTicketButton } from "./MerchantTools";
import { OrderBreakdown, ReceiptButton, ScheduledNote, SchedulePicker } from "./CustomerPolish";
import { Translate, statusText, useLang, useT } from "./i18n";

/** The server's reason a scheduled time was refused, in the customer's language. */
export function scheduleError(e: any, tr: Translate, merchantName?: string) {
  if (e?.code === "INVALID_SCHEDULE") return tr("when.invalidOrder");
  if (e?.code === "MERCHANT_CLOSED") return tr("when.closed", { name: merchantName || tr("when.thisBusiness") });
  return null;
}
export const merchantId = (l: Line) =>
  l.kind === "food"
    ? l.item.restaurantId
    : l.kind === "grocery"
      ? l.item.supermarketId
      : l.item.vendorId || l.item.workspaceId;
export function CartSheet({
  kind,
  merchants = [],
  onClose,
}: {
  kind: Kind;
  merchants?: Row[];
  onClose: () => void;
}) {
  const { cart, setCart, requireLogin, toast } = usePlatform(),
    tr = useT(),
    [checkout, setCheckout] = useState<{ lines: Line[]; merchant: Row } | null>(
      null,
    ),
    [error, setError] = useState<string | null>(null),
    [busy, setBusy] = useState(false);
  const selected = cart.filter((l) => l.kind === kind),
    groups = [...new Set(selected.map(merchantId))];
  const update = (line: Line, patch: Partial<Line>) =>
    setCart((old) =>
      old.flatMap((l) =>
        l === line ? (patch.quantity === 0 ? [] : [{ ...l, ...patch }]) : [l],
      ),
    );
  const sendRequest = async (lines: Line[]) => {
    if (!(await requireLogin())) return;
    setBusy(true);
    setError(null);
    const input = {
      items: lines.map((l) => ({
        itemId: l.item.id,
        quantity: l.quantity,
        ...(l.size ? { size: l.size } : {}),
        ...(l.color ? { color: l.color } : {}),
      })),
    };
    const storageKey = "aura_lifestyle_pending_" + merchantId(lines[0]);
    try {
      const quote = (await command("/v1/lifestyle-cart/quote", input)).quote;
      const fingerprint = JSON.stringify({
        ...input,
        expectedTotalMinor: quote.totalMinor,
      });
      let operation: any;
      try {
        operation = JSON.parse(sessionStorage.getItem(storageKey) || "null");
      } catch {}
      if (operation?.fingerprint !== fingerprint) {
        operation = { fingerprint, key: crypto.randomUUID() };
        sessionStorage.setItem(storageKey, JSON.stringify(operation));
      }
      const result = await command(
        "/v1/lifestyle-cart/requests",
        { ...input, expectedTotalMinor: quote.totalMinor },
        operation.key,
      );
      setCart((old) => old.filter((l) => !lines.includes(l)));
      sessionStorage.removeItem(storageKey);
      toast(
        "Order request sent. The vendor will confirm availability, delivery and payment.",
      );
      onClose();
      go("/messages/" + result.conversation.id);
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      {!checkout && (
        <Dialog
          title={kind === "lifestyle" ? tr("basket.cartTitle") : tr("basket.title")}
          onClose={onClose}
        >
          {!selected.length ? (
            <Empty title={tr("basket.empty")}>
              <p>{tr("basket.emptyHint")}</p>
            </Empty>
          ) : (
            <>
              {kind === "lifestyle" && (
                <p>
                  Each vendor receives a separate order request in chat. They
                  confirm delivery, availability and payment.
                </p>
              )}
              {groups.map((id) => {
                const lines = selected.filter((l) => merchantId(l) === id),
                  shop = merchants.find((s) => s.id === id) || {
                    id,
                    name:
                      lines[0].item.supermarketName ||
                      lines[0].item.vendorName ||
                      "Your selected seller",
                  };
                return (
                  <section key={id} className="a-section">
                    <h3>{shop.name}</h3>
                    {lines.map((l, i) => (
                      <article key={i} className="a-list-card">
                        <div className="a-cart-line">
                          <Photo src={imageOf(l.item)} alt={nameOf(l.item)} />
                          <div>
                            <strong>{nameOf(l.item)}</strong>
                            <p>{money(deal(l.item).price)}</p>
                            {(l.spiceLevel ||
                              (l.addons?.length ?? 0) > 0 ||
                              l.notes?.trim()) && (
                              <p className="a-cart-meta">
                                {[
                                  l.spiceLevel ? `Spice: ${l.spiceLevel}` : "",
                                  l.addons?.length
                                    ? `+ ${l.addons
                                        .map(
                                          (addonId) =>
                                            (l.item.availableAddons || []).find(
                                              (a: Row) => a.id === addonId,
                                            )?.name || addonId,
                                        )
                                        .join(", ")}`
                                    : "",
                                  l.notes?.trim()
                                    ? `"${l.notes.trim()}"`
                                    : "",
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            )}
                          </div>
                          <div className="a-stepper">
                            <button
                              disabled={busy}
                              aria-label={tr("basket.less", { name: nameOf(l.item) })}
                              onClick={() =>
                                update(l, {
                                  quantity: Math.max(0, l.quantity - 1),
                                })
                              }
                            >
                              −
                            </button>
                            <span>{l.quantity}</span>
                            <button
                              disabled={busy || l.quantity >= 99}
                              aria-label={tr("basket.more", { name: nameOf(l.item) })}
                              onClick={() =>
                                update(l, { quantity: l.quantity + 1 })
                              }
                            >
                              +
                            </button>
                          </div>
                        </div>
                        {l.item.availableSizes?.length > 0 && (
                          <Select
                            label="Size"
                            value={l.size || ""}
                            onChange={(v) => update(l, { size: v })}
                            options={l.item.availableSizes}
                          />
                        )}{" "}
                        {l.item.availableColors?.length > 0 && (
                          <Select
                            label="Colour"
                            value={l.color || ""}
                            onChange={(v) => update(l, { color: v })}
                            options={l.item.availableColors}
                          />
                        )}
                        <button
                          className="a-text-link"
                          style={{ marginTop: 18 }}
                          disabled={busy}
                          onClick={() => update(l, { quantity: 0 })}
                        >
                          <Trash2 size={15} />
                          {tr("basket.remove")}
                        </button>
                      </article>
                    ))}
                    <div className="a-row between" style={{ margin: "20px 0" }}>
                      <span>{tr("basket.subtotal")}</span>
                      <strong>
                        {money(
                          lines.reduce(
                            (n, l) => n + deal(l.item).price * l.quantity,
                            0,
                          ),
                        )}
                      </strong>
                    </div>
                    <Button
                      disabled={busy}
                      style={{ width: "100%" }}
                      onClick={async () => {
                        if (kind === "lifestyle") await sendRequest(lines);
                        else if (await requireLogin())
                          setCheckout({ lines, merchant: shop });
                      }}
                    >
                      {busy ? (
                        tr("basket.wait")
                      ) : kind === "lifestyle" ? (
                        <>
                          <MessageCircle size={18} />
                          Checkout with this vendor
                        </>
                      ) : (
                        tr("basket.checkout")
                      )}
                    </Button>
                  </section>
                );
              })}
              <Notice error={error} />
            </>
          )}
        </Dialog>
      )}
      {checkout && (
        <Checkout
          lines={checkout.lines}
          merchant={checkout.merchant}
          onClose={() => setCheckout(null)}
          onPlaced={(orderId) => {
            setCart((old) => old.filter((l) => !checkout.lines.includes(l)));
            setCheckout(null);
            onClose();
            go(
              orderId
                ? "/orders?order=" + encodeURIComponent(orderId)
                : "/orders",
            );
          }}
        />
      )}
    </>
  );
}
export function Checkout({
  lines,
  merchant,
  onClose,
  onPlaced,
  liveId,
  network,
}: {
  lines: Line[];
  merchant: Row;
  onClose: () => void;
  onPlaced: (orderId?: string) => void;
  liveId?: string;
  network?: string;
}) {
  const { user } = useAuth(),
    saved = useRemote("/v1/me/delivery"),
    { toast } = usePlatform(),
    tr = useT();
  const kind = lines[0].kind;
  const [details, setDetails] = useState<Row>({
      name: user?.name || "",
      phone: user?.phone || "",
      address: user?.address || "",
      area: "",
      coords: null,
    }),
    [mode, setMode] = useState(
      kind === "food" && !!rememberedTable(merchant.id)
        ? "dine-in"
        : "delivery",
    ),
    [payment, setPayment] = useState(network || "cod-usd"),
    [table, setTable] = useState(() =>
      kind === "food" ? rememberedTable(merchant.id) : "",
    ),
    [location, setLocation] = useState(false),
    [quote, setQuote] = useState<Row | null>(null),
    [estimate, setEstimate] = useState<Row | null>(null),
    [quoteCode, setQuoteCode] = useState<string | null>(null),
    [error, setError] = useState<string | null>(null),
    [quoting, setQuoting] = useState(true),
    [quoteAttempt, setQuoteAttempt] = useState(0),
    [busy, setBusy] = useState(false),
    [uncertain, setUncertain] = useState(false),
    // Tips are for delivery riders; promo codes are checked by the server.
    [tipMinor, setTipMinor] = useState(0),
    [promoCode, setPromoCode] = useState<string | null>(null),
    [promoError, setPromoError] = useState<string | null>(null),
    // Aura Points (1 point = 1 cent) pay for up to half the food.
    [usePoints, setUsePoints] = useState(false),
    // Delivery and pickup can be ordered for later (not dine-in or live).
    [scheduledFor, setScheduledFor] = useState<number | null>(null);
  const points = useRemote(liveId ? null : "/v1/aura-points");
  const pointsBalance = Number(points.data?.balance ?? 0);
  const pending = useRef<{ key: string; body: Row } | null>(null),
    edited = useRef(false);
  const canSchedule = !liveId && kind !== "lifestyle" && mode !== "dine-in";
  useEffect(() => {
    if (saved.data?.details && !edited.current)
      setDetails({ ...details, ...saved.data.details });
  }, [saved.data]);
  const input = {
    orderType:
      kind === "grocery"
        ? "supermarket"
        : kind === "lifestyle"
          ? "lifestyle"
          : "food",
    merchantId: merchant.id,
    items: lines.map((l) => ({
      itemId: l.item.id,
      quantity: l.quantity,
      ...(l.addons?.length ? { addons: l.addons } : {}),
      ...(l.spiceLevel ? { spiceLevel: l.spiceLevel } : {}),
      notes: l.notes || "",
      ...(l.size ? { size: l.size } : {}),
      ...(l.color ? { color: l.color } : {}),
    })),
    diningMode: mode,
    paymentMethod: payment,
    tipMinor: mode === "delivery" && !liveId ? tipMinor : 0,
    ...(promoCode && !liveId ? { promoCode } : {}),
    ...(usePoints && pointsBalance > 0 && !liveId ? { pointsToSpend: pointsBalance } : {}),
    ...(mode === "dine-in" && table ? { diningTableId: table } : {}),
    ...(canSchedule && scheduledFor ? { scheduledFor } : {}),
    // The delivery fee depends on the neighbourhood of the pin.
    ...(mode === "delivery" && details.coords
      ? { deliveryCoords: details.coords }
      : {}),
  };
  const quoteFingerprint = JSON.stringify(input);
  useEffect(() => {
    let alive = true;
    setQuote(null);
    setEstimate(null);
    setQuoteCode(null);
    setQuoting(true);
    const timer = setTimeout(async () => {
      try {
        const response = await command(
          liveId ? `/v1/live/${liveId}/quote` : "/v1/order-quotes",
          input,
        );
        if (alive) {
          setQuote(response.quote ?? response);
          setEstimate(response.estimate ?? null);
          setError(null);
        }
      } catch (e: any) {
        // A refused code is dropped with its reason; the total reloads without it.
        if (alive && promoCode && String(e?.code ?? "").startsWith("PROMO_")) {
          setPromoError(friendly(e));
          setPromoCode(null);
          return;
        }
        if (alive) {
          setQuoteCode(e?.code ?? null);
          setError(
            e?.code === "AREA_NOT_SERVED"
              ? null
              : e?.code === "DELIVERY_PIN_REQUIRED"
                ? "Choose your delivery location on the map to see the delivery fee."
                : (scheduledFor && scheduleError(e, tr, merchant.name)) || friendly(e),
          );
        }
      } finally {
        if (alive) setQuoting(false);
      }
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [quoteFingerprint, quoteAttempt]);
  const tables = (merchant.diningTables || []).filter((t: Row) => t.active);
  const submit = async () => {
    if (!quote || busy) return;
    if (mode === "delivery" && !details.coords) {
      setError("Choose your delivery location on the map.");
      return;
    }
    if (mode === "dine-in" && tables.length && !table) {
      setError("Choose your table before placing the order.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (mode === "delivery") await command("/v1/me/delivery", details);
      pending.current ??= {
        key: crypto.randomUUID(),
        body: {
          ...input,
          customerName: details.name.trim(),
          customerPhone: /^0[1-9]\d{8}$/.test(details.phone.replace(/\D/g, ""))
            ? "+231" + details.phone.replace(/\D/g, "").slice(1)
            : details.phone.trim(),
          deliveryAddress: details.address.trim(),
          deliveryArea: details.area || "",
          deliveryCoords: details.coords,
          expectedTotalMinor: quote.amountMinor,
        },
      };
      setUncertain(true);
      const result = await command(
        liveId ? `/v1/live/${liveId}/orders` : "/v1/orders",
        pending.current.body,
        pending.current.key,
      );
      pending.current = null;
      setUncertain(false);
      toast(canSchedule && scheduledFor ? tr("checkout.scheduled") : tr("checkout.placed"));
      if (liveId) go("/live-payments/" + (result.order?.id ?? result.id));
      else if (result.order?.manualPayment) go("/payments/" + result.order.id);
      onPlaced(result.order?.id ?? result.id);
    } catch (e: any) {
      setError((scheduledFor && scheduleError(e, tr, merchant.name)) || friendly(e));
      if (e.status && e.status < 500) {
        pending.current = null;
        setUncertain(false);
      }
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      title={tr("checkout.title")}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <p>{tr("checkout.intro")}</p>
      {!liveId && <AvailabilityNote merchant={merchant} />}
      <section className="a-card">
        <h3>{tr("checkout.summary")}</h3>
        {lines.map((l, i) => (
          <div className="a-row between" key={i}>
            <span>
              {l.quantity} × {nameOf(l.item)}
            </span>
          </div>
        ))}
        {quoting ? (
          <Busy text={tr("checkout.updating")} />
        ) : quote ? (
          <>
            <hr style={{ margin: "15px 0", borderColor: "#e5ebe6" }} />
            {[
              [tr("checkout.items"), quote.subtotal],
              ...(mode === "delivery"
                ? [
                    [
                      quote.deliveryZone?.name
                        ? tr("checkout.deliveryTo", { zone: quote.deliveryZone.name })
                        : tr("checkout.delivery"),
                      quote.deliveryFee,
                    ],
                  ]
                : []),
              [tr("checkout.tax"), quote.tax],
              ...(Number(quote.discount) > 0
                ? [[quote.promo?.code ? tr("checkout.promo", { code: quote.promo.code }) : tr("checkout.discount"), -Number(quote.discount)]]
                : []),
              ...(Number(quote.pointsDiscount) > 0
                ? [[tr("checkout.points", { n: quote.pointsSpent }), -Number(quote.pointsDiscount)]]
                : []),
              ...(Number(quote.tip) > 0 ? [[tr("checkout.tip"), quote.tip]] : []),
              [tr("checkout.total"), quote.total],
            ].map(([key, value]) => (
              <div
                className="a-row between"
                style={{ margin: "10px 0" }}
                key={key}
              >
                <span>{key}</span>
                <strong className={Number(value) < 0 ? "a-negative" : undefined}>
                  {Number(value) < 0 ? `−${money(-Number(value))}` : money(Number(value))}
                </strong>
              </div>
            ))}
            {mode === "delivery" && estimate?.minMinutes != null && (
              <p className="a-food-eta" data-testid="checkout-eta">
                <Clock size={15} /> Arrives in about {estimate.minMinutes}–
                {estimate.maxMinutes} min
              </p>
            )}
          </>
        ) : quoteCode === "AREA_NOT_SERVED" ? (
          <div className="a-food-unserved" role="status">
            <span>
              {merchant.name || "This kitchen"} does not deliver to that
              address. Choose another address or pick the order up.
            </span>
            <Button secondary onClick={() => setMode("pickup")}>
              Pick it up instead
            </Button>
          </div>
        ) : null}
      </section>
      {!liveId && (
        <section className="a-card a-checkout-extras">
          {mode === "delivery" && (
            <>
              <h3>{tr("checkout.tipTitle")}</h3>
              <p>{tr("checkout.tipHint")}</p>
              <TipPicker value={tipMinor} onChange={(minor) => !busy && !uncertain && setTipMinor(minor)} />
            </>
          )}
          <PromoField
            applied={promoCode}
            saving={quote?.promo && !quoting ? money(Number(quote.discount)) : null}
            error={promoError}
            onApply={(code) => {
              if (busy || uncertain) return;
              setPromoError(null);
              setPromoCode(code);
            }}
            onRemove={() => !busy && !uncertain && setPromoCode(null)}
          />
          {pointsBalance > 0 && (
            <label className="a-check" style={{ display: "flex", gap: 8, marginTop: 12 }}>
              <input
                type="checkbox"
                checked={usePoints}
                disabled={busy || uncertain}
                onChange={(e) => setUsePoints(e.target.checked)}
              />
              <span>
                Use my Aura Points — you have {pointsBalance} ({money(pointsBalance / 100)}). Points pay for up to half the food.
              </span>
            </label>
          )}
        </section>
      )}
      <fieldset disabled={busy || uncertain}>
        <Select
          label={tr("checkout.mode")}
          value={mode}
          onChange={(v) => {
            setMode(v);
            setTable("");
          }}
          options={[
            { value: "delivery", label: tr("checkout.delivery") },
            { value: "pickup", label: tr("checkout.pickup") },
            ...(kind === "food"
              ? [{ value: "dine-in", label: tr("checkout.dineIn") }]
              : []),
          ]}
        />
        {canSchedule && (
          <SchedulePicker
            value={scheduledFor}
            onChange={setScheduledFor}
            minMinutes={30}
            nowLabel="when.asap"
          />
        )}
        <div className="a-two">
          <Field label={tr("checkout.name")}>
            <input
              required
              maxLength={100}
              autoComplete="name"
              value={details.name}
              onChange={(e) => {
                edited.current = true;
                setDetails({ ...details, name: e.target.value });
              }}
            />
          </Field>
          <Field label={tr("checkout.phone")}>
            <input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              maxLength={25}
              value={details.phone}
              onChange={(e) => {
                edited.current = true;
                setDetails({ ...details, phone: e.target.value });
              }}
            />
          </Field>
        </div>
        {mode === "delivery" && (
          <section className="a-card">
            <h3>{tr("checkout.deliveryDetails")}</h3>
            <p>
              {details.address || tr("checkout.chooseAddress")}
            </p>
            <Button secondary onClick={() => setLocation(true)}>
              <MapPin size={17} />
              {details.coords ? tr("checkout.changeSpot") : tr("checkout.chooseSpot")}
            </Button>
          </section>
        )}
        {mode === "dine-in" && tables.length > 0 && (
          <GuestTables tables={tables} value={table} onChange={setTable} />
        )}
        <Select
          label={tr("checkout.payment")}
          value={payment}
          onChange={setPayment}
          options={
            liveId
              ? [
                  {
                    value: network!,
                    label:
                      network === "orange-money" ? "Orange Money" : "MTN MoMo",
                  },
                ]
              : [
                  { value: "cod-usd", label: tr("checkout.cashUsd") },
                  { value: "cod-lrd", label: tr("checkout.cashLrd") },
                  // MoMo only on the network the business can receive.
                  ...(quote?.payTo?.network === "momo-mtn"
                    ? [{ value: "momo-mtn", label: `MTN MoMo to ${quote.payTo.recipientName}` }]
                    : []),
                  ...(quote?.payTo?.network === "orange-money"
                    ? [{ value: "orange-money", label: `Orange Money to ${quote.payTo.recipientName}` }]
                    : []),
                ]
          }
        />
      </fieldset>
      <Notice
        error={error || saved.error}
        retry={() => {
          setError(null);
          saved.reload();
          setQuoteAttempt((n) => n + 1);
        }}
      />
      <Button
        style={{ width: "100%", marginTop: 18 }}
        disabled={
          busy ||
          quoting ||
          !quote ||
          !details.name?.trim() ||
          !details.phone?.trim()
        }
        onClick={submit}
      >
        {busy
          ? tr("checkout.placing")
          : uncertain
            ? tr("checkout.retry")
            : quote
              ? tr("checkout.place", { total: money(quote.total) })
              : tr("checkout.unavailable")}
      </Button>
      {uncertain && (
        <p className="a-warning">
          Confirmation is pending. Retry here to recover the same order.
        </p>
      )}
      {location && (
        <LocationDialog
          initial={details}
          onClose={() => setLocation(false)}
          onChoose={(v) => {
            edited.current = true;
            setDetails({ ...details, ...v });
            setLocation(false);
          }}
        />
      )}
    </Dialog>
  );
}
function GuestTables({
  tables,
  value,
  onChange,
}: {
  tables: Row[];
  value: string;
  onChange: (v: string) => void;
}) {
  const [area, setArea] = useState(
      tables.find((t) => t.id === value)?.area ||
        tables[0]?.area ||
        "Main room",
    ),
    [note, setNote] = useState(
      value
        ? "Your table is already selected. Change it only if you move seats."
        : "Choose your table. Location is a suggestion, not proof of where you are seated.",
    );
  const manual = useRef(false);
  useEffect(() => {
    if (value || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (fix) => {
        if (manual.current || fix.coords.accuracy > 20) return;
        const distance = (t: Row) =>
          Math.hypot(
            (t.lat - fix.coords.latitude) * 111320,
            (t.lng - fix.coords.longitude) *
              111320 *
              Math.cos((t.lat * Math.PI) / 180),
          );
        const certain = tables.filter(
          (t) => distance(t) + fix.coords.accuracy <= t.radiusMeters,
        );
        if (
          certain.length === 1 &&
          !tables.some(
            (t) =>
              t.id !== certain[0].id &&
              distance(t) <= t.radiusMeters + fix.coords.accuracy,
          )
        ) {
          onChange(certain[0].id);
          setArea(certain[0].area);
          setNote(
            "Suggested from your location. Please confirm this is your table.",
          );
        }
      },
      () => {},
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 10000 },
    );
  }, []);
  return (
    <section className="a-card">
      <h3>Where are you seated?</h3>
      <p>{note}</p>
      <Select
        label="Dining area"
        value={area}
        onChange={setArea}
        options={[...new Set(tables.map((t) => t.area || "Main room"))]}
      />
      <RoomPlan
        tables={tables.filter((t) => (t.area || "Main room") === area)}
        selected={value}
        onSelect={(id) => {
          manual.current = true;
          onChange(id);
        }}
      />
      <div className="a-chips">
        {tables
          .filter((t) => (t.area || "Main room") === area)
          .map((t) => (
            <button
              key={t.id}
              className={value === t.id ? "active" : ""}
              onClick={() => {
                manual.current = true;
                onChange(t.id);
              }}
            >
              {t.name} · {t.seats || 4} seats
            </button>
          ))}
      </div>
    </section>
  );
}
export function OrdersPage() {
  const { requireLogin, toast } = usePlatform(),
    { user } = useAuth(),
    orders = useRemote("/v1/orders", undefined, 5000),
    [filter, setFilter] = useState<"active" | "delivered" | "cancelled">("active"),
    [selected, setSelected] = useState<string | null>(
      new URLSearchParams(location.search).get("order"),
    ),
    [stalePrompt, setStalePrompt] = useState<Row | null>(null),
    [staleBusy, setStaleBusy] = useState(false),
    [staleError, setStaleError] = useState<string | null>(null),
    [rating, setRating] = useState<Row | null>(null),
    [rated, setRated] = useState<Record<string, number>>({}),
    [helpVersion, setHelpVersion] = useState(0),
    tr = useT(),
    lang = useLang();
  useEffect(() => {
    void requireLogin();
  }, []);
  const allOrders = (orders.data?.orders || []) as Row[];
  const bucket = (order: Row) => {
    const status = String(order.status || "").toLowerCase().replace(/-/g, "_");
    const stage = String(order.fulfillmentStage || "").toLowerCase().replace(/-/g, "_");
    if (["cancelled", "canceled", "rejected"].includes(status) || ["cancelled", "canceled", "rejected"].includes(stage)) return "cancelled";
    if (["delivered", "completed"].includes(status) || ["delivered", "completed"].includes(stage)) return "delivered";
    return "active";
  };
  const counts = {
    active: allOrders.filter((order) => bucket(order) === "active").length,
    delivered: allOrders.filter((order) => bucket(order) === "delivered").length,
    cancelled: allOrders.filter((order) => bucket(order) === "cancelled").length,
  };
  const visibleOrders = allOrders.filter((order) => bucket(order) === filter);
  useEffect(() => {
    if (!user?.uid || !allOrders.length || stalePrompt || typeof window === "undefined") return;
    const key = `aura-stale-order-ack-${user.uid}`;
    let acknowledged: string[] = [];
    try { acknowledged = JSON.parse(localStorage.getItem(key) || "[]"); } catch { acknowledged = []; }
    const now = Date.now();
    const candidate = allOrders
      .filter((order) => {
        const created = typeof order.createdAt === "number"
          ? order.createdAt
          : Date.parse(String(order.createdAt || ""));
        return String(order.status || "").toLowerCase() === "received" && Number.isFinite(created) &&
          now - created >= 60 * 60 * 1000 && !acknowledged.includes(String(order.id));
      })
      .sort((a, b) => Date.parse(String(a.createdAt || "")) - Date.parse(String(b.createdAt || "")))[0];
    if (candidate) setStalePrompt(candidate);
  }, [allOrders, stalePrompt, user?.uid]);
  const acknowledgeStaleOrder = (id: string) => {
    if (!user?.uid) return;
    const key = `aura-stale-order-ack-${user.uid}`;
    let acknowledged: string[] = [];
    try { acknowledged = JSON.parse(localStorage.getItem(key) || "[]"); } catch { acknowledged = []; }
    if (!acknowledged.includes(id)) localStorage.setItem(key, JSON.stringify([...acknowledged, id]));
  };
  const cancelStaleOrder = async () => {
    if (!stalePrompt || staleBusy) return;
    setStaleBusy(true);
    setStaleError(null);
    try {
      await command(`/v1/orders/${stalePrompt.id}/transition`, {
        status: "cancelled",
        expectedVersion: stalePrompt.version,
        reason: "Customer cancelled after stale order reminder",
      });
      acknowledgeStaleOrder(String(stalePrompt.id));
      setStalePrompt(null);
      await orders.reload();
      toast("Order cancelled. The seller has been notified.");
    } catch (error) {
      setStaleError(friendly(error));
    } finally {
      setStaleBusy(false);
    }
  };
  const keepWaiting = () => {
    if (stalePrompt) acknowledgeStaleOrder(String(stalePrompt.id));
    setStalePrompt(null);
  };
  const staleAge = stalePrompt ? Date.now() - Date.parse(String(stalePrompt.createdAt || "")) : 0;
  const staleAgeLabel = staleAge >= 86400000
    ? `${Math.floor(staleAge / 86400000)} ${Math.floor(staleAge / 86400000) === 1 ? "day" : "days"}`
    : `${Math.floor(staleAge / 3600000)} ${Math.floor(staleAge / 3600000) === 1 ? "hour" : "hours"}`;
  return (
    <section className="a-page narrow">
      <span className="a-eyebrow">AT EVERY STEP</span>
      <h1>{tr("orders.title")}</h1>
      <div className="a-chips a-order-filters" role="group" aria-label={tr("orders.filter")}>
        {(["active", "delivered", "cancelled"] as const).map((value) => (
          <button
            type="button"
            key={value}
            className={filter === value ? "active" : ""}
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
          >
            {tr(`orders.${value}`)} · {counts[value]}
          </button>
        ))}
      </div>
      <Notice error={orders.error} retry={orders.reload} />
      {orders.loading ? (
        <Busy />
      ) : !allOrders.length ? (
        <Empty title={tr("orders.empty")} />
      ) : !visibleOrders.length ? (
        <Empty title={tr(filter === "active" ? "orders.noActive" : filter === "delivered" ? "orders.noDelivered" : "orders.noCancelled")} />
      ) : (
        visibleOrders.map((o: Row) => {
          const stars = rated[o.id] ?? o.rating?.merchantStars;
          return (
            <div className="a-order-item" key={o.id}>
              <button
                className="a-list-card"
                style={{ width: "100%", textAlign: "left" }}
                onClick={() => setSelected(o.id)}
              >
                <div className="a-row between">
                  <strong>{o.restaurantName}</strong>
                  <span className="a-status">
                    {statusText(lang, o.fulfillmentStage || o.status)}
                  </span>
                </div>
                <p>
                  {tr("orders.count", { n: o.items?.length || 0, total: money(o.total) })}
                </p>
                <ScheduledNote at={o.scheduledFor} />
                <small>{new Date(o.createdAt).toLocaleString()}</small>
              </button>
              {needsMomoPayment(o) && (
                <div className="a-order-rate">
                  <Button onClick={() => go(`/payments/${o.id}`)}>{tr("orders.pay")}</Button>
                </div>
              )}
              {stars ? (
                <div className="a-order-rate">
                  <span className="a-stars" aria-label={`You rated ${stars} out of 5`}>
                    {"★".repeat(stars)}{"☆".repeat(5 - stars)}
                  </span>
                  <span>You rated this order</span>
                </div>
              ) : canRate(o) ? (
                <div className="a-order-rate">
                  <Button secondary onClick={() => setRating(o)}>
                    {tr("orders.rate")}
                  </Button>
                </div>
              ) : null}
            </div>
          );
        })
      )}
      <HelpRequests key={helpVersion} path="/v1/help" as="customer" hideEmpty />
      {rating && (
        <RateOrderDialog
          order={rating as any}
          onClose={() => setRating(null)}
          onRated={(stars) => {
            setRated((r) => ({ ...r, [rating.id]: stars }));
            setRating(null);
            toast("Thanks for your rating.");
          }}
        />
      )}
      {selected && (
        <OrderDetail
          id={selected}
          onClose={() => setSelected(null)}
          onHelp={() => setHelpVersion((n) => n + 1)}
        />
      )}
      {stalePrompt && !selected && (
        <Dialog title="Still waiting for this order?" onClose={keepWaiting}>
          <p>
            Your order from <strong>{stalePrompt.restaurantName || "this seller"}</strong> has been active for {staleAgeLabel}. Would you like to cancel it or keep waiting?
          </p>
          {staleError && <Notice error={staleError} />}
          <div className="a-actions" style={{ marginTop: 20 }}>
            <Button secondary disabled={staleBusy} onClick={keepWaiting}>Keep waiting</Button>
            <Button danger disabled={staleBusy} onClick={() => void cancelStaleOrder()}>
              {staleBusy ? "Cancelling…" : "Cancel order"}
            </Button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
/** Completed orders can be rated for 30 days (the server checks too). */
export function canRate(order: Row, now = Date.now()) {
  const done = Date.parse(String(order.updatedAt || order.createdAt || ""));
  return order.status === "completed" && !order.rating && (!Number.isFinite(done) || now - done < 30 * 86400000);
}
/** "Arrives around 1:20 PM · about 25 min", counted from the server's clock. */
export function orderArrivalText(eta: Row) {
  const left = Number(eta.arrivalAt) - (Number(eta.serverNow) || Date.now());
  if (left < 60000) return "Arriving now";
  const at = new Date(Date.now() + left).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return `Arrives around ${at} · about ${Math.ceil(left / 60000)} min`;
}
export function OrderDetail({
  id,
  onClose,
  onHelp,
  printable = false,
}: {
  id: string;
  onClose: () => void;
  onHelp?: () => void;
  /** The business team sees a Print button for the kitchen ticket. */
  printable?: boolean;
}) {
  const order = useRemote(`/v1/orders/${id}`, undefined, 5000),
    events = useRemote(`/v1/orders/${id}/events`, undefined, 5000),
    route = useRemote(
      order.data?.order?.diningMode === "delivery" &&
        order.data?.order?.deliveryCoords
        ? `/v1/orders/${id}/route`
        : null,
      {},
      30000,
    );
  const o = order.data?.order,
    { confirm, toast } = usePlatform(),
    [busy, setBusy] = useState(false),
    [helpOpen, setHelpOpen] = useState(false),
    [error, setError] = useState<string | null>(null),
    { user } = useAuth(),
    mine = !!o && !!user && o.customerId === user.uid,
    tr = useT(),
    lang = useLang();
  const cancel = async () => {
    if (
      !(await confirm(
        "Cancel this order?",
        "The kitchen or shop will receive the cancellation.",
        "Cancel order",
      ))
    )
      return;
    setBusy(true);
    try {
      await command(`/v1/orders/${id}/transition`, {
        status: "cancelled",
        expectedVersion: o.version,
        reason: "Customer cancelled from web",
      });
      order.reload();
      toast("Order cancelled.");
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog title={tr("order.details")} onClose={onClose}>
      {o ? (
        <>
          <span className="a-eyebrow">
            {o.orderType === "food" ? "YOUR KITCHEN" : "YOUR SHOP"}
          </span>
          <h2>{o.restaurantName}</h2>
          <div className="a-card" role="status" aria-live="polite">
            <h3>
              {o.status === "received"
                ? tr(o.orderType === "food" ? "order.waitingKitchen" : "order.waitingShop")
                : o.diningMode === "dine-in"
                  ? (
                      {
                        preparing: "Kitchen confirmed · Preparing",
                        plating: "Ready to serve at your table",
                        completed: "Served · Enjoy your meal",
                      } as Record<string, string>
                    )[o.status] || statusText(lang, o.status)
                  : statusText(lang, o.fulfillmentStage || o.status)}
            </h3>
            <small>{o.id}</small>
            <ScheduledNote at={o.scheduledFor} />
            {o.diningTable && (
              <p>
                {o.diningTable.area} · {o.diningTable.name}
              </p>
            )}
            {printable && <PrintTicketButton orderId={o.id} />}
          </div>
          <h3 style={{ marginTop: 24 }}>{tr("order.progress")}</h3>
          <div className="a-timeline">
            {(events.data?.events || []).map((e: Row, i: number) => (
              <article key={e.id || i}>
                <strong>{statusText(lang, e.stage || e.status || e.type)}</strong>
                <small>
                  {new Date(
                    e.at || e.createdAt || o.createdAt,
                  ).toLocaleString()}
                </small>
              </article>
            ))}
          </div>
          {mine &&
            o.diningMode === "delivery" &&
            o.codeRequired &&
            !["completed", "cancelled", "rejected", "delivered"].includes(o.status) && (
              <DeliveryCode orderId={o.id} />
            )}
          {o.diningMode === "delivery" && (
            <>
              {" "}
              <h3>Delivery tracking</h3>
              <SmallMap
                markers={[
                  o.restaurantCoords && {
                    id: "kitchen",
                    type: "kitchen",
                    name: o.restaurantName,
                    coords: o.restaurantCoords,
                  },
                  o.deliveryCoords && {
                    id: "delivery",
                    name: o.deliveryAddress,
                    coords: o.deliveryCoords,
                  },
                  o.driverLocation && {
                    id: "driver",
                    type: "driver",
                    name: o.assignedDriverName || "Your courier",
                    coords: o.driverLocation,
                  },
                ].filter(Boolean)}
                route={route.data?.route?.polyline?.encodedPolyline}
              />
              {route.data?.eta?.arrivalAt ? (
                <p className="a-food-eta" data-testid="order-eta">
                  <Clock size={15} />
                  {orderArrivalText(route.data.eta)}
                </p>
              ) : route.data?.route?.duration && (
                <p>
                  Estimated travel:{" "}
                  {Math.ceil(parseInt(route.data.route.duration) / 60)} minutes{" "}
                  {o.status === "received" || o.status === "preparing"
                    ? "after preparation"
                    : ""}
                </p>
              )}
              {!o.driverLocation && (
                <p>
                  The assigned courier’s location will appear when they share
                  GPS.
                </p>
              )}
              {o.assignedDriverPhone && (
                <a
                  className="a-button secondary"
                  href={`tel:${o.assignedDriverPhone}`}
                >
                  Call your courier
                </a>
              )}
            </>
          )}
          {o.diningMode === "dine-in" && o.status === "preparing" && (
            <p>
              Estimated preparation: about {o.estimatedPreparationMinutes || 15}{" "}
              minutes.
            </p>
          )}
          <section className="a-section">
            {(o.items || []).map((l: Row, i: number) => (
              <div className="a-cart-line" key={i}>
                <Photo src={imageOf(l.menuItem || {})} alt={l.menuItem?.name} />
                <span>
                  {l.quantity} × {l.menuItem?.name}
                </span>
                <strong>{money(l.itemTotal)}</strong>
              </div>
            ))}
          </section>
          {/* The customer sees every fee and saving; the business keeps the short total. */}
          {mine ? (
            <OrderBreakdown order={o} />
          ) : (
            <div className="a-row between">
              <strong>{tr("checkout.total")}</strong>
              <strong>{money(o.total)}</strong>
            </div>
          )}
          <div className="a-row" style={{ gap: 8, flexWrap: "wrap", marginTop: 12 }}>
            {mine && <ReceiptButton orderId={o.id} />}
            {["received", "accepted"].includes(o.status) && (
              <Button secondary danger disabled={busy} onClick={cancel}>
                {tr("order.cancel")}
              </Button>
            )}
            {mine && !["cancelled", "rejected"].includes(o.status) && (
              <Button secondary onClick={() => setHelpOpen(true)}>
                <LifeBuoy size={16} />
                {tr("order.help")}
              </Button>
            )}
          </div>
          {helpOpen && (
            <HelpDialog
              order={o}
              onClose={() => setHelpOpen(false)}
              onDone={() => {
                setHelpOpen(false);
                toast("Request sent. The business will reply here.");
                onHelp?.();
              }}
            />
          )}
        </>
      ) : order.loading ? (
        <Busy />
      ) : null}
      <Notice
        error={error || order.error || events.error}
        retry={order.reload}
      />
    </Dialog>
  );
}
export function ActiveOrders() {
  const { user } = useAuth(),
    orders = useRemote(user ? "/v1/orders" : null, undefined, 10000);
  const active = (orders.data?.orders || []).filter(
    (o: Row) =>
      !["completed", "cancelled", "rejected", "delivered"].includes(o.status) &&
      !["delivered", "rejected"].includes(o.fulfillmentStage),
  );
  return active.length ? (
    <button className="a-activity" onClick={() => go("/orders")}>
      <Clock size={19} />
      <span>
        {active.length} active order{active.length > 1 ? "s" : ""} · Tap to
        track
      </span>
      <ChevronRight size={17} />
    </button>
  ) : null;
}
