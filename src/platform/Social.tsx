import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Briefcase,
  Calendar,
  GraduationCap,
  Heart,
  MapPin,
  Music,
  Palette,
  PartyPopper,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trophy,
  Users,
  MessageCircle,
  ThumbsUp,
  ThumbsDown,
  Send,
  Wrench,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { command } from "../utils/commandApi";
import { useRemote, friendly } from "./hooks";
import { usePlatform, go } from "./context";
import { auraShareUrl } from "./share";
import { useSeo } from "./seo";
import { Row, label, imageOf } from "./model";
import {
  Button,
  Dialog,
  Field,
  Select,
  Photo,
  Notice,
  Busy,
  GridSkeleton,
  Empty,
} from "./ui";
import { Gallery } from "./Gallery";
import { GrowEmpty } from "./GrowEmpty";
import { MediaEditor, DateTimeField } from "./EditorFields";
import { LocationDialog, RouteDirectionsDialog, SmallMap } from "./Location";
const contentAgreement = { accepted: true, version: "2026-11-24" };
const publishingRules = "Share useful, accurate information. No offensive or hateful content, harassment, political content or campaigning, sexual content or nudity, alcohol-related content (including promotion or sales), illegal activity, scams or spam. This applies to text, images, videos, links and replies. Only upload material you have permission to share. Violations may be rejected or removed.";
const date = (n: number) =>
  new Date(n).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
type EventThemeId =
  | "celebration"
  | "music"
  | "arts"
  | "business"
  | "workshop"
  | "sports"
  | "education"
  | "faith"
  | "community";
type EventTheme = {
  id: EventThemeId;
  badge: string;
  confetti?: boolean;
};
const EVENT_THEMES: Record<EventThemeId, EventTheme> = {
  celebration: { id: "celebration", badge: "Celebration", confetti: true },
  music: { id: "music", badge: "Music & Live" },
  arts: { id: "arts", badge: "Arts & Culture" },
  business: { id: "business", badge: "Business" },
  workshop: { id: "workshop", badge: "Workshop" },
  sports: { id: "sports", badge: "Sports & Active" },
  education: { id: "education", badge: "Education" },
  faith: { id: "faith", badge: "Faith & Fellowship" },
  community: { id: "community", badge: "Community" },
};
function resolveEventTheme(item: Row): EventTheme {
  const cat = String(item.category || "").toLowerCase();
  const hay = `${cat} ${String(item.title || "").toLowerCase()}`;
  if (
    /party|celebrat|birthday|festival|gala|fiesta|carnival|brunch|nightlife|afterparty|launch|bash|mixer|cocktail|wedding|anniversary/.test(
      hay,
    )
  )
    return EVENT_THEMES.celebration;
  if (/music|concert|dj|afrobeats|live show|band|karaoke|jam/.test(hay))
    return EVENT_THEMES.music;
  if (/art|fashion|exhibition|gallery|runway|film|theatre|design|craft/.test(hay))
    return EVENT_THEMES.arts;
  if (
    /sport|fitness|football|soccer|basketball|marathon|run|tournament|yoga|match/.test(
      hay,
    )
  )
    return EVENT_THEMES.sports;
  if (/workshop|bootcamp|masterclass|hackathon|training|studio/.test(hay))
    return EVENT_THEMES.workshop;
  if (
    /business|summit|conference|networking|startup|expo|forum|entrepreneur/.test(
      hay,
    )
  )
    return EVENT_THEMES.business;
  if (/education|seminar|lecture|graduation|school|study|class|book/.test(hay))
    return EVENT_THEMES.education;
  if (/faith|church|worship|prayer|gospel|fellowship|revival|ministry/.test(hay))
    return EVENT_THEMES.faith;
  return EVENT_THEMES.community;
}
function EventThemeIcon({ id, size = 15 }: { id: EventThemeId; size?: number }) {
  switch (id) {
    case "celebration":
      return <PartyPopper size={size} />;
    case "music":
      return <Music size={size} />;
    case "arts":
      return <Palette size={size} />;
    case "business":
      return <Briefcase size={size} />;
    case "workshop":
      return <Wrench size={size} />;
    case "sports":
      return <Trophy size={size} />;
    case "education":
      return <GraduationCap size={size} />;
    case "faith":
      return <Sun size={size} />;
    default:
      return <Sparkles size={size} />;
  }
}
function eventTimingPill(
  startsAt?: number,
  endsAt?: number,
): { label: string; live?: boolean; past?: boolean } | null {
  const start = Number(startsAt);
  const end = Number(endsAt || startsAt);
  if (!Number.isFinite(start) || start <= 0) return null;
  const now = Date.now();
  if (now >= start && now <= end) return { label: "Happening now", live: true };
  if (now > end) return { label: "Past event", past: true };
  const diffHours = Math.round((start - now) / 3600000);
  if (diffHours < 1) return { label: "Starting soon", live: true };
  if (diffHours < 24) return { label: `In ${diffHours}h` };
  const diffDays = Math.ceil((start - now) / 86400000);
  if (diffDays === 1) return { label: "Tomorrow" };
  if (diffDays <= 30) return { label: `In ${diffDays} days` };
  return {
    label: new Date(start).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    }),
  };
}
const commentText = (value: string) => value.split(/(https?:\/\/[^\s]+)/g).map((part, index) => /^https?:\/\//i.test(part)
  ? <a key={index} href={part.replace(/[),.!?]+$/, "")} target="_blank" rel="noopener noreferrer" onClick={(event) => event.stopPropagation()}>{part}</a>
  : <React.Fragment key={index}>{part}</React.Fragment>);
const stripMarkdown = (value: string) =>
  String(value || "")
    .replace(/\[([^\]]+)\]\(https?:\/\/[^\s)]+\)/g, "$1")
    .replace(/^\s*#{1,6}\s+/gm, "")
    .replace(/\*{2,}((?:(?!\*{2,})[^\n])+?)\*{2,}/g, "$1")
    .replace(/__([^_\n]+?)__/g, "$1")
    .replace(/\*([^\s*](?:[^*\n]*[^\s*])?)\*/g, "$1")
    .replace(/~~([^~\n]+?)~~/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^\s*[-*•>]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
function renderMarkdownInline(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const token =
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<]+)|`([^`\n]+)`|\*{2,}((?:(?!\*{2,})[^\n])+?)\*{2,}|__([^_\n]+?)__|~~([^~\n]+?)~~|\*([^\s*](?:[^*\n]*[^\s*])?)\*/g;
  let last = 0;
  let key = 0;
  for (const match of text.matchAll(token)) {
    const start = match.index ?? 0;
    if (start > last) {
      nodes.push(
        <React.Fragment key={key++}>{text.slice(last, start)}</React.Fragment>,
      );
    }
    if (match[1] && match[2]) {
      nodes.push(
        <a
          key={key++}
          href={match[2]}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(event) => event.stopPropagation()}
        >
          {renderMarkdownInline(match[1])}
        </a>,
      );
    } else if (match[3]) {
      const cleanHref = match[3].replace(/[),.!?]+$/, "");
      const trailing = match[3].slice(cleanHref.length);
      nodes.push(
        <React.Fragment key={key++}>
          <a
            href={cleanHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(event) => event.stopPropagation()}
          >
            {cleanHref}
          </a>
          {trailing}
        </React.Fragment>,
      );
    } else if (match[4]) {
      nodes.push(<code key={key++}>{match[4]}</code>);
    } else if (match[5] || match[6]) {
      const inner = (match[5] ?? match[6]).replace(/^\*+|\*+$/g, "");
      nodes.push(<strong key={key++}>{renderMarkdownInline(inner)}</strong>);
    } else if (match[7]) {
      nodes.push(<del key={key++}>{renderMarkdownInline(match[7])}</del>);
    } else if (match[8]) {
      nodes.push(<em key={key++}>{renderMarkdownInline(match[8])}</em>);
    }
    last = start + match[0].length;
  }
  if (last < text.length) {
    nodes.push(<React.Fragment key={key++}>{text.slice(last)}</React.Fragment>);
  }
  return nodes;
}
function MarkdownText({ text }: { text?: string | null }) {
  const raw = String(text || "").replace(/\r\n?/g, "\n").trim();
  if (!raw) return null;
  const lines = raw.split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let key = 0;
  const isHorizontalRule = (line: string) =>
    /^\s*(?:[-*_]\s*){3,}$/.test(line);
  const isHeading = (line: string) => /^\s*(#{1,6})\s+(.+?)\s*#*$/.exec(line);
  const isBullet = (line: string) => /^\s*(?:[-•]|\*(?!\*))\s+(.+)$/.exec(line);
  const isOrdered = (line: string) => /^\s*\d+[.)]\s+(.+)$/.exec(line);
  const isQuote = (line: string) => /^\s*>\s?(.*)$/.exec(line);
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i += 1;
      continue;
    }
    if (isHorizontalRule(line)) {
      blocks.push(<hr key={key++} />);
      i += 1;
      continue;
    }
    const heading = isHeading(line);
    if (heading) {
      const Tag = heading[1].length <= 2 ? "h3" : "h4";
      blocks.push(<Tag key={key++}>{renderMarkdownInline(heading[2])}</Tag>);
      i += 1;
      continue;
    }
    if (isBullet(line)) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = isBullet(lines[i]);
        if (!m) break;
        items.push(m[1]);
        i += 1;
      }
      blocks.push(
        <ul key={key++}>
          {items.map((item, idx) => (
            <li key={idx}>{renderMarkdownInline(item)}</li>
          ))}
        </ul>,
      );
      continue;
    }
    if (isOrdered(line)) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = isOrdered(lines[i]);
        if (!m) break;
        items.push(m[1]);
        i += 1;
      }
      blocks.push(
        <ol key={key++}>
          {items.map((item, idx) => (
            <li key={idx}>{renderMarkdownInline(item)}</li>
          ))}
        </ol>,
      );
      continue;
    }
    if (isQuote(line)) {
      const quoted: string[] = [];
      while (i < lines.length) {
        const m = isQuote(lines[i]);
        if (!m) break;
        quoted.push(m[1]);
        i += 1;
      }
      blocks.push(
        <blockquote key={key++}>
          {quoted.map((q, idx) => (
            <React.Fragment key={idx}>
              {idx > 0 && <br />}
              {renderMarkdownInline(q)}
            </React.Fragment>
          ))}
        </blockquote>,
      );
      continue;
    }
    const paragraph: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !isHorizontalRule(lines[i]) &&
      !isHeading(lines[i]) &&
      !isBullet(lines[i]) &&
      !isOrdered(lines[i]) &&
      !isQuote(lines[i])
    ) {
      paragraph.push(lines[i]);
      i += 1;
    }
    blocks.push(
      <p key={key++}>
        {paragraph.map((pLine, idx) => (
          <React.Fragment key={idx}>
            {idx > 0 && <br />}
            {renderMarkdownInline(pLine)}
          </React.Fragment>
        ))}
      </p>,
    );
  }
  return <div className="a-markdown">{blocks}</div>;
}
export function Social({
  events = true,
  id,
}: {
  events?: boolean;
  id?: string;
}) {
  const { user } = useAuth(),
    { requireLogin } = usePlatform(),
    base = events ? "/v1/events" : "/v1/community",
    [tab, setTab] = useState("Explore"),
    [query, setQuery] = useState(""),
    [category, setCategory] = useState(""),
    [editing, setEditing] = useState(false),
    [filterOpen, setFilterOpen] = useState(false),
    [extra, setExtra] = useState<Row[]>([]),
    [next, setNext] = useState<string | null>(null),
    [paging, setPaging] = useState(false),
    [pageError, setPageError] = useState<string | null>(null),
    loadMoreRef = useRef<HTMLDivElement>(null),
    pagingRef = useRef(false),
    feed = useRemote(
      tab === "Mine"
        ? base + "/mine"
        : tab === "Agenda"
          ? "/v1/events/agenda"
          : base,
      undefined,
      30000,
      ["Mine", "Agenda"].includes(tab),
    ),
    saved = useRemote(user ? "/v1/social/saved" : null),
    agendaSummary = useRemote(events && user ? "/v1/events/agenda" : null, undefined, 30000),
    mineSummary = useRemote(user ? base + "/mine" : null, undefined, 30000);
  useEffect(() => {
    setExtra([]);
    setNext(feed.data?.nextCursor ?? null);
  }, [feed.data, tab]);
  useEffect(() => {
    try {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    } catch {}
  }, [tab]);
  useEffect(() => {
    const refreshCounts = () => {
      saved.reload();
      agendaSummary.reload();
      mineSummary.reload();
    };
    window.addEventListener("aura-social-counts-changed", refreshCounts);
    return () => window.removeEventListener("aura-social-counts-changed", refreshCounts);
  }, [saved.reload, agendaSummary.reload, mineSummary.reload]);
  useEffect(() => {
    const target = loadMoreRef.current;
    if (!target || !next || paging || pageError || !["Explore", "Saved"].includes(tab)) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || pagingRef.current) return;
      pagingRef.current = true;
      setPaging(true);
      setPageError(null);
      void command(base + "?after=" + encodeURIComponent(next), undefined, undefined, false)
        .then((page) => {
          setExtra((old) => [...old, ...(page.items || [])]);
          setNext(page.nextCursor ?? null);
        })
        .catch((e) => setPageError(friendly(e)))
        .finally(() => { pagingRef.current = false; setPaging(false); });
    }, { rootMargin: "500px 0px" });
    observer.observe(target);
    return () => observer.disconnect();
  }, [base, next, paging, pageError, tab]);
  if (id) return <SocialDetail key={id} events={events} id={id} />;
  const categories = [
    ...new Set<string>(
      (feed.data?.items || [])
        .map((r: Row) => r.category || "")
        .filter(Boolean),
    ),
  ];
  const rows = [...(feed.data?.items || []), ...extra].filter(
    (r: Row) =>
      (!category || r.category === category) &&
      (!query ||
        `${r.title} ${r.description || ""} ${r.venue || ""}`
          .toLowerCase()
          .includes(query.toLowerCase())) &&
      (tab !== "Saved" ||
        saved.data?.items?.some(
          (s: Row) =>
            s.kind === (events ? "event" : "community") && s.id === r.id,
        )),
  );
  // Nothing posted at all: Explore is just the invitation card, without search,
  // filter, category or create controls (the card has its own create button).
  const nothingYet =
    tab === "Explore" && !feed.loading && !feed.error && !next &&
    !(feed.data?.items || []).length && !extra.length;
  return (
    <section className="a-page">
      <div className="a-row between" style={{ gap: 12, flexWrap: "wrap" }}>
        <div className="a-tabs" style={{ margin: 0, flex: 1 }}>
          {["Explore", "Saved", ...(events ? ["Agenda"] : []), "Mine"].map(
            (t) => (
              <button
                key={t}
                className={tab === t ? "active" : ""}
                onClick={async () => {
                  if (t !== "Explore" && !(await requireLogin())) return;
                  setTab(t);
                }}
              >
                {t === "Mine" ? (events ? "My events" : "My posts") : t}
                {(() => {
                  const count = t === "Saved"
                    ? (saved.data?.items || []).filter((item: Row) => item.kind === (events ? "event" : "community")).length
                    : t === "Agenda"
                      ? (agendaSummary.data?.items || []).length
                      : t === "Mine"
                        ? (mineSummary.data?.items || []).length
                        : 0;
                  return count > 0 ? <span className="a-badge" style={{ padding: "3px 7px", fontSize: 10 }}>{count}</span> : null;
                })()}
              </button>
            ),
          )}
        </div>
        {!nothingYet && <button
          className="a-create-plus"
          aria-label={events ? "Create event" : "Create post"}
          title={events ? "Create event" : "Create post"}
          style={{ flexShrink: 0 }}
          onClick={async () => {
            if (await requireLogin()) setEditing(true);
          }}
        >
          <Plus size={20} />
        </button>}
      </div>
      {!nothingYet && <>
      <div className="a-catalog-top">
        <div className="a-search">
          <Search size={20} />
          <input
            aria-label="Search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              events ? "Events and venues" : "Community conversations"
            }
          />
          {query && (
            <button
              type="button"
              className="a-search-clear"
              aria-label="Clear search"
              onClick={() => setQuery("")}
            >
              <X size={14} />
            </button>
          )}
        </div>
        <button
          className="a-icon"
          aria-label="Filter by category"
          onClick={() => setFilterOpen(true)}
        >
          <SlidersHorizontal size={21} />
          {category && <span className="a-count">•</span>}
        </button>
      </div>
      {categories.length > 0 && (
        <div className="a-chips">
          <button
            className={!category ? "active" : ""}
            onClick={() => setCategory("")}
          >
            All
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
      )}
      </>}
      <Notice error={feed.error} retry={feed.reload} />
      {feed.loading ? (
        <GridSkeleton count={6} />
      ) : rows.length ? (
        <div className="a-grid">
          {rows.map((r: Row) => (
            <button
              key={r.id || r.eventId}
              className="a-product a-social-card"
              onClick={() =>
                go(
                  "/" +
                    (events ? "events" : "community") +
                    "/" +
                    (r.id || r.eventId),
                )
              }
            >
              <div className="a-product-media">
                <Photo src={imageOf(r)} alt={r.title} />
              </div>
              <div className="a-product-body">
                <h3>{r.title}</h3>
                <small>
                  {events
                    ? date(r.startsAt)
                    : r.category || r.organizerName || ""}
                  {r.status && r.status !== "approved"
                    ? " · " + label(r.status)
                    : ""}
                </small>
              </div>
            </button>
          ))}
        </div>
      ) : tab === "Explore" && !category && !query && !feed.error && !next ? (
        <GrowEmpty
          kind={events ? "event" : "community"}
          onCreate={async () => {
            if (await requireLogin()) setEditing(true);
          }}
        />
      ) : (
        <Empty
          title={
            events ? "Your next good plan is coming" : "Start a conversation"
          }
        >
          <p>Try another category or check back soon.</p>
        </Empty>
      )}
      <Notice error={pageError} />
      {next && ["Explore", "Saved"].includes(tab) && (
        <div ref={loadMoreRef} style={{ minHeight: 52, display: "grid", placeItems: "center" }}>
          <Button secondary disabled={paging} onClick={() => {
            if (paging || pagingRef.current) return;
            pagingRef.current = true;
            setPageError(null);
            setPaging(true);
            void command(base + "?after=" + encodeURIComponent(next), undefined, undefined, false)
              .then((page) => { setExtra((old) => [...old, ...(page.items || [])]); setNext(page.nextCursor ?? null); })
              .catch((e) => setPageError(friendly(e)))
              .finally(() => { pagingRef.current = false; setPaging(false); });
          }}>{paging ? "Loading…" : pageError ? "Retry loading more" : "Load more"}</Button>
        </div>
      )}
      {filterOpen && (
        <Dialog title="Category" onClose={() => setFilterOpen(false)}>
          <div className="a-chips" style={{ flexWrap: "wrap", padding: 0 }}>
            <button
              className={!category ? "active" : ""}
              onClick={() => {
                setCategory("");
                setFilterOpen(false);
              }}
            >
              All
            </button>
            {categories.map((c) => (
              <button
                key={c}
                className={category === c ? "active" : ""}
                onClick={() => {
                  setCategory(c);
                  setFilterOpen(false);
                }}
              >
                {label(c)}
              </button>
            ))}
          </div>
        </Dialog>
      )}
      {editing && (
        <SocialEditor
          events={events}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            setTab("Mine");
            feed.reload();
            mineSummary.reload();
          }}
        />
      )}
    </section>
  );
}
function SocialDetail({ events, id }: { events: boolean; id: string }) {
  const { user } = useAuth(),
    { requireLogin, toast, confirm } = usePlatform(),
    base = events ? "/v1/events" : "/v1/community",
    detail = useRemote(`${base}/${id}`, undefined, 15000, !!user),
    state = useRemote(user ? `${base}/${id}/state` : null, undefined, 15000),
    comments = useRemote(
      detail.data?.item.status === "approved" ? `${base}/${id}/comments` : null,
      undefined,
      15000,
      false,
    ),
    [editing, setEditing] = useState(false),
    [register, setRegister] = useState(false),
    [commentsOpen, setCommentsOpen] = useState(false),
    [replyTo, setReplyTo] = useState<string | null>(null),
    [commentReactions, setCommentReactions] = useState<Record<string, string>>({}),
    [expandedReplies, setExpandedReplies] = useState<Record<string, boolean>>({}),
    [text, setText] = useState(""),
    [replyAgreement, setReplyAgreement] = useState(false),
    [error, setError] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [attendees, setAttendees] = useState<Row[] | null>(null),
    [discussion, setDiscussion] = useState(false),
    [eventLocationOpen, setEventLocationOpen] = useState(false),
    [reportReason, setReportReason] = useState("");
  const op = useRef<{ key: string; text: string } | null>(null),
    r = detail.data?.item,
    own = !!user && r?.ownerUid === user.uid;
  const eventCoords = r?.coords && Number.isFinite(Number(r.coords.lat)) && Number.isFinite(Number(r.coords.lng))
    ? { lat: Number(r.coords.lat), lng: Number(r.coords.lng) }
    : null;
  useSeo(
    r
      ? {
          title: r.title,
          description:
            stripMarkdown(r.description) ||
            `${r.title}${r.organizerName ? ` by ${r.organizerName}` : ""} on Aura Liberia.`,
          image: imageOf(r) || undefined,
          url: `${location.origin}/${events ? "events" : "community"}/${encodeURIComponent(id)}`,
          type: "article",
          jsonLd: events
            ? {
                "@context": "https://schema.org",
                "@type": "Event",
                name: r.title,
                description: r.description || r.title,
                ...(imageOf(r) ? { image: [imageOf(r)] } : {}),
                ...(r.startsAt
                  ? { startDate: new Date(Number(r.startsAt)).toISOString() }
                  : {}),
                ...(r.endsAt
                  ? { endDate: new Date(Number(r.endsAt)).toISOString() }
                  : {}),
                ...(r.venue
                  ? {
                      location: {
                        "@type": "Place",
                        name: r.venue,
                      },
                    }
                  : {}),
              }
            : {
                "@context": "https://schema.org",
                "@type": "DiscussionForumPosting",
                headline: r.title,
                text: r.description || r.title,
                ...(imageOf(r) ? { image: [imageOf(r)] } : {}),
              },
        }
      : null,
  );
  const act = async (action: string, body: Row, key?: string) => {
    if (!(await requireLogin())) return;
    setBusy(true);
    try {
      await command(`${base}/${id}/${action}`, body, key);
      detail.reload();
      state.reload();
      comments.reload();
      if (action === "save" || action === "cancel-registration") {
        window.dispatchEvent(new Event("aura-social-counts-changed"));
      }
      if (action === "comments") {
        setText("");
        op.current = null;
        setReplyTo(null);
      }
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };
  if (!r)
    return (
      <section className="a-page">
        <Busy />
        <Notice error={detail.error} retry={detail.reload} />
      </section>
    );
  const eventTheme = events ? resolveEventTheme(r) : null;
  const timing = events ? eventTimingPill(r.startsAt, r.endsAt) : null;
  const capacityPct =
    events && Number(r.capacity) > 0
      ? Math.min(100, Math.round((Number(r.registrationCount || 0) / Number(r.capacity)) * 100))
      : null;
  return (
    <section
      className={`a-page narrow${eventTheme ? " a-event-themed" : ""}`}
      data-event-theme={eventTheme?.id}
    >
      {eventTheme && (
        <div className="a-event-atmosphere" aria-hidden="true">
          <div className="a-event-glow" />
          <div className="a-event-pattern" />
          {eventTheme.confetti && (
            <div className="a-event-confetti">
              <span />
              <span />
              <span />
              <span />
              <span />
              <span />
              <span />
              <span />
              <span />
              <span />
              <span />
              <span />
            </div>
          )}
        </div>
      )}
      <div className="a-event-detail-inner">
        <div className="a-event-topbar">
          <button
            className="a-icon a-back-btn"
            aria-label={`Back to ${events ? "Events" : "Community"}`}
            onClick={() => go("/" + (events ? "events" : "community"))}
          >
            <ArrowLeft size={20} />
          </button>
          {eventTheme && (
            <div className="a-event-badges">
              <span className="a-event-vibe-pill">
                <EventThemeIcon id={eventTheme.id} size={14} />
                {r.category || eventTheme.badge}
              </span>
              {timing && (
                <span
                  className={`a-event-time-pill${timing.live ? " live" : ""}${timing.past ? " past" : ""}`}
                >
                  {timing.live && <i aria-hidden="true" />}
                  {timing.label}
                </span>
              )}
            </div>
          )}
        </div>
        <div className={eventTheme ? "a-event-gallery-frame" : undefined}>
          <Gallery item={r} fit="contain" />
        </div>
        <h1 className={eventTheme ? "a-event-title" : undefined}>{r.title}</h1>
        <p className="a-event-organizer">By {r.organizerName}</p>
        {events && (
          <div className="a-card a-event-meta">
            <div className="a-meta-row">
              <span className="a-event-meta-icon">
                <Calendar size={17} />
              </span>
              <div>
                <strong>{date(r.startsAt)}</strong>
                <small>
                  Until {date(r.endsAt)} · {r.timeZone}
                </small>
              </div>
            </div>
            {(r.venue || eventCoords) && (
              <button
                type="button"
                className="a-meta-row a-event-venue-btn"
                onClick={() => setEventLocationOpen(true)}
                aria-label={`View ${r.venue || "event location"} on a map`}
              >
                <span className="a-event-meta-icon">
                  <MapPin size={17} />
                </span>
                <span style={{ flex: 1 }}>
                  <strong>{r.venue || "View event location"}</strong>
                  <small>Tap to open map</small>
                </span>
                <span className="a-event-map-link">Map</span>
              </button>
            )}
            {r.capacity && (
              <div className="a-meta-row">
                <span className="a-event-meta-icon">
                  <Users size={17} />
                </span>
                <div style={{ flex: 1 }}>
                  <strong>
                    {r.registrationCount} / {r.capacity} registrations
                  </strong>
                  {capacityPct !== null && (
                    <div className="a-event-capacity-bar" aria-hidden="true">
                      <span style={{ width: `${capacityPct}%` }} />
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      <MarkdownText text={r.description} />
      {r.status !== "approved" && (
        <p className="a-warning">
          {label(r.status)} {r.reviewReason}
        </p>
      )}
      <div
        className="a-row"
        style={{ gap: 12, flexWrap: "wrap", marginTop: 14 }}
      >
        <Button
          secondary
          onClick={async () => {
            try {
              const url = await auraShareUrl(location.href);
              if (navigator.share)
                await navigator.share({
                  title: r.title,
                  text: r.description ? String(r.description).slice(0, 140) : r.title,
                  url,
                });
              else {
                await navigator.clipboard.writeText(url);
                toast("Link copied");
              }
            } catch {}
          }}
        >
          Share
        </Button>
        {own && (
          <>
            <Button secondary onClick={() => setEditing(true)}>
              Edit details
            </Button>
            {events && (
              <Button
                secondary
                onClick={async () => {
                  try {
                    setAttendees(
                      (await command(`${base}/${id}/registrations`)).items,
                    );
                  } catch (e) {
                    setError(friendly(e));
                  }
                }}
              >
                Attendees
              </Button>
            )}
            <Button
              secondary
              danger
              disabled={busy || r.status === "cancelled"}
              onClick={async () => {
                if (
                  await confirm(
                    events ? "Cancel event?" : "Remove post?",
                    "This removes it from discovery. Event subscribers will be notified.",
                    "Confirm",
                  )
                )
                  await act("cancel", { expectedVersion: r.version });
              }}
            >
              {events ? "Cancel event" : "Remove post"}
            </Button>
          </>
        )}
        {r.status === "approved" && (
          <>
            <Button
              secondary
              disabled={busy}
              onClick={() => act("save", { saved: !state.data?.saved })}
            >
              {state.data?.saved ? "Saved" : "Save"}
            </Button>
            <Button
              secondary
              className={`a-like-btn${state.data?.liked ? " liked" : ""}`}
              aria-pressed={Boolean(state.data?.liked)}
              aria-label={`${state.data?.liked ? "Unlike" : "Like"} (${r.likes || 0})`}
              disabled={busy}
              onClick={() => act("like", { liked: !state.data?.liked })}
            >
              <Heart
                size={19}
                strokeWidth={2.2}
                fill={state.data?.liked ? "currentColor" : "none"}
              />
              <span className="a-like-count">{r.likes || 0}</span>
            </Button>
            {!own && (
              <Button
                secondary
                disabled={busy}
                onClick={() =>
                  act("follow", { following: !state.data?.following })
                }
              >
                {state.data?.following ? "Following" : "Follow organiser"}
              </Button>
            )}
          </>
        )}
        {r.eventId && (
          <a className="a-button secondary" href={"/events/" + r.eventId}>
            See the linked event
          </a>
        )}
      </div>
      <Notice error={error} />
      {events && r.status === "approved" && (
        <div className="a-section a-card a-event-reg-card">
          {state.data?.registration?.status === "registered" ? (
            <>
              <h3>You are registered</h3>
              <p>Reference: {state.data.registration.reference || state.data.registration.id}</p>
              <Button
                secondary
                disabled={busy}
                onClick={() => act("cancel-registration", {})}
              >
                Cancel registration
              </Button>
            </>
          ) : r.registrationMode === "form" ? (
            <Button
              onClick={async () => {
                if (await requireLogin()) setRegister(true);
              }}
            >
              Register for this event
            </Button>
          ) : r.registrationMode === "external" ? (
            <a
              href={r.registrationUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="a-button"
            >
              Open registration ↗
            </a>
          ) : (
            <h3>How to register</h3>
          )}
          <p style={{ whiteSpace: "pre-wrap" }}>{r.registrationInstructions}</p>
          <p>
            Registration does not verify a payment or guarantee paid admission.
          </p>
        </div>
      )}
      {r.status === "approved" && (
        <section className="a-section">
          <h2>{events ? "Questions & conversation" : "Join the conversation"}</h2>
          {events ? <>
            {(comments.data?.items || []).map((c: Row) => <article className="a-list-card" key={c.id}><strong>{c.name}</strong><p>{commentText(String(c.text || ""))}</p><small>{date(c.at)}</small></article>)}
            <Field label="Add to the conversation"><textarea maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} /></Field>
            <details className="a-rules-toggle"><summary>Community guidelines</summary><p>{publishingRules}</p></details>
            <label className="a-check-row"><input type="checkbox" checked={replyAgreement} onChange={(e) => setReplyAgreement(e.target.checked)} /><span>I accept the <a href="/terms" target="_blank" rel="noreferrer">Terms &amp; Guidelines</a>.</span></label>
            <Button disabled={busy || !text.trim() || !replyAgreement} onClick={() => { if (op.current?.text !== text) op.current = { key: crypto.randomUUID(), text }; void act("comments", { text, contentAgreement }, op.current.key); }}>Post reply</Button>
          </> : <button type="button" className="a-list-card" style={{ width: "100%", textAlign: "left", display: "flex", alignItems: "center", gap: 12 }} onClick={() => setCommentsOpen(true)}><MessageCircle size={20} /><span><strong>View {comments.data?.items?.filter((c: Row) => !c.parentCommentId).length || 0} comments</strong><small style={{ display: "block" }}>Read replies or add your comment</small></span></button>}
          <div className="a-report-box">
            <Field label="Report a concern">
              <textarea
                maxLength={1000}
                value={reportReason}
                placeholder="What should our moderation team review?"
                onChange={(e) => setReportReason(e.target.value)}
              />
            </Field>
            <Button
              secondary
              disabled={busy || reportReason.trim().length < 5}
              onClick={() => act("report", { reason: reportReason })}
            >
              Send report
            </Button>
          </div>
        </section>
      )}
      {commentsOpen && !events && (
        <div className="a-comments-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setCommentsOpen(false); }}>
          <section className="a-comments-sheet" role="dialog" aria-modal="true" aria-label="Community comments">
            <div className="a-comments-grab" />
            <header className="a-comments-header"><div><h2>Comments</h2><small>{(comments.data?.items || []).filter((c: Row) => !c.parentCommentId).length} comments</small></div><button type="button" className="a-icon" aria-label="Close comments" onClick={() => setCommentsOpen(false)}><X size={20} /></button></header>
            <div className="a-comments-list">
              {(comments.data?.items || []).filter((c: Row) => !c.parentCommentId).length === 0 && <p className="a-comments-empty">Be the first to start the conversation.</p>}
              {(comments.data?.items || []).filter((c: Row) => !c.parentCommentId).map((c: Row) => {
                const childReplies = (comments.data?.items || []).filter((reply: Row) => reply.parentCommentId === c.id);
                const reaction = commentReactions[c.id] || "none";
                return <article className="a-comment-item" key={c.id}>
                  <Photo src={c.photoUrl} style={{ width: 42, height: 42, borderRadius: "50%", flex: "0 0 42px" }} />
                  <div className="a-comment-body"><div className="a-comment-meta"><strong>{c.name || "Aura member"}</strong><span>· {date(c.at)}</span></div><p>{commentText(String(c.text || ""))}</p>
                    <div className="a-comment-actions"><button type="button" onClick={() => { setReplyTo(c.id); setText(`@${c.name || "member"} `); }}><MessageCircle size={15} /> Reply</button><button type="button" aria-label="Like comment" className={reaction === "like" ? "active" : ""} disabled={busy} onClick={() => { const nextReaction = reaction === "like" ? "none" : "like"; setCommentReactions((old) => ({ ...old, [c.id]: nextReaction })); void act("comment-reaction", { commentId: c.id, reaction: nextReaction }); }}><ThumbsUp size={16} /> {c.likes || 0}</button><button type="button" aria-label="Dislike comment" className={reaction === "dislike" ? "active" : ""} disabled={busy} onClick={() => { const nextReaction = reaction === "dislike" ? "none" : "dislike"; setCommentReactions((old) => ({ ...old, [c.id]: nextReaction })); void act("comment-reaction", { commentId: c.id, reaction: nextReaction }); }}><ThumbsDown size={16} /> {c.dislikes || 0}</button>{childReplies.length > 0 && <button type="button" onClick={() => setExpandedReplies((old) => ({ ...old, [c.id]: !old[c.id] }))}>{expandedReplies[c.id] ? "Hide replies" : `View ${childReplies.length} replies`}</button>}</div>
                    {expandedReplies[c.id] && childReplies.map((child: Row) => <div className="a-comment-reply" key={child.id}><Photo src={child.photoUrl} style={{ width: 30, height: 30, borderRadius: "50%" }} /><div><strong>{child.name || "Aura member"}</strong><p>{commentText(String(child.text || ""))}</p><small>{date(child.at)}</small></div></div>)}
                  </div>
                </article>;
              })}
            </div>
            <form className="a-comments-compose" onSubmit={(event) => { event.preventDefault(); if (!text.trim() || !replyAgreement) return; if (op.current?.text !== text) op.current = { key: crypto.randomUUID(), text }; void act("comments", { text, contentAgreement, ...(replyTo ? { parentCommentId: replyTo } : {}) }, op.current.key); }}>
              <details className="a-rules-toggle"><summary>Community guidelines</summary><p>{publishingRules}</p></details>
              <label className="a-check-row"><input type="checkbox" checked={replyAgreement} onChange={(event) => setReplyAgreement(event.target.checked)} /><span>I accept the <a href="/terms" target="_blank" rel="noreferrer">Terms &amp; Guidelines</a>.</span></label>
              <div className="a-comments-input"><textarea aria-label="Write a comment" maxLength={1000} rows={1} placeholder={replyTo ? "Reply to this comment…" : `Comment as ${user?.name || "you"}`} value={text} onChange={(event) => setText(event.target.value)} /><button aria-label="Post comment" disabled={busy || !text.trim() || !replyAgreement}><Send size={19} /></button></div>
            </form>
          </section>
        </div>
      )}
      {discussion && (
        <SocialEditor
          events={false}
          eventId={id}
          onClose={() => setDiscussion(false)}
          onSaved={() => {
            setDiscussion(false);
            go("/community");
          }}
        />
      )}
      {editing && (
        <SocialEditor
          events={events}
          item={r}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            detail.reload();
          }}
        />
      )}
      {register && (
        <Registration
          event={r}
          onClose={() => setRegister(false)}
          onSaved={() => {
            setRegister(false);
            state.reload();
            detail.reload();
            window.dispatchEvent(new Event("aura-social-counts-changed"));
          }}
        />
      )}
      {attendees && (
        <Dialog title="Attendees" onClose={() => setAttendees(null)}>
          {attendees.map((a) => (
            <div className="a-list-card" key={a.uid}>
              <strong>
                {a.id} · {a.status}
              </strong>
              <p>{Object.values(a.answers).join(" · ")}</p>
            </div>
          ))}
        </Dialog>
      )}
      {eventLocationOpen && (
        <RouteDirectionsDialog
          title="Event directions"
          destinationName={r.title}
          destinationAddress={r.venue || r.neighborhood || ""}
          destinationCoords={eventCoords}
          onClose={() => setEventLocationOpen(false)}
        />
      )}
      </div>
    </section>
  );
}
function Registration({
  event,
  onClose,
  onSaved,
}: {
  event: Row;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [answers, setAnswers] = useState<Row>({}),
    [busy, setBusy] = useState(false),
    [uncertain, setUncertain] = useState(false),
    [error, setError] = useState<string | null>(null),
    pending = useRef<Row | null>(null),
    key = useRef(crypto.randomUUID());
  return (
    <Dialog
      title="Register for this event"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <h3>{event.title}</h3>
      <p>
        Your answers are shared with the organiser. This form does not collect
        payment.
      </p>
      <fieldset disabled={busy || uncertain}>
        {event.fields.map((f: Row) => (
          <div key={f.id}>
            {f.type === "choice" ? (
              <Select
                label={f.label + (f.required ? " *" : "")}
                value={answers[f.id] || ""}
                options={f.options}
                onChange={(v) => setAnswers({ ...answers, [f.id]: v })}
              />
            ) : (
              <Field label={f.label + (f.required ? " *" : "")}>
                <input
                  type={
                    f.type === "checkbox"
                      ? "checkbox"
                      : f.type === "email"
                        ? "email"
                        : f.type === "phone"
                          ? "tel"
                          : "text"
                  }
                  required={f.required}
                  maxLength={1000}
                  checked={f.type === "checkbox" ? !!answers[f.id] : undefined}
                  value={
                    f.type !== "checkbox" ? answers[f.id] || "" : undefined
                  }
                  onChange={(e) =>
                    setAnswers({
                      ...answers,
                      [f.id]:
                        f.type === "checkbox"
                          ? e.target.checked
                          : e.target.value,
                    })
                  }
                />
              </Field>
            )}
          </div>
        ))}
      </fieldset>
      <Notice error={error} />
      <Button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          pending.current ??= { answers };
          setUncertain(true);
          try {
            await command(
              "/v1/events/" + event.id + "/register",
              pending.current,
              key.current,
            );
            onSaved();
          } catch (e: any) {
            setError(friendly(e));
            if (e.status && e.status < 500) {
              pending.current = null;
              setUncertain(false);
              key.current = crypto.randomUUID();
            }
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy
          ? "Registering..."
          : uncertain
            ? "Retry confirmation"
            : "Confirm registration"}
      </Button>
    </Dialog>
  );
}

function SocialEditor({
  events,
  item,
  eventId,
  onClose,
  onSaved,
}: {
  events: boolean;
  item?: Row;
  eventId?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [data, setData] = useState<Row>({
      title: "",
      description: "",
      category: events ? "Community" : "Question",
      images: [],
      videoUrl: null,
      videoPosition: null,
      startsAt: Date.now() + 86400000,
      endsAt: Date.now() + 93600000,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      venue: "",
      neighborhood: "",
      coords: null,
      registrationMode: "form",
      registrationUrl: "",
      registrationInstructions: "",
      capacity: null,
      fields: [
        {
          id: "name",
          label: "Your name",
          type: "text",
          required: true,
          options: [],
        },
        {
          id: "email",
          label: "Email address",
          type: "email",
          required: true,
          options: [],
        },
      ],
      ...item,
    }),
    [acceptedRules, setAcceptedRules] = useState(false),
    [location, setLocation] = useState(false),
    [busy, setBusy] = useState(false),
    [uploading, setUploading] = useState(false),
    [uncertain, setUncertain] = useState(false),
    [error, setError] = useState<string | null>(null),
    key = useRef(crypto.randomUUID()),
    pending = useRef<Row | null>(null);
  const patch = (p: Row) => setData((d) => ({ ...d, ...p })),
    changeField = (id: string, p: Row) =>
      patch({
        fields: data.fields.map((f: Row) => (f.id === id ? { ...f, ...p } : f)),
      });
  return (
    <Dialog
      title={
        events
          ? item
            ? "Edit event"
            : "Create an event"
          : "Share with your community"
      }
      onClose={() => {
        if (!busy && !uploading) onClose();
      }}
      wide
    >
      <p>
        Your page goes live as soon as you publish it. Aura may remove pages
        that break the publishing rules.
      </p>
      <fieldset disabled={busy || uncertain}>
        <Field label="Title">
          <input
            maxLength={120}
            value={data.title}
            onChange={(e) => patch({ title: e.target.value })}
          />
        </Field>
        <Field label="Description">
          <textarea
            rows={5}
            maxLength={6000}
            value={data.description}
            onChange={(e) => patch({ description: e.target.value })}
          />
        </Field>
        <Select
          label="Category"
          value={data.category}
          options={
            events
              ? [
                  "Party & Celebration",
                  "Music",
                  "Arts",
                  "Community",
                  "Business",
                  "Workshop",
                  "Sports",
                  "Education",
                  "Faith",
                ]
              : [
                  "Question",
                  "Local tip",
                  "Good find",
                  "Activity",
                  "Event discussion",
                ]
          }
          onChange={(category) => patch({ category })}
        />
        <MediaEditor
          scope="/v1/social"
          value={data}
          onChange={patch}
          onBusy={setUploading}
        />
        {events && (
          <>
            <div className="a-two">
              <DateTimeField
                label="Starts"
                value={data.startsAt}
                onChange={(startsAt) => patch({ startsAt })}
              />
              <DateTimeField
                label="Ends"
                value={data.endsAt}
                onChange={(endsAt) => patch({ endsAt })}
              />
            </div>
            <p>Time zone: {data.timeZone}</p>
            <Field label="Venue or online joining instructions">
              <input
                maxLength={250}
                value={data.venue}
                onChange={(e) => patch({ venue: e.target.value })}
              />
            </Field>
            <Button secondary onClick={() => setLocation(true)}>
              Add / change venue map pin
            </Button>
            <Select
              label="Registration method"
              value={data.registrationMode}
              options={[
                { value: "form", label: "Register in Aura" },
                { value: "external", label: "External registration link" },
                {
                  value: "instructions",
                  label: "Show registration instructions",
                },
              ]}
              onChange={(registrationMode) => patch({ registrationMode })}
            />
            {data.registrationMode === "external" && (
              <Field label="HTTPS registration link">
                <input
                  type="url"
                  maxLength={2048}
                  value={data.registrationUrl}
                  onChange={(e) => patch({ registrationUrl: e.target.value })}
                />
              </Field>
            )}
            <Field label="Registration and admission instructions">
              <textarea
                maxLength={2000}
                value={data.registrationInstructions}
                onChange={(e) =>
                  patch({ registrationInstructions: e.target.value })
                }
              />
            </Field>
            <Field label="Capacity (optional)">
              <input
                type="number"
                min={1}
                value={data.capacity ?? ""}
                onChange={(e) =>
                  patch({
                    capacity:
                      e.target.value === "" ? null : Number(e.target.value),
                  })
                }
              />
            </Field>
            {data.registrationMode === "form" && (
              <section className="a-card a-form-section">
                <div className="a-row between" style={{ gap: 10 }}>
                  <div>
                    <h3 style={{ margin: 0 }}>Registration form</h3>
                    <small className="a-muted">
                      Basic contact &amp; attendance only. Locked after first
                      registration.
                    </small>
                  </div>
                </div>
                <fieldset disabled={data.registrationCount > 0}>
                  {data.fields.map((f: Row, idx: number) => (
                    <div
                      className="a-question-card"
                      key={f.id}
                    >
                      <div className="a-row between" style={{ marginBottom: 6 }}>
                        <small className="a-muted">Question {idx + 1}</small>
                        <button
                          type="button"
                          className="a-text-link"
                          onClick={() =>
                            patch({
                              fields: data.fields.filter(
                                (p: Row) => p.id !== f.id,
                              ),
                            })
                          }
                        >
                          Remove
                        </button>
                      </div>
                      <Field label="Question">
                        <input
                          maxLength={100}
                          value={f.label}
                          onChange={(e) =>
                            changeField(f.id, { label: e.target.value })
                          }
                        />
                      </Field>
                      <Select
                        label="Answer type"
                        value={f.type}
                        options={[
                          "text",
                          "email",
                          "phone",
                          "choice",
                          "checkbox",
                        ]}
                        onChange={(type) => changeField(f.id, { type })}
                      />
                      {f.type === "choice" && (
                        <Field label="Choices, separated by commas">
                          <input
                            value={f.options.join(",")}
                            onChange={(e) =>
                              changeField(f.id, {
                                options: e.target.value
                                  .split(",")
                                  .map((v) => v.trim()),
                              })
                            }
                          />
                        </Field>
                      )}
                      <label className="a-check-row" style={{ marginBottom: 0 }}>
                        <input
                          type="checkbox"
                          checked={f.required}
                          onChange={(e) =>
                            changeField(f.id, { required: e.target.checked })
                          }
                        />
                        <span>Required</span>
                      </label>
                    </div>
                  ))}
                  <Button
                    secondary
                    disabled={data.fields.length >= 15}
                    onClick={() =>
                      patch({
                        fields: [
                          ...data.fields,
                          {
                            id: crypto.randomUUID(),
                            label: "",
                            type: "text",
                            required: false,
                            options: [],
                          },
                        ],
                      })
                    }
                  >
                    <Plus size={16} />
                    Add question
                  </Button>
                </fieldset>
              </section>
            )}
          </>
        )}
      </fieldset>
      <Notice error={error} />
      <section className="a-report-box" style={{ marginTop: 18 }}>
        <details className="a-rules-toggle" style={{ marginTop: 0 }}>
          <summary>Community guidelines</summary>
          <p>{publishingRules}</p>
        </details>
        <label className="a-check-row">
          <input
            type="checkbox"
            checked={acceptedRules}
            disabled={busy || uncertain}
            onChange={(e) => setAcceptedRules(e.target.checked)}
          />
          <span>
            I accept the{" "}
            <a href="/terms" target="_blank" rel="noreferrer">
              Terms &amp; Guidelines
            </a>
            .
          </span>
        </label>
        <Button
          style={{ width: "100%" }}
          disabled={busy || uploading || !acceptedRules}
        onClick={async () => {
          setBusy(true);
          if (!acceptedRules) { setBusy(false); return; }
          pending.current ??= {
            ...data,
            contentAgreement,
            ...(item ? { expectedVersion: item.version } : {}),
            ...(!events ? { eventId: eventId || item?.eventId || null } : {}),
          };
          setUncertain(true);
          try {
            await command(
              "/v1/" +
                (events ? "events" : "community") +
                (item ? "/" + item.id : ""),
              pending.current,
              key.current,
            );
            onSaved();
          } catch (e: any) {
            setError(friendly(e));
            if (e.status && e.status < 500) {
              pending.current = null;
              setUncertain(false);
              key.current = crypto.randomUUID();
            }
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy
          ? "Submitting..."
          : uncertain
            ? "Retry submission confirmation"
            : "Publish"}
        </Button>
      </section>
      {location && (
        <LocationDialog
          title="Event venue"
          initial={data}
          onClose={() => setLocation(false)}
          onChoose={(v) => {
            patch({ venue: v.address, neighborhood: v.area, coords: v.coords });
            setLocation(false);
          }}
        />
      )}
    </Dialog>
  );
}
export function SocialModeration({ onClose, initialTab = "events" }: { onClose: () => void; initialTab?: "events" | "community" }) {
  const [tab, setTab] = useState<string>(initialTab),
    [filter, setFilter] = useState("pending"),
    [selected, setSelected] = useState<Row | null>(null),
    [action, setAction] = useState("approve"),
    [reason, setReason] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null),
    remote = useRemote("/v1/admin/social/" + tab);
  const pending = useRef<{ body: Row; key: string } | null>(null);
  return (
    <Dialog title="Events & Community moderation" onClose={onClose} wide>
      <div className="a-tabs">
        {["events", "community", "reports"].map((t) => (
          <button
            key={t}
            className={tab === t ? "active" : ""}
            onClick={() => {
              setTab(t);
              setSelected(null);
            }}
          >
            {label(t)}
          </button>
        ))}
      </div>
      {tab !== "reports" && (
        <Select
          label="Status"
          value={filter}
          options={[
            "",
            "pending",
            "approved",
            "changes_requested",
            "rejected",
            "suspended",
            "cancelled",
          ]}
          onChange={setFilter}
        />
      )}
      <Notice error={error || remote.error} retry={remote.reload} />
      {remote.loading ? (
        <Busy />
      ) : (
        (remote.data?.items || [])
          .filter(
            (r: Row) => tab === "reports" || !filter || r.status === filter,
          )
          .map((r: Row) => (
            <div key={r.id} className="a-list-card">
              <h3>{r.title || r.reason}</h3>
              <p>
                {r.organizerName || r.targetId} · {label(r.status)}
              </p>
              {tab === "reports" ? (
                <div className="a-actions">
                  <Button
                    secondary
                    onClick={() =>
                      window.open(
                        "/" +
                          (r.kind === "event" ? "events" : "community") +
                          "/" +
                          r.targetId,
                        "_blank",
                        "noopener",
                      )
                    }
                  >
                    View reported page
                  </Button>
                  <Button
                    secondary
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await command(
                          "/v1/admin/social/reports/" + r.id + "/resolve",
                          {},
                        );
                        remote.reload();
                      } catch (e) {
                        setError(friendly(e));
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    Mark reviewed
                  </Button>
                </div>
              ) : (
                <Button
                  secondary
                  onClick={() => {
                    setSelected(r);
                    setReason("");
                    setAction("approve");
                    pending.current = null;
                  }}
                >
                  Review submission
                </Button>
              )}
            </div>
          ))
      )}
      {selected && (
        <Dialog
          title="Review submission"
          onClose={() => {
            if (!busy) setSelected(null);
          }}
          wide
        >
          <Gallery item={selected} fit="contain" />
          <h2>{selected.title}</h2>
          <MarkdownText text={selected.description} />
          {tab === "events" && (
            <>
              <p>
                {date(selected.startsAt)} to {date(selected.endsAt)}
              </p>
              <p>{selected.venue}</p>
              <p>{selected.registrationInstructions}</p>
              {selected.registrationUrl && (
                <a
                  href={selected.registrationUrl}
                  rel="noreferrer noopener"
                  target="_blank"
                >
                  Review registration link ↗
                </a>
              )}
              <h3>Form questions</h3>
              {(selected.fields || []).map((f: Row) => (
                <p key={f.id}>
                  {f.label} · {f.type}
                  {f.required ? " · required" : ""}
                </p>
              ))}
            </>
          )}
          <Select
            label="Decision"
            disabled={busy}
            value={action}
            options={["approve", "request_changes", "reject", "suspend"]}
            onChange={(v) => {
              setAction(v);
              pending.current = null;
            }}
          />
          <aside className="a-list-card"><strong>Publishing rules review</strong><p>{publishingRules}</p><small>{selected.policyAcceptance ? `Policy ${selected.policyAcceptance.version} accepted on ${date(selected.policyAcceptance.acceptedAt)}` : selected.qaOnly ? 'System-generated QA sample' : 'No recorded acceptance — request a new submission.'}</small></aside>
          <Field label="Reason">
            <textarea
              maxLength={1000}
              value={reason}
              disabled={busy}
              onChange={(e) => {
                setReason(e.target.value);
                pending.current = null;
              }}
            />
          </Field>
          <Notice error={error} />
          <Button
            disabled={
              busy || (action !== "approve" && reason.trim().length < 5)
            }
            onClick={async () => {
              setBusy(true);
              pending.current ??= {
                body: { action, reason, expectedVersion: selected.version },
                key: crypto.randomUUID(),
              };
              try {
                await command(
                  `/v1/admin/social/${tab}/${selected.id}/review`,
                  pending.current.body,
                  pending.current.key,
                );
                setSelected(null);
                remote.reload();
              } catch (e) {
                setError(friendly(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            Save review & notify author
          </Button>
        </Dialog>
      )}
    </Dialog>
  );
}
