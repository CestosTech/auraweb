// Public entry for maps and places. The Google Maps code lives in
// LocationMaps.tsx and is loaded on demand the first time a map, place picker
// or directions dialog is shown, which keeps it out of the first download.
import React, { lazy, Suspense } from "react";
export {
  mapsKey,
  decodeRoute,
  formatDuration,
  formatDistance,
  fetchGoogleRouteV2,
  MONROVIA_CENTER,
} from "./location-utils";
export type { Coords } from "./location-utils";

const loadMaps = () => import("./LocationMaps");
const LazySmallMap = lazy(() => loadMaps().then((m) => ({ default: m.SmallMap })));
const LazyLocationDialog = lazy(() =>
  loadMaps().then((m) => ({ default: m.LocationDialog })),
);
const LazyRouteDirectionsDialog = lazy(() =>
  loadMaps().then((m) => ({ default: m.RouteDirectionsDialog })),
);

type MapsModule = typeof import("./LocationMaps");

export function SmallMap(props: React.ComponentProps<MapsModule["SmallMap"]>) {
  return (
    <Suspense
      fallback={
        <div
          className="a-empty"
          aria-busy="true"
          style={{ height: props.height ?? 310, background: "#e8f0e9", borderRadius: 20 }}
        />
      }
    >
      <LazySmallMap {...props} />
    </Suspense>
  );
}

export function LocationDialog(
  props: React.ComponentProps<MapsModule["LocationDialog"]>,
) {
  return (
    <Suspense fallback={null}>
      <LazyLocationDialog {...props} />
    </Suspense>
  );
}

export function RouteDirectionsDialog(
  props: React.ComponentProps<MapsModule["RouteDirectionsDialog"]>,
) {
  return (
    <Suspense fallback={null}>
      <LazyRouteDirectionsDialog {...props} />
    </Suspense>
  );
}
