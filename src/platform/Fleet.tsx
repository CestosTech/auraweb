// A business's command center: every one of its delivery riders live on a
// map, what each is doing, and the deliveries still waiting for a rider.
// Data comes from GET /v1/business/:id/fleet (aura-mobile backend).
import React, { useEffect, useMemo, useState } from "react";
import { Map as GoogleMap, Marker, useMap } from "@vis.gl/react-google-maps";
import { Bike, Clock, MapPin, Phone, RefreshCw } from "lucide-react";
import { command } from "../utils/commandApi";
import { useRemote, friendly } from "./hooks";
import { mapsKey, MONROVIA_CENTER } from "./Location";
import { Row } from "./model";
import { Button, Dialog, Empty } from "./ui";
import "./fleet.css";

export const fleetStatus: Record<string, [string, string]> = {
  delivering: ["Delivering", "#1f8f4e"],
  collecting: ["Going to collect", "#2f6fdb"],
  offered: ["Offered a delivery", "#b7791f"],
  available: ["Available", "#0e9f9a"],
  busy: ["Busy", "#8a5cf6"],
  offline: ["Offline", "#8a938d"],
};

export function seenAgo(seconds?: number | null) {
  if (seconds == null) return "No location yet";
  if (seconds < 20) return "Live";
  if (seconds < 90) return `${Math.round(seconds)} s ago`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} min ago`;
  return `${Math.round(seconds / 3600)} h ago`;
}

const coordsOf = (p: any) =>
  p && Number.isFinite(p.lat) && Number.isFinite(p.lng)
    ? { lat: Number(p.lat), lng: Number(p.lng) }
    : null;

/** Fits the view to everyone once, then follows the chosen rider. */
function Camera({ points, focus }: { points: { lat: number; lng: number }[]; focus: any }) {
  const map = useMap();
  const [fitted, setFitted] = useState(false);
  useEffect(() => {
    const google = (window as any).google;
    if (!map || !google?.maps) return;
    if (focus) {
      map.panTo(focus);
      map.setZoom(16);
      return;
    }
    if (fitted || points.length < 2) return;
    const bounds = new google.maps.LatLngBounds();
    points.forEach((p) => bounds.extend(p));
    map.fitBounds(bounds, 60);
    setFitted(true);
  }, [map, focus?.lat, focus?.lng, points.length]);
  return null;
}

/** Dashed line from each delivering rider to their customer. */
function Trips({ trips }: { trips: { from: any; to: any; color: string }[] }) {
  const map = useMap();
  const key = trips.map((t) => `${t.from.lat},${t.from.lng}>${t.to.lat},${t.to.lng}`).join("|");
  useEffect(() => {
    const google = (window as any).google;
    if (!map || !google?.maps) return;
    const lines = trips.map(
      (t) =>
        new google.maps.Polyline({
          map,
          path: [t.from, t.to],
          strokeOpacity: 0,
          icons: [
            {
              icon: { path: "M 0,-1 0,1", strokeOpacity: 1, strokeColor: t.color, scale: 3 },
              offset: "0",
              repeat: "14px",
            },
          ],
        }),
    );
    return () => lines.forEach((l) => l.setMap(null));
  }, [map, key]);
  return null;
}

function FleetMap({
  data,
  filter,
  focus,
  onFocus,
}: {
  data: Row;
  filter: string | null;
  focus: string | null;
  onFocus: (uid: string) => void;
}) {
  const google = (window as any).google;
  const home = coordsOf(data.business?.coords);
  const riders: Row[] = (data.riders || []).filter(
    (r: Row) => coordsOf(r.location) && (!filter || r.status === filter),
  );
  const waiting: Row[] = (data.waiting || []).filter((o: Row) => coordsOf(o.deliveryCoords));
  const points = [
    ...(home ? [home] : []),
    ...riders.map((r) => coordsOf(r.location)!),
    ...riders.map((r) => coordsOf(r.order?.deliveryCoords)).filter(Boolean),
    ...waiting.map((o) => coordsOf(o.deliveryCoords)!),
  ] as { lat: number; lng: number }[];
  const focused = (data.riders || []).find((r: Row) => r.uid === focus);
  const dot = (color: string, faded = false) =>
    google?.maps
      ? {
          path: google.maps.SymbolPath.CIRCLE,
          fillColor: color,
          fillOpacity: faded ? 0.45 : 1,
          strokeColor: "#ffffff",
          strokeWeight: 3,
          scale: 11,
        }
      : undefined;
  const pin = (color: string) =>
    google?.maps
      ? {
          path: "M12 2C8 2 5 5 5 9c0 5 7 13 7 13s7-8 7-13c0-4-3-7-7-7z",
          fillColor: color,
          fillOpacity: 1,
          strokeColor: "#ffffff",
          strokeWeight: 2,
          scale: 1.4,
          anchor: new google.maps.Point(12, 22),
        }
      : undefined;
  return (
    <div className="a-fleet-map">
      <GoogleMap
        defaultCenter={home || points[0] || MONROVIA_CENTER}
        defaultZoom={13}
        gestureHandling="greedy"
        disableDefaultUI
        clickableIcons={false}
        styles={[{ featureType: "poi", stylers: [{ visibility: "off" }] }]}
      >
        <Camera points={points} focus={coordsOf(focused?.location)} />
        <Trips
          trips={riders
            .filter((r) => coordsOf(r.order?.deliveryCoords))
            .map((r) => ({
              from: coordsOf(r.location),
              to: coordsOf(r.order.deliveryCoords),
              color: (fleetStatus[r.status] || fleetStatus.offline)[1],
            }))}
        />
        {home && (
          <Marker
            position={home}
            title={data.business?.name}
            label={{ text: "🏪", fontSize: "16px" }}
          />
        )}
        {riders.map((r) => (
          <Marker
            key={r.uid}
            position={coordsOf(r.location)!}
            title={`${r.name} · ${(fleetStatus[r.status] || fleetStatus.offline)[0]} · ${seenAgo(r.lastSeenSeconds)}`}
            icon={dot((fleetStatus[r.status] || fleetStatus.offline)[1], r.stale)}
            label={{ text: "🛵", fontSize: "12px" }}
            onClick={() => onFocus(r.uid)}
          />
        ))}
        {riders
          .filter((r) => coordsOf(r.order?.deliveryCoords))
          .map((r) => (
            <Marker
              key={`dest-${r.order.id}`}
              position={coordsOf(r.order.deliveryCoords)!}
              title={`${r.order.customerName} · ${r.name}`}
              icon={pin("#1f8f4e")}
            />
          ))}
        {waiting.map((o) => (
          <Marker
            key={`wait-${o.id}`}
            position={coordsOf(o.deliveryCoords)!}
            title={`Waiting: ${o.customerName}`}
            icon={pin("#dd6b20")}
          />
        ))}
      </GoogleMap>
    </div>
  );
}

export function FleetCommand({
  businessId,
  canAssign = false,
  poll = 5000,
}: {
  businessId: string;
  canAssign?: boolean;
  poll?: number;
}) {
  const fleet = useRemote(`/v1/business/${businessId}/fleet`, undefined, poll);
  const [filter, setFilter] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [assigning, setAssigning] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const data: Row | null = fleet.data;
  const riders: Row[] = data?.riders || [];
  const waiting: Row[] = data?.waiting || [];
  const shown = useMemo(
    () => riders.filter((r) => !filter || r.status === filter),
    [riders, filter],
  );
  if (!data)
    return fleet.error ? (
      <p className="a-error">{friendly(fleet.error)}</p>
    ) : (
      <p className="a-fleet-loading">Loading your fleet…</p>
    );
  const assign = async (order: Row, rider: Row) => {
    setBusy(true);
    setError(null);
    try {
      await command(`/v1/business/${businessId}/assign`, {
        orderId: order.id,
        driverId: rider.uid,
        expectedVersion: order.version,
      });
      setAssigning(null);
      fleet.reload();
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };
  const counts: Row = data.counts || {};
  return (
    <section className="a-fleet" aria-label="Live fleet">
      <div className="a-fleet-chips" role="toolbar" aria-label="Filter riders">
        <button
          className={filter === null ? "active" : ""}
          onClick={() => setFilter(null)}
        >
          All riders {counts.total ?? 0}
        </button>
        {Object.entries(fleetStatus)
          .filter(([key]) => (counts[key] ?? 0) > 0)
          .map(([key, [word, color]]) => (
            <button
              key={key}
              className={filter === key ? "active" : ""}
              onClick={() => setFilter(filter === key ? null : key)}
            >
              <i style={{ background: color }} aria-hidden="true" />
              {word} {counts[key]}
            </button>
          ))}
        {waiting.length > 0 && (
          <span className="a-fleet-waiting-count">
            <Clock size={14} /> Waiting for a rider {waiting.length}
          </span>
        )}
        <button className="a-fleet-refresh" aria-label="Refresh fleet" onClick={() => fleet.reload()}>
          <RefreshCw size={15} />
        </button>
      </div>
      {error && <p className="a-error">{error}</p>}
      <div className="a-fleet-body">
        {mapsKey ? (
          <FleetMap data={data} filter={filter} focus={focus} onFocus={setFocus} />
        ) : (
          <div className="a-fleet-map a-empty">
            <MapPin />
            <p>The map is unavailable. Rider statuses below still update live.</p>
          </div>
        )}
        <aside className="a-fleet-list">
          {waiting.length > 0 && (
            <>
              <h3>Waiting for a rider</h3>
              {waiting.map((o) => (
                <div className="a-fleet-waiting" key={o.id}>
                  <Clock size={18} />
                  <div>
                    <strong>{o.customerName}</strong>
                    <p>
                      {[o.deliveryArea, o.status === "plating" ? "Ready now" : "Being prepared"]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  {canAssign && (
                    <Button secondary disabled={busy} onClick={() => setAssigning(o)}>
                      Assign
                    </Button>
                  )}
                </div>
              ))}
            </>
          )}
          <h3>{filter ? fleetStatus[filter][0] : "Riders"}</h3>
          {!riders.length && (
            <Empty title="No riders yet">
              <p>Add your delivery riders below. They appear here when they go online.</p>
            </Empty>
          )}
          {shown.map((r) => {
            const [word, color] = fleetStatus[r.status] || fleetStatus.offline;
            return (
              <div
                key={r.uid}
                className={`a-fleet-rider${focus === r.uid ? " focused" : ""}`}
                role="button"
                tabIndex={0}
                aria-pressed={focus === r.uid}
                onClick={() => r.location && setFocus(focus === r.uid ? null : r.uid)}
                onKeyDown={(e) => {
                  if ((e.key === "Enter" || e.key === " ") && r.location)
                    setFocus(focus === r.uid ? null : r.uid);
                }}
              >
                <span className="a-fleet-avatar" style={{ color, background: `${color}22` }}>
                  <Bike size={18} />
                  <i style={{ background: color }} />
                </span>
                <div>
                  <strong>{r.name}</strong>
                  <p style={{ color }}>
                    {word} · {seenAgo(r.lastSeenSeconds)}
                  </p>
                  {r.order && (
                    <p>
                      {r.order.customerName}
                      {r.order.deliveryArea ? ` · ${r.order.deliveryArea}` : ""}
                    </p>
                  )}
                </div>
                {r.phone && (
                  <a
                    className="a-fleet-call"
                    href={`tel:${r.phone}`}
                    aria-label={`Call ${r.name}`}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Phone size={16} />
                  </a>
                )}
              </div>
            );
          })}
        </aside>
      </div>
      {assigning && (
        <Dialog title={`Send a rider to ${assigning.customerName}`} onClose={() => !busy && setAssigning(null)}>
          <p>{assigning.deliveryArea}</p>
          {!riders.some((r) => r.status === "available") && <p>No rider is available right now.</p>}
          {riders
            .filter((r) => r.status === "available")
            .map((r) => (
              <button
                key={r.uid}
                className="a-fleet-pick"
                disabled={busy}
                onClick={() => assign(assigning, r)}
              >
                <Bike size={18} />
                <span>
                  <strong>{r.name}</strong>
                  <small>{seenAgo(r.lastSeenSeconds)}</small>
                </span>
              </button>
            ))}
        </Dialog>
      )}
    </section>
  );
}
