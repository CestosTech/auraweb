// @vitest-environment node
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import pageHandler, {
  KNOWN_ROUTES,
  buildPage,
  renderHtml,
  type Fetcher,
} from "../../api/share-meta";
import sitemapHandler, {
  PER_SOURCE_CAP,
  STATIC_PAGES,
  buildSitemap,
  collect,
  SOURCES,
} from "../../api/sitemap";
import { SPA_ROUTES, isKnownPath, normalizePath } from "../../src/platform/routes";

const API = "https://api.test";
const ORIGIN = "https://auraliberia.com";
const TEMPLATE = `<!doctype html><html lang="en"><head><meta charset="UTF-8" />
<title>Old title</title>
<meta name="description" content="old" />
<meta name="robots" content="index, follow" />
<link rel="canonical" href="https://auraliberia.com/" />
<meta property="og:title" content="old" />
<meta name="twitter:title" content="old" />
<script type="application/ld+json">{"old":true}</script>
</head><body><div id="root"></div><script type="module" src="/assets/index.js"></script></body></html>`;

/** Answers API calls from a map of path -> JSON; anything else is "not found". */
function api(routes: Record<string, unknown>): Fetcher & { calls: string[] } {
  const calls: string[] = [];
  const f = (async (url: string) => {
    calls.push(url);
    const path = url.replace(API, "");
    return path in routes ? routes[path] : null;
  }) as Fetcher & { calls: string[] };
  f.calls = calls;
  return f;
}

const opts = (fetcher: Fetcher) => ({ apiBase: API, origin: ORIGIN, fetcher });
const ldOf = (html: string) =>
  [...html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)].map((m) =>
    JSON.parse(m[1]),
  );

describe("route lists stay in step", () => {
  it("the page function and the app know the same top-level routes", () => {
    expect([...KNOWN_ROUTES].sort()).toEqual([...SPA_ROUTES].sort());
  });

  it("vercel.json sends every app route to the app and everything else to the 404 page", () => {
    const config = JSON.parse(readFileSync("vercel.json", "utf8"));
    const rewrites: { source: string; destination: string }[] = config.rewrites;
    const names = (source: string) => source.match(/^\/:route\(([^)]+)\)/)?.[1].split("|") ?? [];
    const spaRule = rewrites.find((r) => r.destination === "/index.html" && r.source.endsWith("/:rest*"))!;
    const pageRule = rewrites.find((r) => r.destination === "/api/share-meta?route=:route")!;
    const covered = new Set([...names(spaRule.source), ...names(pageRule.source), ""]);
    for (const route of SPA_ROUTES) expect(covered.has(route), route).toBe(true);
    // Every server-rendered section is also an app route.
    for (const route of names(pageRule.source)) expect(isKnownPath(`/${route}`), route).toBe(true);
    // The 404 catch-all comes last, and the sitemap rewrite is present.
    expect(rewrites.at(-1)).toEqual({ source: "/(.*)", destination: "/api/share-meta?route=notfound" });
    expect(rewrites[0]).toEqual({ source: "/sitemap.xml", destination: "/api/sitemap" });
  });

  it("the app treats deep links it handles as known and anything else as unknown", () => {
    for (const path of ["/", "/?item=a", "/groceries", "/events/e1", "/dine/k/t1", "/orders?order=1", "/portal/x", "/index.html"])
      expect(isKnownPath(path), path).toBe(true);
    for (const path of ["/nope", "/wp-admin", "/foods", "/groceries.php"]) expect(isKnownPath(path), path).toBe(false);
    // Vercel matches without case, so the app does too.
    expect(isKnownPath("/Groceries")).toBe(true);
    expect(normalizePath("/Groceries/x")).toBe("/groceries/x");
    expect(normalizePath("/Nope")).toBe("/Nope");
  });

  it("robots.txt points at the sitemap and the static sitemap file is gone", () => {
    expect(readFileSync("public/robots.txt", "utf8")).toMatch(/^Sitemap: https:\/\/auraliberia\.com\/sitemap\.xml$/m);
    expect(() => readFileSync("public/sitemap.xml")).toThrow();
  });
});

describe("server-rendered public pages", () => {
  it("food page lists kitchens and dishes as links", async () => {
    const fetcher = api({
      "/v1/catalog/restaurants": { items: [{ id: "k1", name: "Mama's Kitchen" }, { id: "qa", name: "QA", qaOnly: true }] },
      "/v1/catalog/menu": { items: [{ id: "d1", name: "Jollof <rice>" }] },
    });
    const page = await buildPage({ route: "food" }, opts(fetcher));
    expect(page.canonical).toBe(`${ORIGIN}/food`);
    expect(page.links).toEqual([
      { href: "/food?kitchen=k1", label: "Mama's Kitchen" },
      { href: "/food?item=d1", label: "Jollof <rice>" },
    ]);
    expect(renderHtml(TEMPLATE, page)).toContain('<a href="/food?kitchen=k1">Mama&#39;s Kitchen</a>');
  });

  it("home page is Shopping and lists shopping items with WebSite search markup", async () => {
    const fetcher = api({
      "/v1/catalog/lifestyle_items": { items: [{ id: "s1", name: "Kente bag" }] },
      "/v1/catalog/menu": { items: [{ id: "d1", name: "Jollof <rice>" }] },
    });
    const page = await buildPage({ route: "home" }, opts(fetcher));
    expect(page.status).toBe(200);
    expect(page.canonical).toBe(`${ORIGIN}/`);
    expect(page.links).toEqual([{ href: "/lifestyle?item=s1", label: "Kente bag" }]);
    const html = renderHtml(TEMPLATE, page);
    expect(html).toContain('<a href="/lifestyle?item=s1">Kente bag</a>');
    expect(html).not.toContain("Old title");
    expect(html.match(/<title>/g)).toHaveLength(1);
    expect(html.match(/rel="canonical"/g)).toHaveLength(1);
    expect(html).toContain('<script type="module" src="/assets/index.js"></script>');
    const ld = ldOf(html);
    expect(ld.map((x) => x["@type"])).toEqual(["WebSite", "Organization"]);
    expect(ld[0].potentialAction.target.urlTemplate).toBe(`${ORIGIN}/?q={search_term_string}`);
  });

  it("section pages get their own title, canonical and an item list", async () => {
    const fetcher = api({ "/v1/catalog/properties": { items: [{ id: "p1", title: "2 bed flat, Sinkor" }] } });
    const page = await buildPage({ route: "real-estate" }, opts(fetcher));
    expect(page.title).toBe("Homes & Real Estate | Aura Liberia");
    expect(page.canonical).toBe(`${ORIGIN}/homes`);
    const html = renderHtml(TEMPLATE, page);
    expect(html).toContain("<h1>Homes &amp; Real Estate</h1>");
    const [ld] = ldOf(html);
    expect(ld["@type"]).toBe("CollectionPage");
    expect(ld.mainEntity.itemListElement[0]).toMatchObject({ position: 1, url: `${ORIGIN}/homes?item=p1` });
  });

  it("every public section renders even when the API is down", async () => {
    for (const route of ["home", "groceries", "homes", "motors", "lifestyle", "services", "events", "community", "live", "rides", "terms", "privacy"]) {
      const page = await buildPage({ route }, opts(api({})));
      expect(page.status, route).toBe(200);
      expect(page.links.length, route).toBeGreaterThan(0);
      expect(renderHtml(TEMPLATE, page)).toContain('<main class="aura-prerender"');
    }
  });

  it("a shared listing gets Product markup, price and a clean canonical", async () => {
    const fetcher = api({
      "/v1/shared-listings/motor/m1": {
        item: { id: "m1", title: "Toyota Corolla 2015", priceUsd: 6500, images: ["https://img.test/car.jpg"], dealerName: "Bong Motors" },
      },
    });
    const page = await buildPage({ route: "motors", item: "m1" }, opts(fetcher));
    expect(page.title).toBe("Toyota Corolla 2015 ($6500) | Aura Liberia");
    expect(page.canonical).toBe(`${ORIGIN}/motors?item=m1`);
    expect(page.facts).toEqual(["Price: $6500", "Sold by Bong Motors"]);
    const [ld] = ldOf(renderHtml(TEMPLATE, page));
    expect(ld).toMatchObject({ "@type": "Product", offers: { price: 6500, priceCurrency: "USD" } });
  });

  it("a kitchen link finds the kitchen in the catalog and uses Restaurant markup", async () => {
    const fetcher = api({
      "/v1/catalog/restaurants": { items: [{ id: "x" , name: "Other"}], nextPageToken: "x" },
      "/v1/catalog/restaurants?pageToken=x": {
        items: [{ id: "k9", name: "Sinkor Grill", neighborhood: "Sinkor", cuisine: ["Liberian"], rating: 4.6, reviewCount: 12 }],
      },
    });
    const page = await buildPage({ route: "", kitchen: "k9" }, opts(fetcher));
    // Old home-page kitchen links now belong to /food.
    expect(page.canonical).toBe(`${ORIGIN}/food?kitchen=k9`);
    expect(page.heading).toBe("Sinkor Grill");
    const [ld] = ldOf(renderHtml(TEMPLATE, page));
    expect(ld).toMatchObject({
      "@type": "Restaurant",
      servesCuisine: ["Liberian"],
      aggregateRating: { ratingValue: 4.6, reviewCount: 12 },
    });
  });

  it("an event gets Event markup with dates and place", async () => {
    const startsAt = Date.UTC(2027, 0, 9, 18, 0);
    const fetcher = api({
      "/v1/events/e1": { item: { id: "e1", title: "Monrovia Food Fair", startsAt, endsAt: startsAt + 3600000, venue: "EJS Ministerial Complex" } },
    });
    const page = await buildPage({ route: "events", id: "e1" }, opts(fetcher));
    expect(page.canonical).toBe(`${ORIGIN}/events/e1`);
    const [ld] = ldOf(renderHtml(TEMPLATE, page));
    expect(ld).toMatchObject({
      "@type": "Event",
      startDate: "2027-01-09T18:00:00.000Z",
      location: { "@type": "Place", name: "EJS Ministerial Complex" },
    });
  });

  it("a missing listing falls back to its section; unsafe ids are never sent to the API", async () => {
    const fetcher = api({});
    const page = await buildPage({ route: "homes", item: "gone" }, opts(fetcher));
    expect(page.status).toBe(200);
    expect(page.canonical).toBe(`${ORIGIN}/homes`);
    await buildPage({ route: "homes", item: "../admin" }, opts(fetcher));
    expect(fetcher.calls.some((u) => u.includes(".."))).toBe(false);
  });

  it("unknown routes are a noindex 404 with links back into the site", async () => {
    const page = await buildPage({ route: "notfound" }, opts(api({})));
    expect(page.status).toBe(404);
    const html = renderHtml(TEMPLATE, page);
    expect(html).toContain('<meta name="robots" content="noindex, follow" />');
    expect(html).not.toContain('rel="canonical"');
    expect(html).toContain('<a href="/groceries">Groceries</a>');
    // Prototype keys are not sections.
    expect((await buildPage({ route: "constructor" }, opts(api({})))).status).toBe(404);
  });

  it("text from listings cannot break out of the page", async () => {
    const fetcher = api({
      "/v1/shared-listings/lifestyle/l1": { item: { id: "l1", title: '"><script>alert(1)</script>', description: "</script><b>x" } },
    });
    const html = renderHtml(TEMPLATE, await buildPage({ route: "lifestyle", item: "l1" }, opts(fetcher)));
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).not.toMatch(/<\/script><b>/);
  });
});

describe("page function handler", () => {
  afterEach(() => vi.unstubAllGlobals());

  function run(query: Record<string, string>) {
    const res = {
      headers: {} as Record<string, string>,
      statusCode: 0,
      body: "",
      setHeader(k: string, v: string) { this.headers[k.toLowerCase()] = v; },
      status(code: number) { this.statusCode = code; return this; },
      send(body: string) { this.body = body; },
    };
    return pageHandler({ headers: { host: "auraliberia.com" }, query }, res).then(() => res);
  }

  it("returns 404 for unknown paths and 200 with CDN caching for sections", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) =>
      String(url).endsWith("/index.html")
        ? new Response(TEMPLATE, { status: 200 })
        : new Response(JSON.stringify({ items: [] }), { status: 200 }),
    ));
    const missing = await run({ route: "notfound" });
    expect(missing.statusCode).toBe(404);
    expect(missing.body).toContain('<script type="module" src="/assets/index.js">');
    const groceries = await run({ route: "groceries" });
    expect(groceries.statusCode).toBe(200);
    expect(groceries.headers["cache-control"]).toContain("s-maxage=300");
    expect(groceries.headers["content-type"]).toBe("text/html; charset=utf-8");
  });
});

describe("dynamic sitemap", () => {
  it("lists static pages and public items, skipping test records", async () => {
    const fetcher = api({
      "/v1/catalog/restaurants": { items: [{ id: "k1", name: "A" }, { id: "k2", name: "B", qaOnly: true }] },
      "/v1/catalog/properties": { items: [{ id: "p1", updatedAt: Date.UTC(2026, 10, 1) }] },
      "/v1/events": { items: [{ id: "e1" }], nextCursor: null },
      "/v1/catalog/lifestyle_items": { items: [{ id: "bad id" }, { id: "l&1" }] },
    });
    const xml = await buildSitemap({ apiBase: API, origin: ORIGIN, fetcher });
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    for (const p of STATIC_PAGES) expect(xml).toContain(`<loc>${ORIGIN}${p.path}</loc>`);
    expect(xml).toContain(`<loc>${ORIGIN}/food?kitchen=k1</loc>`);
    expect(xml).not.toContain("k2");
    expect(xml).toContain(`<loc>${ORIGIN}/homes?item=p1</loc><lastmod>2026-11-01</lastmod>`);
    expect(xml).toContain(`<loc>${ORIGIN}/events/e1</loc>`);
    expect(xml).not.toContain("bad id");
    expect(xml).not.toContain("l&1");
  });

  it("follows pages but stops at the per-collection cap", async () => {
    let n = 0;
    const fetcher: Fetcher = async () => ({
      items: Array.from({ length: 100 }, () => ({ id: `i${n++}` })),
      nextPageToken: `t${n}`,
    });
    const source = SOURCES.find((s) => s.url === "/v1/catalog/menu")!;
    const rows = await collect(API, source, fetcher, Date.now() + 5000);
    expect(rows).toHaveLength(PER_SOURCE_CAP);
    expect(n).toBe(PER_SOURCE_CAP);
  });

  it("the handler sends XML with edge caching", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 503 })));
    const res: any = { headers: {}, setHeader(k: string, v: string) { this.headers[k] = v; }, status(c: number) { this.code = c; return this; }, send(b: string) { this.body = b; } };
    await sitemapHandler({ headers: { host: "auraliberia.com" } }, res);
    expect(res.code).toBe(200);
    expect(res.headers["Content-Type"]).toBe("application/xml; charset=utf-8");
    expect(res.headers["Cache-Control"]).toMatch(/s-maxage=3600/);
    expect(res.body).toContain("<loc>https://auraliberia.com/groceries</loc>");
    vi.unstubAllGlobals();
  });
});
