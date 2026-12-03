import React, { useEffect, useRef, useState } from "react";
import {
  APIProvider,
  Map as GoogleMap,
  Marker,
  useMap,
  useMapsLibrary,
} from "@vis.gl/react-google-maps";
import {
  Bike,
  Car,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Footprints,
  LocateFixed,
  LoaderCircle,
  MapPin,
  Navigation,
  Route,
} from "lucide-react";
import { Dialog, Button, Field, Notice } from "./ui";
import { command } from "../utils/commandApi";
import { useRemote, friendly } from "./hooks";
import { go } from "./context";
import { Row } from "./model";
import { KekehIcon } from "../components/KekehIcon";
export const mapsKey = String(import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "");
export function decodeRoute(encoded: string) {
  const points: { lat: number; lng: number }[] = [];
  let i = 0,
    lat = 0,
    lng = 0;
  const read = () => {
    let shift = 0,
      result = 0,
      b;
    do {
      b = encoded.charCodeAt(i++) - 63;
      result |= (b & 31) << shift;
      shift += 5;
    } while (b >= 32 && i < encoded.length);
    return result & 1 ? ~(result >> 1) : result >> 1;
  };
  while (i < encoded.length) {
    lat += read();
    lng += read();
    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return points;
}
function MapSkeleton({
  height,
  label = "Loading map…",
  overlay = false,
  hidden = false,
}: {
  height?: number;
  label?: string;
  overlay?: boolean;
  hidden?: boolean;
}) {
  return (
    <div
      className={`a-map-skeleton${overlay ? " is-overlay" : ""}${hidden ? " is-hidden" : ""}`}
      style={overlay ? undefined : { height }}
      role="status"
      aria-label={label}
      aria-hidden={hidden || undefined}
    >
      <div className="a-map-skeleton-roads" aria-hidden="true" />
      <div className="a-map-skeleton-shimmer" aria-hidden="true" />
      <div className="a-map-skeleton-center">
        <span className="a-map-skeleton-pin">
          <MapPin size={18} />
        </span>
        <span className="a-map-skeleton-pill">
          <LoaderCircle size={13} className="spin" />
          {label}
        </span>
      </div>
    </div>
  );
}

export function SmallMap({
  markers = [],
  route,
  routeColor = "#163d29",
  routeDashed = false,
  defaultCenter,
  defaultZoom = 14,
  onPin,
  height = 310,
}: {
  markers: Row[];
  route?: string;
  routeColor?: string;
  routeDashed?: boolean;
  defaultCenter?: { lat: number; lng: number } | null;
  defaultZoom?: number;
  onPin?: (p: { lat: number; lng: number }) => void;
  height?: number;
}) {
  const [tilesReady, setTilesReady] = useState(false);
  if (!mapsKey)
    return (
      <div
        className="a-empty"
        style={{ height, background: "#e8f0e9", borderRadius: 20 }}
      >
        <MapPin />
        <p>Map is unavailable. You can still enter an address and use GPS.</p>
      </div>
    );
  markers = markers.map((m, i) => ({
    ...m,
    id: m.id || String(i),
    coords:
      m.coords || (Number.isFinite(m.lat) ? { lat: m.lat, lng: m.lng } : null),
  }));
  const center = markers.find((m) => m.coords)?.coords || defaultCenter;
  if (!center)
    return <MapSkeleton height={height} label="Waiting for a location pin…" />;
  return (
    <div className="a-map-shell" style={{ height }}>
      <GoogleMap
        defaultCenter={center}
        defaultZoom={markers.find((m) => m.coords) ? 16 : defaultZoom}
        gestureHandling="greedy"
        disableDefaultUI
        clickableIcons={false}
        styles={[
          { featureType: "poi", stylers: [{ visibility: "off" }] },
          { featureType: "water", stylers: [{ color: "#c9e3d8" }] },
          { featureType: "landscape", stylers: [{ color: "#edf1eb" }] },
          {
            featureType: "road",
            elementType: "geometry",
            stylers: [{ color: "#ffffff" }],
          },
        ]}
        onClick={(e) => {
          if (e.detail.latLng) onPin?.(e.detail.latLng);
        }}
      >
        <MapContent
          markers={markers}
          route={route}
          routeColor={routeColor}
          routeDashed={routeDashed}
          onReady={() => setTilesReady(true)}
        />
      </GoogleMap>
      <MapSkeleton overlay hidden={tilesReady} label="Loading map…" />
    </div>
  );
}
function MapContent({
  markers,
  route,
  routeColor = "#163d29",
  routeDashed = false,
  onReady,
}: {
  markers: Row[];
  route?: string;
  routeColor?: string;
  routeDashed?: boolean;
  onReady?: () => void;
}) {
  const map = useMap();
  const readyRef = useRef(onReady);
  readyRef.current = onReady;
  useEffect(() => {
    if (!map) return;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      readyRef.current?.();
    };
    const l1 = map.addListener?.("tilesloaded", finish);
    const l2 = map.addListener?.("idle", finish);
    const timer = setTimeout(finish, 2600);
    return () => {
      l1?.remove?.();
      l2?.remove?.();
      clearTimeout(timer);
    };
  }, [map]);
  const markerFingerprint = markers
    .filter((m) => m.coords)
    .map((m) => `${m.id}:${m.coords.lat.toFixed(5)},${m.coords.lng.toFixed(5)}`)
    .join("|");
  useEffect(() => {
    if (!map || !markers.length) return;
    const google = (window as any).google;
    if (!google?.maps) return;
    const bounds = new google.maps.LatLngBounds();
    let count = 0;
    markers.forEach((m) => {
      if (m.coords) {
        bounds.extend(m.coords);
        count++;
      }
    });
    if (route) {
      const pts = decodeRoute(route);
      pts.forEach((pt) => {
        bounds.extend(pt);
        count++;
      });
    }
    if (count > 1) {
      map.fitBounds(bounds, 52);
    } else if (count === 1) {
      const only = markers.find((m) => m.coords)?.coords;
      if (only) {
        map.panTo(only);
        map.setZoom(16);
      }
    }
  }, [map, markerFingerprint, route]);
  useEffect(() => {
    if (!map || !route) return;
    const google = (window as any).google;
    if (!google?.maps) return;
    const path = decodeRoute(route);
    if (!path.length) return;
    const casing = routeDashed
      ? null
      : new google.maps.Polyline({
          map,
          path,
          strokeColor: "#ffffff",
          strokeOpacity: 0.9,
          strokeWeight: 8,
          zIndex: 1,
        });
    const line = new google.maps.Polyline({
      map,
      path,
      strokeColor: routeColor,
      strokeOpacity: routeDashed ? 0 : 0.95,
      strokeWeight: routeDashed ? 4 : 5,
      zIndex: 2,
      ...(routeDashed
        ? {
            icons: [
              {
                icon: {
                  path: google.maps.SymbolPath.CIRCLE,
                  fillOpacity: 1,
                  fillColor: routeColor,
                  strokeColor: "#ffffff",
                  strokeWeight: 1,
                  scale: 3.5,
                },
                offset: "0",
                repeat: "12px",
              },
            ],
          }
        : {}),
    });
    return () => {
      casing?.setMap(null);
      line.setMap(null);
    };
  }, [map, route, routeColor, routeDashed]);
  return (
    <>
      {markers
        .filter((m) => m.coords)
        .map((m) => (
          <Marker
            key={m.id}
            position={m.coords}
            title={m.name}
            label={{
              text:
                m.type === "origin"
                  ? "A"
                  : m.type === "destination"
                    ? "B"
                    : m.type === "driver"
                      ? "🚗"
                      : m.type === "kekeh"
                        ? "🛺"
                        : m.type === "kitchen"
                          ? "K"
                          : m.type === "pickup"
                            ? "P"
                            : "D",
              color: m.type === "origin" || m.type === "destination" ? "#ffffff" : "#17231c",
              fontSize: "12px",
              fontWeight: "800",
            }}
          />
        ))}
    </>
  );
}
export function LocationDialog({
  initial,
  initialSearch = "",
  autoLocate = true,
  title = "Choose your location",
  onClose,
  onChoose,
}: {
  initial?: Row;
  initialSearch?: string;
  autoLocate?: boolean;
  title?: string;
  onClose: () => void;
  onChoose: (value: Row) => void;
}) {
  const places = useMapsLibrary("places"),
    [query, setQuery] = useState(initialSearch),
    [address, setAddress] = useState(initial?.address || ""),
    [area, setArea] = useState(initial?.area || ""),
    [pin, setPin] = useState(initial?.coords || null),
    [suggestions, setSuggestions] = useState<any[]>([]),
    [searching, setSearching] = useState(false),
    [locating, setLocating] = useState(false),
    [error, setError] = useState<string | null>(null),
    [saving, setSaving] = useState(false);
  const generation = useRef(0),
    session = useRef<any>(null),
    manual = useRef(false),
    serverSession = useRef(crypto.randomUUID()),
    alive = useRef(true),
    custom = useRef(false);
  const saved = useRemote("/v1/places/saved");
  useEffect(
    () => () => {
      alive.current = false;
      generation.current++;
    },
    [],
  );
  const locate = () => {
    if (!navigator.geolocation) {
      setError(
        "Location is unavailable in this browser. Search for your address.",
      );
      return;
    }
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      async (fix) => {
        if (!alive.current) return;
        if (!manual.current) {
          const coords = {
            lat: fix.coords.latitude,
            lng: fix.coords.longitude,
          };
          setPin(coords);
          try {
            const map = (window as any).google?.maps;
            if (map) {
              const r = await new map.Geocoder().geocode({ location: coords });
              if (!manual.current && r.results?.[0]) {
                setAddress(r.results[0].formatted_address);
                setArea(
                  r.results[0].address_components?.find((a: any) =>
                    a.types.includes("locality"),
                  )?.long_name || "",
                );
              }
            } else {
              const resolved = await command(
                "/v1/maps/reverse",
                coords,
                undefined,
                false,
              );
              if (alive.current && !manual.current) {
                setAddress(resolved.address || "");
                setArea(resolved.area || "");
              }
            }
          } catch {}
        }
        setLocating(false);
      },
      () => {
        setLocating(false);
        setError(
          "Location could not be found. Search or tap the map to choose a pin.",
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 },
    );
  };
  useEffect(() => {
    if (autoLocate && navigator.geolocation) locate();
  }, []);
  useEffect(() => {
    if (query.trim().length < 2) {
      setSuggestions([]);
      setSearching(false);
      return;
    }
    const current = ++generation.current;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        if (!places || !mapsKey) {
          const result = await command(
            "/v1/maps/autocomplete",
            { input: query.trim(), sessionToken: serverSession.current },
            undefined,
            false,
          );
          if (current === generation.current)
            setSuggestions(
              result.suggestions.map((p: any) => ({
                proxy: p,
                placePrediction: {
                  text: { toString: () => p.fullAddress || p.title },
                },
              })),
            );
          return;
        }
        session.current ??= new (places as any).AutocompleteSessionToken();
        const r = await (
          places as any
        ).AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: query,
          sessionToken: session.current,
          includedRegionCodes: ["lr"],
          ...(pin ? { locationBias: { center: pin, radius: 30000 } } : {}),
        });
        if (current === generation.current)
          setSuggestions(
            r.suggestions.filter((s: any) => s.placePrediction).slice(0, 5),
          );
      } catch (e) {
        if (current === generation.current)
          setError("Place search is unavailable. Use GPS or choose a map pin.");
      } finally {
        if (current === generation.current) setSearching(false);
      }
    }, 350);
    return () => {
      generation.current++;
      clearTimeout(timer);
    };
  }, [query, places]);
  const choose = async (s: any) => {
    manual.current = true;
    setSearching(true);
    setError(null);
    generation.current++;
    try {
      custom.current = false;
      if (s.proxy) {
        const value = await command(
          "/v1/maps/details",
          { placeId: s.proxy.placeId, sessionToken: serverSession.current },
          undefined,
          false,
        );
        if (!alive.current) return;
        setPin(value.coords);
        setAddress(value.address);
        setArea(value.area || "");
        setQuery("");
        setSuggestions([]);
        serverSession.current = crypto.randomUUID();
        return;
      }
      const p = s.placePrediction.toPlace();
      await p.fetchFields({
        fields: ["displayName", "formattedAddress", "location"],
      });
      if (!p.location) throw Error();
      setPin({ lat: p.location.lat(), lng: p.location.lng() });
      setAddress(p.formattedAddress || p.displayName);
      setArea(p.displayName || "");
      setQuery("");
      setSuggestions([]);
      session.current = null;
    } catch {
      setError("Could not resolve that place. Choose a map pin instead.");
    } finally {
      setSearching(false);
    }
  };
  const done = async () => {
    if (!pin || address.trim().length < 2) {
      setError("Add an address or landmark and choose its map pin.");
      return;
    }
    setSaving(true);
    try {
      if (custom.current && saved.data)
        await command("/v1/places/saved", {
          label: address.trim().slice(0, 200),
          coords: pin,
          source: "user_pin",
        });
      onChoose({ address: address.trim(), area: area.trim(), coords: pin });
    } catch (e) {
      setError(friendly(e));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog title={title} onClose={onClose}>
      <div className="a-search">
        <input
          aria-label="Search an address or landmark"
          placeholder="Search an address or landmark"
          value={query}
          onChange={(e) => {
            manual.current = true;
            setQuery(e.target.value);
            setError(null);
          }}
        />
        {searching ? (
          <LoaderCircle className="spin" size={20} />
        ) : (
          <MapPin size={20} />
        )}
      </div>
      {suggestions.map((s, i) => (
        <button className="a-option" key={i} onClick={() => choose(s)}>
          {s.placePrediction.text.toString()}
        </button>
      ))}
      {query &&
        !suggestions.length &&
        !searching &&
        (saved.data?.places || [])
          .filter((p: Row) =>
            p.label.toLowerCase().includes(query.toLowerCase()),
          )
          .map((p: Row) => (
            <button
              className="a-option"
              key={p.id}
              onClick={() => {
                manual.current = true;
                setPin(p.coords);
                setAddress(p.label);
                setArea("");
                setQuery("");
              }}
            >
              {p.label} · Saved place
            </button>
          ))}
      <p style={{ fontSize: 10, textAlign: "right" }}>Powered by Google</p>
      <div className="mb-4 grid min-w-0 gap-3">
        <SmallMap
          markers={pin ? [{ id: "pin", name: address, coords: pin }] : []}
          defaultCenter={MONROVIA_CENTER}
          defaultZoom={13}
          onPin={(p) => {
            manual.current = true;
            custom.current = true;
            setPin(p);
          }}
          height={270}
        />
        <div className="flex sm:justify-end">
          <Button
            secondary
            style={{ maxWidth: "100%", whiteSpace: "normal" }}
            disabled={locating}
            onClick={() => {
              manual.current = false;
              locate();
            }}
          >
            <LocateFixed size={17} className="shrink-0" />
            {locating ? "Finding your location..." : "Use my current location"}
          </Button>
        </div>
      </div>
      <Field
        label="Address or landmark"
        hint="Not listed on Google? Name your map pin and save it for next time."
      >
        <input
          value={address}
          maxLength={300}
          onChange={(e) => {
            manual.current = true;
            setAddress(e.target.value);
          }}
        />
      </Field>
      <Notice error={error} />
      <Button disabled={saving || !pin} onClick={done}>
        {saving ? "Saving..." : "Use this location"}
      </Button>
    </Dialog>
  );
}

type Coords = { lat: number; lng: number };
type TravelModeKey = "car" | "keke" | "motorbike" | "walk";
type RouteStep = { instruction: string; distanceText?: string };
type ModeRoute = {
  distanceMeters: number;
  durationSec: number;
  polyline: string;
  steps: RouteStep[];
  estimated?: boolean;
};

function parseGoogleDuration(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const match = /^(\d+(?:\.\d+)?)s$/i.exec(String(value || "").trim());
  return match ? Math.round(Number(match[1])) : 0;
}
export function formatDuration(seconds: number): string {
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem ? `${hrs}h ${rem}m` : `${hrs}h`;
}
export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters <= 0) return "";
  if (meters < 1000) return `${Math.round(meters / 10) * 10} m`;
  const km = meters / 1000;
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
}
function stripHtml(text: string): string {
  return String(text || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
function extractCoords(value: any): Coords | null {
  const lat = Number(value?.lat ?? value?.latitude);
  const lng = Number(value?.lng ?? value?.longitude);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

export async function fetchGoogleRouteV2(
  origin: Coords,
  destination: Coords,
  travelMode: "DRIVE" | "WALK" | "TWO_WHEELER",
): Promise<ModeRoute | null> {
  if (!mapsKey) return null;
  try {
    const body: Record<string, any> = {
      origin: { location: { latLng: { latitude: origin.lat, longitude: origin.lng } } },
      destination: {
        location: { latLng: { latitude: destination.lat, longitude: destination.lng } },
      },
      travelMode,
      computeAlternativeRoutes: false,
      languageCode: "en-US",
      units: "METRIC",
    };
    if (travelMode === "DRIVE" || travelMode === "TWO_WHEELER") {
      body.routingPreference = "TRAFFIC_AWARE";
    }
    const res = await fetch(
      "https://routes.googleapis.com/directions/v2:computeRoutes",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": mapsKey,
          "X-Goog-FieldMask":
            "routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline,routes.legs.steps.navigationInstruction,routes.legs.steps.localizedValues",
        },
        body: JSON.stringify(body),
      },
    );
    if (!res.ok) return null;
    const data = await res.json();
    const r = data?.routes?.[0];
    const polyline = r?.polyline?.encodedPolyline;
    const durationSec = parseGoogleDuration(r?.duration);
    const distanceMeters = Number(r?.distanceMeters || 0);
    if (!polyline || !durationSec) return null;
    const steps: RouteStep[] = (r?.legs?.[0]?.steps || [])
      .map((s: any) => ({
        instruction: String(s?.navigationInstruction?.instructions || "").trim(),
        distanceText: String(s?.localizedValues?.distance?.text || "").trim(),
      }))
      .filter((s: RouteStep) => Boolean(s.instruction));
    return { distanceMeters, durationSec, polyline, steps };
  } catch {
    return null;
  }
}

export const MONROVIA_CENTER: Coords = { lat: 6.3156, lng: -10.8074 };
const LIBERIA_CENTROID: Coords = { lat: 6.428055, lng: -9.429499 };

function metersBetween(a: Coords, b: Coords): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}

function isCountryFallback(coords: Coords, types?: string[]): boolean {
  if (types?.includes("country") && !types.some((t) => t !== "country" && t !== "political")) {
    return true;
  }
  return metersBetween(coords, LIBERIA_CENTROID) < 3500;
}

async function resolveDestinationAddress(
  query: string,
  placesLib: any,
): Promise<{
  coords: Coords;
  address?: string;
} | null> {
  const clean = query.trim();
  if (!clean) return null;

  const hasCityOrCounty =
    /monrovia|sinkor|paynesville|congo town|buchanan|gbarnga|kakata|ganta|harper|voinjama|tubmanburg|zwebru|zwedru|robertsport|liberia/i.test(
      clean,
    );
  const parts = clean
    .split(/[,·\-/]+/)
    .map((p) => p.trim())
    .filter((p) => p.length >= 3);
  const candidates = Array.from(
    new Set(
      [
        hasCityOrCounty ? clean : `${clean}, Monrovia, Liberia`,
        `${clean}, Sinkor, Monrovia, Liberia`,
        `${clean}, Liberia`,
        ...parts.map((p) => `${p}, Monrovia, Liberia`),
      ].filter(Boolean),
    ),
  );

  // 1. Places API (New) text search biased to Monrovia, Liberia
  if (placesLib?.Place?.searchByText) {
    for (const textQuery of candidates.slice(0, 3)) {
      try {
        const res = await placesLib.Place.searchByText({
          textQuery,
          fields: ["displayName", "formattedAddress", "location", "types"],
          locationBias: { center: MONROVIA_CENTER, radius: 40000 },
          region: "LR",
          maxResultCount: 3,
        });
        for (const place of res?.places || []) {
          if (!place?.location) continue;
          const coords = {
            lat: place.location.lat(),
            lng: place.location.lng(),
          };
          if (isCountryFallback(coords, place.types)) continue;
          return {
            coords,
            address: place.formattedAddress || place.displayName || clean,
          };
        }
      } catch {}
    }
  }

  // 2. Google Maps JS Geocoder (rejecting country-centroid fallbacks)
  const gmaps = (window as any).google?.maps;
  if (gmaps?.Geocoder) {
    const geocoder = new gmaps.Geocoder();
    for (const address of candidates) {
      try {
        const geo = await geocoder.geocode({
          address,
          region: "LR",
          componentRestrictions: { country: "LR" },
        });
        for (const r of geo?.results || []) {
          if (!r?.geometry?.location) continue;
          const coords = {
            lat: r.geometry.location.lat(),
            lng: r.geometry.location.lng(),
          };
          if (isCountryFallback(coords, r.types)) continue;
          return { coords, address: r.formatted_address || clean };
        }
      } catch {}
    }
  }

  // 3. Backend /v1/maps/autocomplete + details fallback
  for (const input of candidates.slice(0, 2)) {
    try {
      const token = crypto.randomUUID();
      const auto = await command(
        "/v1/maps/autocomplete",
        { input, sessionToken: token },
        undefined,
        false,
      );
      for (const s of (auto?.suggestions || []).slice(0, 2)) {
        if (!s?.placeId) continue;
        const details = await command(
          "/v1/maps/details",
          { placeId: s.placeId, sessionToken: token },
          undefined,
          false,
        );
        const coords = extractCoords(details?.coords);
        if (coords && !isCountryFallback(coords)) {
          return { coords, address: details?.address || s.fullAddress };
        }
      }
    } catch {}
  }

  return null;
}

const MODE_META: Record<
  TravelModeKey,
  { label: string; color: string; dashed?: boolean; googleParam: string }
> = {
  car: { label: "Car", color: "#0b6bcb", googleParam: "driving" },
  keke: { label: "Keke", color: "#d97706", googleParam: "driving" },
  motorbike: { label: "Motorbike", color: "#7c3aed", googleParam: "driving" },
  walk: { label: "On foot", color: "#079352", dashed: true, googleParam: "walking" },
};

export function RouteDirectionsDialog({
  title = "Directions",
  destinationName,
  destinationAddress = "",
  destinationCoords = null,
  onClose,
}: {
  title?: string;
  destinationName: string;
  destinationAddress?: string;
  destinationCoords?: Coords | null;
  onClose: () => void;
}) {
  const places = useMapsLibrary("places");
  const initialDest = extractCoords(destinationCoords);
  const [dest, setDest] = useState<Coords | null>(initialDest);
  const [resolvedDestAddr, setResolvedDestAddr] = useState(destinationAddress);
  const [resolvingDest, setResolvingDest] = useState(!initialDest);
  const [origin, setOrigin] = useState<Coords | null>(null);
  const [originLabel, setOriginLabel] = useState("Your current location");
  const [locating, setLocating] = useState(false);
  const [editingOrigin, setEditingOrigin] = useState(false);
  const [originQuery, setOriginQuery] = useState("");
  const [originSuggestions, setOriginSuggestions] = useState<any[]>([]);
  const [searchingOrigin, setSearchingOrigin] = useState(false);
  const [mode, setMode] = useState<TravelModeKey>("car");
  const [routes, setRoutes] = useState<Partial<Record<TravelModeKey, ModeRoute>>>({});
  const [routing, setRouting] = useState(false);
  const [showSteps, setShowSteps] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);
  const serverSession = useRef(crypto.randomUUID());
  const placesSession = useRef<any>(null);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // Resolve destination coordinates when only a text venue/address was saved
  useEffect(() => {
    if (initialDest) {
      setDest(initialDest);
      setResolvingDest(false);
      return;
    }
    const query = destinationAddress || destinationName;
    if (!query) {
      setResolvingDest(false);
      return;
    }
    let cancelled = false;
    setResolvingDest(true);
    void resolveDestinationAddress(query, places).then((found) => {
      if (cancelled || !alive.current) return;
      if (found) {
        setDest(found.coords);
        if (!destinationAddress && found.address) setResolvedDestAddr(found.address);
      } else {
        setError(
          "We could not pinpoint this venue automatically. Open Google Maps below or tap the map to preview.",
        );
      }
      setResolvingDest(false);
    });
    return () => {
      cancelled = true;
    };
  }, [initialDest?.lat, initialDest?.lng, destinationAddress, destinationName, places]);

  const locateMe = () => {
    if (!navigator.geolocation) {
      setEditingOrigin(true);
      setError("Location access is unavailable in this browser. Search your starting point below.");
      return;
    }
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (fix) => {
        if (!alive.current) return;
        setOrigin({ lat: fix.coords.latitude, lng: fix.coords.longitude });
        setOriginLabel("Your current location");
        setEditingOrigin(false);
        setLocating(false);
      },
      () => {
        if (!alive.current) return;
        setLocating(false);
        setEditingOrigin(true);
        setError(
          "Allow location access or search your starting point below to calculate routes.",
        );
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
  };

  useEffect(() => {
    locateMe();
  }, []);

  // Autocomplete for custom starting point
  useEffect(() => {
    if (!editingOrigin || originQuery.trim().length < 2) {
      setOriginSuggestions([]);
      setSearchingOrigin(false);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearchingOrigin(true);
      try {
        if (!places || !mapsKey) {
          const result = await command(
            "/v1/maps/autocomplete",
            { input: originQuery.trim(), sessionToken: serverSession.current },
            undefined,
            false,
          );
          if (!cancelled && alive.current) {
            setOriginSuggestions(
              (result.suggestions || []).slice(0, 5).map((p: any) => ({
                proxy: p,
                label: p.fullAddress || p.title,
              })),
            );
          }
          return;
        }
        placesSession.current ??= new (places as any).AutocompleteSessionToken();
        const r = await (
          places as any
        ).AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: originQuery.trim(),
          sessionToken: placesSession.current,
          includedRegionCodes: ["lr"],
          locationBias: { center: origin || MONROVIA_CENTER, radius: 35000 },
        });
        if (!cancelled && alive.current) {
          setOriginSuggestions(
            (r.suggestions || [])
              .filter((s: any) => s.placePrediction)
              .slice(0, 5)
              .map((s: any) => ({
                prediction: s.placePrediction,
                label: s.placePrediction.text.toString(),
              })),
          );
        }
      } catch {
        if (!cancelled) setOriginSuggestions([]);
      } finally {
        if (!cancelled) setSearchingOrigin(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [originQuery, editingOrigin, places, dest?.lat, dest?.lng]);

  const pickOriginSuggestion = async (s: any) => {
    setSearchingOrigin(true);
    setError(null);
    try {
      if (s.proxy) {
        const details = await command(
          "/v1/maps/details",
          { placeId: s.proxy.placeId, sessionToken: serverSession.current },
          undefined,
          false,
        );
        const coords = extractCoords(details?.coords);
        if (coords) {
          setOrigin(coords);
          setOriginLabel(details.address || s.label);
          setOriginQuery("");
          setOriginSuggestions([]);
          setEditingOrigin(false);
          serverSession.current = crypto.randomUUID();
        }
      } else if (s.prediction) {
        const place = s.prediction.toPlace();
        await place.fetchFields({
          fields: ["displayName", "formattedAddress", "location"],
        });
        if (place.location) {
          setOrigin({ lat: place.location.lat(), lng: place.location.lng() });
          setOriginLabel(place.displayName || place.formattedAddress || s.label);
          setOriginQuery("");
          setOriginSuggestions([]);
          setEditingOrigin(false);
          placesSession.current = null;
        }
      }
    } catch {
      setError("Could not resolve that starting point. Try another landmark.");
    } finally {
      setSearchingOrigin(false);
    }
  };

  // Compute real Google road routes via Routes API v2
  useEffect(() => {
    if (!origin || !dest) return;
    if (metersBetween(origin, dest) < 40) {
      setRoutes({});
      setRouting(false);
      setError("You are already right at this location (under 40m away).");
      return;
    }
    let cancelled = false;
    setRouting(true);
    setError(null);
    void (async () => {
      const [drive, twoWheelerV2, walk] = await Promise.all([
        fetchGoogleRouteV2(origin, dest, "DRIVE"),
        fetchGoogleRouteV2(origin, dest, "TWO_WHEELER"),
        fetchGoogleRouteV2(origin, dest, "WALK"),
      ]);

      if (cancelled || !alive.current) return;

      const next: Partial<Record<TravelModeKey, ModeRoute>> = {};
      if (drive) next.car = drive;
      if (walk) next.walk = walk;

      if (twoWheelerV2) {
        next.motorbike = twoWheelerV2;
        const kekeSec = Math.max(
          twoWheelerV2.durationSec + 60,
          Math.round(twoWheelerV2.durationSec * 1.18),
        );
        next.keke = {
          ...twoWheelerV2,
          durationSec: kekeSec,
          estimated: true,
        };
      } else if (drive) {
        // Real Google road route & distance, calibrated for Monrovia motorbike & keke speeds
        const km = drive.distanceMeters / 1000;
        const motoSec = Math.max(
          90,
          Math.round(
            Math.min(
              drive.durationSec * 0.82,
              Math.max(drive.durationSec * 0.68, (km / 28) * 3600),
            ),
          ),
        );
        const kekeSec = Math.max(
          motoSec + 60,
          Math.round(Math.max(drive.durationSec * 0.94, (km / 22) * 3600)),
        );
        next.motorbike = {
          ...drive,
          durationSec: motoSec,
          estimated: true,
        };
        next.keke = {
          ...drive,
          durationSec: kekeSec,
          estimated: true,
        };
      }

      if (!Object.keys(next).length) {
        setError(
          "Could not load Google road routes right now. You can still open turn-by-turn navigation in Google Maps below.",
        );
      }
      setRoutes(next);
      setRouting(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [origin?.lat, origin?.lng, dest?.lat, dest?.lng]);

  const activeRoute = routes[mode] || routes.car || routes.walk || null;
  const activeMeta = MODE_META[mode];
  const mapMarkers: Row[] = [
    ...(origin
      ? [{ id: "origin", name: originLabel, coords: origin, type: "origin" }]
      : []),
    ...(dest
      ? [
          {
            id: "destination",
            name: destinationName,
            coords: dest,
            type: "destination",
          },
        ]
      : []),
  ];
  const arrivalTime = activeRoute
    ? new Date(Date.now() + activeRoute.durationSec * 1000).toLocaleTimeString(
        undefined,
        { hour: "numeric", minute: "2-digit" },
      )
    : "";
  const googleMapsUrl = dest
    ? `https://www.google.com/maps/dir/?api=1${origin ? `&origin=${origin.lat},${origin.lng}` : ""}&destination=${dest.lat},${dest.lng}&travelmode=${activeMeta.googleParam}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(resolvedDestAddr || destinationName)}`;

  return (
    <Dialog title={title} onClose={onClose} wide>
      <div className="a-route-modal">
        <div className="a-route-endpoints">
          <div className="a-route-point">
            <span className="a-route-pin origin">A</span>
            <div className="a-route-point-copy">
              <small>FROM</small>
              <strong>
                {locating
                  ? "Finding your location…"
                  : origin
                    ? originLabel
                    : "Choose your starting point"}
              </strong>
            </div>
            <div className="a-row" style={{ gap: 6 }}>
              <button
                type="button"
                className="a-route-mini-btn"
                onClick={() => setEditingOrigin((v) => !v)}
              >
                {editingOrigin ? "Done" : "Change"}
              </button>
              <button
                type="button"
                className="a-icon"
                aria-label="Use my current location"
                title="Use my current location"
                disabled={locating}
                onClick={locateMe}
              >
                {locating ? (
                  <LoaderCircle size={17} className="spin" />
                ) : (
                  <LocateFixed size={17} />
                )}
              </button>
            </div>
          </div>

          {editingOrigin && (
            <div className="a-route-origin-search">
              <div className="a-search">
                <MapPin size={17} />
                <input
                  aria-label="Search starting address or landmark"
                  placeholder="Search starting point (e.g. Sinkor, ELWA, Red Light)…"
                  value={originQuery}
                  onChange={(e) => setOriginQuery(e.target.value)}
                />
                {searchingOrigin && <LoaderCircle size={16} className="spin" />}
              </div>
              {originSuggestions.map((s, idx) => (
                <button
                  type="button"
                  key={idx}
                  className="a-option"
                  onClick={() => void pickOriginSuggestion(s)}
                >
                  {s.label}
                </button>
              ))}
              <small className="a-muted">
                Tip: You can also tap anywhere on the map to set your starting point.
              </small>
            </div>
          )}

          <div className="a-route-point">
            <span className="a-route-pin dest">B</span>
            <div className="a-route-point-copy">
              <small>DESTINATION</small>
              <strong>{destinationName}</strong>
              {resolvedDestAddr && <small>{resolvedDestAddr}</small>}
            </div>
          </div>
        </div>

        <div className="a-route-map-wrap">
          {resolvingDest ? (
            <MapSkeleton height={340} label="Locating destination on map…" />
          ) : (
            <SmallMap
              markers={mapMarkers}
              route={activeRoute?.polyline}
              routeColor={activeMeta.color}
              routeDashed={activeMeta.dashed}
              height={340}
              onPin={(p) => {
                setOrigin(p);
                setOriginLabel(`Pinned start (${p.lat.toFixed(4)}, ${p.lng.toFixed(4)})`);
                setEditingOrigin(false);
              }}
            />
          )}
          {routing && (
            <div className="a-route-map-pill" role="status">
              <LoaderCircle size={14} className="spin" />
              Calculating Google road routes…
            </div>
          )}
        </div>

        <div className="a-route-modes" role="tablist" aria-label="Travel modes">
          {(["car", "keke", "motorbike", "walk"] as TravelModeKey[]).map((key) => {
            const r = routes[key];
            const meta = MODE_META[key];
            const selected = mode === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={selected}
                className={`a-route-mode${selected ? " active" : ""}`}
                style={{ "--mode-color": meta.color } as React.CSSProperties}
                onClick={() => setMode(key)}
              >
                <span className="a-route-mode-icon">
                  {key === "car" ? (
                    <Car size={19} />
                  ) : key === "keke" ? (
                    <KekehIcon className="h-[19px] w-[19px]" />
                  ) : key === "motorbike" ? (
                    <Bike size={19} />
                  ) : (
                    <Footprints size={19} />
                  )}
                </span>
                <span className="a-route-mode-label">{meta.label}</span>
                <strong>
                  {routing && !r
                    ? "…"
                    : r
                      ? formatDuration(r.durationSec)
                      : "—"}
                </strong>
                <small>
                  {r ? formatDistance(r.distanceMeters) : origin ? "No route" : "Set start"}
                </small>
              </button>
            );
          })}
        </div>

        {activeRoute && (
          <div className="a-route-summary">
            <div className="a-route-summary-main">
              <Route size={18} style={{ color: activeMeta.color }} />
              <div>
                <strong>
                  {formatDuration(activeRoute.durationSec)} ·{" "}
                  {formatDistance(activeRoute.distanceMeters)} by {activeMeta.label.toLowerCase()}
                </strong>
                <small>
                  Arrive around {arrivalTime}
                  {activeRoute.estimated ? " · Traffic-calibrated from Google road route" : " · Live Google road route"}
                </small>
              </div>
            </div>
            {activeRoute.steps.length > 0 && (
              <button
                type="button"
                className="a-route-mini-btn"
                onClick={() => setShowSteps((v) => !v)}
              >
                {showSteps ? (
                  <>
                    Hide steps <ChevronUp size={14} />
                  </>
                ) : (
                  <>
                    Route steps ({activeRoute.steps.length}) <ChevronDown size={14} />
                  </>
                )}
              </button>
            )}
          </div>
        )}

        {showSteps && activeRoute && activeRoute.steps.length > 0 && (
          <ol className="a-route-steps">
            {activeRoute.steps.slice(0, 12).map((step, i) => (
              <li key={i}>
                <span>{step.instruction}</span>
                {step.distanceText && <small>{step.distanceText}</small>}
              </li>
            ))}
          </ol>
        )}

        <Notice error={error} />

        <div className="a-route-actions">
          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="a-button"
          >
            <Navigation size={16} />
            Open in Google Maps
            <ExternalLink size={14} />
          </a>
          <Button
            secondary
            onClick={() => {
              onClose();
              go("/rides");
            }}
          >
            <Car size={16} />
            Book an Aura Ride
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
