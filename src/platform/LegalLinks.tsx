import React from "react";

// Kept apart from Legal.tsx so the footer does not pull the full policy text
// into the first download.
export function LegalLinks() {
  return (
    <nav aria-label="Legal" className="a-legal-links">
      <a href="/terms">Terms & Conditions</a>
      <a href="/privacy">Privacy Policy</a>
    </nav>
  );
}
