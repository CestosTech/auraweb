// Cookie and storage consent. Essential storage (sign-in, basket, language,
// theme) needs no consent. Non-essential product analytics (usage pings,
// search terms, install counting with a device id) run only after "Accept".
// The choice is kept in localStorage; "Cookie settings" in the footer reopens it.
import { useSyncExternalStore } from "react";

export const CONSENT_KEY = "aura.consent";
export type Consent = "accepted" | "declined" | null;

const listeners = new Set<() => void>();
let reopened = false;

function read(): Consent {
  try {
    const v = localStorage.getItem(CONSENT_KEY);
    return v === "accepted" || v === "declined" ? v : null;
  } catch {
    return null;
  }
}

let current: Consent = read();
const emit = () => listeners.forEach((f) => f());

export const getConsent = () => current;

export function setConsent(value: "accepted" | "declined") {
  current = value;
  reopened = false;
  try {
    localStorage.setItem(CONSENT_KEY, value);
  } catch {
    /* Blocked storage: the choice lasts for this visit only. */
  }
  if (value === "declined") clearAnalyticsStorage();
  emit();
}

/** Remove what the analytics wrote before consent was withdrawn. */
function clearAnalyticsStorage() {
  try {
    localStorage.removeItem("aura_installation_id");
    localStorage.removeItem("aura_install_reported");
  } catch {}
}

export function openConsentSettings() {
  reopened = true;
  emit();
}

const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => listeners.delete(f);
};

export function useConsent(): Consent {
  return useSyncExternalStore(subscribe, getConsent, getConsent);
}

/** True when the banner should be shown: no choice yet, or reopened. */
export function useConsentBannerOpen(): boolean {
  const snapshot = () => current === null || reopened;
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** For tests: re-read storage after it was changed directly. */
export function resetConsentForTests() {
  current = read();
  reopened = false;
  emit();
}
