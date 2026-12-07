// Every first path segment the web app knows how to show. Anything else gets
// the Not found page. vercel.json and api/share-meta.ts keep their own copy of
// this list (serverless functions cannot import app code);
// tests/api/pages.test.ts checks that all three agree.
export const SPA_ROUTES = [
  "", // home (shopping)
  "food",
  "groceries",
  "supermarket", // old name for groceries
  "homes",
  "real-estate", // old name for homes
  "motors",
  "lifestyle",
  "services",
  "events",
  "community",
  "live",
  "rides",
  "dine",
  "terms",
  "terms-and-conditions",
  "privacy",
  "privacy-policy",
  "join",
  "payments",
  "earnings",
  // Signed-in areas
  "orders",
  "messages",
  "notifications",
  "portal",
  "admin",
  "driver",
  "live-payments",
  "account",
  "work-profile",
] as const;

const known = new Set<string>(SPA_ROUTES);

/**
 * True when the app has a page for this path (only the first segment counts).
 * Like Vercel's rewrites, the first segment is matched without case.
 */
export function isKnownPath(pathname: string): boolean {
  const first = (String(pathname || "/").split("?")[0].split("/").filter(Boolean)[0] || "").toLowerCase();
  if (first === "index.html") return true;
  return known.has(first);
}

/** "/Groceries/x" -> "/groceries/x", so a mistyped capital still opens the page. */
export function normalizePath(pathname: string): string {
  const match = /^\/([^/?]+)(.*)$/.exec(pathname || "/");
  if (!match) return pathname || "/";
  const lower = match[1].toLowerCase();
  return lower !== match[1] && known.has(lower) ? `/${lower}${match[2]}` : pathname;
}
