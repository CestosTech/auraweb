// /sitemap.xml (rewritten here by vercel.json): the public pages plus public
// listings, kitchens, supermarkets, services, events and community posts read
// from the Aura API. Each source is capped, and the CDN caches the result for
// an hour, so search engine crawls do not load the API.
//
// Self-contained on purpose (Vercel runs it as its own function).

const DEFAULT_API_BASE = "https://aura-mobile-iota.vercel.app";
const DEFAULT_ORIGIN = "https://auraliberia.com";
const ID = /^[A-Za-z0-9_-]{1,128}$/;
/** Most URLs taken from any one source. */
export const PER_SOURCE_CAP = 500;
/** The whole crawl must finish well inside the function time limit. */
const DEADLINE_MS = 8000;

export const STATIC_PAGES: { path: string; changefreq: string; priority: string }[] = [
  { path: "/", changefreq: "daily", priority: "1.0" },
  { path: "/groceries", changefreq: "daily", priority: "0.9" },
  { path: "/lifestyle", changefreq: "daily", priority: "0.9" },
  { path: "/homes", changefreq: "daily", priority: "0.9" },
  { path: "/motors", changefreq: "daily", priority: "0.9" },
  { path: "/services", changefreq: "daily", priority: "0.9" },
  { path: "/events", changefreq: "daily", priority: "0.8" },
  { path: "/community", changefreq: "daily", priority: "0.7" },
  { path: "/live", changefreq: "daily", priority: "0.6" },
  { path: "/rides", changefreq: "monthly", priority: "0.6" },
  { path: "/terms", changefreq: "yearly", priority: "0.2" },
  { path: "/privacy", changefreq: "yearly", priority: "0.2" },
];

type Row = Record<string, any>;
export type Fetcher = (url: string) => Promise<any | null>;

/** Where to read each kind of public page, and the web address it lives at. */
export const SOURCES: {
  url: string;
  cursor: "pageToken" | "after";
  next: "nextPageToken" | "nextCursor";
  href: (row: Row) => string;
  priority: string;
}[] = [
  { url: "/v1/catalog/restaurants", cursor: "pageToken", next: "nextPageToken", href: (r) => `/food?kitchen=${r.id}`, priority: "0.8" },
  { url: "/v1/catalog/supermarkets", cursor: "pageToken", next: "nextPageToken", href: (r) => `/groceries?business=${r.id}`, priority: "0.8" },
  { url: "/v1/catalog/menu", cursor: "pageToken", next: "nextPageToken", href: (r) => `/food?item=${r.id}`, priority: "0.6" },
  { url: "/v1/catalog/supermarket_items", cursor: "pageToken", next: "nextPageToken", href: (r) => `/groceries?item=${r.id}`, priority: "0.5" },
  { url: "/v1/catalog/properties", cursor: "pageToken", next: "nextPageToken", href: (r) => `/homes?item=${r.id}`, priority: "0.7" },
  { url: "/v1/catalog/motor_listings", cursor: "pageToken", next: "nextPageToken", href: (r) => `/motors?item=${r.id}`, priority: "0.7" },
  { url: "/v1/catalog/lifestyle_items", cursor: "pageToken", next: "nextPageToken", href: (r) => `/lifestyle?item=${r.id}`, priority: "0.6" },
  { url: "/v1/services", cursor: "after", next: "nextCursor", href: (r) => `/services?item=${r.id}`, priority: "0.6" },
  { url: "/v1/events", cursor: "after", next: "nextCursor", href: (r) => `/events/${r.id}`, priority: "0.7" },
  { url: "/v1/community", cursor: "after", next: "nextCursor", href: (r) => `/community/${r.id}`, priority: "0.5" },
];

export const defaultFetcher: Fetcher = async (url) => {
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
};

const xml = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");

/** ISO date from a millisecond number, an ISO string or a Firestore timestamp. */
function lastmod(row: Row): string {
  const v = row.updatedAt ?? row.createdAt;
  const ms =
    typeof v === "number"
      ? v
      : typeof v === "string"
        ? Date.parse(v)
        : Number(v?._seconds ?? v?.seconds) * 1000;
  return Number.isFinite(ms) && ms > 0 ? new Date(ms).toISOString().slice(0, 10) : "";
}

/** Read one source page by page, up to the cap or the deadline. */
export async function collect(
  apiBase: string,
  source: (typeof SOURCES)[number],
  fetcher: Fetcher,
  deadline: number,
  cap = PER_SOURCE_CAP,
): Promise<Row[]> {
  const rows: Row[] = [];
  const seen = new Set<string>();
  let cursor = "";
  // Each API page holds up to 100 (catalog) or 50 (feeds) records.
  for (let page = 0; page < 20 && rows.length < cap && Date.now() < deadline; page++) {
    const qs = cursor ? `?${source.cursor}=${encodeURIComponent(cursor)}` : "";
    const data = await fetcher(`${apiBase}${source.url}${qs}`);
    const items: Row[] = Array.isArray(data?.items) ? data.items : [];
    for (const row of items) {
      if (rows.length >= cap) break;
      if (!row || typeof row.id !== "string" || !ID.test(row.id) || seen.has(row.id)) continue;
      // Hide test/demo records and anything not published.
      if (row.qaOnly || row.demo || row.published === false) continue;
      seen.add(row.id);
      rows.push(row);
    }
    const next = data?.[source.next];
    if (!next || typeof next !== "string" || next === cursor) break;
    cursor = next;
  }
  return rows;
}

export async function buildSitemap(
  opts: { apiBase: string; origin: string; fetcher?: Fetcher; now?: number },
): Promise<string> {
  const fetcher = opts.fetcher || defaultFetcher;
  const deadline = (opts.now ?? Date.now()) + DEADLINE_MS;
  const lists = await Promise.all(
    SOURCES.map((s) => collect(opts.apiBase, s, fetcher, deadline).catch(() => [])),
  );
  const urls: string[] = STATIC_PAGES.map(
    (p) =>
      `  <url><loc>${xml(opts.origin + p.path)}</loc><changefreq>${p.changefreq}</changefreq><priority>${p.priority}</priority></url>`,
  );
  lists.forEach((rows, i) => {
    for (const row of rows) {
      const mod = lastmod(row);
      urls.push(
        `  <url><loc>${xml(opts.origin + SOURCES[i].href(row))}</loc>${mod ? `<lastmod>${mod}</lastmod>` : ""}<priority>${SOURCES[i].priority}</priority></url>`,
      );
    }
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}

export default async function handler(req: any, res: any) {
  const env = ((globalThis as any).process?.env || {}) as Record<string, string | undefined>;
  const apiBase = (env.VITE_COMMAND_API_BASE_URL || DEFAULT_API_BASE).replace(/\/+$/, "");
  const proto = String(req.headers?.["x-forwarded-proto"] || "https").split(",")[0].trim();
  const host = String(req.headers?.["x-forwarded-host"] || req.headers?.host || "").split(",")[0].trim();
  const origin = (env.PUBLIC_SITE_ORIGIN || (host ? `${proto}://${host}` : DEFAULT_ORIGIN)).replace(/\/+$/, "");

  const body = await buildSitemap({ apiBase, origin });
  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  // Cached at the edge for an hour, then refreshed in the background for a day.
  res.setHeader("Cache-Control", "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400");
  res.status(200).send(body);
}
