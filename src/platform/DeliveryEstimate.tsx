import React from "react";
import { Clock, MapPinOff } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useRemote } from "./hooks";
import { Row, money } from "./model";
import "./fares.css";

/** Fee and time range for one kitchen or shop at the customer's saved
 * address, from `/v1/food/estimates`. Null for guests or while loading. */
export function useDeliveryEstimate(
  merchantId: string | undefined,
  orderType: "food" | "supermarket" = "food",
): Row | null {
  const { user } = useAuth();
  const saved = useRemote(user ? "/v1/me/delivery" : null);
  const coords = saved.data?.details?.coords;
  const ready = !!user && !!merchantId && !saved.loading;
  const estimates = useRemote(
    ready ? "/v1/food/estimates" : null,
    {
      orderType,
      merchantIds: [merchantId],
      ...(coords && Number.isFinite(coords.lat) ? { coords } : {}),
    },
    60000,
  );
  return (merchantId && estimates.data?.estimates?.[merchantId]) || null;
}

/** Delivery pills for a kitchen page: the time range and fee for the saved
 * address, "Delivery from $X" otherwise, or a note when it does not deliver
 * there. Kitchens may set fees by neighbourhood, so a single fee is only a
 * starting price until the address is known. */
export function KitchenDeliveryPills({
  kitchen,
  orderType = "food",
}: {
  kitchen: Row;
  orderType?: "food" | "supermarket";
}) {
  const estimate = useDeliveryEstimate(kitchen.id, orderType);
  if (estimate?.served === false)
    return (
      <span className="a-kitchen-pill neutral" data-testid="delivery-unserved">
        <MapPinOff size={14} />
        Does not deliver to your address
      </span>
    );
  const exact = estimate?.feeMinor ?? null;
  const from =
    exact == null
      ? (estimate?.fromFeeMinor ??
        (Number(kitchen.deliveryFeeUsd) > 0
          ? Math.round(Number(kitchen.deliveryFeeUsd) * 100)
          : null))
      : null;
  return (
    <>
      {estimate?.minMinutes != null && (
        <span className="a-kitchen-pill neutral" data-testid="delivery-time">
          <Clock size={14} />
          Delivery {estimate.minMinutes}–{estimate.maxMinutes} min
        </span>
      )}
      {exact != null ? (
        <span className="a-kitchen-pill neutral" data-testid="delivery-fee">
          Delivery {money(exact / 100)}
          {estimate?.zoneName ? ` to ${estimate.zoneName}` : ""}
        </span>
      ) : from != null && from > 0 ? (
        <span className="a-kitchen-pill neutral" data-testid="delivery-fee">
          Delivery from {money(from / 100)}
        </span>
      ) : null}
    </>
  );
}
