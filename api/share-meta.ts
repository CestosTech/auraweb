// Server-rendered head and text for public pages.
//
// vercel.json sends the home page, the main section pages, shared listings
// (?item=, ?kitchen=, ?business=), event/community/live pages and unknown
// paths here. We take the built index.html, swap in the page's title,
// description, canonical link, Open Graph tags and JSON-LD, and put a short
// readable summary inside <div id="root">. Search engines and link previews
// get real content; people get the same single-page app, which replaces the
// summary as soon as it starts. Unknown paths (route=notfound) get a real 404
// status, and the app then shows its Not found page.
//
// This file must stay self-contained (no imports from src/): Vercel runs it as
// a separate function. Keep KNOWN_ROUTES in step with src/platform/routes.ts;
// tests/api/pages.test.ts checks this.

const DEFAULT_API_BASE = "https://aura-mobile-iota.vercel.app";
const DEFAULT_ORIGIN = "https://auraliberia.com";
const SITE_NAME = "Aura Liberia";
const DEFAULT_TITLE =
  "Aura Liberia — Food, Groceries, Homes, Motors, Events & Services";
const DEFAULT_DESCRIPTION =
  "Order food and groceries, explore homes, motors, lifestyle finds, local services, and community events across Monrovia and Liberia.";
const SUMMARY_LIMIT = 24;
const ID = /^[A-Za-z0-9_-]{1,128}$/;

/** First path segments the web app has a page for (see src/platform/routes.ts). */
export const KNOWN_ROUTES = [
  "", "food", "groceries", "supermarket", "homes", "real-estate", "motors",
  "lifestyle", "services", "events", "community", "live", "rides", "dine",
  "terms", "terms-and-conditions", "privacy", "privacy-policy", "join",
  "payments", "earnings", "orders", "messages", "notifications", "portal",
  "admin", "driver", "live-payments", "account", "work-profile",
];

type Row = Record<string, any>;
export type Fetcher = (url: string) => Promise<any | null>;
type Link = { href: string; label: string };

/** One public section of the site and where its listing summary comes from. */
type Section = {
  path: string;
  title?: string; // shown before " | Aura Liberia"; home uses the default title
  heading: string;
  description: string;
  sources?: { url: string; href: (row: Row) => string }[];
};

const catalog = (collection: string) => `/v1/catalog/${collection}`;

export const SECTIONS: Record<string, Section> = {
  home: {
    path: "/",
    heading: "Shop local in Liberia",
    description:
      "Shop electronics, phones, fashion, beauty and home goods from local sellers, plus food, groceries, homes and services across Liberia.",
    sources: [{ url: catalog("lifestyle_items"), href: (r) => `/lifestyle?item=${r.id}` }],
  },
  food: {
    path: "/food",
    title: "Food delivery",
    heading: "Food delivery in Liberia",
    description:
      "Order food, local dishes, and everyday essentials from kitchens across Monrovia and Liberia on Aura.",
    sources: [
      { url: catalog("restaurants"), href: (r) => `/food?kitchen=${r.id}` },
      { url: catalog("menu"), href: (r) => `/food?item=${r.id}` },
    ],
  },
  groceries: {
    path: "/groceries",
    title: "Groceries & Supermarkets",
    heading: "Groceries & Supermarkets",
    description:
      "Shop fresh groceries, pantry staples, and household supplies from local supermarkets across Liberia.",
    sources: [
      { url: catalog("supermarkets"), href: (r) => `/groceries?business=${r.id}` },
      { url: catalog("supermarket_items"), href: (r) => `/groceries?item=${r.id}` },
    ],
  },
  homes: {
    path: "/homes",
    title: "Homes & Real Estate",
    heading: "Homes & Real Estate",
    description:
      "Browse apartments, houses, and commercial spaces for rent or sale across Monrovia and Liberia.",
    sources: [{ url: catalog("properties"), href: (r) => `/homes?item=${r.id}` }],
  },
  motors: {
    path: "/motors",
    title: "Motors & Vehicles",
    heading: "Motors & Vehicles",
    description: "Discover cars, bikes, and vehicles from trusted sellers across Liberia on Aura.",
    sources: [{ url: catalog("motor_listings"), href: (r) => `/motors?item=${r.id}` }],
  },
  lifestyle: {
    path: "/lifestyle",
    title: "Shopping",
    heading: "Shopping",
    description:
      "Shop electronics, phones, fashion, shoes, and lifestyle products delivered across Liberia.",
    sources: [{ url: catalog("lifestyle_items"), href: (r) => `/lifestyle?item=${r.id}` }],
  },
  services: {
    path: "/services",
    title: "Local Services",
    heading: "Local Services",
    description:
      "Hire trusted plumbers, electricians, mechanics, tailors, and skilled professionals near you in Liberia.",
    sources: [{ url: "/v1/services", href: (r) => `/services?item=${r.id}` }],
  },
  events: {
    path: "/events",
    title: "Events",
    heading: "Events in Liberia",
    description:
      "Discover upcoming workshops, community gatherings, and local events across Liberia.",
    sources: [{ url: "/v1/events", href: (r) => `/events/${r.id}` }],
  },
  community: {
    path: "/community",
    title: "Community",
    heading: "Community",
    description:
      "Connect with local announcements, discussions, and community updates across Liberia.",
    sources: [{ url: "/v1/community", href: (r) => `/community/${r.id}` }],
  },
  live: {
    path: "/live",
    title: "Live Market",
    heading: "Live Market",
    description:
      "Watch live shopping broadcasts from local merchants and shop featured products in real time.",
  },
  rides: {
    path: "/rides",
    title: "Rides",
    heading: "Rides",
    description: "Book reliable rides across Monrovia and Liberia with upfront route estimates.",
  },
  terms: {
    path: "/terms",
    title: "Terms & Conditions",
    heading: "Terms & Conditions",
    description: "The terms for using Aura Liberia to order, sell, book and share.",
  },
  privacy: {
    path: "/privacy",
    title: "Privacy Policy",
    heading: "Privacy Policy",
    description: "How Aura Liberia collects, uses and protects your information, and your choices.",
  },
};

/** Old or alternative names that show the same page. */
const ALIASES: Record<string, string> = {
  "": "home",
  supermarket: "groceries",
  "real-estate": "homes",
  "terms-and-conditions": "terms",
  "privacy-policy": "privacy",
};

/** Kind of listing behind each section's ?item= link. */
const ITEM_KIND: Record<string, string> = {
  food: "food",
  groceries: "grocery",
  homes: "property",
  motors: "motor",
  lifestyle: "lifestyle",
};
const ITEM_CATALOG: Record<string, string> = {
  food: "menu",
  grocery: "supermarket_items",
  property: "properties",
  motor: "motor_listings",
  lifestyle: "lifestyle_items",
};

const NAV_LINKS: Link[] = [
  { href: "/", label: "Shopping" },
  { href: "/food", label: "Food" },
  { href: "/groceries", label: "Groceries" },
  { href: "/homes", label: "Homes" },
  { href: "/motors", label: "Motors" },
  { href: "/services", label: "Services" },
  { href: "/events", label: "Events" },
  { href: "/community", label: "Community" },
];

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const clean = (v: unknown, max = 300) =>
  String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

function toAbsoluteUrl(raw: unknown, origin: string): string {
  const s = String(raw || "").trim();
  if (!s) return `${origin}/aura-icon-512.png`;
  try {
    const url = new URL(s, origin);
    return url.protocol === "https:" || url.protocol === "http:"
      ? url.toString()
      : `${origin}/aura-icon-512.png`;
  } catch {
    return `${origin}/aura-icon-512.png`;
  }
}

export const defaultFetcher: Fetcher = async (url) => {
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
};

const nameOf = (r: Row) => clean(r?.title || r?.name || r?.businessName, 120);
const imageOf = (r: Row) =>
  String(r?.images?.[0] || r?.image || r?.heroImage || r?.logoImage || r?.thumbnail || "");
/** Hide test and demo records from search engines. */
const isPublic = (r: Row) =>
  Boolean(r && typeof r.id === "string" && ID.test(r.id) && !r.qaOnly && !r.demo && nameOf(r));

function priceOf(item: Row): number {
  const p = Number(
    item.promotion?.enabled
      ? item.promotion.salePriceUsd
      : item.priceUsd ?? item.price ?? item.rateUsd,
  );
  return Number.isFinite(p) && p > 0 ? p : 0;
}

export type Page = {
  status: number;
  title: string;
  description: string;
  image: string;
  canonical: string | null;
  type: string;
  noindex?: boolean;
  jsonLd?: Record<string, unknown>[];
  heading: string;
  facts?: string[];
  links: Link[];
  linksHeading?: string;
};
type Detail = Omit<Page, "status" | "canonical" | "links" | "linksHeading">;

async function findInCatalog(
  apiBase: string,
  collection: string,
  id: string,
  fetcher: Fetcher,
): Promise<Row | null> {
  let pageToken = "";
  for (let i = 0; i < 3; i++) {
    const qs = pageToken ? `?pageToken=${encodeURIComponent(pageToken)}` : "";
    const page = await fetcher(`${apiBase}${catalog(collection)}${qs}`);
    if (!page?.items?.length) return null;
    const hit = page.items.find((row: Row) => row.id === id);
    if (hit) return hit;
    if (!page.nextPageToken) return null;
    pageToken = page.nextPageToken;
  }
  return null;
}

async function socialDetail(apiBase: string, section: string, id: string, fetcher: Fetcher): Promise<Detail | null> {
  const item = (await fetcher(`${apiBase}/v1/${section}/${id}`))?.item;
  if (!item) return null;
  const title = nameOf(item) || "Aura";
  const description = clean(
    item.description ||
      `${title}${item.organizerName ? ` by ${item.organizerName}` : ""} on Aura Liberia.`,
  );
  const image = imageOf(item);
  const starts = Number(item.startsAt), ends = Number(item.endsAt);
  const place = clean(item.venue || item.neighborhood, 120);
  if (section !== "events") {
    return {
      title: `${title} | ${SITE_NAME}`,
      description,
      image,
      type: "article",
      heading: title,
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "DiscussionForumPosting",
          headline: title,
          text: description,
          ...(image ? { image: [image] } : {}),
        },
      ],
    };
  }
  return {
    title: `${title} | ${SITE_NAME}`,
    description,
    image,
    type: "article",
    heading: title,
    facts: [
      starts > 0 ? `When: ${new Date(starts).toUTCString().replace("GMT", "GMT (Liberia time)")}` : "",
      place ? `Where: ${place}` : "",
    ].filter(Boolean),
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "Event",
        name: title,
        description,
        ...(image ? { image: [image] } : {}),
        ...(starts > 0 ? { startDate: new Date(starts).toISOString() } : {}),
        ...(ends > 0 ? { endDate: new Date(ends).toISOString() } : {}),
        ...(place
          ? {
              eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
              location: {
                "@type": "Place",
                name: place,
                address: { "@type": "PostalAddress", addressLocality: place, addressCountry: "LR" },
              },
            }
          : {}),
      },
    ],
  };
}

async function serviceDetail(apiBase: string, id: string, fetcher: Fetcher): Promise<Detail | null> {
  let item = (await fetcher(`${apiBase}/v1/services/${id}`))?.item;
  if (!item) {
    const list = await fetcher(`${apiBase}/v1/services`);
    item = (list?.items || []).find((row: Row) => row.id === id);
  }
  if (!item) return null;
  const title = nameOf(item) || "Aura Service";
  const price = priceOf(item);
  const description = clean(item.description || `${title}${price ? ` — $${price}` : ""} on Aura Liberia.`);
  const image = String(imageOf(item) || item.provider?.photoUrl || "");
  const area = clean([item.locality, item.county].filter(Boolean).join(", "), 120);
  const provider = clean(item.provider?.name, 80);
  return {
    title: `${title} | ${SITE_NAME}`,
    description,
    image,
    type: "product",
    heading: title,
    facts: [
      price ? `From $${price}` : "",
      area ? `Area: ${area}` : "",
      provider ? `Provider: ${provider}` : "",
    ].filter(Boolean),
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "Service",
        name: title,
        description,
        ...(image ? { image } : {}),
        ...(area ? { areaServed: area } : {}),
      },
    ],
  };
}

/** A kitchen (/?kitchen=) or supermarket (/groceries?business=). */
async function businessDetail(
  apiBase: string,
  collection: "restaurants" | "supermarkets",
  id: string,
  fetcher: Fetcher,
): Promise<Detail | null> {
  const place = await findInCatalog(apiBase, collection, id, fetcher);
  if (!place || !isPublic(place)) return null;
  const title = nameOf(place);
  const area = clean(place.neighborhood || place.address, 120);
  const description = clean(
    place.description ||
      place.tagline ||
      `${title}${area ? ` in ${area}` : ""} on Aura Liberia. Order online for delivery or pickup.`,
  );
  const image = imageOf(place);
  const rating = Number(place.rating), reviews = Number(place.reviewCount);
  const cuisine = Array.isArray(place.cuisine)
    ? place.cuisine.map(String)
    : place.cuisine
      ? [String(place.cuisine)]
      : [];
  return {
    title: `${title} | ${SITE_NAME}`,
    description,
    image,
    type: "business.business",
    heading: title,
    facts: [
      cuisine.length ? `Cuisine: ${clean(cuisine.join(", "), 80)}` : "",
      area ? `Area: ${area}` : "",
      rating > 0 && reviews > 0 ? `Rated ${rating.toFixed(1)} from ${reviews} reviews` : "",
    ].filter(Boolean),
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": collection === "restaurants" ? "Restaurant" : "GroceryStore",
        name: title,
        description,
        ...(image ? { image: [image] } : {}),
        ...(place.address || place.neighborhood
          ? {
              address: {
                "@type": "PostalAddress",
                ...(place.address ? { streetAddress: clean(place.address, 160) } : {}),
                ...(place.neighborhood ? { addressLocality: clean(place.neighborhood, 80) } : {}),
                addressCountry: "LR",
              },
            }
          : {}),
        ...(collection === "restaurants" && cuisine.length ? { servesCuisine: cuisine } : {}),
        ...(rating > 0 && reviews > 0
          ? { aggregateRating: { "@type": "AggregateRating", ratingValue: rating, reviewCount: reviews } }
          : {}),
      },
    ],
  };
}

/** A dish, grocery item, home, vehicle or shop item. */
async function listingDetail(apiBase: string, kind: string, id: string, fetcher: Fetcher): Promise<Detail | null> {
  let item = (await fetcher(`${apiBase}/v1/shared-listings/${kind}/${id}`))?.item;
  if (!item) item = await findInCatalog(apiBase, ITEM_CATALOG[kind], id, fetcher);
  if (!item) return null;
  const title = nameOf(item) || "Item";
  const price = priceOf(item);
  const priceText = price ? `$${price}` : "";
  const description = clean(item.description || `${title}${priceText ? ` — ${priceText}` : ""} on Aura Liberia.`);
  const image = imageOf(item);
  const seller = clean(
    item.businessName || item.vendorName || item.dealerName || item.agentName || item.supermarketName,
    80,
  );
  return {
    title: `${title}${priceText ? ` (${priceText})` : ""} | ${SITE_NAME}`,
    description,
    image,
    type: "product",
    heading: title,
    facts: [priceText ? `Price: ${priceText}` : "", seller ? `Sold by ${seller}` : ""].filter(Boolean),
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "Product",
        name: title,
        description,
        ...(image ? { image: [image] } : {}),
        ...(price
          ? {
              offers: {
                "@type": "Offer",
                priceCurrency: "USD",
                price,
                availability:
                  item.isAvailable === false || item.inStock === false
                    ? "https://schema.org/OutOfStock"
                    : "https://schema.org/InStock",
              },
            }
          : {}),
      },
    ],
  };
}

async function liveDetail(apiBase: string, id: string, fetcher: Fetcher): Promise<Detail | null> {
  const data = await fetcher(`${apiBase}/v1/live/${id}`);
  const session = data?.session;
  if (!session) return null;
  const title = clean(session.title, 120) || "Aura Live";
  return {
    title: `${title} | ${SITE_NAME}`,
    description: `${title} — Live with ${clean(session.merchantName, 80) || "Aura merchant"} on Aura Liberia.`,
    image: String(session.thumbnail || data?.merchantImage || ""),
    type: "video.other",
    heading: title,
  };
}

/** A few current listings of a section, as plain links for crawlers. */
async function sectionLinks(apiBase: string, section: Section, fetcher: Fetcher): Promise<Link[]> {
  const sources = section.sources || [];
  if (!sources.length) return [];
  const per = Math.max(1, Math.floor(SUMMARY_LIMIT / sources.length));
  const pages = await Promise.all(sources.map((s) => fetcher(`${apiBase}${s.url}`)));
  return pages.flatMap((page, i) =>
    (Array.isArray(page?.items) ? (page.items as Row[]) : [])
      .filter(isPublic)
      .slice(0, per)
      .map((row) => ({ href: sources[i].href(row), label: nameOf(row) })),
  );
}

function homeJsonLd(origin: string) {
  return [
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: SITE_NAME,
      url: `${origin}/`,
      description:
        "Local marketplace for food, groceries, homes, motors, lifestyle items, services, and events in Liberia.",
      potentialAction: {
        "@type": "SearchAction",
        target: { "@type": "EntryPoint", urlTemplate: `${origin}/?q={search_term_string}` },
        "query-input": "required name=search_term_string",
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: SITE_NAME,
      url: `${origin}/`,
      logo: `${origin}/aura-icon-512.png`,
    },
  ];
}

export type PageRequest = {
  route: string;
  id?: string;
  item?: string;
  kitchen?: string;
  business?: string;
};

export function notFoundPage(origin: string): Page {
  return {
    status: 404,
    title: `Page not found | ${SITE_NAME}`,
    description: "We couldn't find that page. Search Aura or go back to the home page.",
    image: `${origin}/aura-icon-512.png`,
    canonical: null,
    type: "website",
    noindex: true,
    heading: "We couldn't find that page",
    links: NAV_LINKS,
    linksHeading: "Popular sections",
  };
}

/** Work out what a public page should say. Never throws; falls back to the section. */
export async function buildPage(
  req: PageRequest,
  opts: { apiBase: string; origin: string; fetcher?: Fetcher },
): Promise<Page> {
  const fetcher = opts.fetcher || defaultFetcher;
  const { apiBase, origin } = opts;
  const raw = String(req.route ?? "").toLowerCase();
  // Food used to be the home page: old /?item= and /?kitchen= links are food.
  const key =
    raw === "" && (req.item || req.kitchen) ? "food" : (ALIASES[raw] ?? raw);
  const section = Object.hasOwn(SECTIONS, key) ? SECTIONS[key] : undefined;
  if (!section) return notFoundPage(origin);

  const valid = (v?: string) => (v && ID.test(v) ? v : "");
  let param: "item" | "kitchen" | "business" | "path" | null = null;
  let id = "";
  if (["events", "community", "live"].includes(key)) {
    if ((id = valid(req.id))) param = "path";
  } else if ((ITEM_KIND[key] || key === "services") && (id = valid(req.item))) param = "item";
  else if (key === "food" && (id = valid(req.kitchen))) param = "kitchen";
  else if (key === "groceries" && (id = valid(req.business))) param = "business";

  if (param) {
    const detail =
      param === "path"
        ? key === "live"
          ? await liveDetail(apiBase, id, fetcher)
          : await socialDetail(apiBase, key, id, fetcher)
        : param === "kitchen"
          ? await businessDetail(apiBase, "restaurants", id, fetcher)
          : param === "business"
            ? await businessDetail(apiBase, "supermarkets", id, fetcher)
            : key === "services"
              ? await serviceDetail(apiBase, id, fetcher)
              : await listingDetail(apiBase, ITEM_KIND[key], id, fetcher);
    if (detail) {
      const path = param === "path" ? `${section.path}/${id}` : `${section.path}?${param}=${id}`;
      return {
        ...detail,
        status: 200,
        image: toAbsoluteUrl(detail.image, origin),
        canonical: `${origin}${path}`,
        links: [{ href: section.path, label: `More in ${section.title || "Food"}` }, ...NAV_LINKS],
        linksHeading: "Explore Aura",
      };
    }
    // Unknown or unavailable listing: show the section and point search
    // engines at the section page rather than the missing listing.
  }

  const links = await sectionLinks(apiBase, section, fetcher);
  const canonical = `${origin}${section.path}`;
  return {
    status: 200,
    title: section.title ? `${section.title} | ${SITE_NAME}` : DEFAULT_TITLE,
    description: section.description || DEFAULT_DESCRIPTION,
    image: `${origin}/aura-icon-512.png`,
    canonical,
    type: "website",
    heading: section.heading,
    links: links.length ? links : NAV_LINKS,
    linksHeading: links.length ? "On Aura now" : "Explore Aura",
    jsonLd:
      key === "home"
        ? homeJsonLd(origin)
        : [
            {
              "@context": "https://schema.org",
              "@type": "CollectionPage",
              name: section.title || section.heading,
              description: section.description,
              url: canonical,
              ...(links.length
                ? {
                    mainEntity: {
                      "@type": "ItemList",
                      itemListElement: links.map((l, i) => ({
                        "@type": "ListItem",
                        position: i + 1,
                        name: l.label,
                        url: `${origin}${l.href}`,
                      })),
                    },
                  }
                : {}),
            },
          ],
  };
}

function headTags(page: Page): string {
  const t = escapeHtml(page.title);
  const d = escapeHtml(clean(page.description));
  const img = escapeHtml(page.image);
  const type = escapeHtml(page.type);
  const url = page.canonical ? escapeHtml(page.canonical) : "";
  const ld = (page.jsonLd || [])
    .map(
      (data, i) =>
        `\n    <script${i === 0 ? ' id="aura-ld-json"' : ""} type="application/ld+json">${JSON.stringify(data).replaceAll("<", "\\u003c")}</script>`,
    )
    .join("");
  return `<title>${t}</title>
    <meta name="description" content="${d}" />
    <meta name="robots" content="${page.noindex ? "noindex, follow" : "index, follow"}" />${url ? `\n    <link rel="canonical" href="${url}" />` : ""}
    <meta property="og:site_name" content="${SITE_NAME}" />
    <meta property="og:locale" content="en_LR" />
    <meta property="og:title" content="${t}" />
    <meta property="og:description" content="${d}" />
    <meta property="og:type" content="${type}" />${url ? `\n    <meta property="og:url" content="${url}" />` : ""}
    <meta property="og:image" content="${img}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${t}" />
    <meta name="twitter:description" content="${d}" />
    <meta name="twitter:image" content="${img}" />${ld}`;
}

/** Readable text inside #root. The app replaces it as soon as it starts. */
function bodySummary(page: Page): string {
  const facts = (page.facts || []).map((f) => `<li>${escapeHtml(f)}</li>`).join("");
  const links = page.links
    .map((l) => `<li><a href="${escapeHtml(l.href)}">${escapeHtml(l.label)}</a></li>`)
    .join("");
  return `<main class="aura-prerender" style="max-width:720px;margin:0 auto;padding:24px 16px;font-family:system-ui,sans-serif;line-height:1.5">
      <p><a href="/">${SITE_NAME}</a></p>
      <h1>${escapeHtml(page.heading)}</h1>
      <p>${escapeHtml(clean(page.description, 600))}</p>${facts ? `\n      <ul>${facts}</ul>` : ""}${links ? `\n      <h2>${escapeHtml(page.linksHeading || "Explore Aura")}</h2>\n      <ul>${links}</ul>` : ""}
    </main>`;
}

/** Put the page's head tags and summary into the built index.html. */
export function renderHtml(template: string, page: Page): string {
  return template
    .replace(/<title>[\s\S]*?<\/title>/i, "")
    .replace(/<meta[^>]+name=["']description["'][^>]*>/gi, "")
    .replace(/<meta[^>]+name=["']robots["'][^>]*>/gi, "")
    .replace(/<link[^>]+rel=["']canonical["'][^>]*>/gi, "")
    .replace(/<meta[^>]+property=["']og:[^"']+["'][^>]*>/gi, "")
    .replace(/<meta[^>]+name=["']twitter:[^"']+["'][^>]*>/gi, "")
    .replace(/<script[^>]+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi, "")
    .replace("</head>", () => `    ${headTags(page)}\n  </head>`)
    .replace(/<div id="root">\s*<\/div>/i, () => `<div id="root">${bodySummary(page)}</div>`);
}

// The built index.html, kept between requests while the function is warm.
let template: { html: string; at: number } | null = null;
async function loadTemplate(origin: string): Promise<string> {
  if (template && Date.now() - template.at < 5 * 60_000) return template.html;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(`${origin}/index.html`, { signal: AbortSignal.timeout(3000) });
      const html = res.ok ? await res.text() : "";
      if (html.includes('id="root"')) {
        template = { html, at: Date.now() };
        return html;
      }
    } catch {
      /* try once more */
    }
  }
  return template?.html || "";
}

export default async function handler(req: any, res: any) {
  const env = ((globalThis as any).process?.env || {}) as Record<string, string | undefined>;
  const apiBase = (env.VITE_COMMAND_API_BASE_URL || DEFAULT_API_BASE).replace(/\/+$/, "");

  const proto = String(req.headers?.["x-forwarded-proto"] || "https").split(",")[0].trim();
  const host = String(req.headers?.["x-forwarded-host"] || req.headers?.host || "").split(",")[0].trim();
  const requestOrigin = host ? `${proto}://${host}` : DEFAULT_ORIGIN;
  // Optional: canonical links always on the main domain, even on other hostnames.
  const siteOrigin = (env.PUBLIC_SITE_ORIGIN || requestOrigin).replace(/\/+$/, "");

  const q = req.query || {};
  const one = (v: unknown) => String(Array.isArray(v) ? v[0] : (v ?? "")).trim();

  const [html, page] = await Promise.all([
    loadTemplate(requestOrigin),
    buildPage(
      {
        route: one(q.route) || "home",
        id: one(q.id),
        item: one(q.item),
        kitchen: one(q.kitchen),
        business: one(q.business),
      },
      { apiBase, origin: siteOrigin },
    ),
  ]);

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  if (!html) {
    // The app shell could not be read: send the plain page, never cached.
    res.setHeader("Cache-Control", "no-store");
    res.status(page.status).send(
      renderHtml(
        `<!doctype html><html lang="en"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /></head><body><div id="root"></div></body></html>`,
        page,
      ),
    );
    return;
  }
  res.setHeader(
    "Cache-Control",
    page.status === 404
      ? "public, max-age=0, s-maxage=60"
      : "public, max-age=0, s-maxage=300, stale-while-revalidate=86400",
  );
  res.status(page.status).send(renderHtml(html, page));
}
