import { SocialModeration } from "./Social";
import { AdminCommandCenter } from "../components/AdminCommandCenter";
import { PricingAdmin } from "./Pricing";
import { AdminMoney } from "./Money";
import { AdminHelp, AdminSafetyAlerts, AdminUsers, DriverDocuments } from "./Safety";
import { SupportAdminInbox } from "./Messages";
import { enablePush } from "./Notifications";
import React, { useEffect, useRef, useState } from "react";
import {
  ShieldCheck,
  Search,
  CheckCircle2,
  Clock,
  FileCheck2,
  History,
  ChevronRight,
  RefreshCw,
  MapPin,
  Phone,
  Mail,
  UserRound,
  ArrowLeft,
  AlertCircle,
} from "lucide-react";
import { command } from "../utils/commandApi";
import { useRemote, friendly } from "./hooks";
import {
  Button,
  Dialog,
  Empty,
  Notice,
  Photo,
  Busy,
  Field,
  Select,
} from "./ui";
import { Row, label } from "./model";
import { usePlatform } from "./context";

type ProductInsights = {
  appUsage: { app: string; visits: number }[];
  searches: { app: string; query: string; count: number }[];
};

type GrowthMetrics = {
  webInstalls: number;
  registrations: number;
  activeUsers: number;
  businessListings: number;
  orders: number;
  repeatUsers: number;
};

function GrowthOverview() {
  const report = useRemote<GrowthMetrics>("/v1/admin/growth-metrics");
  if (report.loading && !report.data) return <Busy text="Loading growth metrics…" />;
  const metrics = report.data;
  const repeatRate = metrics?.activeUsers ? Math.round(metrics.repeatUsers / metrics.activeUsers * 100) : null;
  return <section className="space-y-3">
    <h2>Growth metrics</h2>
    <Notice error={report.error} retry={report.reload} />
    {metrics && <div className="a-metrics">
      {[
        ["Web app installs", metrics.webInstalls, "Recorded by supported browsers. App Store and Play Store downloads are unavailable."],
        ["Registrations", metrics.registrations, "Current Firebase accounts"],
        ["Active users", metrics.activeUsers, "Signed-in users with a recorded visit in the last 30 UTC days"],
        ["Business listings", metrics.businessListings, "Published catalog listings and storefronts"],
        ["Orders", metrics.orders, "All recorded orders, including cancelled orders"],
        ["Repeat usage", metrics.repeatUsers, repeatRate === null ? "Users active on at least two days in the last 30 UTC days" : `${repeatRate}% of active users visited on at least two days`],
      ].map(([label, count, detail]) => <div key={label} className="a-card">
        <small>{label}</small><strong>{count.toLocaleString()}</strong><span>{detail}</span>
      </div>)}
    </div>}
  </section>;
}

function ProductAnalytics() {
  const report = useRemote<ProductInsights>("/v1/admin/product-insights");
  const [app, setApp] = useState("");
  const usage = report.data?.appUsage ?? [];
  const searches = report.data?.searches ?? [];
  const visible = searches.filter((row) => !app || row.app === app);
  const total = usage.reduce((sum, row) => sum + row.visits, 0);

  return (
    <div className="space-y-5">
      <GrowthOverview />
      {report.loading && !report.data && <Busy text="Loading app and search analytics…" />}
      <Notice error={report.error} retry={report.reload} />
      {report.data && <>
        <div className="a-metrics">
          <div className="a-card"><small>Total recorded visits</small><strong>{total.toLocaleString()}</strong></div>
          <div className="a-card"><small>Most visited app</small><strong>{usage[0] ? label(usage[0].app) : "—"}</strong></div>
        </div>
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <section className="a-card space-y-4">
            <h2>App usage</h2>
            {usage.length ? usage.map((row) => (
              <div key={row.app} className="space-y-1">
                <div className="flex justify-between gap-3 text-sm"><span>{label(row.app)}</span><strong>{row.visits.toLocaleString()} visits</strong></div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                  <div className="h-full rounded-full bg-emerald-700" style={{ width: `${total ? row.visits / total * 100 : 0}%` }} />
                </div>
              </div>
            )) : <Empty title="No app visits recorded" />}
          </section>
          <section className="a-card space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2>Top searches · 31 days</h2>
              <Select label="App" value={app} onChange={setApp} options={[
                { value: "", label: "All apps" },
                ...Array.from(new Set(searches.map((row) => row.app)), (value) => ({ value, label: label(value) })),
              ]} />
            </div>
            {visible.length ? <div className="max-h-96 overflow-auto">
              <table className="w-full text-left text-sm">
                <thead><tr className="border-b border-slate-200"><th className="py-2">Search</th><th className="px-2">App</th><th className="text-right">Count</th></tr></thead>
                <tbody>{visible.map((row) => (
                  <tr key={`${row.app}:${row.query}`} className="border-b border-slate-100">
                    <td className="break-all py-2">{row.query}</td><td className="px-2">{label(row.app)}</td><td className="text-right">{row.count}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div> : <Empty title="No searches recorded" />}
          </section>
        </div>
      </>}
    </div>
  );
}

export function AdminConsole() {
  const [target] = useState(() => new URLSearchParams(location.search));
  const section = target.get("section");
  const rawId = target.get("id") || "";
  const targetId = /^[A-Za-z0-9_-]{1,128}$/.test(rawId) ? rawId : "";
  const [social, setSocial] = useState(section === "events" || section === "community");
  const [enablingAlerts, setEnablingAlerts] = useState(false);
  const [alertError, setAlertError] = useState<string | null>(null);
  const session = useRemote("/v1/admin/session"),
    { requireLogin, toast } = usePlatform();
  const [tab, setTab] = useState(["operations", "support", "pricing", "safety", "help", "users"].includes(section || "") ? section!  : "applications"),
    [items, setItems] = useState<Row[]>([]),
    [cursor, setCursor] = useState<string | null>(null),
    [filter, setFilter] = useState("pending"),
    [kind, setKind] = useState(""),
    [query, setQuery] = useState(""),
    [selected, setSelected] = useState<string | null>(section === "applications" && targetId ? targetId : null),
    [error, setError] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [audit, setAudit] = useState<Row[]>([]);
  const load = async (after?: string) => {
    if (tab !== "applications" && tab !== "audit") return;
    setBusy(true);
    setError(null);
    try {
      const page = (from?: string) =>
        command(`/v1/admin/${tab}${from ? "?after=" + encodeURIComponent(from) : ""}`);
      const data = await page(after);
      // The filters run here, on what is loaded: without every page, a business
      // waiting for review could be missing from "Pending".
      for (let left = 19; tab === "applications" && data.nextCursor && left; left--) {
        const next = await page(data.nextCursor);
        data.items = [...data.items, ...next.items];
        data.nextCursor = next.nextCursor;
      }
      if (tab === "applications") {
        setItems((old) => (after ? [...old, ...data.items] : data.items));
      } else setAudit((old) => (after ? [...old, ...data.items] : data.items));
      setCursor(data.nextCursor);
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (session.data) void load();
  }, [!!session.data, tab]);
  if (session.loading) return <Busy text="Checking administrator access..." />;
  if (!session.data)
    return (
      <section className="a-page narrow">
        <div className="a-card">
          <ShieldCheck size={34} />
          <h1>Administrator access</h1>
          <p>
            Use your Aura account with a protected administrator membership.
            Customer and business accounts cannot approve applications.
          </p>
          <Notice error={session.error} />
          <Button
            onClick={async () => {
              if (await requireLogin()) session.reload();
            }}
          >
            Sign in / check access
          </Button>
        </div>
      </section>
    );
  const visible = items.filter(
    (a) =>
      (!filter || a.reviewStatus === filter) &&
      (!kind || a.kind === kind) &&
      `${a.name} ${a.ownerUid} ${a.id}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <section className="a-page">
      <div className="a-admin-intro">
        <div>
          <h1>Admin dashboard</h1>
          <p>Review applications, manage live orders and rider dispatch, and track app usage.</p>
        </div>
        <div className="a-admin-badge">
          <ShieldCheck size={22} />
          {label(session.data.role)}
        </div>
      </div>
      <Button secondary disabled={enablingAlerts} onClick={async () => {
        setEnablingAlerts(true);
        setAlertError(null);
        try {
          await enablePush();
          toast("Browser alerts enabled.");
        } catch (error) {
          setAlertError(friendly(error));
        } finally {
          setEnablingAlerts(false);
        }
      }}>{enablingAlerts ? "Enabling alerts…" : "Enable browser alerts"}</Button>
      <Notice error={alertError} />
      {tab === "applications" && <div className="a-metrics">
        {[
          [
            "Awaiting review",
            items.filter((a) => a.reviewStatus === "pending").length,
            Clock,
          ],
          [
            "Approved",
            items.filter((a) => a.reviewStatus === "approved").length,
            CheckCircle2,
          ],
          [
            "Changes requested",
            items.filter((a) => a.reviewStatus === "changes_requested").length,
            FileCheck2,
          ],
        ].map(([name, value, Icon]: any) => (
          <div key={name} className="a-card">
            <Icon size={22} />
            <small>{name}</small>
            <strong>{value}</strong>
            <span>In loaded applications</span>
          </div>
        ))}
      </div>}
      <div className="a-tabs">
        <button type="button" className={!social && tab === "operations" ? "active" : ""} onClick={() => setTab("operations")}>
          Orders &amp; dispatch
        </button>
        <button type="button" className={!social && tab === "pricing" ? "active" : ""} onClick={() => { setSocial(false); setTab("pricing"); }}>
          Pricing &amp; neighbourhoods
        </button>
        <button type="button" className={!social && tab === "money" ? "active" : ""} onClick={() => { setSocial(false); setTab("money"); }}>
          Money &amp; settlements
        </button>
        <button type="button" className={!social && tab === "analytics" ? "active" : ""} onClick={() => setTab("analytics")}>
          Analytics
        </button>
        <button type="button" className={social ? "active" : ""} onClick={() => setSocial(true)}>
          Events &amp; Community
        </button>
        <button
          type="button"
          className={!social && tab === "applications" ? "active" : ""}
          onClick={() => setTab("applications")}
        >
          Business applications
        </button>
        <button
          type="button"
          className={!social && tab === "audit" ? "active" : ""}
          onClick={() => setTab("audit")}
        >
          <History size={17} />
          Decision history
        </button>
        <button type="button" className={!social && tab === "support" ? "active" : ""} onClick={() => setTab("support")}>
          Customer support
        </button>
        <button type="button" className={!social && tab === "safety" ? "active" : ""} onClick={() => { setSocial(false); setTab("safety"); }}>
          Safety alerts
        </button>
        <button type="button" className={!social && tab === "help" ? "active" : ""} onClick={() => { setSocial(false); setTab("help"); }}>
          Help requests
        </button>
        <button type="button" className={!social && tab === "users" ? "active" : ""} onClick={() => { setSocial(false); setTab("users"); }}>
          Users
        </button>
      </div>
      {social && <SocialModeration initialTab={section === "community" ? "community" : "events"} onClose={() => setSocial(false)} />}
      {tab === "operations" && <AdminCommandCenter initialQuery={section === "operations" ? targetId : ""} onClose={() => setTab("applications")} embedded />}
      {tab === "support" && <SupportAdminInbox initialId={section === "support" ? targetId : ""} />}
      {tab === "analytics" && <ProductAnalytics />}
      {!social && tab === "pricing" && <PricingAdmin />}
      {!social && tab === "money" && <AdminMoney />}
      {!social && tab === "safety" && <AdminSafetyAlerts />}
      {!social && tab === "help" && <AdminHelp />}
      {!social && tab === "users" && <AdminUsers />}
      {(tab === "applications" || tab === "audit") && <>
      <Notice error={error} retry={() => load()} />
      {tab === "applications" ? (
        <>
          <div className="a-admin-filters">
            <div className="a-search">
              <Search size={18} />
              <input
                placeholder="Search business, applicant or reference"
                aria-label="Search applications"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <Select
              label="Review status"
              value={filter}
              onChange={setFilter}
              options={[
                { value: "", label: "All statuses" },
                ...[
                  "pending",
                  "approved",
                  "changes_requested",
                  "rejected",
                  "suspended",
                ].map((v) => ({ value: v, label: label(v) })),
              ]}
            />
            <Select
              label="Business type"
              value={kind}
              onChange={setKind}
              options={[
                { value: "", label: "All business types" },
                ...[
                  "restaurant",
                  "supermarket",
                  "lifestyle",
                  "property",
                  "motors",
                  "driver",
                  "rides",
                  "delivery_company",
                ].map((v) => ({ value: v, label: label(v) })),
              ]}
            />
          </div>
          <div className="a-card a-admin-list">
            <div className="a-list-heading">
              <div>
                <h2>Applications</h2>
                <span>{visible.length} shown</span>
              </div>
              <Button secondary onClick={() => load()} disabled={busy}>
                <RefreshCw size={16} />
                Refresh
              </Button>
            </div>
            {!visible.length && !busy ? (
              <Empty title="No applications match">
                <p>Change the filters or load the next page.</p>
              </Empty>
            ) : (
              visible.map((a) => (
                <button
                  className="a-review-row"
                  key={a.id}
                  onClick={() => setSelected(a.id)}
                >
                  <span className="a-business-mark">
                    {String(a.name || "B").slice(0, 1)}
                  </span>
                  <span>
                    <strong>{a.name}</strong>
                    <small>
                      {label(a.kind)} · {a.id}
                    </small>
                  </span>
                  <span className={`a-status ${a.reviewStatus}`}>
                    {label(a.reviewStatus)}
                  </span>
                  <ChevronRight size={19} />
                </button>
              ))
            )}
          </div>
        </>
      ) : (
        <div className="a-card">
          <div className="a-list-heading">
            <h2>Decision history</h2>
            <Button secondary onClick={() => load()} disabled={busy}>
              <RefreshCw size={16} />
              Refresh
            </Button>
          </div>
          {audit.map((a) => (
            <article key={a.id} className="a-audit">
              <div>
                <strong>
                  {label(a.action)} · {a.applicationId || a.orderId || a.rideId || a.socialId || a.id}
                </strong>
                {(a.status || a.to) && <span className={`a-status ${a.status || a.to}`}>
                  {label(a.status || a.to)}
                </span>}
              </div>
              <p>{a.reason || "Approved after review"}</p>
              <small>
                {new Date(a.createdAt).toLocaleString()} · Administrator{" "}
                {a.actorUid}
              </small>
            </article>
          ))}
          {!audit.length && !busy && <Empty title="No decisions yet" />}
        </div>
      )}
      {busy && <Busy />}
      {cursor && (
        <Button secondary disabled={busy} onClick={() => load(cursor)}>
          Load more
        </Button>
      )}
      </>}
      {selected && (
        <ApplicationReview
          id={selected}
          onClose={() => setSelected(null)}
          onSaved={() => {
            setSelected(null);
            toast("Decision saved. The applicant will be notified.");
            void load();
          }}
        />
      )}
    </section>
  );
}
function ApplicationReview({
  id,
  onClose,
  onSaved,
}: {
  id: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const detail = useRemote(`/v1/admin/applications/${id}`),
    [action, setAction] = useState("approve"),
    [reason, setReason] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null);
  const op = useRef(crypto.randomUUID());
  const app = detail.data?.application,
    profile = detail.data?.profile || {},
    owner = detail.data?.owner || {};
  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await command(
        `/v1/admin/applications/${id}/review`,
        { action, reason, expectedVersion: app.version },
        op.current,
      );
      onSaved();
    } catch (e: any) {
      setError(friendly(e));
      if (e.status && e.status < 500) {
        op.current = crypto.randomUUID();
        if (e.code === "VERSION_CONFLICT") detail.reload();
      }
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      title="Review application"
      onClose={() => {
        if (!busy) onClose();
      }}
      wide
    >
      {detail.loading ? (
        <Busy />
      ) : app ? (
        <div className="a-review-detail">
          <div>
            <Photo
              src={profile.heroImage}
              alt={app.name}
              className="a-business-photo"
            />
            <span className="a-eyebrow">{label(app.kind)}</span>
            <h2>{profile.name || app.name}</h2>
            <span className={`a-status ${app.reviewStatus}`}>
              {label(app.reviewStatus)}
            </span>
            <p>{profile.description || "No business description supplied."}</p>
            <dl className="a-definition">
              <dt>Contact phone</dt>
              <dd>{profile.phone || owner.phone || "Not supplied"}</dd>
              <dt>Business address</dt>
              <dd>{profile.address || "Not supplied"}</dd>
              <dt>Neighborhood</dt>
              <dd>{profile.neighborhood || "Not supplied"}</dd>
              <dt>Applicant</dt>
              <dd>{owner.name || owner.uid}</dd>
              <dt>Email</dt>
              <dd>{owner.email || "Not supplied"}</dd>
              <dt>Profile</dt>
              <dd>{app.profileComplete ? "Complete" : "Needs completion"}</dd>
            </dl>
            {profile.coords && (
              <a
                href={`https://www.google.com/maps?q=${profile.coords.lat},${profile.coords.lng}`}
                target="_blank"
                rel="noreferrer"
                className="a-text-link"
              >
                <MapPin size={16} />
                View business location
              </a>
            )}
            {["driver", "rides"].includes(app.kind) && <DriverDocuments applicationId={app.id || id} />}
          </div>
          <div className="a-review-actions">
            <h3>Make a decision</h3>
            <p>
              The applicant receives your decision and the reason below. This
              updates access and publication together.
            </p>
            <Select
              label="Decision"
              disabled={busy}
              value={action}
              onChange={(v) => {
                setAction(v);
                op.current = crypto.randomUUID();
              }}
              options={[
                { value: "approve", label: "Approve business" },
                { value: "request_changes", label: "Request changes" },
                { value: "reject", label: "Reject application" },
                { value: "suspend", label: "Suspend business" },
              ]}
            />
            <Field
              label={
                action === "approve"
                  ? "Review note (optional)"
                  : "Reason for the applicant"
              }
            >
              <textarea
                maxLength={1000}
                value={reason}
                disabled={busy}
                onChange={(e) => {
                  setReason(e.target.value);
                  op.current = crypto.randomUUID();
                }}
                placeholder="Explain what was reviewed or what needs to change."
                rows={5}
              />
            </Field>
            {action === "approve" &&
              !app.profileComplete &&
              !["driver", "rides"].includes(app.kind) && (
                <p className="a-warning">
                  The business profile must be completed before approval.
                </p>
              )}
            {action === "approve" && ["driver", "rides"].includes(app.kind) && (
              <p className="a-warning">
                Drivers can be approved once their licence, ID, vehicle papers and photo are verified and the licence has not expired.
              </p>
            )}
            <Notice error={error || detail.error} />
            <Button
              danger={["reject", "suspend"].includes(action)}
              disabled={
                busy || (action !== "approve" && reason.trim().length < 5)
              }
              onClick={submit}
            >
              {busy ? "Saving decision..." : "Save decision"}
            </Button>
            <small>
              Review version {app.version}. Conflicting edits are rejected.
            </small>
          </div>
        </div>
      ) : (
        <Notice error={detail.error} retry={detail.reload} />
      )}
    </Dialog>
  );
}
