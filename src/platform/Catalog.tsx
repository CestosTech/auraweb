import { KitchenDeliveryPills } from "./DeliveryEstimate";
import React, { useEffect, useId, useRef, useState } from "react";
import {
  Heart,
  Search,
  SlidersHorizontal,
  Plus,
  MessageCircle,
  Phone,
  Share2,
  ShoppingBag,
  ShoppingCart,
  Store,
  Smartphone,
  Shirt,
  UtensilsCrossed,
  Bookmark,
  ShoppingBasket,
  MapPin,
  Navigation,
  ArrowLeft,
  ArrowRight,
  Clock,
  Star,
  RefreshCw,
  ChevronRight,
  X,
  LayoutGrid,
  WashingMachine,
  Watch,
  Sofa,
} from "lucide-react";
import { command } from "../utils/commandApi";
import { useAuth } from "../context/AuthContext";
import { useRemote, friendly } from "./hooks";
import { usePlatform, go } from "./context";
import { auraShareUrl } from "./share";
import { useSeo } from "./seo";
import {
  Kind,
  Row,
  catalogs,
  titles,
  money,
  nameOf,
  imageOf,
  deal,
  recommend,
  label,
} from "./model";
import {
  Photo,
  Button,
  Dialog,
  Select,
  Field,
  Notice,
  Empty,
  Busy,
  GridSkeleton,
  ShoeIcon,
  BeautyIcon,
} from "./ui";
import { Gallery } from "./Gallery";
import { CartSheet } from "./Commerce";
import { RouteDirectionsDialog } from "./Location";
import { AvailabilityNote } from "./MerchantTools";
import { SearchResults } from "./CustomerPolish";
import { itemFields, placeFields, rankSearch, suggestionFor } from "./search";
import { useT } from "./i18n";
import { ItemPopularity, itemPopularity, pageTracker, usePopularity } from "./item-popularity";
import { GrowEmpty, type GrowKind } from "./GrowEmpty";
// The business portal kind for each catalog: used to create a listing.
const PORTAL_KIND: Record<Kind, GrowKind> = {
  food: "restaurant",
  grocery: "supermarket",
  property: "property",
  motor: "motors",
  lifestyle: "lifestyle",
};
const merchantOf = (r: Row, k: Kind) =>
  k === "food"
    ? r.restaurantId
    : k === "grocery"
      ? r.supermarketId
      : r.vendorId || r.workspaceId;
export function Catalog({ kind }: { kind: Kind }) {
  const { user } = useAuth(),
    tr = useT();
  const { saved, toggleSaved, cart, requireLogin } = usePlatform(),
    feed = useRemote(`/v1/catalog/${catalogs[kind]}`, undefined, 0, false),
    shops = useRemote(
      ["food", "grocery"].includes(kind)
        ? `/v1/catalog/${kind === "food" ? "restaurants" : "supermarkets"}`
        : null,
      undefined,
      0,
      false,
    );
  const [items, setItems] = useState<Row[]>([]),
    [cursor, setCursor] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null),
    // "?q=" opens the page with a search already typed (Not found page, search engines).
    [query, setQuery] = useState(() =>
      (new URLSearchParams(location.search).get("q") || "").slice(0, 120),
    ),
    [merchant, setMerchant] = useState(
      new URLSearchParams(location.search).get(kind === "food" ? "kitchen" : "business") || "",
    ),
    [tab, setTab] = useState(
      new URLSearchParams(location.search).get("tab") === "saved"
        ? "saved"
        : "shopping",
    ),
    [department, setDepartment] = useState(""),
    [category, setCategory] = useState(""),
    [filters, setFilters] = useState<Row>({}),
    [filterOpen, setFilterOpen] = useState(false),
    [detail, setDetail] = useState<Row | null>(null),
    [basket, setBasket] = useState(false),
    [nearby, setNearby] = useState("");
  const popularity = usePopularity(catalogs[kind]),
    pages = useRef(pageTracker());
  // Count each item opened, however it was opened (card, link, search).
  useEffect(() => {
    if (detail?.id) itemPopularity.opened(catalogs[kind], String(detail.id));
  }, [detail?.id, kind]);
  const manual = useRef(Boolean(merchant));
  const paginationSentinel = useRef<HTMLDivElement>(null);
  const pagingRef = useRef(false);
  const merchantPagesRef = useRef(0);
  const selectMerchant = (nextId: string) => {
    manual.current = true;
    setMerchant(nextId);
    setCategory("");
    setQuery("");
    setFilters({});
    setTab("shopping");
    if (!nextId) {
      setNearby("");
      try {
        sessionStorage.removeItem("aura_dining_merchant");
      } catch {}
    }
    try {
      const u = new URL(location.href);
      const param = kind === "food" ? "kitchen" : "business";
      if (nextId) u.searchParams.set(param, nextId);
      else u.searchParams.delete(param);
      history.replaceState(null, "", u.pathname + u.search + u.hash);
    } catch {}
  };
  const familiar = useRemote(
    kind === "food" && merchant && user
      ? "/v1/food-recommendations?restaurantId=" + encodeURIComponent(merchant)
      : null,
  );
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get("tab") === "saved")
      void requireLogin().then((ok) => {
        if (ok) setTab("saved");
      });
    const businessParam = params.get(kind === "food" ? "kitchen" : "business") || "";
    if (businessParam !== merchant) {
      manual.current = Boolean(businessParam);
      setMerchant(businessParam);
      setCategory("");
    }
  }, [location.search]);
  useEffect(() => {
    try {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    } catch {}
  }, [tab, merchant]);
  useEffect(() => {
    if (feed.data) {
      setItems(feed.data.items || []);
      setCursor(feed.data.nextPageToken || null);
      merchantPagesRef.current = 0;
    }
  }, [feed.data]);
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("item");
    if (!id) return;
    const found = items.find((i) => i.id === id);
    if (found) {
      setDetail(found);
      return;
    }
    if (["food", "grocery"].includes(kind) && feed.loading) return;
    let alive = true;
    void (async () => {
      try {
        const r = await command(
          `/v1/shared-listings/${kind}/${encodeURIComponent(id)}`,
          undefined,
          undefined,
          false,
        );
        if (alive && r?.item) {
          setDetail(r.item);
          return;
        }
      } catch (e) {
        if (!["food", "grocery"].includes(kind)) {
          if (alive) setError(friendly(e));
          return;
        }
      }
      if (!["food", "grocery"].includes(kind)) return;
      let pageToken = cursor;
      for (let page = 0; page < 5 && pageToken && alive; page++) {
        try {
          const next = await command(
            `/v1/catalog/${catalogs[kind]}?pageToken=${encodeURIComponent(pageToken)}`,
            undefined,
            undefined,
            false,
          );
          const match = (next.items || []).find((i: Row) => i.id === id);
          if (match) {
            if (alive) setDetail(match);
            return;
          }
          pageToken = next.nextPageToken || null;
        } catch {
          break;
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [items, location.search, kind, feed.loading]);
  useEffect(() => {
    if (
      kind !== "food" ||
      !shops.data ||
      manual.current ||
      !navigator.geolocation
    )
      return;
    navigator.geolocation.getCurrentPosition(
      (fix) => {
        if (manual.current || fix.coords.accuracy > 25) return;
        const matches = (shops.data.items || []).filter((s: Row) => {
          if (!s.coords) return false;
          const lat = (s.coords.lat - fix.coords.latitude) * 111320,
            lng =
              (s.coords.lng - fix.coords.longitude) *
              111320 *
              Math.cos((fix.coords.latitude * Math.PI) / 180);
          return (
            Math.hypot(lat, lng) + fix.coords.accuracy <=
            Math.min(60, s.dineInRadiusMeters || 40)
          );
        });
        if (matches.length === 1) {
          setMerchant(matches[0].id);
          setNearby(matches[0].name);
          sessionStorage.setItem("aura_dining_merchant", matches[0].id);
        }
      },
      () => {},
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
    );
  }, [kind, shops.data]);
  const loadMore = async () => {
    if (!cursor || pagingRef.current) return;
    pagingRef.current = true;
    setBusy(true);
    setError(null);
    try {
      const next = await command(
        `/v1/catalog/${catalogs[kind]}?pageToken=${encodeURIComponent(cursor!)}`,
        undefined,
        undefined,
        false,
      );
      setItems((old) => [
        ...new Map([...old, ...next.items].map((i: Row) => [i.id, i])).values(),
      ]);
      setCursor(next.nextPageToken || null);
    } catch (e) {
      setError(friendly(e));
    } finally {
      pagingRef.current = false;
      setBusy(false);
    }
  };
  useEffect(() => {
    if (!merchant || !cursor || busy || error || merchantPagesRef.current >= 10)
      return;
    merchantPagesRef.current += 1;
    void loadMore();
  }, [merchant, cursor, busy, error]);
  useEffect(() => {
    const target = paginationSentinel.current;
    if (!target || !cursor || busy) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) void loadMore();
      },
      { rootMargin: "700px 0px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [cursor, busy]);
  const dept = (r: Row) =>
    [r.department, r.categoryLabel, r.category, r.subcategory]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
  const matchesDepartment = (r: Row, value: string) => {
    const text = dept(r);
    const patterns: Record<string, RegExp> = {
      electronics:
        /phone|computer|tablet|solar|audio|electronic|gadget|camera/i,
      fashion: /cloth|fashion|dress|shirt|trouser|apparel/i,
      shoes: /shoe|footwear|sneaker|sandals/i,
      beauty: /beauty|cosmetic|skincare|haircare|makeup|fragrance/i,
      appliances: /appliance|refrigerator|fridge|washing machine|microwave/i,
      accessories: /accessor|jewelry|jewellery|handbag|watch|bag/i,
      furniture: /furniture|sofa|chair|table|bedroom|living room/i,
    };
    return text.includes(value) || !!patterns[value]?.test(text);
  };
  // Ranked search: accents, word prefixes and one typo are forgiven.
  const searchText = query.trim(),
    itemHits = searchText ? rankSearch(items, searchText, itemFields) : [],
    itemScore = new Map(itemHits.map((h) => [h.item.id, h.score]));
  const matching = items.filter((r) => {
      if (
        kind === "food" &&
        !merchant &&
        /drink|beverage|juice|coffee|soda/i.test(r.category || "")
      )
        return false;
      if (merchant && merchantOf(r, kind) !== merchant) return false;
      if (department && !matchesDepartment(r, department)) return false;
      if (
        category &&
        String(r.categoryLabel || r.category || "").toLowerCase() !==
          category.toLowerCase()
      )
        return false;
      if (tab === "saved" && !saved.has(`${catalogs[kind]}:${r.id}`))
        return false;
      if (searchText && !itemScore.has(r.id)) return false;
      const d = deal(r);
      if (
        (filters.min && d.price < Number(filters.min)) ||
        (filters.max && d.price > Number(filters.max))
      )
        return false;
      if (
        (filters.sale && !d.active) ||
        (filters.stock && (r.inStock === false || r.isAvailable === false))
      )
        return false;
      for (const f of [
        "subcategory",
        "dealType",
        "propertyType",
        "neighborhood",
        "make",
        "condition",
        "listingType",
        "audience",
        "brand",
      ])
        if (
          filters[f] &&
          String(r[f] || "").toLowerCase() !== String(filters[f]).toLowerCase()
        )
          return false;
      if (filters.bedrooms && Number(r.bedrooms) < Number(filters.bedrooms))
        return false;
      if (filters.yearMin && Number(r.year) < Number(filters.yearMin))
        return false;
      return true;
    });
  // Price sorts and search keep their own ranking. Otherwise every item gets
  // a fair turn and popular ones come up more often (see item-popularity.ts).
  const pageOf = pages.current(items.map((r) => String(r.id)));
  const filtered =
    filters.sort || searchText || tab === "saved"
      ? matching.sort((a, b) =>
          filters.sort === "price_asc"
            ? deal(a).price - deal(b).price
            : filters.sort === "price_desc"
              ? deal(b).price - deal(a).price
              : searchText
                ? (itemScore.get(b.id) ?? 0) - (itemScore.get(a.id) ?? 0)
                : 0,
        )
      : popularity.order(matching, (r) => String(r.id), {
          kind: catalogs[kind],
          page: (r) => pageOf(String(r.id)),
        });
  const shopRows = shops.data?.items || [];
  // Nothing listed in this section at all (not just filtered away): the page
  // invites people to list or to invite someone who should.
  const growKind = PORTAL_KIND[kind];
  const sectionEmpty =
    !items.length && !cursor && !feed.loading && !error && !feed.error;
  // With nothing listed and no shops to show, the page is just the invitation
  // card: no search, create, filter or category controls around it.
  const nothingYet =
    sectionEmpty && !shopRows.length && !shops.loading && !shops.error && tab !== "saved";
  // Customers searching food, groceries or shopping see grouped results.
  const searching =
    !!searchText && tab === "shopping" && ["food", "grocery", "lifestyle"].includes(kind);
  const placeHits = searching && !merchant ? rankSearch(shopRows as Row[], searchText, placeFields) : [];
  const searchSuggestion = searching
    ? suggestionFor([...placeHits, ...itemHits].sort((a, b) => b.score - a.score))
    : undefined;
  const selectedMerchant = shopRows.find((s: Row) => s.id === merchant),
    categoryOrder: string[] = Array.isArray(selectedMerchant?.categoryOrder)
      ? selectedMerchant.categoryOrder
      : [],
    featuredItemIds: string[] = Array.isArray(selectedMerchant?.featuredItemIds)
      ? selectedMerchant.featuredItemIds
      : [];
  const categories = [
    ...new Set(
      items
        .filter(
          (r) =>
            (!merchant || merchantOf(r, kind) === merchant) &&
            (!department || matchesDepartment(r, department)),
        )
        .map((r) => String(r.categoryLabel || r.category || "General").trim()),
    ),
  ]
    .filter(
      (c, i, a) =>
        a.findIndex((v) => v.toLowerCase() === c.toLowerCase()) === i,
    )
    .sort((a, b) => {
      const ai = categoryOrder.findIndex(
          (v) => v.toLowerCase() === a.toLowerCase(),
        ),
        bi = categoryOrder.findIndex(
          (v) => v.toLowerCase() === b.toLowerCase(),
        );
      if (ai >= 0 || bi >= 0)
        return (
          (ai < 0 ? Number.MAX_SAFE_INTEGER : ai) -
          (bi < 0 ? Number.MAX_SAFE_INTEGER : bi)
        );
      return a.localeCompare(b);
    });
  const bf = filtered.filter((i) => deal(i).blackFriday),
    sales = filtered.filter((i) => deal(i).active && !deal(i).blackFriday);
  // The business's featured picks stay first. After them, popular dishes and
  // chef specials come up more often, but every item gets a turn.
  const featuredRank = (r: Row) => {
    const i = featuredItemIds.indexOf(r.id);
    return i < 0 ? Number.MAX_SAFE_INTEGER : i;
  };
  const spotlightPool = ItemPopularity.enabled
    ? popularity
        .order(filtered, (r) => String(r.id), {
          kind: catalogs[kind],
          boost: (r) => (r.isChefSpecial ? 2 : 0) + (r.isPopular ? 1 : 0),
        })
        .sort((a, b) => featuredRank(a) - featuredRank(b))
    : [...filtered].sort((a, b) => {
    const af = featuredItemIds.indexOf(a.id),
      bf = featuredItemIds.indexOf(b.id);
    if (af >= 0 || bf >= 0)
      return (
        (af < 0 ? Number.MAX_SAFE_INTEGER : af) -
        (bf < 0 ? Number.MAX_SAFE_INTEGER : bf)
      );
    return (
      Number(b.isPopular || b.isChefSpecial || 0) * 3 +
      Number(b.rating || 0) -
      Number(a.isPopular || a.isChefSpecial || 0) * 3 -
      Number(a.rating || 0)
    );
  });
  const count = cart
    .filter((l) => l.kind === kind)
    .reduce((n, l) => n + l.quantity, 0);
  const row = (
    data: Row[],
    heading?: string,
    eyebrow?: string,
    clean = false,
  ) => (
    <section className="a-section">
      {(heading || eyebrow) && (
        <div className="a-section-heading">
          <div>
            {eyebrow && <span className="a-eyebrow">{eyebrow}</span>}
            {heading && <h2>{heading}</h2>}
          </div>
        </div>
      )}
      <div className={`a-feature-row${clean ? " is-clean" : ""}`}>
        {data.map((r) => (
          <FeatureCard
            key={r.id}
            item={r}
            clean={clean}
            portrait={clean && kind === "lifestyle"}
            onOpen={() => setDetail(r)}
          />
        ))}
      </div>
    </section>
  );
  const allMerchantItemsCount = merchant
    ? items.filter((r) => merchantOf(r, kind) === merchant).length
    : items.length;
  const showKitchenStorefront =
    kind === "food" && Boolean(merchant) && tab === "shopping";
  const sharedBusiness = kind !== "food" && merchant && new URLSearchParams(location.search).has("business");
  const sharedBusinessItem = sharedBusiness ? items.find((r) => merchantOf(r, kind) === merchant) : null;
  const familiarItems = (familiar.data?.items || [])
    .map((p: Row) => items.find((i) => i.id === p.itemId))
    .filter(Boolean);
  const featuredKitchenItems =
    featuredItemIds.length > 0
      ? filtered.filter((i) => featuredItemIds.includes(i.id))
      : [];
  // Ensure each item renders in at most one section on the main catalog page:
  // deals claim items first so sale items never repeat in spotlight or the grid.
  const shownIds = new Set<string>();
  const claimUnique = (list: Row[]) =>
    list.filter((r) => {
      if (shownIds.has(r.id)) return false;
      shownIds.add(r.id);
      return true;
    });
  const bfRow = tab === "shopping" ? claimUnique(bf) : [];
  const salesRow = tab === "shopping" ? claimUnique(sales) : [];
  const familiarRow = tab === "shopping" ? claimUnique(familiarItems) : [];
  const remainingSpotlight = spotlightPool.filter((r) => !shownIds.has(r.id));
  const spotlightLimit = Math.min(
    kind === "food" ? 10 : 6,
    Math.max(0, remainingSpotlight.length - 4),
  );
  const spotlightRow =
    tab === "shopping" && !bfRow.length && spotlightLimit > 0
      ? claimUnique(remainingSpotlight.slice(0, spotlightLimit))
      : [];
  const gridItems =
    tab === "saved" || filters.sale || filters.sort
      ? filtered
      : filtered.filter((r) => !shownIds.has(r.id));
  const hasDock = ["food", "grocery", "lifestyle"].includes(kind);
  return (
    <>
      <section className={`a-page${hasDock ? " has-dock" : ""}`}>
        {sharedBusiness && <div className="a-row between gap-3">
          <h1>{selectedMerchant?.name || sharedBusinessItem?.businessName || sharedBusinessItem?.vendorName || "Business listings"}</h1>
          <Button secondary onClick={() => selectMerchant("")}>Browse all</Button>
        </div>}
        {nearby && (
          <div className="a-card a-row between" style={{ marginBottom: 16 }}>
            <span>
              <MapPin size={16} />
              You’re near {nearby}. Dine-in is ready.
            </span>
            <button onClick={() => selectMerchant("")}>
              Show all kitchens
            </button>
          </div>
        )}
        {showKitchenStorefront ? (
          shops.loading && !selectedMerchant ? (
            <Busy text="Opening kitchen…" />
          ) : selectedMerchant ? (
            <KitchenStorefront
              kitchen={selectedMerchant}
              items={filtered}
              allKitchenItemsCount={allMerchantItemsCount}
              categories={categories}
              category={category}
              onCategory={setCategory}
              query={query}
              onQuery={setQuery}
              loading={feed.loading || (allMerchantItemsCount === 0 && Boolean(cursor))}
              refreshing={feed.loading || shops.loading || busy}
              error={error || feed.error || shops.error}
              onRefresh={() => {
                feed.reload();
                shops.reload();
              }}
              onBack={() => selectMerchant("")}
              onOpenItem={setDetail}
              familiarItems={familiarItems}
              featuredItems={featuredKitchenItems}
              onResetFilters={() => {
                setFilters({});
                setQuery("");
                setCategory("");
              }}
            />
          ) : (
            <Empty title="Kitchen not found">
              <p>This kitchen may be unavailable right now.</p>
              <Button secondary onClick={() => selectMerchant("")}>
                Back to all kitchens
              </Button>
            </Empty>
          )
        ) : (
          <>
            {tab === "shopping" &&
              !searching &&
              familiarRow.length > 0 &&
              row(
                familiarRow,
                tr("home.familiar"),
                tr("home.familiarEyebrow"),
              )}
            {tab === "shopping" &&
              !searching &&
              bfRow.length > 0 &&
              row(bfRow, tr("home.blackFriday"), tr("home.blackFridayEyebrow"))}
            {tab === "shopping" &&
              !searching &&
              !bfRow.length &&
              spotlightRow.length > 0 &&
              (kind === "food" ? (
                row(spotlightRow, tr("home.popular"), tr("home.popularEyebrow"))
              ) : (
                <SpotlightHero
                  items={spotlightRow}
                  kind={kind}
                  onOpen={(r) => setDetail(r)}
                />
              ))}
            {tab === "shopping" &&
              !searching &&
              salesRow.length > 0 &&
              row(salesRow, tr("home.sale"), tr("home.saleEyebrow"))}
            {tab !== "saved" && !nothingYet && (
              <>
                <div className="a-catalog-top">
                  <div className="a-search" role="search">
                    <Search size={20} aria-hidden="true" />
                    <input
                      type="search"
                      aria-label={tr(`search.${kind}`)}
                      placeholder={tr(`search.${kind}`)}
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                    {query && (
                      <button
                        type="button"
                        className="a-search-clear"
                        aria-label={tr("search.clear")}
                        onClick={() => setQuery("")}
                      >
                        <X size={14} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <button
                    className="a-create-plus"
                    aria-label={`Create in ${titles[kind]}`}
                    title={`Create in ${titles[kind]}`}
                    onClick={async () => {
                      if (!(await requireLogin())) return;
                      go(`/portal?kind=${growKind}&create=1`);
                    }}
                  >
                    <Plus size={21} strokeWidth={2.7} />
                  </button>
                  <button
                    className="a-icon"
                    aria-label={tr("filters.open")}
                    onClick={() => setFilterOpen(true)}
                  >
                    <SlidersHorizontal size={21} aria-hidden="true" />
                    {Object.values(filters).some(Boolean) && (
                      <span className="a-count">•</span>
                    )}
                  </button>
                </div>
                {kind === "lifestyle" && (
                  <div className="a-chips" aria-label="Shopping departments">
                    {([
                      ["", "All", LayoutGrid],
                      ["electronics", "Electronics", Smartphone],
                      ["fashion", "Fashion", Shirt],
                      ["shoes", "Shoes", ShoeIcon],
                      ["beauty", "Beauty", BeautyIcon],
                      ["appliances", "Appliances", WashingMachine],
                      ["accessories", "Accessories", Watch],
                      ["furniture", "Furniture", Sofa],
                    ] as const).map(([value, title, Icon]) => (
                      <button
                        key={value}
                        className={`a-dept-chip${department === value ? " active" : ""}`}
                        onClick={() => {
                          setDepartment(value);
                          setCategory("");
                        }}
                      >
                        <Icon size={16} aria-hidden="true" />
                        {title}
                      </button>
                    ))}
                  </div>
                )}
                <div className="a-chips">
                  <button
                    className={!category ? "active" : ""}
                    onClick={() => setCategory("")}
                  >
                    {tr("home.all")}
                  </button>
                  {categories.map((c) => (
                    <button
                      key={c}
                      className={category === c ? "active" : ""}
                      onClick={() => setCategory(c)}
                    >
                      {label(c)}
                    </button>
                  ))}
                </div>
                {["food", "grocery"].includes(kind) && (
                  <div className="a-chips">
                    <button
                      className={!merchant ? "active" : ""}
                      onClick={() => selectMerchant("")}
                    >
                      {tr(kind === "food" ? "home.allKitchens" : "home.allShops")}
                    </button>
                    {shopRows.map((s: Row) => (
                      <button
                        key={s.id}
                        className={merchant === s.id ? "active" : ""}
                        onClick={() => selectMerchant(s.id)}
                      >
                        {s.name}
                      </button>
                    ))}
                  </div>
                )}
                {Object.entries(filters).some(
                  ([k, v]) => !["sort", "sale"].includes(k) && Boolean(v),
                ) && (
                  <div className="a-active-filters" aria-label="Active filters">
                    {Object.entries(filters)
                      .filter(
                        ([k, v]) =>
                          !["sort", "sale"].includes(k) && Boolean(v),
                      )
                      .map(([k, v]) => (
                        <button
                          key={k}
                          type="button"
                          className="a-filter-pill"
                          onClick={() =>
                            setFilters((old) => {
                              const next = { ...old };
                              delete next[k];
                              return next;
                            })
                          }
                        >
                          {label(k)}:{" "}
                          {v === true ? "Yes" : String(v)}
                          <X size={13} />
                        </button>
                      ))}
                    <button
                      type="button"
                      className="a-text-link"
                      style={{ fontSize: 12 }}
                      onClick={() =>
                        setFilters((old) => ({
                          ...(old.sort ? { sort: old.sort } : {}),
                          ...(old.sale ? { sale: old.sale } : {}),
                        }))
                      }
                    >
                      Clear all
                    </button>
                  </div>
                )}
              </>
            )}
            <Notice
              error={error || feed.error || shops.error}
              retry={feed.reload}
            />
            {feed.loading ? (
              <GridSkeleton />
            ) : searching ? (
              <SearchResults
                query={searchText}
                suggestion={searchSuggestion}
                onSuggest={setQuery}
                groups={[
                  {
                    key: "places",
                    title: tr("search.places"),
                    items: placeHits.map((h) => h.item),
                    render: (s) => (
                      <MerchantCard
                        merchant={s}
                        compact
                        type={kind === "food" ? "kitchen" : "shop"}
                        onOpen={() => selectMerchant(s.id)}
                      />
                    ),
                  },
                  {
                    key: "items",
                    title: tr(kind === "food" ? "search.dishes" : kind === "grocery" ? "search.groceries" : "search.items"),
                    items: filtered,
                    render: (r) => (
                      <ProductCard
                        item={r}
                        kind={kind}
                        hideFavorite={kind === "food"}
                        onOpen={() => setDetail(r)}
                      />
                    ),
                  },
                ]}
              />
            ) : tab === "shops" && !shopRows.length && !shops.loading && !shops.error ? (
              <GrowEmpty kind={growKind} />
            ) : tab === "shops" ? (
              <div className="a-grid">
                {shopRows.map((s: Row) => (
                  <MerchantCard
                    key={s.id}
                    merchant={s}
                    type={kind === "food" ? "kitchen" : "shop"}
                    onOpen={() => selectMerchant(s.id)}
                  />
                ))}
              </div>
            ) : (
              <>
                {(tab === "saved" ||
                  gridItems.length > 0 ||
                  filters.sale ||
                  filters.sort) && (
                  <div className="a-section-heading a-grid-bar">
                    <h2>
                      {tab === "saved"
                        ? tr("home.saved", { n: filtered.length })
                        : tr("home.finds", { n: gridItems.length })}
                    </h2>
                    {tab !== "saved" && (
                      <div className="a-sort-bar" role="group" aria-label={tr("sort.label")}>
                        <button
                          type="button"
                          className={!filters.sort && !filters.sale ? "active" : ""}
                          onClick={() =>
                            setFilters((old) => {
                              const next = { ...old };
                              delete next.sort;
                              delete next.sale;
                              return next;
                            })
                          }
                        >
                          {tr("sort.featured")}
                        </button>
                        {(items.some((r) => deal(r).active) || filters.sale) && (
                          <button
                            type="button"
                            className={filters.sale ? "active" : ""}
                            onClick={() =>
                              setFilters((old) => ({
                                ...old,
                                sale: !old.sale || undefined,
                              }))
                            }
                          >
                            {tr("sort.sale")}
                          </button>
                        )}
                        <button
                          type="button"
                          className={filters.sort === "price_asc" ? "active" : ""}
                          onClick={() =>
                            setFilters((old) => ({
                              ...old,
                              sort:
                                old.sort === "price_asc"
                                  ? undefined
                                  : "price_asc",
                            }))
                          }
                        >
                          {tr("sort.low")}
                        </button>
                        <button
                          type="button"
                          className={filters.sort === "price_desc" ? "active" : ""}
                          onClick={() =>
                            setFilters((old) => ({
                              ...old,
                              sort:
                                old.sort === "price_desc"
                                  ? undefined
                                  : "price_desc",
                            }))
                          }
                        >
                          {tr("sort.high")}
                        </button>
                      </div>
                    )}
                  </div>
                )}
                {sectionEmpty && tab === "shopping" && <GrowEmpty kind={growKind} />}
                {!filtered.length && !(sectionEmpty && tab === "shopping") && (
                  <Empty
                    title={
                      tab === "saved" ? tr("empty.noSaved") : tr("empty.noMatch")
                    }
                  >
                    <p>
                      {tab === "saved"
                        ? tr("empty.noSavedHint")
                        : tr("empty.noMatchHint")}
                    </p>
                    <Button
                      secondary
                      onClick={() => {
                        if (tab === "saved") {
                          setTab("shopping");
                          return;
                        }
                        setFilters({});
                        setQuery("");
                        setCategory("");
                        setDepartment("");
                      }}
                    >
                      {tab === "saved" ? tr("empty.browse") : tr("empty.reset")}
                    </Button>
                  </Empty>
                )}
                {gridItems.length > 0 && (
                  <div className="a-grid">
                    {(tab === "saved" ? gridItems : gridItems.slice(0, 12)).map((r) => (
                      <ProductCard
                        key={r.id}
                        item={r}
                        kind={kind}
                        hideFavorite={kind === "food"}
                        onOpen={() => setDetail(r)}
                      />
                    ))}
                  </div>
                )}
                {tab !== "saved" &&
                  kind === "food" &&
                  !merchant &&
                  shopRows.length > 0 && (
                    <section className="a-section">
                      <div className="a-section-heading">
                        <h2>{tr("home.kitchens")}</h2>
                        <Button
                          secondary
                          onClick={() =>
                            setTab(tab === "shops" ? "shopping" : "shops")
                          }
                        >
                          {tr("home.exploreKitchens")}
                        </Button>
                      </div>
                      <div className="a-feature-row">
                        {shopRows.slice(0, 6).map((s: Row) => (
                          <MerchantCard
                            key={s.id}
                            merchant={s}
                            compact
                            type="kitchen"
                            onOpen={() => selectMerchant(s.id)}
                          />
                        ))}
                      </div>
                    </section>
                  )}
                {tab !== "saved" && gridItems.length > 12 && (
                  <section className="a-section">
                    <h2>{tr("home.more")}</h2>
                    <div className="a-grid">
                      {gridItems.slice(12).map((r) => (
                        <ProductCard
                          key={r.id}
                          item={r}
                          kind={kind}
                          hideFavorite={kind === "food"}
                          onOpen={() => setDetail(r)}
                        />
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}
          </>
        )}
        {cursor && (
          <div className="a-section" ref={paginationSentinel}>
            <Button secondary disabled={busy} onClick={loadMore}>
              {busy ? "Loading more…" : "Load more items"}
            </Button>
          </div>
        )}
      </section>
      {["food", "grocery", "lifestyle"].includes(kind) && (
        <nav className="a-bottom-tabs" aria-label={`${titles[kind]} sections`}>
          {kind === "lifestyle" ? (
            <>
              {["electronics", "fashion", "shoes"].map((d) => (
                <button
                  key={d}
                  className={department === d ? "active" : ""}
                  onClick={() => {
                    setDepartment(department === d ? "" : d);
                    setCategory("");
                    setFilters({});
                    setTab("shopping");
                  }}
                >
                  {d === "shoes" ? (
                    <ShoeIcon size={18} />
                  ) : d === "fashion" ? (
                    <Shirt size={18} />
                  ) : (
                    <Smartphone size={18} />
                  )}{" "}
                  {label(d)}
                </button>
              ))}
              <button onClick={() => setBasket(true)}>
                <ShoppingBag size={18} />
                {tr("tabs.cart")}
                {count > 0 && <small className="a-count">{count}</small>}
              </button>
            </>
          ) : (
            <>
              <button
                className={tab === "shopping" ? "active" : ""}
                onClick={() => setTab("shopping")}
              >
                {kind === "food" ? (
                  <UtensilsCrossed size={18} />
                ) : (
                  <ShoppingBag size={18} />
                )}
                {tr("tabs.shopping")}
              </button>
              {kind === "grocery" && (
                <button
                  className={tab === "shops" ? "active" : ""}
                  onClick={() => setTab("shops")}
                >
                  <Store size={18} />
                  {tr("tabs.shops")}
                </button>
              )}
              <button
                className={tab === "saved" ? "active" : ""}
                onClick={async () => {
                  if (await requireLogin()) setTab("saved");
                }}
              >
                <Bookmark size={18} />
                {tr("tabs.saved")}
              </button>
              <button onClick={() => setBasket(true)}>
                <ShoppingBasket size={18} />
                {tr("tabs.basket")}
                {count > 0 && <small className="a-count">{count}</small>}
              </button>
            </>
          )}
        </nav>
      )}
      {filterOpen && (
        <Filters
          kind={kind}
          items={items}
          value={filters}
          onApply={(v) => {
            setFilters(v);
            setFilterOpen(false);
          }}
          onClose={() => setFilterOpen(false)}
        />
      )}
      {detail && (
        <ItemDetail
          key={detail.id}
          item={detail}
          kind={kind}
          items={items}
          shops={shopRows}
          onClose={() => {
            setDetail(null);
            if (new URLSearchParams(location.search).has("item")) {
              const u = new URL(location.href);
              u.searchParams.delete("item");
              history.replaceState(null, "", u.pathname + u.search + u.hash);
            }
          }}
          onSelect={setDetail}
        />
      )}
      {basket && (
        <CartSheet
          kind={kind}
          merchants={shopRows}
          onClose={() => setBasket(false)}
        />
      )}
    </>
  );
}
export function period(item: Row) {
  const p = String(item.pricePeriod || item.priceUnit || "");
  return p && p.toLowerCase() !== "total"
    ? p.startsWith("/")
      ? p
      : `/${p}`
    : "";
}
function KitchenStorefront({
  kitchen,
  items,
  allKitchenItemsCount,
  categories,
  category,
  onCategory,
  query,
  onQuery,
  loading,
  refreshing,
  error,
  onRefresh,
  onBack,
  onOpenItem,
  familiarItems,
  featuredItems,
  onResetFilters,
}: {
  kitchen: Row;
  items: Row[];
  allKitchenItemsCount: number;
  categories: string[];
  category: string;
  onCategory: (value: string) => void;
  query: string;
  onQuery: (value: string) => void;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  onRefresh: () => void;
  onBack: () => void;
  onOpenItem: (item: Row) => void;
  familiarItems: Row[];
  featuredItems: Row[];
  onResetFilters: () => void;
}) {
  const { toast } = usePlatform(),
    tr = useT();
  const [logoFailed, setLogoFailed] = useState(false);
  const [directionsOpen, setDirectionsOpen] = useState(false);
  useEffect(() => setLogoFailed(false), [kitchen.id, kitchen.logoImage]);
  const coverImage = String(kitchen.heroImage || "").trim();
  const logoImage = String(kitchen.logoImage || "").trim();
  const isLogoOnlyBanner = !coverImage && Boolean(logoImage);
  const isWithinSchedule = () => {
    const parseMinutes = (value: unknown) => {
      const m = /^(\d{1,2}):([0-5]\d)$/.exec(String(value ?? "").trim());
      if (!m || Number(m[1]) > 23) return null;
      return Number(m[1]) * 60 + Number(m[2]);
    };
    const openMin = parseMinutes(kitchen.openingTime);
    const closeMin = parseMinutes(kitchen.closingTime);
    const openDays: string[] = Array.isArray(kitchen.openDays) ? kitchen.openDays : [];
    if (openMin == null && closeMin == null && !openDays.length) return true;
    try {
      const now = new Date();
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: "Africa/Monrovia",
        weekday: "long",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).formatToParts(now);
      const day = parts.find((p) => p.type === "weekday")?.value || "";
      const hour = Number(parts.find((p) => p.type === "hour")?.value || 0);
      const minute = Number(parts.find((p) => p.type === "minute")?.value || 0);
      if (openDays.length && day && !openDays.some((d) => d.toLowerCase() === day.toLowerCase())) {
        return false;
      }
      if (openMin != null && closeMin != null && openMin !== closeMin) {
        const current = hour * 60 + minute;
        return openMin < closeMin
          ? current >= openMin && current < closeMin
          : current >= openMin || current < closeMin;
      }
    } catch {}
    return true;
  };
  const isClosed = kitchen.isOpen === false || !isWithinSchedule();
  const rating = Number(kitchen.rating || 0);
  const reviewsCount = Number(kitchen.reviewsCount ?? kitchen.reviewCount ?? 0);
  const locationText = [kitchen.neighborhood, kitchen.address]
    .filter(Boolean)
    .filter((v, i, arr) => arr.findIndex((x) => String(x).toLowerCase() === String(v).toLowerCase()) === i)
    .join(" · ");
  const mapsQuery = kitchen.coords?.lat != null && kitchen.coords?.lng != null
    ? `${kitchen.coords.lat},${kitchen.coords.lng}`
    : locationText || kitchen.name;
  const mapsHref = mapsQuery
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}`
    : "";
  const formatBusinessTime = (value: unknown) => {
    const time = /^(\d{1,2}):([0-5]\d)$/.exec(String(value ?? "").trim());
    if (!time || Number(time[1]) > 23) return "";
    const hour = Number(time[1]);
    return `${hour % 12 || 12}:${time[2]} ${hour < 12 ? "AM" : "PM"}`;
  };
  const opensAt = formatBusinessTime(kitchen.openingTime);
  const closesAt = formatBusinessTime(kitchen.closingTime);
  const hoursText = opensAt && closesAt ? `${opensAt} – ${closesAt}` : "";
  const shareKitchen = async () => {
    const rawUrl = `${location.origin}/?kitchen=${encodeURIComponent(kitchen.id)}`;
    const url = await auraShareUrl(rawUrl);
    try {
      if (navigator.share) {
        await navigator.share({
          title: kitchen.name,
          text: [kitchen.name, kitchen.cuisine || kitchen.tagline, "on Aura Liberia"]
            .filter(Boolean)
            .join(" — "),
          url,
        });
      } else {
        await navigator.clipboard.writeText(url);
        toast("Kitchen link copied.");
      }
    } catch (e) {
      if ((e as any)?.name !== "AbortError") toast("Could not share this kitchen.");
    }
  };
  const hasContactMeta = Boolean(locationText || kitchen.phone || hoursText);
  const kitchenShownIds = new Set<string>();
  const claimKitchen = (list: Row[]) =>
    list.filter((r) => {
      if (kitchenShownIds.has(r.id)) return false;
      kitchenShownIds.add(r.id);
      return true;
    });
  const showKitchenHighlights = !query && !category;
  const kitchenSalesRow = showKitchenHighlights
    ? claimKitchen(items.filter((i) => deal(i).active))
    : [];
  const kitchenFamiliarRow = showKitchenHighlights
    ? claimKitchen(familiarItems.filter((f) => items.some((i) => i.id === f.id)))
    : [];
  const kitchenFeaturedRow = showKitchenHighlights
    ? claimKitchen(featuredItems)
    : [];
  const kitchenMenuGridItems = items.filter((r) => !kitchenShownIds.has(r.id));
  return (
    <div className="a-kitchen-view">
      <article className="a-kitchen-card">
        <div
          className={`a-kitchen-banner${isLogoOnlyBanner ? " is-logo-only" : coverImage ? " has-cover" : ""}`}
        >
          {coverImage ? (
            <Photo src={coverImage} alt={kitchen.name} />
          ) : logoImage ? (
            <img
              src={logoImage}
              alt={kitchen.name}
              className="a-kitchen-banner-logo"
              loading="eager"
              decoding="async"
            />
          ) : (
            <div className="a-kitchen-banner-fallback" aria-hidden="true">
              <UtensilsCrossed size={44} />
            </div>
          )}
          <div className="a-kitchen-banner-actions">
            <button
              type="button"
              className="a-kitchen-circle-btn"
              onClick={onBack}
              aria-label="Back to kitchens"
            >
              <ArrowLeft size={20} />
            </button>
            <button
              type="button"
              className="a-kitchen-circle-btn"
              onClick={() => void shareKitchen()}
              aria-label="Share kitchen"
            >
              <Share2 size={19} />
            </button>
          </div>
        </div>
        <div className={`a-kitchen-body${hasContactMeta ? " has-meta" : ""}`}>
          <div className="a-kitchen-main">
            <div className="a-kitchen-title-row">
              {coverImage && logoImage && logoImage !== coverImage && !logoFailed && (
                <img
                  src={logoImage}
                  alt={`${kitchen.name} logo`}
                  className="a-kitchen-inline-logo"
                  onError={() => setLogoFailed(true)}
                />
              )}
              <div className="a-kitchen-title-copy">
                <h1>{kitchen.name}</h1>
                {(kitchen.cuisine || kitchen.tagline) && (
                  <p className="a-kitchen-cuisine">
                    {kitchen.cuisine || kitchen.tagline}
                  </p>
                )}
              </div>
            </div>
            {kitchen.cuisine && kitchen.tagline && (
              <p className="a-kitchen-tagline">{kitchen.tagline}</p>
            )}
            {kitchen.description && (
              <p className="a-kitchen-tagline">{kitchen.description}</p>
            )}
            <div className="a-kitchen-pills">
              <span className={`a-kitchen-pill ${isClosed ? "closed" : "open"}`}>
                <Clock size={14} />
                {isClosed ? "Closed" : "Open now"}
              </span>
              {rating > 0 && reviewsCount > 0 ? (
                <span className="a-kitchen-pill rating">
                  <Star size={14} fill="currentColor" />
                  {rating.toFixed(1)} ({reviewsCount})
                </span>
              ) : (
                <span className="a-kitchen-pill new">
                  <UtensilsCrossed size={14} />
                  New kitchen
                </span>
              )}
              <KitchenDeliveryPills kitchen={kitchen} />
              {Number(kitchen.minOrderUsd) > 0 && (
                <span className="a-kitchen-pill neutral">
                  Min order {money(Number(kitchen.minOrderUsd))}
                </span>
              )}
            </div>
            {isClosed && (
              <p className="a-kitchen-closed-note">
                {opensAt ? `Opens at ${opensAt}` : "This kitchen is currently closed. You can still explore its menu."}
              </p>
            )}
            {!isClosed && <AvailabilityNote merchant={kitchen} />}
          </div>
          {hasContactMeta && (
            <aside className="a-kitchen-meta" aria-label="Kitchen location and contact">
              {locationText && (
                <button
                  type="button"
                  onClick={() => setDirectionsOpen(true)}
                  className="a-kitchen-meta-row a-kitchen-meta-btn"
                  aria-label={`Get directions to ${kitchen.name}`}
                >
                  <MapPin size={17} />
                  <span>{locationText}</span>
                  <ChevronRight size={16} className="a-kitchen-meta-chevron" />
                </button>
              )}
              {kitchen.phone && (
                <a
                  href={`tel:${kitchen.phone}`}
                  className="a-kitchen-meta-row phone"
                >
                  <Phone size={17} />
                  <span>{kitchen.phone}</span>
                </a>
              )}
              {hoursText && (
                <div className="a-kitchen-meta-row">
                  <Clock size={17} />
                  <span>{hoursText}</span>
                </div>
              )}
            </aside>
          )}
        </div>
      </article>

      <section className="a-kitchen-menu">
        <div className="a-kitchen-menu-head">
          <div>
            <h2>Menu</h2>
            {allKitchenItemsCount > 0 && (
              <small>
                {items.length} {items.length === 1 ? "dish" : "dishes"}
              </small>
            )}
          </div>
          <div className="a-kitchen-menu-tools">
            {allKitchenItemsCount > 0 && (
              <div className="a-search a-kitchen-search">
                <Search size={18} aria-hidden="true" />
                <input
                  type="search"
                  aria-label={`Search ${kitchen.name} menu`}
                  placeholder={tr("search.menu")}
                  value={query}
                  onChange={(e) => onQuery(e.target.value)}
                />
                {query && (
                  <button
                    type="button"
                    className="a-search-clear"
                    aria-label="Clear menu search"
                    onClick={() => onQuery("")}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            )}
            <button
              type="button"
              className="a-icon"
              aria-label="Refresh menu"
              title="Refresh menu"
              disabled={refreshing}
              onClick={onRefresh}
            >
              <RefreshCw size={18} className={refreshing ? "spin" : ""} />
            </button>
          </div>
        </div>

        {allKitchenItemsCount > 0 && categories.length > 1 && (
          <div className="a-chips">
            <button
              type="button"
              className={!category ? "active" : ""}
              onClick={() => onCategory("")}
            >
              All
            </button>
            {categories.map((c) => (
              <button
                type="button"
                key={c}
                className={category === c ? "active" : ""}
                onClick={() => onCategory(c)}
              >
                {label(c)}
              </button>
            ))}
          </div>
        )}

        <Notice error={error} retry={onRefresh} />

        {kitchenSalesRow.length > 0 && (
          <section className="a-section">
            <div className="a-section-heading">
              <div>
                <span className="a-eyebrow">A LITTLE MORE VALUE</span>
                <h2>On sale today</h2>
              </div>
            </div>
            <div className="a-feature-row">
              {kitchenSalesRow.map((r) => (
                <FeatureCard key={r.id} item={r} onOpen={() => onOpenItem(r)} />
              ))}
            </div>
          </section>
        )}

        {kitchenFamiliarRow.length > 0 && (
          <section className="a-section">
            <div className="a-section-heading">
              <div>
                <span className="a-eyebrow">INSPIRED BY YOUR PAST PICKS</span>
                <h2>Your kind of meal</h2>
              </div>
            </div>
            <div className="a-feature-row">
              {kitchenFamiliarRow.map((r) => (
                <FeatureCard key={r.id} item={r} onOpen={() => onOpenItem(r)} />
              ))}
            </div>
          </section>
        )}

        {kitchenFeaturedRow.length > 0 && (
          <section className="a-section">
            <div className="a-section-heading">
              <div>
                <span className="a-eyebrow">CHEF HIGHLIGHTS</span>
                <h2>Featured at {kitchen.name}</h2>
              </div>
            </div>
            <div className="a-feature-row">
              {kitchenFeaturedRow.map((r) => (
                <FeatureCard key={r.id} item={r} onOpen={() => onOpenItem(r)} />
              ))}
            </div>
          </section>
        )}

        {loading ? (
          <GridSkeleton count={6} />
        ) : allKitchenItemsCount === 0 ? (
          <div className="a-kitchen-empty">
            <span className="a-kitchen-empty-icon" aria-hidden="true">
              <UtensilsCrossed size={30} />
            </span>
            <h3>No dishes available yet</h3>
            <p>
              Available dishes will appear here when the kitchen publishes its
              menu.
            </p>
          </div>
        ) : !items.length ? (
          <Empty title="No dishes match your search">
            <p>Try a different keyword or view all menu categories.</p>
            <Button secondary onClick={onResetFilters}>
              Reset filters
            </Button>
          </Empty>
        ) : kitchenMenuGridItems.length > 0 ? (
          <div className="a-grid">
            {kitchenMenuGridItems.map((r) => (
              <ProductCard
                key={r.id}
                item={r}
                kind="food"
                hideFavorite
                onOpen={() => onOpenItem(r)}
              />
            ))}
          </div>
        ) : null}
      </section>
      {directionsOpen && (
        <RouteDirectionsDialog
          title="Kitchen directions"
          destinationName={kitchen.name}
          destinationAddress={locationText}
          destinationCoords={kitchen.coords || null}
          onClose={() => setDirectionsOpen(false)}
        />
      )}
    </div>
  );
}
function MerchantCard({
  merchant,
  onOpen,
  compact = false,
  type,
}: {
  merchant: Row;
  onOpen: () => void;
  compact?: boolean;
  type: "kitchen" | "shop";
}) {
  return (
    <button
      className={`a-merchant-card${compact ? " compact" : ""}`}
      onClick={onOpen}
    >
      <Photo src={imageOf(merchant)} alt={nameOf(merchant)} />
      <div className="a-merchant-copy">
        <span>{merchant.neighborhood || "Local business"}</span>
        <strong>{nameOf(merchant)}</strong>
        {!compact && (
          <small>
            {merchant.tagline ||
              merchant.cuisine ||
              "Discover the menu and latest picks"}
          </small>
        )}
        <em>
          Explore {type} <ArrowRight size={14} />
        </em>
      </div>
    </button>
  );
}
function SpotlightHero({
  items,
  kind,
  onOpen,
}: {
  items: Row[];
  kind: Kind;
  onOpen: (item: Row) => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  useEffect(() => {
    setIndex(0);
    trackRef.current?.scrollTo({ left: 0, behavior: "auto" });
  }, [items.length, kind]);
  const getStride = (el: HTMLDivElement) => {
    const first = el.firstElementChild as HTMLElement | null;
    if (!first) return el.clientWidth || 1;
    const style = getComputedStyle(el);
    const gap = parseFloat(style.columnGap || style.gap || "0") || 0;
    return first.offsetWidth + gap || el.clientWidth || 1;
  };
  const jumpTo = (next: number) => {
    const el = trackRef.current;
    if (!el || !items.length) return;
    const clamped = (next + items.length) % items.length;
    setIndex(clamped);
    el.scrollTo({ left: clamped * getStride(el), behavior: "smooth" });
  };
  const onScroll = () => {
    const el = trackRef.current;
    if (!el || !el.clientWidth) return;
    const next = Math.round(el.scrollLeft / getStride(el));
    if (next !== index && next >= 0 && next < items.length) setIndex(next);
  };
  return (
    <section className="a-hero-spotlight" aria-label="Featured items">
      <div className="a-hero-frame">
        <div
          ref={trackRef}
          className="a-hero-track"
          onScroll={onScroll}
        >
          {items.map((item) => {
            const d = deal(item);
            const discountPct =
              d.active && d.original > 0
                ? Math.round((d.saving / d.original) * 100)
                : 0;
            const kicker = [
              item.categoryLabel || (item.category ? label(item.category) : ""),
              item.businessName ||
                item.vendorName ||
                item.supermarketName ||
                item.neighborhood ||
                "",
            ]
              .filter(Boolean)
              .slice(0, 2)
              .join(" · ");
            const colors: string[] =
              kind === "lifestyle" && Array.isArray(item.availableColors)
                ? Array.from(new Set(item.availableColors.filter(Boolean)))
                : [];
            const swatches = colors
              .map((c) => ({ label: c, shade: resolveColorShade(c) }))
              .filter((c) => Boolean(c.shade));
            const sizes: string[] =
              kind === "lifestyle" && Array.isArray(item.availableSizes)
                ? Array.from(new Set(item.availableSizes.filter(Boolean)))
                : [];
            return (
              <div key={item.id} className="a-hero-slide">
                <button
                  type="button"
                  className="a-hero-card"
                  onClick={() => onOpen(item)}
                >
                  <div className="a-hero-media">
                    <Photo
                      src={imageOf(item)}
                      alt={nameOf(item)}
                      className="a-hero-media-img"
                    />
                  </div>
                  <div className="a-hero-copy">
                    <div className="a-hero-pills">
                      {kicker && <span className="a-hero-kicker">{kicker}</span>}
                      {d.active && (
                        <span className="a-hero-deal">
                          {d.blackFriday
                            ? "Black Friday"
                            : discountPct > 0
                              ? `-${discountPct}% OFF`
                              : `Save ${money(d.saving)}`}
                        </span>
                      )}
                    </div>
                    <h3>{nameOf(item)}</h3>
                    {item.description && (
                      <p className="a-hero-desc">{item.description}</p>
                    )}
                    {(swatches.length > 0 || sizes.length > 0) && (
                      <div className="a-hero-variants">
                        {swatches.length > 0 && (
                          <span className="a-mini-swatches">
                            {swatches.slice(0, 5).map((c) => (
                              <span
                                key={c.label}
                                className="a-mini-swatch"
                                style={{ backgroundColor: c.shade }}
                                title={c.label}
                              />
                            ))}
                            {swatches.length > 5 && (
                              <span className="a-mini-more">
                                +{swatches.length - 5}
                              </span>
                            )}
                          </span>
                        )}
                        {sizes.length > 0 && (
                          <span className="a-mini-sizes">
                            {sizes.length <= 4
                              ? sizes.join(" · ")
                              : `${sizes.length} sizes`}
                          </span>
                        )}
                      </div>
                    )}
                    <div className="a-hero-footer">
                      <div className={`a-price a-hero-price${d.active ? " is-sale" : ""}`}>
                        {money(d.price)}
                        {period(item)}
                        {d.active && <del>{money(d.original)}</del>}
                      </div>
                      <span className="a-hero-cta">
                        Shop now <ArrowRight size={16} />
                      </span>
                    </div>
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      </div>
      {items.length > 1 && (
        <div className="a-hero-controls">
          <button
            type="button"
            className="a-hero-nav"
            aria-label="Previous featured item"
            onClick={() => jumpTo(index - 1)}
          >
            <ArrowLeft size={16} />
          </button>
          <div className="a-hero-dots" role="tablist" aria-label="Featured slides">
            {items.map((item, i) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={i === index}
                aria-label={`View featured item ${i + 1}: ${nameOf(item)}`}
                className={i === index ? "active" : ""}
                onClick={() => jumpTo(i)}
              />
            ))}
          </div>
          <button
            type="button"
            className="a-hero-nav"
            aria-label="Next featured item"
            onClick={() => jumpTo(index + 1)}
          >
            <ArrowRight size={16} />
          </button>
        </div>
      )}
    </section>
  );
}

function FeatureCard({
  item,
  clean = false,
  portrait = false,
  onOpen,
}: {
  item: Row;
  clean?: boolean;
  portrait?: boolean;
  onOpen: () => void;
}) {
  const d = deal(item);
  const discountPct =
    d.active && d.original > 0 ? Math.round((d.saving / d.original) * 100) : 0;
  if (clean) {
    return (
      <button
        type="button"
        className={`a-feature-clean${portrait ? " is-portrait" : ""}`}
        onClick={onOpen}
      >
        <div className="a-feature-clean-media">
          <Photo src={imageOf(item)} alt={nameOf(item)} />
          {d.active && (
            <span className="a-product-tag sale">
              {d.blackFriday
                ? "Black Friday"
                : discountPct > 0
                  ? `-${discountPct}%`
                  : `Save ${money(d.saving)}`}
            </span>
          )}
        </div>
        <div className="a-feature-clean-body">
          <h3>{nameOf(item)}</h3>
          <div className={`a-price${d.active ? " is-sale" : ""}`}>
            {money(d.price)}
            {period(item)}
            {d.active && <del>{money(d.original)}</del>}
          </div>
        </div>
      </button>
    );
  }
  return (
    <button type="button" className="a-feature" onClick={onOpen}>
      <div className="a-feature-media">
        <Photo src={imageOf(item)} alt={nameOf(item)} />
      </div>
      <div className="a-feature-body">
        <h3>{nameOf(item)}</h3>
        <div className="a-feature-price">
          <strong className={d.active ? "is-sale" : undefined}>
            {money(d.price)}
            {period(item)}
          </strong>
          {d.active && (
            <>
              <del>{money(d.original)}</del>
              <span className="a-feature-save">Save {money(d.saving)}</span>
            </>
          )}
        </div>
      </div>
    </button>
  );
}

export function ProductCard({
  item,
  kind,
  hideFavorite = false,
  onOpen,
}: {
  item: Row;
  kind: Kind;
  hideFavorite?: boolean;
  onOpen: () => void;
}) {
  const { add, cart, openChat, saved, toggleSaved, toast } = usePlatform(),
    d = deal(item),
    key = `${catalogs[kind]}:${item.id}`,
    unavailable = item.isAvailable === false || item.inStock === false,
    needsOptions =
      kind === "lifestyle" &&
      (item.availableSizes?.length > 0 || item.availableColors?.length > 0),
    inCartQty = ["food", "grocery", "lifestyle"].includes(kind)
      ? cart
          .filter((l) => l.kind === kind && l.item.id === item.id)
          .reduce((n, l) => n + l.quantity, 0)
      : 0,
    photos = Array.isArray(item.images)
      ? item.images.filter((src: unknown) => typeof src === "string" && src)
      : [],
    primaryPhoto = imageOf(item),
    secondaryPhoto = photos.find((src: string) => src !== primaryPhoto) || "",
    discountPct =
      d.active && d.original > 0
        ? Math.round((d.saving / d.original) * 100)
        : 0,
    colors: string[] =
      kind === "lifestyle" && Array.isArray(item.availableColors)
        ? Array.from(new Set(item.availableColors.filter(Boolean)))
        : [],
    sizes: string[] =
      kind === "lifestyle" && Array.isArray(item.availableSizes)
        ? Array.from(new Set(item.availableSizes.filter(Boolean)))
        : [],
    colorSwatches = colors
      .map((c) => ({ label: c, shade: resolveColorShade(c) }))
      .filter((c) => Boolean(c.shade));
  const handleQuickAction = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (unavailable) {
      toast("This item is currently unavailable.");
      return;
    }
    if (kind === "food") {
      onOpen();
      return;
    }
    if (kind === "grocery" || kind === "lifestyle") {
      if (needsOptions) {
        onOpen();
        return;
      }
      void add({ item, kind, quantity: 1 });
      return;
    }
    void openChat(kind, item.id);
  };
  return (
    <article
      className={`a-product${kind === "lifestyle" ? " a-product-portrait" : ""}${unavailable ? " is-unavailable" : ""}`}
    >
      <div className="a-product-media">
        <button
          type="button"
          className={`a-product-media-btn${secondaryPhoto ? " has-alt" : ""}`}
          onClick={onOpen}
          aria-label={`View ${nameOf(item)}`}
        >
          <Photo
            src={primaryPhoto}
            alt={nameOf(item)}
            className="a-product-img-primary"
          />
          {secondaryPhoto && (
            <img
              src={secondaryPhoto}
              alt=""
              loading="lazy"
              decoding="async"
              aria-hidden="true"
              className="a-product-img-secondary"
            />
          )}
        </button>
        {unavailable ? (
          <span className="a-product-tag soldout">Sold out</span>
        ) : d.active ? (
          <span className="a-product-tag sale">
            {d.blackFriday
              ? "Black Friday"
              : discountPct > 0
                ? `-${discountPct}%`
                : `Save ${money(d.saving)}`}
          </span>
        ) : null}
        {!hideFavorite && (
          <button
            type="button"
            className="a-icon"
            aria-label={saved.has(key) ? "Remove saved item" : "Save item"}
            onClick={(e) => {
              e.stopPropagation();
              void toggleSaved(catalogs[kind], item.id);
            }}
          >
            <Heart
              size={18}
              fill={saved.has(key) ? "#d64467" : "none"}
              color={saved.has(key) ? "#d64467" : "currentColor"}
            />
          </button>
        )}
        {photos.length > 1 && (
          <span className="a-product-dots" aria-hidden="true">
            {photos.slice(0, 4).map((_: string, idx: number) => (
              <i key={idx} className={idx === 0 ? "active" : ""} />
            ))}
          </span>
        )}
        <button
          type="button"
          className={`a-add a-add-float${inCartQty > 0 ? " in-cart" : ""}`}
          disabled={unavailable}
          onClick={handleQuickAction}
          aria-label={
            unavailable
              ? "Currently unavailable"
              : kind === "food" || needsOptions
                ? "Choose item options"
                : kind === "grocery"
                  ? "Add to basket"
                  : kind === "lifestyle"
                    ? "Add to cart"
                    : kind === "property" ? "Message owner" : "Message seller"
          }
        >
          {["food", "grocery", "lifestyle"].includes(kind) ? (
            inCartQty > 0 ? (
              <span className="a-add-qty">{inCartQty}</span>
            ) : (
              <Plus size={18} />
            )
          ) : (
            <MessageCircle size={17} />
          )}
        </button>
      </div>
      <div className="a-product-body">
        <div className="a-product-meta">
          <small>
            {item.businessName ||
              item.vendorName ||
              item.supermarketName ||
              item.neighborhood ||
              item.categoryLabel ||
              item.category}
          </small>
          {Number(item.rating) > 0 && (
            <span className="a-product-rating">
              <Star size={11} fill="#edae25" color="#edae25" />
              {Number(item.rating).toFixed(1)}
            </span>
          )}
        </div>
        {(colorSwatches.length > 0 || sizes.length > 0) && (
          <div className="a-product-variants-preview" aria-label="Available options">
            {colorSwatches.length > 0 && (
              <span className="a-mini-swatches">
                {colorSwatches.slice(0, 4).map((c) => (
                  <span
                    key={c.label}
                    className="a-mini-swatch"
                    style={{ backgroundColor: c.shade }}
                    title={c.label}
                  />
                ))}
                {colorSwatches.length > 4 && (
                  <span className="a-mini-more">+{colorSwatches.length - 4}</span>
                )}
              </span>
            )}
            {sizes.length > 0 && (
              <span className="a-mini-sizes">
                {sizes.length <= 3 ? sizes.join(" · ") : `${sizes.length} sizes`}
              </span>
            )}
          </div>
        )}
        <button
          type="button"
          className="a-product-title-btn"
          onClick={onOpen}
        >
          <h3>{nameOf(item)}</h3>
        </button>
        <div className="a-product-bottom">
          <div className={`a-price${d.active ? " is-sale" : ""}`}>
            {money(d.price)}
            {period(item)}
            {d.active && <del>{money(d.original)}</del>}
          </div>
        </div>
      </div>
    </article>
  );
}
const shoppingColorAliases: Record<string, string> = {
  cream: "#fff1d2", charcoal: "#36454f", nude: "#d9ad91",
  burgundy: "#800020", "rose gold": "#b76e79", "navy blue": "#000080",
};
function resolveColorShade(option: string): string | undefined {
  const key = option.trim().toLowerCase();
  const candidate = shoppingColorAliases[key] || key.replace(/[\s-]/g, "");
  return /^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(candidate) ||
    (/^[a-z]+$/.test(candidate) &&
      ![
        "inherit",
        "initial",
        "unset",
        "revert",
        "currentcolor",
        "transparent",
      ].includes(candidate) &&
      globalThis.CSS?.supports?.("color", candidate))
    ? candidate
    : undefined;
}

function ShoppingVariantPicker({ label, options, value, onChange, swatches = false }: {
  label: string;
  options?: string[];
  value: string;
  onChange: (value: string) => void;
  swatches?: boolean;
}) {
  const group = useId();
  if (!options?.length) return null;
  return <fieldset className="a-shop-variants">
    <legend>{label}{swatches && value ? ` · ${value}` : ""}</legend>
    <div className="a-shop-variant-options">
      {Array.from(new Set(options)).map((option) => {
        const shade = swatches ? resolveColorShade(option) : undefined;
        return <label className="a-shop-variant" key={option} title={option}>
          <input className="sr-only" type="radio" name={group} aria-label={option} checked={value === option} onChange={() => onChange(option)} />
          <span className={shade ? "a-shop-swatch" : "a-shop-size"} style={shade ? { backgroundColor: shade } : undefined} aria-hidden="true">
            {shade ? "" : option}
          </span>
        </label>;
      })}
    </div>
  </fieldset>;
}

export function ItemDetail({
  item,
  kind,
  items,
  shops = [],
  onClose,
  onSelect,
}: {
  item: Row;
  kind: Kind;
  items: Row[];
  shops?: Row[];
  onClose: () => void;
  onSelect: (item: Row) => void;
}) {
  const { add, toggleSaved, saved, openChat, toast } = usePlatform(),
    [qty, setQty] = useState(1),
    [addons, setAddons] = useState<string[]>([]),
    [spice, setSpice] = useState(item.availableSpiceLevels?.[0] || ""),
    [size, setSize] = useState(""),
    [color, setColor] = useState(""),
    [notes, setNotes] = useState(""),
    [optionsAlert, setOptionsAlert] = useState(0),
    [directionsOpen, setDirectionsOpen] = useState(false);
  const optionsRef = useRef<HTMLDivElement>(null);
  const contact = useRemote(
      ["property", "motor", "lifestyle"].includes(kind)
        ? `/v1/listings/${kind}/${item.id}/contact`
        : null,
      undefined,
      0,
      false,
    ),
    shop = shops.find((s) => s.id === merchantOf(item, kind)),
    d = deal(item),
    catalogPaths = {
      food: "/food",
      grocery: "/groceries",
      property: "/homes",
      motor: "/motors",
      lifestyle: "/lifestyle",
    },
    itemImage = imageOf(item);
  useSeo({
    title: nameOf(item),
    description:
      item.description ||
      `${nameOf(item)} — ${money(d.price)}${period(item)} on Aura Liberia.`,
    image: itemImage || undefined,
    url: `${location.origin}${catalogPaths[kind]}?item=${encodeURIComponent(item.id)}`,
    type: "product",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "Product",
      name: nameOf(item),
      description: item.description || nameOf(item),
      ...(itemImage ? { image: [itemImage] } : {}),
      offers: {
        "@type": "Offer",
        priceCurrency: "USD",
        price: d.price,
        availability: "https://schema.org/InStock",
      },
    },
  });
  useEffect(() => {
    setQty(1);
    setAddons([]);
    setSize("");
    setColor("");
    setNotes("");
    setOptionsAlert(0);
    setSpice(item.availableSpiceLevels?.[0] || "");
    try {
      document
        .querySelector(".a-dialog-body")
        ?.scrollTo?.({ top: 0, left: 0, behavior: "auto" });
    } catch {}
  }, [item.id]);
  const share = async () => {
    const rawUrl =
      location.origin +
      catalogPaths[kind] +
      "?item=" +
      encodeURIComponent(item.id);
    const url = await auraShareUrl(rawUrl);
    try {
      if (navigator.share)
        await navigator.share({
          title: nameOf(item),
          text: `${nameOf(item)} — ${money(d.price)}${period(item)} on Aura Liberia`,
          url,
        });
      else {
        await navigator.clipboard.writeText(url);
        toast("Item link copied.");
      }
    } catch (e) {
      if ((e as any).name !== "AbortError") toast("Could not share this item.");
    }
  };
  const missingSize = Boolean(item.availableSizes?.length && !size);
  const missingColor = Boolean(item.availableColors?.length && !color);
  const addItem = async () => {
    if (missingSize || missingColor) {
      setOptionsAlert((n) => n + 1);
      const target = optionsRef.current;
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
        const focusable = target.querySelector<HTMLElement>(
          'input[type="radio"], button.a-select',
        );
        setTimeout(() => focusable?.focus?.({ preventScroll: true }), 260);
      }
      toast(
        missingColor && missingSize
          ? "Choose a color and size first."
          : missingColor
            ? "Choose a color first."
            : "Choose a size first.",
      );
      return;
    }
    setOptionsAlert(0);
    await add({
      item,
      kind,
      quantity: qty,
      addons,
      spiceLevel: item.availableSpiceLevels?.length ? spice : undefined,
      notes,
      size: size || undefined,
      color: color || undefined,
    });
    onClose();
  };
  const related = recommend(items, item);
  return (
    <Dialog title={nameOf(item)} onClose={onClose} wide>
      <div
        className={
          related.length > 0 ? "a-detail-layout has-related" : "a-detail-layout"
        }
      >
        <div className="a-detail-main">
          <Gallery item={item} />
          <div className="a-detail-title">
            <div>
              <h2>{nameOf(item)}</h2>
              <div className="a-price">
                {money(d.price)}
                {period(item)}
                {d.active && <del>{money(d.original)}</del>}
              </div>
            </div>
            <div className="a-row">
              {["food", "grocery", "lifestyle"].includes(kind) && (
                <button
                  type="button"
                  className="a-icon"
                  aria-label={
                    kind === "lifestyle"
                      ? "Quick add to cart"
                      : "Quick add to basket"
                  }
                  title={
                    kind === "lifestyle" ? "Add to cart" : "Add to basket"
                  }
                  disabled={
                    item.isAvailable === false || item.inStock === false
                  }
                  onClick={() => void addItem()}
                >
                  <ShoppingCart size={20} />
                </button>
              )}
              <button
                type="button"
                className="a-icon"
                aria-label="Share item"
                onClick={share}
              >
                <Share2 size={20} />
              </button>
              <button
                className="a-icon"
                aria-label="Save item"
                onClick={() => toggleSaved(catalogs[kind], item.id)}
              >
                <Heart
                  size={20}
                  fill={
                    saved.has(`${catalogs[kind]}:${item.id}`)
                      ? "#d64467"
                      : "none"
                  }
                />
              </button>
            </div>
          </div>
          {d.active && (
            <div className="a-card">
              <span className="a-badge">
                {item.promotion?.label || "On sale"}
              </span>
              <h3>You save {money(d.saving)}</h3>
              <p>{item.promotion?.terms || "Offer applies while available."}</p>
              <small>
                Ends{" "}
                {new Date(item.promotion.endsAt).toLocaleString(undefined, {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </small>
            </div>
          )}
          <p>{item.description}</p>
          <dl className="a-definition">
            {[
              "dealType",
              "propertyType",
              "bedrooms",
              "bathrooms",
              "sizeSqm",
              "make",
              "model",
              "year",
              "condition",
              "transmission",
              "mileage",
              "brand",
              "audience",
            ]
              .filter((k) => item[k] != null && item[k] !== "")
              .map((k) => (
                <React.Fragment key={k}>
                  <dt>{label(k)}</dt>
                  <dd>{label(item[k])}</dd>
                </React.Fragment>
              ))}
          </dl>
          {["food", "grocery", "lifestyle"].includes(kind) && (
            <>
              {(item.availableColors?.length > 0 ||
                item.availableSizes?.length > 0) && (
                <div
                  ref={optionsRef}
                  className={
                    optionsAlert > 0 && (missingColor || missingSize)
                      ? "a-options-wrap a-options-attention"
                      : "a-options-wrap"
                  }
                >
                  {optionsAlert > 0 && (missingColor || missingSize) && (
                    <p
                      key={optionsAlert}
                      className="a-options-hint"
                      role="alert"
                    >
                      Please select{" "}
                      {missingColor && missingSize
                        ? "a color and size"
                        : missingColor
                          ? "a color"
                          : "a size"}{" "}
                      to add this item.
                    </p>
                  )}
                  {kind === "lifestyle" ? (
                    <div className="a-product-variants">
                      <ShoppingVariantPicker
                        label="Color"
                        options={item.availableColors}
                        value={color}
                        onChange={setColor}
                        swatches
                      />
                      <ShoppingVariantPicker
                        label="Size"
                        options={item.availableSizes}
                        value={size}
                        onChange={setSize}
                      />
                    </div>
                  ) : (
                    <div className="a-two">
                      {item.availableSizes?.length > 0 && (
                        <Select
                          label="Size"
                          value={size}
                          onChange={setSize}
                          options={item.availableSizes}
                        />
                      )}{" "}
                      {item.availableColors?.length > 0 && (
                        <Select
                          label="Colour"
                          value={color}
                          onChange={setColor}
                          options={item.availableColors}
                        />
                      )}
                    </div>
                  )}
                </div>
              )}
              {item.availableSpiceLevels?.length > 0 && (
                <Select
                  label="Spice preference"
                  value={spice}
                  onChange={setSpice}
                  options={item.availableSpiceLevels}
                />
              )}{" "}
              {item.availableAddons?.length > 0 && (
                <div>
                  <h3>Make it yours</h3>
                  {item.availableAddons.map((a: Row) => (
                    <label
                      key={a.id}
                      className="a-row"
                      style={{ margin: "12px 0" }}
                    >
                      <input
                        type="checkbox"
                        style={{ width: 18 }}
                        checked={addons.includes(a.id)}
                        onChange={(e) =>
                          setAddons((old) =>
                            e.target.checked
                              ? [...old, a.id]
                              : old.filter((id) => id !== a.id),
                          )
                        }
                      />
                      <span>{a.name}</span>
                      <strong>{money(a.price)}</strong>
                    </label>
                  ))}
                </div>
              )}
              <Field
                label={
                  kind === "food"
                    ? "Notes for the kitchen (optional)"
                    : kind === "grocery"
                      ? "Notes for the shop (optional)"
                      : "Notes for the seller (optional)"
                }
              >
                <textarea
                  maxLength={500}
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </Field>
              <div className="a-row between">
                <div className="a-stepper">
                  <button
                    onClick={() => setQty(Math.max(1, qty - 1))}
                    aria-label="Fewer items"
                  >
                    −
                  </button>
                  <strong>{qty}</strong>
                  <button
                    onClick={() => setQty(Math.min(99, qty + 1))}
                    aria-label="More items"
                  >
                    +
                  </button>
                </div>
                <Button
                  onClick={addItem}
                  disabled={
                    item.isAvailable === false || item.inStock === false
                  }
                >
                  Add to {kind === "lifestyle" ? "cart" : "basket"}
                </Button>
              </div>
            </>
          )}
          {["property", "motor", "lifestyle"].includes(kind) && (
            <>
              <Notice error={contact.error} retry={contact.reload} />
              <div className="a-detail-actions">
                {contact.data?.phone && (
                  <a
                    className="a-button secondary"
                    href={`tel:${contact.data.phone}`}
                  >
                    <Phone size={16} />
                    Call
                  </a>
                )}
                {contact.data?.whatsapp && (
                  <a
                    className="a-button secondary"
                    href={`https://wa.me/${contact.data.whatsapp.replace("+", "")}?text=${encodeURIComponent("Hi, I’m interested in " + nameOf(item) + ".")}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <MessageCircle size={16} />
                    WhatsApp
                  </a>
                )}
                {contact.data?.canChat && (
                  <Button secondary onClick={() => openChat(kind, item.id)}>
                    <MessageCircle size={16} />
                    {kind === "property" ? "Message owner" : "Message seller"}
                  </Button>
                )}
              </div>
              {contact.data &&
                !contact.data.phone &&
                !contact.data.whatsapp &&
                !contact.data.canChat && (
                  <p>This owner has not added contact details yet.</p>
                )}
            </>
          )}
          {(() => {
            const vendorTitle =
              item.businessName ||
              shop?.name ||
              item.vendorName ||
              item.agentName ||
              item.dealerName ||
              "Independent seller";
            const vendorLocation =
              shop?.address ||
              shop?.neighborhood ||
              (kind !== "property" && contact.data?.businessLocation) ||
              item.vendorLocation ||
              item.neighborhood ||
              item.location ||
              "";
            const destCoords = shop?.coords || item.coords || null;
            const canRoute = Boolean(destCoords || vendorLocation);
            return (
              <>
                <div className="a-detail-vendor">
                  <Photo
                    src={item.businessImage || shop?.heroImage || ""}
                    alt="Business profile"
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <small>
                      FROM YOUR LOCAL {kind === "food" ? "KITCHEN" : "SELLER"}
                    </small>
                    <strong>{vendorTitle}</strong>
                    <small>{vendorLocation}</small>
                  </div>
                  {canRoute && (
                    <button
                      type="button"
                      className="a-route-trigger"
                      onClick={() => setDirectionsOpen(true)}
                      aria-label={`Get directions to ${vendorTitle}`}
                    >
                      <Navigation size={14} />
                      Directions
                    </button>
                  )}
                </div>
                {directionsOpen && (
                  <RouteDirectionsDialog
                    title={
                      kind === "property"
                        ? "Property directions"
                        : kind === "food"
                          ? "Kitchen directions"
                          : "Seller directions"
                    }
                    destinationName={
                      kind === "property" ? nameOf(item) : vendorTitle
                    }
                    destinationAddress={String(vendorLocation || "")}
                    destinationCoords={destCoords}
                    onClose={() => setDirectionsOpen(false)}
                  />
                )}
              </>
            );
          })()}
        </div>
        {related.length > 0 && (
          <aside className="a-section a-detail-related">
            <h2>Worth a look, too</h2>
            <p>Related by category, seller and price.</p>
            <div
              className="a-grid"
              style={{ gridTemplateColumns: "repeat(2,minmax(0,1fr))" }}
            >
              {related.map((r) => (
                <ProductCard
                  key={r.id}
                  item={r}
                  kind={kind}
                  onOpen={() => onSelect(r)}
                />
              ))}
            </div>
          </aside>
        )}
      </div>
    </Dialog>
  );
}
function Filters({
  kind,
  items,
  value,
  onApply,
  onClose,
}: {
  kind: Kind;
  items: Row[];
  value: Row;
  onApply: (r: Row) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<Row>({ ...value });
  const set = (k: string, v: any) => setDraft((old) => ({ ...old, [k]: v }));
  const option = (key: string, title: string) => (
    <Select
      key={key}
      label={title}
      value={draft[key] || ""}
      onChange={(v) => set(key, v)}
      options={[
        { value: "", label: "Any" },
        ...[...new Set(items.map((r) => String(r[key] || "")).filter(Boolean))]
          .sort()
          .map((v) => ({ value: v, label: label(v) })),
      ]}
    />
  );
  return (
    <Dialog title="Find your kind of good" onClose={onClose}>
      <div style={{ paddingTop: 12 }}>
        {kind === "property" && (
          <>
            {option("dealType", "Deal type")}
            {option("propertyType", "Property type")}
            {option("neighborhood", "Neighborhood")}
          </>
        )}
        {option("subcategory", "Subcategory")}
        {kind === "motor" && (
          <>
            {option("listingType", "Vehicles or parts")}
            {option("make", "Make")}
            {option("condition", "Condition")}
          </>
        )}
        {kind === "lifestyle" && (
          <>
            {option("audience", "For men, women or kids")}
            {option("brand", "Brand")}
          </>
        )}
        <Select
          label="Sort by"
          value={draft.sort || ""}
          options={[
            { value: "", label: "Recommended" },
            { value: "price_asc", label: "Price: low to high" },
            { value: "price_desc", label: "Price: high to low" },
          ]}
          onChange={(v) => set("sort", v)}
        />
        <details>
          <summary>More filters</summary>
          <div className="a-two">
            <Field label="Minimum price">
              <input
                type="number"
                min={0}
                value={draft.min || ""}
                onChange={(e) => set("min", e.target.value)}
              />
            </Field>
            <Field label="Maximum price">
              <input
                type="number"
                min={0}
                value={draft.max || ""}
                onChange={(e) => set("max", e.target.value)}
              />
            </Field>
          </div>
          {kind === "property" && (
            <Field label="Minimum bedrooms">
              <input
                type="number"
                min={0}
                value={draft.bedrooms || ""}
                onChange={(e) => set("bedrooms", e.target.value)}
              />
            </Field>
          )}
          {kind === "motor" && (
            <Field label="From year">
              <input
                type="number"
                min={1900}
                max={2100}
                value={draft.yearMin || ""}
                onChange={(e) => set("yearMin", e.target.value)}
              />
            </Field>
          )}
          {!["property"].includes(kind) &&
            option("neighborhood", "Neighborhood")}
        </details>
        <label className="a-row" style={{ margin: "20px 0" }}>
          <input
            style={{ width: 18 }}
            type="checkbox"
            checked={!!draft.sale}
            onChange={(e) => set("sale", e.target.checked)}
          />
          On sale only
        </label>
        <label className="a-row" style={{ margin: "20px 0" }}>
          <input
            style={{ width: 18 }}
            type="checkbox"
            checked={!!draft.stock}
            onChange={(e) => set("stock", e.target.checked)}
          />
          Available now
        </label>
        <div className="a-row">
          <Button secondary danger onClick={() => setDraft({})}>
            Reset all
          </Button>
          <Button onClick={() => onApply(draft)}>Apply filters</Button>
        </div>
      </div>
    </Dialog>
  );
}
