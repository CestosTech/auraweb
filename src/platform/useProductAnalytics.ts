import { useEffect } from "react";
import { command } from "../utils/commandApi";
import { useConsent } from "./consent";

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

// Non-essential: runs only after the visitor accepts analytics in the
// cookie banner (see consent.ts).
export function useProductAnalytics(route: string, uid?: string) {
  const app = appByRoute[route];
  const allowed = useConsent() === "accepted";
  useEffect(() => {
    if (!allowed) return;
    const reportInstall = () => {
      try {
        if (localStorage.getItem("aura_install_reported") === "1") return;
        const installationId = localStorage.getItem("aura_installation_id") || crypto.randomUUID();
        localStorage.setItem("aura_installation_id", installationId);
        void command("/v1/analytics/installs", { installationId }, undefined, false)
          .then(() => localStorage.setItem("aura_install_reported", "1"))
          .catch(() => {});
      } catch {
        // Storage can be disabled. Leave the install uncounted in that browser.
      }
    };
    if (window.matchMedia?.("(display-mode: standalone)").matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true) {
      reportInstall();
    }
    window.addEventListener("appinstalled", reportInstall);
    return () => window.removeEventListener("appinstalled", reportInstall);
  }, [allowed]);

  useEffect(() => {
    if (allowed && uid && app) void command("/v1/analytics/usage", { app }).catch(() => {});
  }, [allowed, app, uid]);

  useEffect(() => {
    if (!allowed || !app) return;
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
  }, [allowed, app]);
}
