import React, { useEffect, useRef, useState } from "react";
import {
  ArrowUpDown,
  Bike,
  Car,
  CheckCircle2,
  Clock,
  LocateFixed,
  LoaderCircle,
  MapPin,
  Package,
  Phone,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { command } from "../utils/commandApi";
import { useAuth } from "../context/AuthContext";
import { useRemote, friendly } from "./hooks";
import { usePlatform } from "./context";
import { Row, money, label } from "./model";
import { Button, Field, Select, Notice, Photo } from "./ui";
import {
  LocationDialog,
  MONROVIA_CENTER,
  SmallMap,
  fetchGoogleRouteV2,
  formatDistance,
  formatDuration,
} from "./Location";
import { KekehIcon } from "../components/KekehIcon";
import { RateDriver, RideSafety } from "./Safety";
import { NavLinks } from "./MerchantTools";
import { SchedulePicker, scheduleWhen } from "./CustomerPolish";
import { statusText, useLang, useT } from "./i18n";
import "./fares.css";

type VehicleOption = {
  id: "motorbike" | "kekeh" | "taxi" | "suv";
  name: string;
  tagline: string;
  seats: string;
  etaFactor: number;
  badge?: string;
};

const VEHICLE_OPTIONS: VehicleOption[] = [
  {
    id: "motorbike",
    name: "Motorbike",
    tagline: "Fastest through Monrovia traffic",
    seats: "1",
    etaFactor: 0.78,
    badge: "Fastest",
  },
  {
    id: "kekeh",
    name: "Keke",
    tagline: "Everyday 3-wheeler · Quick hop",
    seats: "3",
    etaFactor: 0.96,
    badge: "Popular",
  },
  {
    id: "taxi",
    name: "Taxi",
    tagline: "Comfortable city sedan",
    seats: "4",
    etaFactor: 1,
  },
  {
    id: "suv",
    name: "SUV",
    tagline: "Extra space for groups & luggage",
    seats: "6",
    etaFactor: 1.04,
  },
];

const PARCEL_TYPES = ["document", "food", "clothing", "electronics", "other"];
const PARCEL_SIZES = ["small", "medium", "large"];

function parseRouteDurationSec(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const raw = String(value || "").trim();
  const secMatch = /^(\d+(?:\.\d+)?)s?$/i.exec(raw);
  return secMatch ? Math.round(Number(secMatch[1])) : 0;
}

function rideStepIndex(status?: string): number {
  switch (status) {
    case "requested":
    case "searching":
    case "driver_notified":
    case "search_decision":
      return 0;
    case "price_proposed":
      return 1;
    case "accepted":
    case "driver_en_route":
    case "driver_arrived":
      return 2;
    case "in_progress":
      return 3;
    default:
      return 0;
  }
}

const QUOTE_CHANGED = new Set(["QUOTE_EXPIRED", "QUOTE_MISMATCH", "INVALID_QUOTE"]);

/** "3:42 PM" for a server time, moved onto this browser's clock. */
export function localClock(at: number, serverNow?: number) {
  const local = Date.now() + (at - (serverNow ?? Date.now()));
  return new Date(local).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

/** "Driver arrives in about 4 min" while the driver comes, then the arrival time. */
export function rideEtaText(ride: Row | null | undefined) {
  const eta = ride?.eta;
  if (!eta) return null;
  if (eta.pickupSeconds != null && ["accepted", "driver_en_route"].includes(ride!.status)) {
    const minutes = Math.ceil(eta.pickupSeconds / 60);
    return minutes <= 1 ? "Your driver is about a minute away" : `Driver arrives in about ${minutes} min`;
  }
  if (eta.arrivalAt && ride!.status === "in_progress") return `You arrive around ${localClock(eta.arrivalAt, ride!.serverNow)}`;
  return null;
}

function rideStatusHeadline(status?: string, driverName?: string): {
  title: string;
  subtitle: string;
} {
  switch (status) {
    case "scheduled":
      return {
        title: "Trip scheduled",
        subtitle: "We start finding a driver 10 minutes before pickup",
      };
    case "requested":
    case "searching":
      return {
        title: "Looking for your driver",
        subtitle: "Checking nearby verified drivers around your pickup",
      };
    case "driver_notified":
      return {
        title: "Contacting nearby drivers",
        subtitle: "Waiting for a driver to accept your ride",
      };
    case "search_decision":
      return {
        title: "No driver responded yet",
        subtitle: "Would you like us to keep searching nearby?",
      };
    case "price_proposed":
      return {
        title: "Driver fare offer received",
        subtitle: "Review the proposed price before confirming your ride",
      };
    case "accepted":
      return {
        title: `${driverName || "Your driver"} confirmed`,
        subtitle: "Getting ready to head toward your pickup point",
      };
    case "driver_en_route":
      return {
        title: `${driverName || "Your driver"} is on the way`,
        subtitle: "Track their live position on the map",
      };
    case "driver_arrived":
      return {
        title: `${driverName || "Your driver"} has arrived`,
        subtitle: "Meet your driver at the pickup pin",
      };
    case "in_progress":
      return {
        title: "On your way",
        subtitle: "Enjoy a smooth trip with Aura Rides",
      };
    default:
      return {
        title: label(status || "Active ride"),
        subtitle: "Live trip updates",
      };
  }
}

function VehicleIcon({ id, size = 22 }: { id: string; size?: number }) {
  if (id === "motorbike") return <Bike size={size} />;
  if (id === "kekeh")
    return <KekehIcon className="h-[22px] w-[22px]" />;
  return <Car size={size} />;
}

const RATED_KEY = "aura-rated-rides";
function ratedRideIds(): string[] {
  try {
    const ids = JSON.parse(localStorage.getItem(RATED_KEY) || "[]");
    return Array.isArray(ids) ? ids : [];
  } catch {
    return [];
  }
}
function rememberRated(id: string) {
  try {
    localStorage.setItem(RATED_KEY, JSON.stringify([...ratedRideIds(), id].slice(-30)));
  } catch {
    /* private mode: the prompt just shows again */
  }
}

export function Rides() {
  const { user } = useAuth();
  const { requireLogin, confirm, toast } = usePlatform(),
    tr = useT(),
    lang = useLang(),
    mine = useRemote("/v1/rides", undefined, 3000),
    savedPlaces = useRemote(user ? "/v1/places/saved" : null),
    [pickup, setPickup] = useState<Row | null>(null),
    [destination, setDestination] = useState<Row | null>(null),
    [choosing, setChoosing] = useState(""),
    [vehicle, setVehicle] = useState<"motorbike" | "kekeh" | "taxi" | "suv">(
      "kekeh",
    ),
    [requestType, setRequestType] = useState<"passenger" | "delivery">(
      "passenger",
    ),
    [parcelType, setParcelType] = useState("document"),
    [parcelSize, setParcelSize] = useState("small"),
    [preview, setPreview] = useState<Row | null>(null),
    [previewLoading, setPreviewLoading] = useState(false),
    [quote, setQuote] = useState<Row | null>(null),
    [quoteError, setQuoteError] = useState<string | null>(null),
    [quoteNonce, setQuoteNonce] = useState(0),
    [locatingPickup, setLocatingPickup] = useState(false),
    [error, setError] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [now, setNow] = useState(Date.now()),
    [ratedRides, setRatedRides] = useState<string[]>(ratedRideIds),
    // A trip booked ahead: 20 minutes to 7 days from now.
    [scheduledFor, setScheduledFor] = useState<number | null>(null),
    [cancelling, setCancelling] = useState<string | null>(null);
  const key = useRef(crypto.randomUUID());
  const autoLocated = useRef(false);

  const navigation = useRemote(
    mine.data?.active?.driverId
      ? `/v1/rides/${mine.data.active.id}/navigation`
      : null,
    {},
    15000,
  );
  const nearby = useRemote(
    mine.data?.active && !mine.data.active.driverId ? "/v1/rides/nearby" : null,
    { rideId: mine.data?.active?.id },
    4000,
  );

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (quote && now >= quote.expiresLocal) {
      setQuote(null);
      setQuoteNonce((n) => n + 1);
    }
  }, [now, quote]);

  const ride = mine.data?.active,
    active =
      ride && !["completed", "cancelled", "expired", "scheduled"].includes(ride.status);
  // Scheduled trips wait in a list until matching starts; they are not the active ride.
  const upcoming = ((mine.data?.rides || []) as Row[])
    .filter((r) => r.status === "scheduled")
    .sort((a, b) => Number(a.scheduledFor) - Number(b.scheduledFor));
  const cancelUpcoming = async (trip: Row) => {
    if (!(await confirm(tr("rides.cancelAsk"), tr("rides.cancelBody"), tr("rides.cancelTrip")))) return;
    setCancelling(trip.id);
    setError(null);
    try {
      await command(`/v1/rides/${trip.id}/action`, { action: "cancel", expectedVersion: trip.version });
      toast(tr("rides.cancelled"));
      mine.reload();
    } catch (e) {
      setError(friendly(e));
    } finally {
      setCancelling(null);
    }
  };
  // The latest trip, once completed with a driver, can be rated for 30 days.
  const latest = ((mine.data?.rides || []) as Row[])[0],
    toRate =
      !active &&
      latest?.status === "completed" &&
      latest.driverId &&
      !ratedRides.includes(latest.id) &&
      Date.now() - Number(latest.updatedAt || 0) < 30 * 86400000
        ? latest
        : null;

  // Auto-detect user's current location as initial Pickup (Bolt / Uber style)
  const detectPickupGps = () => {
    if (!navigator.geolocation) return;
    setLocatingPickup(true);
    navigator.geolocation.getCurrentPosition(
      async (fix) => {
        const coords = {
          lat: fix.coords.latitude,
          lng: fix.coords.longitude,
        };
        let address = "Current location";
        try {
          const gmaps = (window as any).google?.maps;
          if (gmaps?.Geocoder) {
            const geo = await new gmaps.Geocoder().geocode({ location: coords });
            if (geo?.results?.[0]?.formatted_address) {
              address = geo.results[0].formatted_address;
            }
          } else {
            const rev = await command("/v1/maps/reverse", coords, undefined, false);
            if (rev?.address) address = rev.address;
          }
        } catch {}
        setPickup({ address, coords });
        setPreview(null);
        key.current = crypto.randomUUID();
        setLocatingPickup(false);
      },
      () => {
        setLocatingPickup(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  };

  useEffect(() => {
    if (autoLocated.current || active || pickup) return;
    autoLocated.current = true;
    detectPickupGps();
  }, [active]);

  // Automatically compute live route preview whenever pickup + destination are set
  useEffect(() => {
    if (active || !pickup?.coords || !destination?.coords) {
      setPreview(null);
      setPreviewLoading(false);
      return;
    }
    let alive = true;
    setPreviewLoading(true);
    setQuote(null);
    setQuoteError(null);
    void (async () => {
      try {
        if (user) {
          const r = await command("/v1/rides/quote", {
            pickupAddress: pickup.address,
            destinationAddress: destination.address,
            pickupCoords: pickup.coords,
            destinationCoords: destination.coords,
            vehicleType: vehicle,
            requestType,
            ...(requestType === "delivery" ? { parcelType, parcelSize } : {}),
          });
          const q = r?.quote;
          if (alive && q) {
            const serverNow = Number(q.serverNow) || Date.now();
            setQuote({ ...q, expiresLocal: Date.now() + (q.expiresAt - serverNow) });
            if (q.route) setPreview(q.route);
            setPreviewLoading(false);
            return;
          }
        }
      } catch (e) {
        if (alive) setQuoteError(friendly(e));
      }
      // Instant Google Routes API v2 visual preview (works for guests & fallback)
      try {
        const gRoute = await fetchGoogleRouteV2(
          pickup.coords,
          destination.coords,
          "DRIVE",
        );
        if (alive && gRoute) {
          setPreview({
            distanceMeters: gRoute.distanceMeters,
            duration: `${gRoute.durationSec}s`,
            polyline: { encodedPolyline: gRoute.polyline },
          });
        }
      } catch {}
      if (alive) setPreviewLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [
    active,
    user?.uid,
    vehicle,
    requestType,
    parcelType,
    parcelSize,
    quoteNonce,
    pickup?.coords?.lat,
    pickup?.coords?.lng,
    destination?.coords?.lat,
    destination?.coords?.lng,
  ]);

  const candidates = nearby.data?.vehicles || [];
  const pickupPin = active ? ride.pickupCoords : pickup?.coords;
  const destPin = active ? ride.destinationCoords : destination?.coords;
  const markers: Row[] = [
    ...(pickupPin && Number.isFinite(pickupPin.lat)
      ? [
          {
            id: "pickup",
            name: active ? ride.pickupAddress : pickup?.address || "Pickup",
            coords: pickupPin,
            type: "origin",
          },
        ]
      : []),
    ...(destPin && Number.isFinite(destPin.lat)
      ? [
          {
            id: "destination",
            name: active
              ? ride.destinationAddress
              : destination?.address || "Destination",
            coords: destPin,
            type: "destination",
          },
        ]
      : []),
    ...(ride?.driverLocation && Number.isFinite(ride.driverLocation.lat)
      ? [
          {
            id: "driver-live",
            name: ride.driverProfile?.name || "Your driver",
            coords: ride.driverLocation,
            type: ride.vehicleType === "kekeh" ? "kekeh" : "driver",
          },
        ]
      : candidates
          .filter((c: Row) => Number.isFinite(c.lat))
          .map((c: Row) => ({
            id: c.uid || c.id,
            name: c.name || "Nearby driver",
            coords: { lat: c.lat, lng: c.lng },
            type: c.vehicleType === "kekeh" ? "kekeh" : "driver",
          }))),
  ];

  const activeRouteData = active
    ? navigation.data?.route || ride.route
    : preview;
  const routePolyline = activeRouteData?.polyline?.encodedPolyline;
  const baseDurationSec = parseRouteDurationSec(activeRouteData?.duration);
  const routeDistanceMeters = Number(activeRouteData?.distanceMeters || 0);
  const selectedVehicle =
    VEHICLE_OPTIONS.find((v) => v.id === vehicle) || VEHICLE_OPTIONS[1];
  const selectedEtaSec = baseDurationSec
    ? Math.max(60, Math.round(baseDurationSec * selectedVehicle.etaFactor))
    : 0;

  const action = async (actName: string) => {
    setBusy(true);
    setError(null);
    try {
      await command(`/v1/rides/${ride.id}/action`, {
        action: actName,
        expectedVersion: ride.version,
      });
      mine.reload();
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };

  const requestRide = async () => {
    if (!pickup || !destination || busy) return;
    if (!(await requireLogin())) return;
    // Signing in fetches the fare; the rider books once they have seen it.
    if (!quote) return;
    setBusy(true);
    setError(null);
    try {
      await command(
        "/v1/rides",
        {
          quoteId: quote.id,
          pickupAddress: pickup.address,
          destinationAddress: destination.address,
          pickupCoords: pickup.coords,
          destinationCoords: destination.coords,
          vehicleType: vehicle,
          requestType,
          ...(requestType === "delivery" ? { parcelType, parcelSize } : {}),
          ...(scheduledFor ? { scheduledFor } : {}),
        },
        key.current,
      );
      mine.reload();
      key.current = crypto.randomUUID();
      if (scheduledFor) {
        toast(tr("rides.scheduledToast"));
        setScheduledFor(null);
        setQuote(null);
        setQuoteNonce((n) => n + 1);
      }
    } catch (e: any) {
      if (e?.code === "INVALID_SCHEDULE") setError(tr("when.invalidRide"));
      else if (QUOTE_CHANGED.has(e?.code)) {
        key.current = crypto.randomUUID();
        setQuote(null);
        setQuoteNonce((n) => n + 1);
        setError("The fare changed. Check the new fare, then book.");
      } else setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };

  const swapLocations = () => {
    if (!pickup && !destination) return;
    const oldPickup = pickup;
    setPickup(destination);
    setDestination(oldPickup);
    setPreview(null);
    key.current = crypto.randomUUID();
  };

  const statusInfo = active
    ? rideStatusHeadline(ride.status, ride.driverProfile?.name)
    : null;
  const currentStep = active ? rideStepIndex(ride.status) : 0;
  const remainingMins = active
    ? Math.max(0, Math.ceil((ride.expiresAt - now) / 60000))
    : 0;
  const vehicleDetails = ride?.driverProfile?.vehicleDetails || {};
  const plate = vehicleDetails.plate;
  const vehicleDesc = [
    vehicleDetails.color,
    vehicleDetails.make,
    vehicleDetails.model,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <section className="a-page a-rides-page">
      <div className="a-rides-split">
        {/* Live Map Stage (Top on mobile, Right full-height on desktop) */}
        <div className="a-rides-map-col">
          <div className="a-rides-map-frame">
            <SmallMap
              markers={markers}
              route={routePolyline}
              routeColor="#00a859"
              defaultCenter={MONROVIA_CENTER}
              defaultZoom={13}
              height={580}
            />
            {(routeDistanceMeters > 0 || active || previewLoading) && (
              <div className="a-rides-map-hud">
                {active ? (
                  <span className="a-rides-hud-pill live">
                    <i aria-hidden="true" />
                    {statusText(lang, ride.status)}
                  </span>
                ) : previewLoading ? (
                  <span className="a-rides-hud-pill">
                    <LoaderCircle size={14} className="spin" />
                    Calculating route…
                  </span>
                ) : null}
                {routeDistanceMeters > 0 && (
                  <span className="a-rides-hud-pill strong">
                    <Clock size={14} />
                    {formatDuration(selectedEtaSec || baseDurationSec)} ·{" "}
                    {formatDistance(routeDistanceMeters)}
                  </span>
                )}
              </div>
            )}
            {!active && (
              <button
                type="button"
                className="a-rides-gps-fab"
                aria-label="Center pickup on my current location"
                title="Use my current location"
                disabled={locatingPickup}
                onClick={detectPickupGps}
              >
                {locatingPickup ? (
                  <LoaderCircle size={18} className="spin" />
                ) : (
                  <LocateFixed size={18} />
                )}
              </button>
            )}
          </div>
        </div>

        {/* Bolt / Uber Control Sheet (Bottom sheet on mobile, Left panel on desktop) */}
        <div className="a-rides-sheet-col">
          <div className="a-rides-sheet">
            <div className="a-rides-grab" aria-hidden="true" />
            <Notice error={error || mine.error} retry={mine.reload} />
            {upcoming.length > 0 && (
              <section className="a-upcoming" aria-labelledby="upcoming-trips">
                <h2 id="upcoming-trips">{tr("rides.upcoming")}</h2>
                <ul>
                  {upcoming.map((trip) => (
                    <li key={trip.id}>
                      <span>
                        <strong>
                          {scheduleWhen(Number(trip.scheduledFor), lang)} · {statusText(lang, trip.status)}
                        </strong>
                        {trip.pickupAddress} → {trip.destinationAddress}
                      </span>
                      <Button
                        secondary
                        disabled={cancelling === trip.id}
                        aria-label={`${tr("rides.cancelTrip")}: ${trip.pickupAddress} → ${trip.destinationAddress}`}
                        onClick={() => void cancelUpcoming(trip)}
                      >
                        {tr("rides.cancelTrip")}
                      </Button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {active ? (
              <div className="a-rides-active">
                <div className="a-rides-active-head">
                  <span className="a-rides-live-kicker">
                    <Sparkles size={13} /> AURA RIDE LIVE
                  </span>
                  <h1>{statusInfo?.title}</h1>
                  <p>{statusInfo?.subtitle}</p>
                  {rideEtaText(ride) && (
                    <p className="a-fare-eta" data-testid="ride-eta">
                      <Clock size={15} /> {rideEtaText(ride)}
                    </p>
                  )}
                </div>

                {/* 4-step live trip progress */}
                <div className="a-rides-progress" aria-label="Ride progress">
                  {["Matching", "Offer", "Pickup", "In trip"].map((step, i) => (
                    <div
                      key={step}
                      className={`a-rides-step${i < currentStep ? " done" : i === currentStep ? " current" : ""}`}
                    >
                      <span className="a-rides-step-bar" />
                      <small>{step}</small>
                    </div>
                  ))}
                </div>

                {/* Route A -> B summary */}
                <div className="a-rides-route-card">
                  <div className="a-rides-route-rails" aria-hidden="true">
                    <span className="dot pickup" />
                    <span className="line" />
                    <span className="dot dest" />
                  </div>
                  <div className="a-rides-route-copy">
                    <div>
                      <small>PICKUP</small>
                      <strong>{ride.pickupAddress}</strong>
                    </div>
                    <div>
                      <small>DESTINATION</small>
                      <strong>{ride.destinationAddress}</strong>
                    </div>
                  </div>
                </div>

                {/* Searching state */}
                {["requested", "searching", "driver_notified"].includes(
                  ride.status,
                ) && (
                  <div className="a-rides-radar-box">
                    <div className="a-rides-radar" aria-hidden="true">
                      <span />
                      <span />
                      <VehicleIcon id={ride.vehicleType || vehicle} size={24} />
                    </div>
                    <div className="a-rides-radar-copy">
                      <strong>
                        {candidates.length
                          ? `Reaching ${candidates.length} nearby ${candidates.length === 1 ? "driver" : "drivers"}…`
                          : "Searching for nearby drivers…"}
                      </strong>
                      <small>
                        Search window: {remainingMins} min remaining ·{" "}
                        {label(ride.vehicleType || vehicle)}
                      </small>
                    </div>
                  </div>
                )}

                {/* Search decision state */}
                {ride.status === "search_decision" && (
                  <div className="a-rides-offer-card">
                    <h3>No driver has responded yet</h3>
                    <p>Traffic may be busy nearby. Keep looking for a driver?</p>
                    <Button
                      className="a-rides-primary-btn"
                      disabled={busy}
                      onClick={() => action("keep_searching")}
                    >
                      Keep searching
                    </Button>
                  </div>
                )}

                {/* Driver Fare Proposal Card (Uber / inDrive / Bolt bidding) */}
                {ride.status === "price_proposed" && (
                  <div className="a-rides-offer-card highlight">
                    <span className="a-rides-offer-kicker">
                      DRIVER FARE OFFER
                    </span>
                    <div className="a-rides-offer-price">
                      <strong>{money(ride.proposedPriceMinor / 100)}</strong>
                      <span>proposed by {ride.proposedDriverName}</span>
                    </div>
                    <div className="a-rides-offer-actions">
                      <Button
                        className="a-rides-primary-btn"
                        disabled={busy}
                        onClick={() => action("confirm")}
                      >
                        <CheckCircle2 size={18} />
                        Confirm price
                      </Button>
                      <Button
                        secondary
                        disabled={busy}
                        onClick={() => action("decline_price")}
                      >
                        Find another driver
                      </Button>
                    </div>
                  </div>
                )}

                {/* Assigned Driver Profile Card */}
                {ride.driverProfile && (
                  <div className="a-rides-driver-card">
                    <div className="a-rides-driver-top">
                      <Photo
                        src={ride.driverProfile.photoUrl}
                        alt={ride.driverProfile.name}
                        className="a-rides-driver-avatar"
                      />
                      <div className="a-rides-driver-info">
                        <strong>{ride.driverProfile.name}</strong>
                        {vehicleDesc && <span>{vehicleDesc}</span>}
                        {plate && <b className="a-rides-plate">{plate}</b>}
                      </div>
                      {(ride.agreedPriceMinor ||
                        ride.quotedFareMinor ||
                        ride.proposedPriceMinor) && (
                        <div className="a-rides-fare-pill">
                          <small>Fare</small>
                          <strong>
                            {money(
                              (ride.agreedPriceMinor ||
                                ride.quotedFareMinor ||
                                ride.proposedPriceMinor) / 100,
                            )}
                          </strong>
                        </div>
                      )}
                    </div>
                    {ride.driverProfile.phone && (
                      <a
                        className="a-button a-rides-primary-btn"
                        href={`tel:${ride.driverProfile.phone}`}
                      >
                        <Phone size={17} />
                        Call {ride.driverProfile.name}
                      </a>
                    )}
                  </div>
                )}

                {/* Nearby candidate drivers while matching */}
                {!ride.driverId && candidates.length > 0 && (
                  <div className="a-rides-candidates">
                    <small>NEARBY DRIVERS</small>
                    {candidates.slice(0, 5).map((c: Row) => (
                      <div className="a-rides-cand-row" key={c.uid || c.id}>
                        <Photo
                          src={c.photoUrl}
                          alt={c.name || "Driver"}
                          className="a-rides-cand-avatar"
                        />
                        <div className="a-rides-cand-copy">
                          <strong>{c.name}</strong>
                          <small>{label(c.vehicleType)}</small>
                        </div>
                        <span className="a-rides-cand-dist">
                          {c.distanceMeters
                            ? `${(c.distanceMeters / 1000).toFixed(1)} km`
                            : "Nearby"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <RideSafety ride={ride} />

                <Button
                  secondary
                  className="a-rides-cancel-btn"
                  disabled={busy}
                  onClick={() => action("cancel")}
                >
                  Cancel ride
                </Button>
              </div>
            ) : (
              <div className="a-rides-booking">
                {toRate && (
                  <RateDriver
                    ride={toRate}
                    onDone={() => {
                      rememberRated(toRate.id);
                      setRatedRides((r) => [...r, toRate.id]);
                    }}
                    onSkip={() => {
                      rememberRated(toRate.id);
                      setRatedRides((r) => [...r, toRate.id]);
                    }}
                  />
                )}
                {/* Bolt / Uber segmented Ride vs Send Parcel switcher */}
                <div className="a-rides-mode-switch" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={requestType === "passenger"}
                    className={requestType === "passenger" ? "active" : ""}
                    onClick={() => setRequestType("passenger")}
                  >
                    <Car size={16} />
                    Ride
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={requestType === "delivery"}
                    className={requestType === "delivery" ? "active" : ""}
                    onClick={() => setRequestType("delivery")}
                  >
                    <Package size={16} />
                    Send parcel
                  </button>
                </div>

                <div className="a-rides-head">
                  <h1>
                    {requestType === "delivery"
                      ? "Send a package"
                      : "Where to?"}
                  </h1>
                  <p>
                    Pick your route and vehicle. You see the fare before you
                    book.
                  </p>
                </div>

                {/* Connected A -> B Route Selector with Swap */}
                <div className="a-rides-inputs">
                  <div className="a-rides-route-rails" aria-hidden="true">
                    <span className="dot pickup" />
                    <span className="line" />
                    <span className="dot dest" />
                  </div>
                  <div className="a-rides-input-fields">
                    <button
                      type="button"
                      className={`a-rides-loc-btn${pickup ? " filled" : ""}`}
                      onClick={() => setChoosing("pickup")}
                    >
                      <small>Pickup</small>
                      <span>
                        {locatingPickup && !pickup
                          ? "Detecting current location…"
                          : pickup?.address || "Where from?"}
                      </span>
                    </button>
                    <button
                      type="button"
                      className={`a-rides-loc-btn${destination ? " filled" : " prompt"}`}
                      onClick={() => setChoosing("destination")}
                    >
                      <small>Destination</small>
                      <span>{destination?.address || "Where to?"}</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    className="a-rides-swap-btn"
                    aria-label="Swap pickup and destination"
                    title="Swap pickup and destination"
                    disabled={!pickup && !destination}
                    onClick={swapLocations}
                  >
                    <ArrowUpDown size={16} />
                  </button>
                </div>

                {/* Saved Places quick-pick chips (real user data) */}
                {!destination && (savedPlaces.data?.places || []).length > 0 && (
                  <div className="a-rides-saved-row" aria-label="Saved places">
                    {(savedPlaces.data.places as Row[]).slice(0, 4).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className="a-rides-saved-chip"
                        onClick={() => {
                          setDestination({ address: p.label, coords: p.coords });
                          setPreview(null);
                          key.current = crypto.randomUUID();
                        }}
                      >
                        <MapPin size={13} />
                        {p.label}
                      </button>
                    ))}
                  </div>
                )}

                {/* Parcel options when Send parcel is selected */}
                {requestType === "delivery" && (
                  <div className="a-rides-parcel-box">
                    <div className="a-rides-parcel-group">
                      <small>Parcel type</small>
                      <div className="a-rides-pills">
                        {PARCEL_TYPES.map((t) => (
                          <button
                            key={t}
                            type="button"
                            className={parcelType === t ? "active" : ""}
                            onClick={() => setParcelType(t)}
                          >
                            {label(t)}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="a-rides-parcel-group">
                      <small>Parcel size</small>
                      <div className="a-rides-pills">
                        {PARCEL_SIZES.map((s) => (
                          <button
                            key={s}
                            type="button"
                            className={parcelSize === s ? "active" : ""}
                            onClick={() => setParcelSize(s)}
                          >
                            {label(s)}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Bolt / Uber Visual Vehicle Class Selector */}
                <div
                  className="a-rides-vehicles"
                  role="radiogroup"
                  aria-label="Choose a vehicle"
                >
                  {VEHICLE_OPTIONS.map((v) => {
                    const selected = vehicle === v.id;
                    const eta = baseDurationSec
                      ? formatDuration(
                          Math.max(60, Math.round(baseDurationSec * v.etaFactor)),
                        )
                      : null;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        className={`a-rides-vehicle${selected ? " active" : ""}`}
                        onClick={() => setVehicle(v.id)}
                      >
                        <span className="a-rides-vehicle-icon">
                          <VehicleIcon id={v.id} size={22} />
                        </span>
                        <div className="a-rides-vehicle-copy">
                          <div className="a-rides-vehicle-name">
                            <strong>{v.name}</strong>
                            <span className="a-rides-seats">
                              <Users size={11} /> {v.seats}
                            </span>
                            {v.badge && (
                              <span className="a-rides-vbadge">{v.badge}</span>
                            )}
                          </div>
                          <small>{v.tagline}</small>
                        </div>
                        <div className="a-rides-vehicle-meta">
                          <strong>
                            {selected && quote
                              ? money(quote.fareMinor / 100)
                              : eta || "Upfront fare"}
                          </strong>
                          <small>
                            {selected && quote
                              ? eta || "Fare"
                              : eta
                                ? routeDistanceMeters
                                  ? formatDistance(routeDistanceMeters)
                                  : "Trip ETA"
                                : "Shown before you book"}
                          </small>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <SchedulePicker
                  value={scheduledFor}
                  onChange={(at) => {
                    setScheduledFor(at);
                    key.current = crypto.randomUUID();
                  }}
                  minMinutes={20}
                  nowLabel="when.rideNow"
                  disabled={busy}
                />

                {pickup && destination && user && (
                  <FareCard
                    quote={quote}
                    loading={previewLoading}
                    error={quoteError}
                    vehicleName={selectedVehicle.name}
                    onRetry={() => setQuoteNonce((n) => n + 1)}
                  />
                )}

                {/* Primary Bolt-style Request CTA */}
                <div className="a-rides-submit-wrap">
                  <Button
                    className="a-rides-primary-btn"
                    disabled={
                      busy || !pickup || !destination || (!!user && !quote)
                    }
                    onClick={() => void requestRide()}
                  >
                    {busy
                      ? "Sending request…"
                      : !pickup || !destination
                        ? "Choose pickup & destination"
                        : !user
                          ? "Sign in to see your fare"
                          : !quote
                            ? previewLoading
                              ? "Getting your fare…"
                              : "Fare unavailable"
                            : `${scheduledFor ? tr("when.schedule") : requestType === "delivery" ? "Send with" : "Book"} ${selectedVehicle.name} · ${money(quote.fareMinor / 100)}`}
                  </Button>
                  <div className="a-rides-trust">
                    <ShieldCheck size={14} />
                    <span>
                      The fare shown is what you pay. It is held for 5 minutes.
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {choosing && (
        <LocationDialog
          title={choosing === "pickup" ? "Your pickup" : "Your destination"}
          initial={choosing === "pickup" ? pickup || undefined : destination || undefined}
          autoLocate={choosing === "pickup" && !pickup}
          onClose={() => setChoosing("")}
          onChoose={(v) => {
            if (choosing === "pickup") setPickup(v);
            else setDestination(v);
            setPreview(null);
            key.current = crypto.randomUUID();
            setChoosing("");
          }}
        />
      )}
    </section>
  );
}
export function Driver() {
  const delivery = new URLSearchParams(location.search).get("mode") !== "rides",
    base = delivery ? "/v1/delivery-driver" : "/v1/ride-driver",
    state = useRemote(base, undefined, 4000),
    [vehicle, setVehicle] = useState("taxi"),
    [contactPhone, setContactPhone] = useState(""),
    [vehicleDetails, setVehicleDetails] = useState<Row>({
      make: "",
      model: "",
      color: "",
      plate: "",
    }),
    [price, setPrice] = useState(""),
    [pin, setPin] = useState(""),
    [error, setError] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [tracking, setTracking] = useState(false);
  const watch = useRef<number | null>(null),
    assigned = useRef<string | null>(null);
  useEffect(() => {
    assigned.current = state.data?.presence?.activeOrderId || null;
  }, [state.data]);
  useEffect(
    () => () => {
      if (watch.current !== null)
        navigator.geolocation.clearWatch(watch.current);
    },
    [],
  );
  useEffect(() => {
    if (state.data?.presence?.vehicleType) {
      setVehicle(state.data.presence.vehicleType);
      setContactPhone(state.data.presence.phone || "");
      setVehicleDetails(state.data.presence.vehicleDetails || {});
    }
  }, [!!state.data]);
  const presence = async (status: string) => {
    setBusy(true);
    setError(null);
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
    setTracking(false);
    const send = async (fix?: GeolocationPosition) => {
      const location = fix
        ? {
            lat: fix.coords.latitude,
            lng: fix.coords.longitude,
            accuracy: fix.coords.accuracy,
            capturedAt: fix.timestamp,
            mocked: false,
          }
        : undefined;
      await command(
        base + "/presence",
        delivery
          ? { status, location }
          : {
              online: status !== "offline",
              available: status === "available",
              vehicleType: vehicle,
              contactPhone,
              vehicleDetails,
              location,
            },
      );
      if (delivery && assigned.current && location)
        await command(`/v1/orders/${assigned.current}/location`, location);
    };
    try {
      if (status === "offline") await send();
      else {
        if (!navigator.geolocation)
          throw new Error("This browser does not support location.");
        await new Promise<void>((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(
            (f) => {
              send(f).then(resolve, reject);
            },
            () => reject(new Error("Allow precise location to go online.")),
            { enableHighAccuracy: true, timeout: 15000 },
          ),
        );
        let last = Date.now();
        watch.current = navigator.geolocation.watchPosition(
          (f) => {
            if (Date.now() - last < 10000) return;
            last = Date.now();
            void send(f).catch((e) => setError(friendly(e)));
          },
          () => setError("Location sharing stopped. Check your permissions."),
          { enableHighAccuracy: true, maximumAge: 5000 },
        );
        setTracking(true);
      }
      state.reload();
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };
  const ride = state.data?.ride;
  const act = async (path: string, body: Row) => {
    setBusy(true);
    setError(null);
    try {
      await command(path, body);
      setPin("");
      state.reload();
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };
  const needsPin = !!ride?.codeRequired && ride?.status === "driver_arrived";
  return (
    <section className="a-page narrow">
      <h1>{delivery ? "Your delivery workspace" : "Your driver workspace"}</h1>
      <p>
        {tracking
          ? "Sharing your location while this page is open."
          : "Keep this page open while accepting work. Go online with a fresh GPS fix."}
      </p>
      <Notice error={error || state.error} retry={state.reload} />
      <div className="a-card">
        <h2>
          {label(
            state.data?.presence?.status ||
              (state.data?.presence?.online ? "Online" : "Offline"),
          )}
        </h2>
        {!delivery && (
          <>
            <Select
              label="Vehicle"
              value={vehicle}
              onChange={setVehicle}
              options={["motorbike", "kekeh", "taxi", "suv"]}
            />
            <Field label="Driver contact phone (+231...)">
              <input
                type="tel"
                maxLength={25}
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
              />
            </Field>
            <div className="a-two">
              {["make", "model", "color", "plate"].map((k) => (
                <Field key={k} label={label(k)}>
                  <input
                    maxLength={40}
                    value={vehicleDetails[k] || ""}
                    onChange={(e) =>
                      setVehicleDetails({
                        ...vehicleDetails,
                        [k]: e.target.value,
                      })
                    }
                  />
                </Field>
              ))}
            </div>
          </>
        )}
        <div className="a-row" style={{ gap: 12, flexWrap: "wrap" }}>
          {["available", "busy", "offline"].map((s) => (
            <Button
              key={s}
              disabled={busy}
              secondary={s !== "available"}
              onClick={() => presence(s)}
            >
              {label(s)}
            </Button>
          ))}
        </div>
      </div>
      {ride && (
        <div className="a-card">
          <h2>{label(ride.status)}</h2>
          <p>
            {ride.pickupAddress} → {ride.destinationAddress}
          </p>
          {["accepted", "driver_en_route", "driver_arrived"].includes(ride.status) && (
            <NavLinks to={ride.pickupCoords} place="pickup" />
          )}
          {ride.status === "in_progress" && <NavLinks to={ride.destinationCoords} place="destination" />}
          {ride.status === "driver_notified" &&
          Number.isInteger(ride.quotedFareMinor) ? (
            <>
              <p className="a-fare-offer" data-testid="offer-fare">
                Trip fare <strong>{money(ride.quotedFareMinor / 100)}</strong>
                <small>
                  {formatDistance(Number(ride.distanceMeters) || 0)}
                  {ride.tripSeconds
                    ? ` · about ${Math.ceil(ride.tripSeconds / 60)} min`
                    : ""}
                </small>
              </p>
              <Button
                disabled={busy}
                onClick={() =>
                  act(`/v1/rides/${ride.id}/respond`, {
                    action: "accept",
                    expectedVersion: ride.version,
                  })
                }
              >
                Accept ride
              </Button>
              <Button
                secondary
                disabled={busy}
                onClick={() =>
                  act(`/v1/rides/${ride.id}/respond`, {
                    action: "reject",
                    expectedVersion: ride.version,
                  })
                }
              >
                Decline
              </Button>
            </>
          ) : ride.status === "driver_notified" ? (
            <>
              <Field label="Proposed fare (USD), or leave blank for default">
                <input
                  type="number"
                  min=".01"
                  max={1000}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                />
              </Field>
              <Button
                disabled={busy}
                onClick={() =>
                  act(`/v1/rides/${ride.id}/respond`, {
                    action: "propose",
                    expectedVersion: ride.version,
                    ...(price
                      ? { priceMinor: Math.round(Number(price) * 100) }
                      : {}),
                  })
                }
              >
                Accept & propose price
              </Button>
              <Button
                secondary
                disabled={busy}
                onClick={() =>
                  act(`/v1/rides/${ride.id}/respond`, {
                    action: "reject",
                    expectedVersion: ride.version,
                  })
                }
              >
                Decline
              </Button>
            </>
          ) : (
            [
              "accepted",
              "driver_en_route",
              "driver_arrived",
              "in_progress",
            ].includes(ride.status) && (
              <>
              {needsPin && (
                <Field label="Rider's PIN" hint="Ask the rider for the 4-digit PIN on their screen.">
                  <input
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={4}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                  />
                </Field>
              )}
              <Button
                disabled={busy || (needsPin && pin.length !== 4)}
                onClick={() =>
                  act(`/v1/rides/${ride.id}/action`, {
                    ...(needsPin ? { pin } : {}),
                    action: (
                      {
                        accepted: "driver_en_route",
                        driver_en_route: "driver_arrived",
                        driver_arrived: "in_progress",
                        in_progress: "completed",
                      } as Row
                    )[ride.status],
                    expectedVersion: ride.version,
                  })
                }
              >
                {
                  (
                    {
                      accepted: "Head to pickup",
                      driver_en_route: "I have arrived",
                      driver_arrived: "Start trip",
                      in_progress: "Complete ride",
                    } as Row
                  )[ride.status]
                }
              </Button>
              </>
            )
          )}
        </div>
      )}
      {delivery && (
        <DeliveryWork
          state={state.data}
          reload={state.reload}
          act={act}
          busy={busy}
        />
      )}
    </section>
  );
}
function DeliveryWork({
  state,
  reload,
  act,
  busy,
}: {
  state: Row | null;
  reload: () => void;
  act: (p: string, b: Row) => Promise<void>;
  busy: boolean;
}) {
  const orders = useRemote("/v1/orders?scope=driver", undefined, 5000),
    [codes, setCodes] = useState<Record<string, string>>({});
  // Before pickup the courier heads to the business, then to the customer.
  const pickedUp = (o: Row) =>
    o.orderType === "supermarket" ? ["dispatched", "out_for_delivery"].includes(o.fulfillmentStage) : o.status === "en-route";
  // The last step of a delivery needs the customer's 4-digit code.
  const finishing = (o: Row) =>
    !!o.codeRequired &&
    (o.orderType === "supermarket" ? o.fulfillmentStage === "out_for_delivery" : o.status !== "plating");
  return (
    <>
      {state?.offer && (
        <div className="a-card">
          <h2>New delivery request</h2>
          <h3>{state.offer.restaurantName}</h3>
          <p>
            {state.offer.restaurantAddress} to {state.offer.deliveryArea}
          </p>
          <p>
            Pickup {(state.offer.pickupDistanceMeters / 1000).toFixed(1)} km
            away · Delivery fee {money(state.offer.deliveryFee)}
          </p>
          <Button
            disabled={busy}
            onClick={() =>
              act(`/v1/orders/${state.offer.orderId}/delivery-respond`, {
                action: "accept",
                token: state.offer.token,
              })
            }
          >
            Accept delivery
          </Button>
          <Button
            secondary
            disabled={busy}
            onClick={() =>
              act(`/v1/orders/${state.offer.orderId}/delivery-respond`, {
                action: "decline",
                token: state.offer.token,
              })
            }
          >
            Decline
          </Button>
        </div>
      )}
      {(orders.data?.orders || []).map((o: Row) => (
        <div className="a-card" key={o.id}>
          <h3>{o.restaurantName}</h3>
          <p>{o.deliveryAddress}</p>
          <p>{label(o.fulfillmentStage || o.status)}</p>
          {!["completed", "cancelled"].includes(o.status) &&
            (pickedUp(o) ? (
              <NavLinks to={o.deliveryCoords} place="the customer" />
            ) : (
              <NavLinks to={o.restaurantCoords} place={o.restaurantName || "the business"} />
            ))}
          {!["completed", "cancelled"].includes(o.status) && finishing(o) && (
            <Field label="Customer's delivery code" hint="Ask the customer for the 4-digit code on their screen.">
              <input
                inputMode="numeric"
                autoComplete="off"
                maxLength={4}
                value={codes[o.id] || ""}
                onChange={(e) => setCodes({ ...codes, [o.id]: e.target.value.replace(/\D/g, "") })}
              />
            </Field>
          )}
          {!["completed", "cancelled"].includes(o.status) && (
            <Button
              disabled={busy || (finishing(o) && (codes[o.id] || "").length !== 4)}
              onClick={() =>
                act(
                  `/v1/orders/${o.id}/` +
                    (o.orderType === "supermarket"
                      ? "fulfillment"
                      : "transition"),
                  o.orderType === "supermarket"
                    ? {
                        stage: (
                          {
                            ready_for_dispatch: "dispatched",
                            dispatched: "out_for_delivery",
                            out_for_delivery: "delivered",
                          } as Row
                        )[o.fulfillmentStage],
                        expectedVersion: o.version,
                        ...(finishing(o) ? { deliveryCode: codes[o.id] } : {}),
                      }
                    : {
                        status:
                          o.status === "plating" ? "en-route" : "completed",
                        expectedVersion: o.version,
                        ...(finishing(o) ? { deliveryCode: codes[o.id] } : {}),
                      },
                )
              }
            >
              Update delivery progress
            </Button>
          )}
        </div>
      ))}
    </>
  );
}

/** Aura's fare for the trip: price, usual range, pickup and arrival, and why
 * it is higher than usual when it is. */
export function FareCard({
  quote,
  loading,
  error,
  vehicleName,
  onRetry,
}: {
  quote: Row | null;
  loading: boolean;
  error: string | null;
  vehicleName: string;
  onRetry: () => void;
}) {
  if (!quote)
    return (
      <div className="a-fare-card muted" aria-live="polite">
        {loading || !error ? (
          <span>
            <LoaderCircle size={15} className="spin" /> Getting your fare…
          </span>
        ) : (
          <span>
            {error}{" "}
            <button type="button" className="a-fare-retry" onClick={onRetry}>
              Try again
            </button>
          </span>
        )}
      </div>
    );
  const pickupMinutes =
    quote.pickupSeconds == null
      ? null
      : Math.max(1, Math.ceil(quote.pickupSeconds / 60));
  return (
    <div className="a-fare-card" data-testid="fare-card" aria-live="polite">
      <small>{vehicleName} fare</small>
      <strong className="a-fare-amount">{money(quote.fareMinor / 100)}</strong>
      {quote.lowMinor != null && quote.highMinor != null && (
        <small>
          Similar trips cost {money(quote.lowMinor / 100)}–
          {money(quote.highMinor / 100)}
        </small>
      )}
      <div className="a-fare-facts">
        <span>
          <MapPin size={14} />
          {pickupMinutes == null
            ? "No driver close by yet"
            : `Pickup in about ${pickupMinutes} min`}
        </span>
        <span>
          <Clock size={14} />
          {quote.arrivalAt
            ? `Arrive around ${localClock(quote.arrivalAt, quote.serverNow)}`
            : `About ${Math.ceil((quote.tripSeconds || 0) / 60)} min trip`}
        </span>
      </div>
      {(quote.reasons || []).map((r: string) => (
        <p className="a-fare-reason" key={r}>
          <Sparkles size={13} /> {r}
        </p>
      ))}
    </div>
  );
}
