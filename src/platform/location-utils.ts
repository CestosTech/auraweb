// Map helpers that do not need the Google Maps React library. Kept apart
// from LocationMaps.tsx so the main bundle can use them without loading maps.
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

export type Coords = { lat: number; lng: number };
export type TravelModeKey = "car" | "keke" | "motorbike" | "walk";
export type RouteStep = { instruction: string; distanceText?: string };
export type ModeRoute = {
  distanceMeters: number;
  durationSec: number;
  polyline: string;
  steps: RouteStep[];
  estimated?: boolean;
};

export function parseGoogleDuration(value: unknown): number {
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
export function stripHtml(text: string): string {
  return String(text || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
export function extractCoords(value: any): Coords | null {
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
