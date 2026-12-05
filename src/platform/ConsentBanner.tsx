import React, { useEffect, useRef } from "react";
import { setConsent, useConsentBannerOpen } from "./consent";
import { useT } from "./i18n";

/**
 * Small, non-blocking cookie notice. It is a labelled region (not a modal), so
 * the page stays usable; keyboard users reach it at the end of the page and
 * focus moves to it when it is reopened from "Cookie settings".
 */
export function ConsentBanner() {
  const open = useConsentBannerOpen(),
    tr = useT(),
    ref = useRef<HTMLElement>(null),
    shownOnce = useRef(false);
  useEffect(() => {
    if (!open) return;
    // Move focus only when reopened, not on the very first page load.
    if (shownOnce.current) ref.current?.focus();
    shownOnce.current = true;
  }, [open]);
  if (!open) return null;
  return (
    <section
      ref={ref}
      tabIndex={-1}
      className="a-consent"
      role="region"
      aria-label={tr("consent.label")}
      aria-describedby="aura-consent-body"
    >
      <div className="a-consent-copy">
        <strong>{tr("consent.title")}</strong>
        <p id="aura-consent-body">
          {tr("consent.body")}{" "}
          <a href="/privacy">{tr("consent.policy")}</a>
        </p>
      </div>
      <div className="a-consent-actions">
        <button type="button" className="a-button secondary" onClick={() => setConsent("declined")}>
          {tr("consent.decline")}
        </button>
        <button type="button" className="a-button" onClick={() => setConsent("accepted")}>
          {tr("consent.accept")}
        </button>
      </div>
    </section>
  );
}
