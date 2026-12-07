import React, { useEffect, useRef, useState, Suspense, lazy } from "react";
import {
  Heart,
  MessageCircle,
  Bell,
  ShoppingBag,
  Store,
  User,
  ShieldCheck,
  Download,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { LoginModal } from "../components/LoginModal";
import { command } from "../utils/commandApi";
import { useProductAnalytics } from "./useProductAnalytics";
import { itemPopularity, setPopularitySender } from "./item-popularity";
import { auth } from "../firebase/config";
import { Platform, go, Line } from "./context";
import { Kind, Row, catalogs } from "./model";
import { Catalog } from "./Catalog";
// Popularity signals go out as a guest, like search analytics; the server
// limits them per visitor.
setPopularitySender((path, body) => command(path, body, undefined, false));
const AdminConsole = lazy(() =>
  import("./AdminConsole").then((m) => ({ default: m.AdminConsole })),
);
import { OrdersPage, ActiveOrders, merchantId } from "./Commerce";
import { NotificationPage, setPushAccount } from "./Notifications";
import { Button, Dialog, Busy } from "./ui";
import { useRemote, friendly } from "./hooks";
const LiveMarket = lazy(() =>
  import("./LiveMarket").then((m) => ({ default: m.LiveMarket })),
);
const LivePayment = lazy(() =>
  import("./LiveMarket").then((m) => ({ default: m.LivePayment })),
);
const RiderEarnings = lazy(() =>
  import("./Money").then((m) => ({ default: m.RiderEarnings })),
);
const Rides = lazy(() => import("./Rides").then((m) => ({ default: m.Rides })));
const Driver = lazy(() =>
  import("./Rides").then((m) => ({ default: m.Driver })),
);
// Pages that a first-time visitor on the home page does not need are loaded
// on demand, so the first download stays small.
const Dining = lazy(() => import("./Dining").then((m) => ({ default: m.Dining })));
const BusinessCenter = lazy(() =>
  import("./Business").then((m) => ({ default: m.BusinessCenter })),
);
const JoinTeam = lazy(() =>
  import("./Business").then((m) => ({ default: m.JoinTeam })),
);
const Inbox = lazy(() => import("./Messages").then((m) => ({ default: m.Inbox })));
const Social = lazy(() => import("./Social").then((m) => ({ default: m.Social })));
const Account = lazy(() => import("./Account").then((m) => ({ default: m.Account })));
const ServicesMarket = lazy(() =>
  import("./Services").then((m) => ({ default: m.ServicesMarket })),
);
const LegalPage = lazy(() =>
  import("./Legal").then((m) => ({ default: m.LegalPage })),
);
import { LegalLinks } from "./LegalLinks";
import { NotFound } from "./NotFound";
import { ConsentBanner } from "./ConsentBanner";
import { openConsentSettings, useConsentBannerOpen } from "./consent";
import { isKnownPath, normalizePath } from "./routes";
import { useSeo } from "./seo";
import "./platform.css";
import "./web-scale.css";
import { LanguageSwitch, OfflineBanner } from "./CustomerPolish";
import { Key, useT } from "./i18n";
const nav: [string, Key][] = [
  ["/events", "nav.events"],
  ["/community", "nav.community"],
  // Shopping is the home page for now; food lives at /food.
  ["/", "nav.shopping"],
  ["/food", "nav.food"],
  ["/groceries", "nav.groceries"],
  ["/homes", "nav.homes"],
  ["/motors", "nav.motors"],
  ["/services", "nav.services"],
];
// Google Maps is no longer wrapped around the whole app: each map, place
// picker and directions dialog loads it on demand (see Location.tsx).
export default function WebPlatform() {
  return <Shell />;
}
function Shell() {
  const { user, logout, syncCurrentUser } = useAuth(),
    tr = useT(),
    [url, setUrl] = useState(location.pathname + location.search),
    [login, setLogin] = useState(false),
    [toast, setToast] = useState(""),
    [cart, setCart] = useState<Line[]>(() => {
      try {
        return JSON.parse(localStorage.getItem("aura_shared_cart") || "[]");
      } catch {
        return [];
      }
    }),
    [confirm, setConfirm] = useState<{
      title: string;
      message: string;
      action: string;
      resolve: (v: boolean) => void;
    } | null>(null),
    [pulse, setPulse] = useState(0);
  const [theme, setTheme] = useState<"light" | "dark">(() =>
    localStorage.getItem("aura_theme") === "dark" ? "dark" : "light",
  );
  const waiting = useRef<((v: boolean) => void)[]>([]),
    userRef = useRef(user);
  userRef.current = user;
  const savedRemote = useRemote(user ? "/v1/saved" : null),
    notifications = useRemote(
      user ? "/v1/notifications" : null,
      undefined,
      10000,
    ),
    inbox = useRemote(user ? "/v1/conversations" : null, undefined, 10000);
  const saved = new Set<string>(
    (savedRemote.data?.items || [])
      .filter((r: Row) => r.saved !== false)
      .map((r: Row) => `${r.kind}:${r.itemId}`),
  );
  useEffect(() => {
    const f = () => setUrl(location.pathname + location.search);
    addEventListener("popstate", f);
    return () => removeEventListener("popstate", f);
  }, []);
  useEffect(() => {
    const code = new URLSearchParams(location.search).get("aura_ref");
    if (!code || !/^[A-Za-z0-9_-]{1,128}$/.test(code)) return;
    const key = `aura_ref_seen_${code}`, pendingKey = `${key}_pending`;
    try {
      if (sessionStorage.getItem(key) || sessionStorage.getItem(pendingKey)) return;
      sessionStorage.setItem(pendingKey, "1");
    } catch {}
    void command("/v1/aura-points/visit", { code }, undefined, false).then(() => {
      try { sessionStorage.setItem(key, "1"); sessionStorage.removeItem(pendingKey); } catch {}
    }).catch(() => { try { sessionStorage.removeItem(pendingKey); } catch {} });
  }, [url]);
  useEffect(() => {
    try {
      localStorage.setItem("aura_shared_cart", JSON.stringify(cart));
    } catch {
      /* Keep the current basket usable when browser storage is blocked. */
    }
  }, [cart]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("aura_theme", theme);
    } catch {
      /* Keep the selected theme for this session if storage is unavailable. */
    }
  }, [theme]);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(""), 4500);
      return () => clearTimeout(t);
    }
  }, [toast]);
  useEffect(() => {
    void setPushAccount(user?.uid || "").catch(() => {});
    if (user) {
      void command("/v1/aura-points").catch(() => {});
      setLogin(false);
      waiting.current.splice(0).forEach((f) => f(true));
    }
  }, [user?.uid]);
  useEffect(() => {
    const refresh = () => {
      notifications.reload();
      inbox.reload();
    };
    const push = (event: MessageEvent) => {
      if (
        event.data?.type === "AURA_PUSH" &&
        event.data.recipientUid === userRef.current?.uid
      ) {
        refresh();
        if (event.data.adminAttention === true && event.data.title)
          setToast(String(event.data.title));
      }
    };
    window.addEventListener("aura-notifications", refresh);
    navigator.serviceWorker?.addEventListener("message", push);
    return () => {
      window.removeEventListener("aura-notifications", refresh);
      navigator.serviceWorker?.removeEventListener("message", push);
    };
  }, []);
  const requireLogin = () => {
    if (userRef.current) return Promise.resolve(true);
    // Firebase can restore a verified session before React finishes hydrating
    // the customer profile. Reuse that session instead of reopening sign-in.
    if (auth.currentUser) {
      syncCurrentUser();
      return Promise.resolve(true);
    }
    return new Promise<boolean>((resolve) => {
          waiting.current.push(resolve);
          setLogin(true);
        });
  };
  const ask = (title: string, message: string, action = "Continue") =>
    new Promise<boolean>((resolve) =>
      setConfirm({ title, message, action, resolve }),
    );
  const add = async (line: Line) => {
    if (["food", "grocery"].includes(line.kind)) {
      const other = cart.find(
        (l) => l.kind === line.kind && merchantId(l) !== merchantId(line),
      );
      if (
        other &&
        !(await ask(
          "Start a new basket?",
          `Your ${line.kind === "food" ? "kitchen" : "grocery"} basket belongs to another business. Replace it with these items?`,
          "Replace basket",
        ))
      )
        return;
      setCart((a) => [
        ...a.filter(
          (l) => l.kind !== line.kind || merchantId(l) === merchantId(line),
        ),
        line,
      ]);
    } else setCart((a) => [...a, line]);
    setToast("Added to your basket");
  };
  const toggleSaved = async (kind: string, itemId: string) => {
    if (!(await requireLogin())) return;
    try {
      const next = !saved.has(`${kind}:${itemId}`);
      await command("/v1/saved", { kind, itemId, saved: next });
      itemPopularity.favorited(kind, itemId, next);
      savedRemote.reload();
      setPulse((n) => n + 1);
    } catch (e) {
      setToast(friendly(e));
    }
  };
  const openChat = async (kind: string, id: string) => {
    if (!(await requireLogin())) return;
    try {
      const r = await command("/v1/conversations", { kind, listingId: id });
      go("/messages/" + r.conversation.id);
    } catch (e) {
      setToast(friendly(e));
    }
  };
  const navRef = useRef<HTMLElement>(null);
  const rawPath = normalizePath(url.split("?")[0]),
    // Food used to be the home page: old links such as /?item=… and
    // /?kitchen=… still open the dish or kitchen, now under /food.
    legacyFood = rawPath === "/" && /[?&](item|kitchen|restaurant)=/.test(url),
    path = legacyFood
      ? "/food"
      : rawPath === "/real-estate"
        ? "/homes"
        : rawPath === "/supermarket"
          ? "/groceries"
          : rawPath,
    parts = path.split("/").filter(Boolean),
    privateRoute = [
      "orders",
      "messages",
      "notifications",
      "portal",
      "admin",
      "driver",
      "live-payments",
      "account",
      "work-profile",
    ].includes(parts[0]),
    unknownRoute = !isKnownPath(path);
  const routeSeoMap: Record<string, { title?: string; description: string }> = {
    "": {
      description:
        "Shop electronics, phones, fashion, beauty and home goods from local sellers, plus food, groceries, homes and services across Liberia.",
    },
    food: {
      title: "Food delivery",
      description:
        "Order food, local dishes, and everyday essentials from kitchens across Monrovia and Liberia on Aura.",
    },
    groceries: {
      title: "Groceries & Supermarkets",
      description:
        "Shop fresh groceries, pantry staples, and household supplies from local supermarkets across Liberia.",
    },
    homes: {
      title: "Homes & Real Estate",
      description:
        "Browse apartments, houses, and commercial spaces for rent or sale across Monrovia and Liberia.",
    },
    motors: {
      title: "Motors & Vehicles",
      description:
        "Discover cars, bikes, and vehicles from trusted sellers across Liberia on Aura.",
    },
    lifestyle: {
      title: "Shopping",
      description:
        "Shop electronics, phones, fashion, shoes, and lifestyle products delivered across Liberia.",
    },
    services: {
      title: "Local Services",
      description:
        "Hire trusted plumbers, electricians, mechanics, tailors, and skilled professionals near you in Liberia.",
    },
    events: {
      title: "Events",
      description:
        "Discover upcoming workshops, community gatherings, and local events across Liberia.",
    },
    community: {
      title: "Community",
      description:
        "Connect with local announcements, discussions, and community updates across Liberia.",
    },
    live: {
      title: "Live Market",
      description:
        "Watch live shopping broadcasts from local merchants and shop featured products in real time.",
    },
    rides: {
      title: "Rides",
      description:
        "Book reliable rides across Monrovia and Liberia with upfront route estimates.",
    },
  };
  const routeKey = parts[0] || "";
  useEffect(() => {
    if (legacyFood)
      history.replaceState(history.state, "", "/food" + url.slice(url.indexOf("?")));
  }, [legacyFood, url]);
  useEffect(() => {
    const centerActiveNav = () => {
      const navEl = navRef.current;
      const active = navEl?.querySelector<HTMLElement>("button.active");
      if (!navEl || !active) return;
      const target =
        active.offsetLeft - (navEl.clientWidth - active.offsetWidth) / 2;
      navEl.scrollTo({
        left: Math.max(0, target),
        behavior: "smooth",
      });
    };
    const raf = requestAnimationFrame(centerActiveNav);
    window.addEventListener("resize", centerActiveNav);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", centerActiveNav);
    };
  }, [routeKey]);
  useProductAnalytics(routeKey, user?.uid);
  const appScope =
    routeKey === "food" || routeKey === "dine"
      ? "food"
      : routeKey === ""
        ? "lifestyle"
        : routeKey;
  const routeMeta = routeSeoMap[routeKey];
  const hasDetailChild =
    ((routeKey === "events" || routeKey === "community" || routeKey === "live") &&
      Boolean(parts[1])) ||
    (["", "food", "groceries", "homes", "motors", "lifestyle", "services"].includes(
      routeKey,
    ) &&
      new URLSearchParams(url.split("?")[1] || "").has("item")) ||
    ["terms", "terms-and-conditions", "privacy", "privacy-policy"].includes(
      routeKey,
    );
  useSeo(
    hasDetailChild || unknownRoute
      ? null
      : {
          title: privateRoute ? "Account" : routeMeta?.title,
          description: routeMeta?.description,
          noindex: privateRoute,
          url: `${typeof window !== "undefined" ? window.location.origin : ""}${path}`,
        },
  );
  useEffect(() => {
    document.documentElement.dataset.app = appScope;
    return () => {
      delete document.documentElement.dataset.app;
    };
  }, [appScope]);
  useEffect(() => {
    if (privateRoute && !user) void requireLogin();
  }, [privateRoute, user?.uid, path]);
  useEffect(() => {
    try {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    } catch {}
  }, [path]);
  const unread = (notifications.data?.notifications || []).filter(
      (n: Row) => !n.readAt,
    ).length,
    unreadChat = (inbox.data?.conversations || []).reduce(
      (n: number, c: Row) => n + (Number(c.unreadCount) || (c.unread ? 1 : 0)),
      0,
    );
  let page: React.ReactNode;
  if (unknownRoute) page = <NotFound />;
  else if (privateRoute && !user)
    page = (
      <section className="a-page">
        <h1>Your Aura account</h1>
        <p>Sign in to continue where you left off.</p>
        <Button onClick={() => void requireLogin()}>Sign in</Button>
      </section>
    );
  else if (["terms", "terms-and-conditions"].includes(parts[0]))
    page = <LegalPage />;
  else if (["privacy", "privacy-policy"].includes(parts[0]))
    page = <LegalPage privacy />;
  else if (["events", "community"].includes(parts[0]))
    page = (
      <Social
        key={`${parts[0]}-${user?.uid || "guest"}`}
        events={parts[0] === "events"}
        id={parts[1]}
      />
    );
  else if (parts[0] === "dine" && parts.length === 3)
    page = (
      <Dining key={parts.join("/")} merchantId={parts[1]} tableId={parts[2]} />
    );
  else if (parts[0] === "admin") page = <AdminConsole />;
  else if (parts[0] === "portal")
    page = (
      <BusinessCenter
        initialId={parts[1]}
        initialKind={new URLSearchParams(location.search).get("kind") || undefined}
        initialCreate={new URLSearchParams(location.search).get("create") === "1"}
      />
    );
  else if (parts[0] === "join") page = <JoinTeam />;
  else if (parts[0] === "messages") page = <Inbox initialId={parts[1]} />;
  else if (parts[0] === "orders") page = <OrdersPage />;
  else if (parts[0] === "notifications") page = <NotificationPage />;
  else if (parts[0] === "live-payments") page = <LivePayment id={parts[1]} />;
  else if (parts[0] === "payments") page = <LivePayment id={parts[1]} live={false} />;
  else if (parts[0] === "earnings") page = <RiderEarnings />;
  else if (parts[0] === "live") page = <LiveMarket id={parts[1]} />;
  else if (parts[0] === "rides") page = <Rides />;
  else if (parts[0] === "driver") page = <Driver />;
  else if (parts[0] === "account") page = <Account />;
  else if (parts[0] === "services") page = <ServicesMarket />;
  else
    page = (
      <Catalog
        key={parts[0] || "lifestyle"}
        kind={
          (
            {
              food: "food",
              groceries: "grocery",
              homes: "property",
              motors: "motor",
              lifestyle: "lifestyle",
            } as Record<string, Kind>
          )[parts[0]] || "lifestyle"
        }
      />
    );
  return (
    <Platform.Provider
      value={{
        requireLogin,
        toast: setToast,
        confirm: ask,
        cart,
        setCart,
        add,
        saved,
        toggleSaved,
        openChat,
        theme,
        setTheme,
      }}
    >
      <div className="a-shell" data-theme={theme} data-app={appScope}>
        <header className="a-header">
          <button className="a-logo" onClick={() => go("/")}>
            <img
              src="/aura-icon-192.png"
              alt=""
              width={36}
              height={36}
              style={{ borderRadius: 10 }}
            />
            <div>
              aura<span>Made for your everyday.</span>
            </div>
          </button>
          <nav className="a-main-nav" ref={navRef} aria-label={tr("nav.apps")}>
            {nav.map(([href, titleKey]) => {
              const active =
                href === "/"
                  ? routeKey === "" || routeKey === "lifestyle"
                  : path === href ||
                    path.startsWith(`${href}/`) ||
                    (href === "/homes" && routeKey === "real-estate") ||
                    (href === "/groceries" && routeKey === "supermarket");
              return (
                <button
                  key={href}
                  className={active ? "active" : ""}
                  onClick={() => go(href)}
                >
                  {tr(titleKey)}
                </button>
              );
            })}
          </nav>
          <div className="a-header-actions">
            <button
              key={pulse}
              className={`a-icon ${new URLSearchParams(url.split("?")[1] || "").get("tab") === "saved" ? "active " : ""}${pulse ? "a-favorite-pop" : ""}`}
              aria-label={tr("header.saved")}
              title={tr("header.saved")}
              onClick={() => {
                void requireLogin().then((ok) => {
                  if (ok)
                    go(
                      ([
                        "/homes",
                        "/motors",
                        "/lifestyle",
                        "/groceries",
                      ].includes(path)
                        ? path
                        : "/") + "?tab=saved",
                    );
                });
              }}
            >
              <Heart size={21} />
            </button>
            <button
              className={`a-icon${routeKey === "messages" ? " active" : ""}`}
              aria-label={tr(unreadChat ? "header.messagesUnread" : "header.messages")}
              title={tr("header.messages")}
              onClick={() => go("/messages")}
            >
              <MessageCircle size={21} />
              {unreadChat > 0 && (
                <small className="a-count">{unreadChat}</small>
              )}
            </button>
            <button
              className={`a-icon${routeKey === "notifications" ? " active" : ""}`}
              aria-label={tr("header.notifications")}
              title={tr("header.notifications")}
              onClick={() => go("/notifications")}
            >
              <Bell size={21} />
              {unread > 0 && <small className="a-count">{unread}</small>}
            </button>
            <button
              className={`a-icon${routeKey === "portal" ? " active" : ""}`}
              aria-label={tr("header.business")}
              title={tr("header.business")}
              onClick={() => go("/portal")}
            >
              <Store size={21} />
            </button>
            <button
              className={`a-icon${routeKey === "account" ? " active" : ""}`}
              aria-label={tr("header.account")}
              title={tr("header.account")}
              onClick={() => go("/account")}
            >
              <User size={21} />
            </button>
            {["admin", "super_admin"].includes(user?.role || "") && (
              <button
                className={`a-icon${routeKey === "admin" ? " active" : ""}`}
                aria-label={tr("header.admin")}
                title={tr("header.admin")}
                onClick={() => go("/admin")}
              >
                <ShieldCheck aria-hidden="true" />
              </button>
            )}
          </div>
        </header>
        <OfflineBanner />
        <main key={privateRoute ? user?.uid : "public"}>
          <Suspense fallback={<Busy text="Opening your workspace..." />}>
            {page}
          </Suspense>
        </main>
        {![
          "live",
          "messages",
          "admin",
          "terms",
          "privacy",
          "terms-and-conditions",
          "privacy-policy",
        ].includes(parts[0]) && <ActiveOrders />}
        {parts[0] !== "messages" && (
          <footer className="a-site-footer">
            <span>Aura Liberia</span>
            <LegalLinks />
            <button onClick={() => go("/portal")}>{tr("footer.business")}</button>
            <button type="button" onClick={openConsentSettings}>
              {tr("footer.cookies")}
            </button>
            <LanguageSwitch />
          </footer>
        )}
        <PwaInstallPrompt />
        <ConsentBanner />
      </div>
      <LoginModal
        isOpen={login}
        onClose={() => {
          setLogin(false);
          if (!auth.currentUser)
            waiting.current.splice(0).forEach((f) => f(false));
        }}
        restaurants={[]}
        onOpenRestaurantPortal={() => go("/portal")}
      />
      {confirm && (
        <Dialog
          title={confirm.title}
          onClose={() => {
            confirm.resolve(false);
            setConfirm(null);
          }}
        >
          <p>{confirm.message}</p>
          <Button
            onClick={() => {
              confirm.resolve(true);
              setConfirm(null);
            }}
          >
            {confirm.action}
          </Button>
        </Dialog>
      )}
      {toast && (
        <div className="a-toast" role="status">
          {toast}
        </div>
      )}
    </Platform.Provider>
  );
}
function PwaInstallPrompt() {
  const [promptEvent, setPromptEvent] = useState<any>(null);
  const [iosHint, setIosHint] = useState(false);
  const consentOpen = useConsentBannerOpen();
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem("aura_pwa_prompt_dismissed") === "1";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    const standalone =
      typeof window !== "undefined" &&
      (window.matchMedia?.("(display-mode: standalone)").matches ||
        (navigator as any).standalone === true);
    if (standalone || dismissed) return;
    const ua = navigator.userAgent || "";
    const isIos =
      /iPhone|iPad|iPod/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);
    if (isIos) setIosHint(true);
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPromptEvent(e);
    };
    const onInstalled = () => {
      setPromptEvent(null);
      setIosHint(false);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, [dismissed]);
  // Wait until the cookie banner is answered so the two never overlap.
  if (consentOpen || dismissed || (!promptEvent && !iosHint)) return null;
  const close = () => {
    setDismissed(true);
    setPromptEvent(null);
    setIosHint(false);
    try {
      localStorage.setItem("aura_pwa_prompt_dismissed", "1");
    } catch {}
  };
  return (
    <aside className="a-pwa-banner" aria-label="Install Aura Liberia app">
      <img
        src="/icons/Icon-192.png?v=aura-light-v2"
        alt=""
        width={40}
        height={40}
      />
      <div className="a-pwa-copy">
        <strong>Install Aura Liberia</strong>
        <span>
          {promptEvent
            ? "Add to your home screen for faster access."
            : "Tap Share, then Add to Home Screen."}
        </span>
      </div>
      {promptEvent && (
        <Button
          onClick={async () => {
            try {
              await promptEvent.prompt();
              const choice = await promptEvent.userChoice;
              if (choice?.outcome === "accepted") close();
            } catch {}
          }}
        >
          <Download size={15} />
          Install
        </Button>
      )}
      <button
        className="a-icon"
        aria-label="Dismiss install prompt"
        onClick={close}
      >
        <X size={16} />
      </button>
    </aside>
  );
}
