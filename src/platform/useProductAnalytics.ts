import { useEffect } from "react";
import { command } from "../utils/commandApi";

const appByRoute: Record<string, string> = {
  "": "food",
  food: "food",
  dine: "food",
  groceries: "groceries",
  homes: "homes",
  motors: "motors",
  lifestyle: "shopping",
  services: "services",
  rides: "rides",
  events: "events",
  community: "community",
  live: "live_market",
};

export function useProductAnalytics(route: string, uid?: string) {
  const app = appByRoute[route];
  useEffect(() => {
    if (uid && app) void command("/v1/analytics/usage", { app }).catch(() => {});
  }, [app, uid]);

  useEffect(() => {
    if (!app) return;
    const recordSearch = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || event.repeat || event.isComposing) return;
      const input = event.target;
      if (!(input instanceof HTMLInputElement) || !["search", "text"].includes(input.type)) return;
      if (!input.closest("main") || input.closest('[role="dialog"]')) return;
      const description = input.getAttribute("aria-label") || input.placeholder;
      const query = input.value.trim();
      if (!/^search\b/i.test(description) || query.length < 2) return;
      void command("/v1/analytics/searches", { app, query }, undefined, false).catch(() => {});
    };
    window.addEventListener("keydown", recordSearch);
    return () => window.removeEventListener("keydown", recordSearch);
  }, [app]);
}
