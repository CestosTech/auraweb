import React, { useCallback, useEffect, useState } from "react";
import { MapPin, Plus, RefreshCw } from "lucide-react";
import { command } from "../utils/commandApi";
import { friendly } from "./hooks";
import { label } from "./model";
import { Busy, Button, Dialog, Field, Notice } from "./ui";
import "./pricing-admin.css";

/* ------------------------------------------------------------------ */
/* Shared helpers                                                      */
/* ------------------------------------------------------------------ */

/** Dollars with two decimals, for inputs and captions ("1.75"). */
export const usd = (minor: number) => (Math.max(0, Number(minor) || 0) / 100).toFixed(2);

/**
 * Whole cents from a typed dollar amount, or null when it is not a whole-cent
 * amount between $0 and [maxDollars].
 */
export function centsFrom(text: string, maxDollars: number): number | null {
  const clean = String(text ?? "").trim().replace(/^\$\s*/, "");
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(clean)) return null;
  const value = Number(clean);
  if (!Number.isFinite(value) || value < 0 || value > maxDollars) return null;
  const minor = Math.round(value * 100);
  return Math.abs(minor - value * 100) < 0.001 ? minor : null;
}

/** A delivery fee in whole cents between $0 and $50, or null. */
export const feeMinorFrom = (text: string) => centsFrom(text, 50);

export function Switch({
  checked,
  onChange,
  label: name,
  disabled = false,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={name}
      disabled={disabled}
      className={`pa-switch ${checked ? "on" : ""}`}
      onClick={() => onChange(!checked)}
    >
      <span aria-hidden="true" />
    </button>
  );
}

const ago = (at: unknown) => {
  const ms = typeof at === "number" ? at : Date.parse(String(at ?? ""));
  if (!ms) return "";
  const minutes = Math.max(0, Math.floor((Date.now() - ms) / 60000));
  return minutes < 1 ? "just now" : minutes < 60 ? `${minutes} min ago` : `${Math.floor(minutes / 60)} h ago`;
};

/* ------------------------------------------------------------------ */
/* Kitchen: delivery fees by neighbourhood                             */
/* ------------------------------------------------------------------ */

type ZoneRow = {
  id: string;
  name: string;
  distanceMeters: number;
  suggestedFeeMinor: number;
  enabled: boolean;
  fee: string;
};

function kitchenError(e: any) {
  const code = String(e?.code ?? "");
  if (code === "LOCATION_REQUIRED")
    return "Set your business address on the map first. Open Edit business details, choose your address, then come back here.";
  if (code === "FORBIDDEN") return "Only managers can change delivery fees.";
  return friendly(e);
}

/**
 * A kitchen's delivery fee for each of the ten neighbourhoods nearest it,
 * plus an optional fee for everywhere else. Managers edit; staff read.
 */
export function DeliveryFeesEditor({
  merchantId,
  canEdit = true,
  onClose,
  onSaved,
}: {
  merchantId: string;
  canEdit?: boolean;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const path = `/v1/business/${merchantId}/delivery-zones`;
  const [zones, setZones] = useState<ZoneRow[] | null>(null),
    [configured, setConfigured] = useState(false),
    [otherAreas, setOtherAreas] = useState(false),
    [otherFee, setOtherFee] = useState(""),
    [loadError, setLoadError] = useState<string | null>(null),
    [locationMissing, setLocationMissing] = useState(false),
    [error, setError] = useState<string | null>(null),
    [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    setLocationMissing(false);
    try {
      const data = await command<any>(path);
      const other = data?.otherAreasFeeMinor;
      setConfigured(data?.configured === true);
      setZones(
        (Array.isArray(data?.zones) ? data.zones : []).map((z: any) => {
          const suggested = Math.round(Number(z.suggestedFeeMinor ?? 100));
          return {
            id: String(z.id),
            name: String(z.name),
            distanceMeters: Math.round(Number(z.distanceMeters) || 0),
            suggestedFeeMinor: suggested,
            enabled: z.enabled !== false,
            fee: usd(z.feeMinor ?? suggested),
          };
        }),
      );
      setOtherAreas(other != null);
      setOtherFee(usd(other ?? 500));
    } catch (e: any) {
      setLocationMissing(e?.code === "LOCATION_REQUIRED");
      setLoadError(kitchenError(e));
    }
  }, [path]);
  useEffect(() => {
    void load();
  }, [load]);

  const update = (id: string, patch: Partial<ZoneRow>) =>
    setZones((old) => (old || []).map((z) => (z.id === id ? { ...z, ...patch } : z)));

  const save = async () => {
    const list = zones || [];
    const body: { zoneId: string; enabled: boolean; feeMinor: number | null }[] = [];
    for (const z of list) {
      const minor = z.enabled ? feeMinorFrom(z.fee) : null;
      if (z.enabled && minor == null) {
        setError(`Enter a fee between $0 and $50 for ${z.name}.`);
        return;
      }
      body.push({ zoneId: z.id, enabled: z.enabled, feeMinor: minor });
    }
    const other = otherAreas ? feeMinorFrom(otherFee) : null;
    if (otherAreas && other == null) {
      setError("Enter a fee between $0 and $50 for other areas.");
      return;
    }
    if (!otherAreas && list.every((z) => !z.enabled)) {
      setError("Deliver to at least one neighbourhood.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await command(path, { zones: body, otherAreasFeeMinor: other });
      onSaved?.();
      onClose();
    } catch (e) {
      setError(kitchenError(e));
    } finally {
      setSaving(false);
    }
  };

  const locked = !canEdit || saving;
  const row = (
    key: string,
    title: string,
    subtitle: string,
    on: boolean,
    setOn: (v: boolean) => void,
    fee: string,
    setFee: (v: string) => void,
    switchLabel: string,
    feeLabel: string,
  ) => (
    <div className="pa-zone" key={key}>
      <div className="pa-zone-head">
        <div>
          <strong>{title}</strong>
          <small>{subtitle}</small>
        </div>
        <Switch checked={on} onChange={setOn} label={switchLabel} disabled={locked} />
      </div>
      {on && (
        <label className="pa-money">
          <span>Fee</span>
          <b aria-hidden="true">$</b>
          <input
            aria-label={feeLabel}
            inputMode="decimal"
            value={fee}
            disabled={locked}
            onChange={(e) => setFee(e.target.value)}
          />
        </label>
      )}
    </div>
  );

  return (
    <Dialog
      title="Delivery fees by neighbourhood"
      onClose={() => {
        if (!saving) onClose();
      }}
    >
      {loadError ? (
        <div className="pa-load-error">
          {locationMissing && <MapPin size={26} />}
          <Notice error={loadError} retry={locationMissing ? undefined : () => void load()} />
        </div>
      ) : !zones ? (
        <Busy text="Loading neighbourhoods..." />
      ) : (
        <div className="pa-zones">
          <p className="a-muted">
            {configured
              ? "Customers pay the fee for the neighbourhood they order to."
              : "Set a fee for each neighbourhood near you. We filled in suggestions from distance. Turn off places you do not deliver to."}
          </p>
          {!canEdit && <p className="a-muted">Only managers can change delivery fees.</p>}
          {zones.map((z) =>
            row(
              z.id,
              z.name,
              `${(z.distanceMeters / 1000).toFixed(1)} km away · suggested $${usd(z.suggestedFeeMinor)}`,
              z.enabled,
              (v) => update(z.id, { enabled: v }),
              z.fee,
              (v) => update(z.id, { fee: v }),
              `Deliver to ${z.name}`,
              `Fee for ${z.name} (USD)`,
            ),
          )}
          {row(
            "__other",
            "Other areas",
            otherAreas
              ? "One fee for addresses beyond these neighbourhoods."
              : "Off: you only deliver to the neighbourhoods above.",
            otherAreas,
            setOtherAreas,
            otherFee,
            setOtherFee,
            "Deliver to other areas",
            "Fee for other areas (USD)",
          )}
          <Notice error={error} />
          {canEdit && (
            <Button style={{ width: "100%" }} disabled={saving} onClick={() => void save()}>
              {saving ? "Saving…" : "Save delivery fees"}
            </Button>
          )}
        </div>
      )}
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/* Command Center: ride pricing                                        */
/* ------------------------------------------------------------------ */

const VEHICLES = ["motorbike", "kekeh", "taxi", "suv"] as const;
const RATE_KEYS = [
  ["baseMinor", "Base"],
  ["perKmMinor", "Per km"],
  ["perMinuteMinor", "Per minute"],
  ["minimumMinor", "Minimum"],
] as const;
const PARCELS = ["small", "medium", "large"] as const;
const vehicleName = (v: string) => (v === "suv" ? "SUV" : label(v));

type RateKey = (typeof RATE_KEYS)[number][0];
type PricingForm = {
  vehicles: Record<string, Record<RateKey, string>>;
  parcel: Record<(typeof PARCELS)[number], string>;
  booking: string;
  demandEnabled: boolean;
  demandCap: string;
};

const formOf = (policy: any): PricingForm => ({
  vehicles: Object.fromEntries(
    VEHICLES.map((v) => [
      v,
      Object.fromEntries(RATE_KEYS.map(([k]) => [k, usd(policy?.vehicles?.[v]?.[k] ?? 0)])),
    ]),
  ) as PricingForm["vehicles"],
  parcel: Object.fromEntries(PARCELS.map((p) => [p, usd(policy?.parcelMinor?.[p] ?? 0)])) as PricingForm["parcel"],
  booking: usd(policy?.bookingFeeMinor ?? 0),
  demandEnabled: policy?.demandEnabled === true,
  demandCap: Number(policy?.demandCap ?? 1.8).toFixed(1),
});

function policyOf(form: PricingForm, base: any): { policy?: any; error?: string } {
  const vehicles: Record<string, Record<string, number>> = {};
  for (const v of VEHICLES) {
    vehicles[v] = {};
    for (const [k, name] of RATE_KEYS) {
      const minor = centsFrom(form.vehicles[v][k], 1000);
      if (minor == null) return { error: `Enter a whole-cent ${name.toLowerCase()} rate for ${vehicleName(v)} ($0–$1,000).` };
      if (k === "minimumMinor" && minor <= 0) return { error: `The minimum fare for ${vehicleName(v)} must be more than $0.` };
      vehicles[v][k] = minor;
    }
  }
  const parcelMinor: Record<string, number> = {};
  for (const p of PARCELS) {
    const minor = centsFrom(form.parcel[p], 1000);
    if (minor == null) return { error: `Enter a whole-cent charge for ${p} parcels.` };
    parcelMinor[p] = minor;
  }
  const bookingFeeMinor = centsFrom(form.booking, 1000);
  if (bookingFeeMinor == null) return { error: "Enter a whole-cent booking fee." };
  const cap = Number(form.demandCap);
  if (!/^\d+(\.\d+)?$/.test(form.demandCap.trim()) || !(cap >= 1 && cap <= 3))
    return { error: "Demand cap must be between 1.0 and 3.0." };
  return {
    policy: {
      ...base,
      vehicles,
      parcelMinor,
      bookingFeeMinor,
      demandEnabled: form.demandEnabled,
      demandCap: Math.round(cap * 10) / 10,
    },
  };
}

function adminError(e: any) {
  const code = String(e?.code ?? "");
  if (code === "REASON_REQUIRED") return "Add a reason of at least 5 characters.";
  if (code === "ADMIN_REQUIRED" || code === "FORBIDDEN") return "Your admin session cannot change pricing. Sign in again with an administrator account.";
  if (code === "INVALID_PRICING") return e?.message ? `Check the rates: ${e.message}` : "Check the rates and try again.";
  if (code === "INVALID_ZONES") return e?.message ? `Check the neighbourhoods: ${e.message}` : "Check the neighbourhoods and try again.";
  return friendly(e);
}

function MoneyInput({ value, onChange, name, disabled }: { value: string; onChange: (v: string) => void; name: string; disabled?: boolean }) {
  return (
    <span className="pa-money-input">
      <b aria-hidden="true">$</b>
      <input aria-label={name} inputMode="decimal" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
    </span>
  );
}

export function RidePricingPanel() {
  const [data, setData] = useState<any>(null),
    [form, setForm] = useState<PricingForm | null>(null),
    [loadError, setLoadError] = useState<string | null>(null),
    [error, setError] = useState<string | null>(null),
    [saved, setSaved] = useState(""),
    [reason, setReason] = useState(""),
    [busy, setBusy] = useState(false);
  const apply = (next: any) => {
    setData(next);
    setForm(formOf(next?.policy));
  };
  const load = useCallback(async () => {
    setLoadError(null);
    try {
      apply(await command("/v1/admin/pricing/rides"));
    } catch (e) {
      setLoadError(adminError(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    if (!form) return;
    setSaved("");
    if (reason.trim().length < 5) {
      setError("Add a reason of at least 5 characters.");
      return;
    }
    const { policy, error: invalid } = policyOf(form, data?.policy || {});
    if (invalid) {
      setError(invalid);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const next = await command("/v1/admin/pricing/rides", { policy, reason: reason.trim() });
      if (next && typeof next === "object" && (next as any).policy) apply(next);
      setReason("");
      setSaved("Ride pricing saved. New quotes use it within a minute.");
    } catch (e) {
      setError(adminError(e));
    } finally {
      setBusy(false);
    }
  };

  const setRate = (v: string, k: RateKey, value: string) =>
    setForm((old) => (old ? { ...old, vehicles: { ...old.vehicles, [v]: { ...old.vehicles[v], [k]: value } } } : old));

  const demand = [...(Array.isArray(data?.demand) ? data.demand : [])]
    .map((d: any) => ({
      ...d,
      peak: Math.max(1, ...Object.values(d?.vehicles || {}).map((x: any) => Number(x?.multiplier) || 1)),
    }))
    .sort((a, b) => Number(b.peak > 1) - Number(a.peak > 1) || b.peak - a.peak || Number(b.at || 0) - Number(a.at || 0));

  return (
    <section className="a-card pa-panel" aria-labelledby="pa-rides-title">
      <div className="a-row between pa-panel-head">
        <div>
          <h2 id="pa-rides-title">Ride and parcel pricing</h2>
          <p className="a-muted">
            {data
              ? data.customised
                ? `Custom rates${data.updatedAt ? ` · updated ${new Date(data.updatedAt).toLocaleString()}` : ""}`
                : "Using the starting rates."
              : "Rates riders are quoted before booking."}
          </p>
        </div>
        <Button secondary onClick={() => void load()} disabled={busy} aria-label="Refresh ride pricing">
          <RefreshCw size={16} />
        </Button>
      </div>
      {loadError ? (
        <Notice error={loadError} retry={() => void load()} />
      ) : !form ? (
        <Busy text="Loading ride pricing..." />
      ) : (
        <>
          <h3>Rates (USD)</h3>
          <div className="pa-rates" role="table" aria-label="Ride rates in USD">
            <div className="pa-rates-row pa-rates-header" role="row">
              <span role="columnheader">Vehicle</span>
              {RATE_KEYS.map(([k, name]) => (
                <span role="columnheader" key={k}>{name}</span>
              ))}
            </div>
            {VEHICLES.map((v) => (
              <div className="pa-rates-row" role="row" key={v}>
                <strong role="rowheader">{vehicleName(v)}</strong>
                {RATE_KEYS.map(([k, name]) => (
                  <label role="cell" key={k}>
                    <small>{name}</small>
                    <MoneyInput
                      name={`${vehicleName(v)} ${name.toLowerCase()}`}
                      value={form.vehicles[v][k]}
                      disabled={busy}
                      onChange={(value) => setRate(v, k, value)}
                    />
                  </label>
                ))}
              </div>
            ))}
          </div>
          <div className="pa-extras">
            {PARCELS.map((p) => (
              <label key={p}>
                <small>{label(p)} parcel</small>
                <MoneyInput
                  name={`${label(p)} parcel charge`}
                  value={form.parcel[p]}
                  disabled={busy}
                  onChange={(value) => setForm((old) => (old ? { ...old, parcel: { ...old.parcel, [p]: value } } : old))}
                />
              </label>
            ))}
            <label>
              <small>Booking fee</small>
              <MoneyInput
                name="Booking fee"
                value={form.booking}
                disabled={busy}
                onChange={(value) => setForm((old) => (old ? { ...old, booking: value } : old))}
              />
            </label>
          </div>
          <div className={`pa-demand ${form.demandEnabled ? "on" : ""}`}>
            <div className="pa-zone-head">
              <div>
                <strong>Demand pricing {form.demandEnabled ? "is on" : "is off"}</strong>
                <small>
                  {form.demandEnabled
                    ? "Fares rise, up to the cap, where riders outnumber drivers."
                    : "Off: every rider pays the standard fare, whatever the demand."}
                </small>
              </div>
              <Switch
                checked={form.demandEnabled}
                disabled={busy}
                label="Demand pricing"
                onChange={(value) => setForm((old) => (old ? { ...old, demandEnabled: value } : old))}
              />
            </div>
            <Field label="Demand cap (1.0–3.0×)">
              <input
                inputMode="decimal"
                value={form.demandCap}
                disabled={busy}
                onChange={(e) => setForm((old) => (old ? { ...old, demandCap: e.target.value } : old))}
              />
            </Field>
          </div>
          <h3>Live demand</h3>
          {demand.length ? (
            <ul className="pa-demand-list">
              {demand.map((d: any) => (
                <li key={`${d.area}-${d.at}`} className={d.peak > 1 ? "hot" : ""}>
                  <div className="a-row between">
                    <strong>{label(d.area)}</strong>
                    <small>{ago(d.at)}</small>
                  </div>
                  <div className="pa-demand-vehicles">
                    {Object.entries(d.vehicles || {}).map(([v, x]: [string, any]) => (
                      <span key={v} className={Number(x?.multiplier) > 1 ? "hot" : ""}>
                        {vehicleName(v)} {Number(x?.multiplier ?? 1).toFixed(1)}× · {Number(x?.demand ?? 0)} asking, {Number(x?.supply ?? 0)} free
                      </span>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="a-muted">No demand readings in the last 3 minutes.</p>
          )}
          <Field label="Reason for this change" hint="Required. Saved to the admin audit log.">
            <input value={reason} maxLength={300} placeholder="At least 5 characters" onChange={(e) => setReason(e.target.value)} />
          </Field>
          <Notice error={error} />
          {saved && <p className="pa-saved" role="status">{saved}</p>}
          <div className="pa-actions">
            {data?.defaults && (
              <Button secondary disabled={busy} onClick={() => setForm(formOf(data.defaults))}>
                Fill in starting rates
              </Button>
            )}
            <Button disabled={busy} onClick={() => void save()}>
              {busy ? "Saving…" : "Save ride pricing"}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Command Center: neighbourhoods                                      */
/* ------------------------------------------------------------------ */

type ZoneDraft = {
  id: string;
  name: string;
  lat: string;
  lng: string;
  radius: string;
  county: string;
  active: boolean;
  isNew?: boolean;
};

const draftOf = (z: any): ZoneDraft => ({
  id: String(z.id),
  name: String(z.name ?? ""),
  lat: String(z.center?.lat ?? ""),
  lng: String(z.center?.lng ?? ""),
  radius: String(z.radiusMeters ?? ""),
  county: String(z.county ?? ""),
  active: z.active !== false,
});
const blankZone: ZoneDraft = { id: "", name: "", lat: "", lng: "", radius: "1500", county: "Montserrado", active: true, isNew: true };

function zoneProblem(z: ZoneDraft, others: ZoneDraft[]): string | null {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(z.id) || z.id.length < 2 || z.id.length > 64)
    return "Use an id of lowercase letters, digits and dashes, such as old-road.";
  if (others.some((o) => o.id === z.id)) return `The id ${z.id} is already used.`;
  const name = z.name.trim();
  if (name.length < 2 || name.length > 80) return `Name neighbourhood ${z.id}.`;
  const lat = Number(z.lat), lng = Number(z.lng);
  if (z.lat.trim() === "" || !Number.isFinite(lat) || lat < -90 || lat > 90) return `Enter a centre latitude for ${name}.`;
  if (z.lng.trim() === "" || !Number.isFinite(lng) || lng < -180 || lng > 180) return `Enter a centre longitude for ${name}.`;
  const radius = Number(z.radius);
  if (!/^\d+$/.test(z.radius.trim()) || radius < 200 || radius > 10000) return `Set a reach between 200 m and 10,000 m for ${name}.`;
  return null;
}

export function NeighbourhoodsPanel() {
  const [zones, setZones] = useState<ZoneDraft[] | null>(null),
    [meta, setMeta] = useState<{ customised: boolean; active: number }>({ customised: false, active: 0 }),
    [loadError, setLoadError] = useState<string | null>(null),
    [error, setError] = useState<string | null>(null),
    [saved, setSaved] = useState(""),
    [reason, setReason] = useState(""),
    [adding, setAdding] = useState<ZoneDraft | null>(null),
    [addError, setAddError] = useState<string | null>(null),
    [busy, setBusy] = useState(false);
  const apply = (data: any) => {
    setZones((Array.isArray(data?.zones) ? data.zones : []).map(draftOf));
    setMeta({ customised: data?.customised === true, active: Array.isArray(data?.active) ? data.active.length : 0 });
  };
  const load = useCallback(async () => {
    setLoadError(null);
    try {
      apply(await command("/v1/admin/delivery-zones"));
    } catch (e) {
      setLoadError(adminError(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const update = (id: string, patch: Partial<ZoneDraft>) =>
    setZones((old) => (old || []).map((z) => (z.id === id ? { ...z, ...patch } : z)));

  const add = () => {
    if (!adding || !zones) return;
    const draft = { ...adding, id: adding.id.trim(), name: adding.name.trim() };
    const problem = zoneProblem(draft, zones);
    if (problem) {
      setAddError(problem);
      return;
    }
    setZones([...zones, draft]);
    setAdding(null);
    setAddError(null);
  };

  const save = async () => {
    if (!zones) return;
    setSaved("");
    if (reason.trim().length < 5) {
      setError("Add a reason of at least 5 characters.");
      return;
    }
    for (let i = 0; i < zones.length; i++) {
      const problem = zoneProblem(zones[i], zones.filter((_, j) => j !== i));
      if (problem) {
        setError(problem);
        return;
      }
    }
    if (!zones.some((z) => z.active)) {
      setError("Keep at least one neighbourhood active.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const next = await command("/v1/admin/delivery-zones", {
        zones: zones.map((z) => ({
          id: z.id,
          name: z.name.trim(),
          center: { lat: Number(z.lat), lng: Number(z.lng) },
          radiusMeters: Number(z.radius),
          county: z.county.trim(),
          active: z.active,
        })),
        reason: reason.trim(),
      });
      if (next && typeof next === "object" && Array.isArray((next as any).zones)) apply(next);
      setReason("");
      setSaved("Neighbourhoods saved. Kitchens and checkout use them right away.");
    } catch (e) {
      setError(adminError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="a-card pa-panel" aria-labelledby="pa-zones-title">
      <div className="a-row between pa-panel-head">
        <div>
          <h2 id="pa-zones-title">Delivery neighbourhoods</h2>
          <p className="a-muted">
            {zones
              ? `${meta.active} active · ${meta.customised ? "custom list" : "starting list"}. Kitchens set a fee for each one near them.`
              : "The places kitchens set delivery fees for."}
          </p>
        </div>
        <Button secondary onClick={() => void load()} disabled={busy} aria-label="Refresh neighbourhoods">
          <RefreshCw size={16} />
        </Button>
      </div>
      {loadError ? (
        <Notice error={loadError} retry={() => void load()} />
      ) : !zones ? (
        <Busy text="Loading neighbourhoods..." />
      ) : (
        <>
          <ul className="pa-zone-list">
            {zones.map((z) => (
              <li key={z.id} className={z.active ? "" : "off"}>
                <div className="pa-zone-fields">
                  <label>
                    <small>Name</small>
                    <input aria-label={`Name of ${z.id}`} value={z.name} maxLength={80} disabled={busy} onChange={(e) => update(z.id, { name: e.target.value })} />
                  </label>
                  <label>
                    <small>Reach (m)</small>
                    <input aria-label={`Reach of ${z.id} in metres`} inputMode="numeric" value={z.radius} disabled={busy} onChange={(e) => update(z.id, { radius: e.target.value })} />
                  </label>
                  <div className="pa-zone-switch">
                    <small>{z.active ? "Active" : "Off"}</small>
                    <Switch checked={z.active} disabled={busy} label={`${z.name || z.id} active`} onChange={(value) => update(z.id, { active: value })} />
                  </div>
                </div>
                <small className="pa-zone-meta">
                  {z.id} · {Number(z.radius) ? `${(Number(z.radius) / 1000).toFixed(1)} km reach` : "no reach"}
                  {z.county ? ` · ${z.county}` : ""} · {z.lat}, {z.lng}
                  {z.isNew && (
                    <>
                      {" · "}
                      <button type="button" className="a-text-link" onClick={() => setZones(zones.filter((o) => o.id !== z.id))}>
                        Remove
                      </button>
                    </>
                  )}
                </small>
              </li>
            ))}
          </ul>
          {adding ? (
            <div className="pa-add">
              <h3>Add a neighbourhood</h3>
              <div className="pa-add-grid">
                <Field label="Id (lowercase-dashes)">
                  <input value={adding.id} maxLength={64} placeholder="old-road" onChange={(e) => setAdding({ ...adding, id: e.target.value.toLowerCase() })} />
                </Field>
                <Field label="Neighbourhood name">
                  <input value={adding.name} maxLength={80} onChange={(e) => setAdding({ ...adding, name: e.target.value })} />
                </Field>
                <Field label="Centre latitude">
                  <input inputMode="decimal" value={adding.lat} placeholder="6.2907" onChange={(e) => setAdding({ ...adding, lat: e.target.value })} />
                </Field>
                <Field label="Centre longitude">
                  <input inputMode="decimal" value={adding.lng} placeholder="-10.7605" onChange={(e) => setAdding({ ...adding, lng: e.target.value })} />
                </Field>
                <Field label="Reach in metres (200–10,000)">
                  <input inputMode="numeric" value={adding.radius} onChange={(e) => setAdding({ ...adding, radius: e.target.value })} />
                </Field>
                <Field label="County">
                  <input value={adding.county} maxLength={60} onChange={(e) => setAdding({ ...adding, county: e.target.value })} />
                </Field>
              </div>
              <Notice error={addError} />
              <div className="pa-actions">
                <Button secondary onClick={() => { setAdding(null); setAddError(null); }}>Cancel</Button>
                <Button onClick={add}>Add to list</Button>
              </div>
            </div>
          ) : (
            <Button secondary disabled={busy} onClick={() => setAdding({ ...blankZone })}>
              <Plus size={16} />
              Add a neighbourhood
            </Button>
          )}
          <Field label="Reason for this change" hint="Required. Saved to the admin audit log.">
            <input value={reason} maxLength={300} placeholder="At least 5 characters" onChange={(e) => setReason(e.target.value)} />
          </Field>
          <Notice error={error} />
          {saved && <p className="pa-saved" role="status">{saved}</p>}
          <div className="pa-actions">
            <Button disabled={busy} onClick={() => void save()}>
              {busy ? "Saving…" : "Save neighbourhoods"}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}

/** The Command Center's pricing tab: ride rates, demand and neighbourhoods. */
export function PricingAdmin() {
  return (
    <div className="pa-admin">
      <RidePricingPanel />
      <NeighbourhoodsPanel />
    </div>
  );
}
