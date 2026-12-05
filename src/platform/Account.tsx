import { LegalLinks } from "./Legal";
import React, { useEffect, useState } from "react";
import { Mail, Phone, MessageCircle } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { command } from "../utils/commandApi";
import { useRemote, friendly } from "./hooks";
import { usePlatform, go } from "./context";
import { Button, Dialog, Field, Notice, Select } from "./ui";
import { LocationDialog } from "./Location";
import { disablePush } from "./Notifications";
import { auraShareUrl } from "./share";
import { Row } from "./model";
import { DeleteAccountDialog } from "./DeleteAccount";
import { LanguageSwitch } from "./CustomerPolish";
import { useT } from "./i18n";
export function Account() {
  const { user, logout } = useAuth(),
    { requireLogin, toast, confirm, theme, setTheme } = usePlatform(),
    tr = useT(),
    delivery = useRemote(user ? "/v1/me/delivery" : null),
    preferences = useRemote(user ? "/v1/me/food-preferences" : null),
    productPreferences = useRemote(user ? "/v1/me/preferences" : null),
    auraPoints = useRemote(user ? "/v1/aura-points" : null),
    [edit, setEdit] = useState(false),
    [map, setMap] = useState(false),
    [details, setDetails] = useState<Row>({
      name: "",
      phone: "",
      address: "",
      area: "",
      coords: null,
    }),
    [busy, setBusy] = useState(false),
    [deleting, setDeleting] = useState(false),
    [supportBusy, setSupportBusy] = useState(false),
    [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (delivery.data?.details) setDetails(delivery.data.details);
    else if (user)
      setDetails((d) => ({
        ...d,
        name: user.name || "",
        phone: user.phone || "",
      }));
  }, [delivery.data, user?.uid]);
  const change = async (body: Row) => {
    setBusy(true);
    try {
      await command("/v1/me/food-preferences", body);
      preferences.reload();
      toast("Food preferences updated");
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };
  const invite = async () => {
    if (!(await requireLogin())) return;
    try {
      const url = await auraShareUrl(new URL("/", location.origin).toString());
      if (navigator.share) await navigator.share({ title: "Join me on Aura", text: "Discover local businesses, services and events with me.", url });
      else { await navigator.clipboard.writeText(url); toast("Invite link copied"); }
    } catch (e) { if ((e as Error)?.name !== "AbortError") setError(friendly(e)); }
  };
  const openSupportChat = async () => {
    if (!(await requireLogin())) return;
    setSupportBusy(true);
    setError(null);
    try {
      const result = await command("/v1/support/conversation", {});
      go(`/messages/${result.conversation.id}`);
    } catch (e) {
      setError(friendly(e));
    } finally {
      setSupportBusy(false);
    }
  };
  return (
    <section className="a-page narrow">
      <h1>Your account</h1>
      <div className="a-section a-card">
        <h2>{user?.name || "Welcome to Aura"}</h2>
        <p>{user?.email || "Sign in to sync your saved items, orders, and rewards."}</p>
        {!user && <Button onClick={() => void requireLogin()}>Sign in</Button>}
      </div>
      {user && (
        <>
          <section className="a-section a-card a-aura-points-card">
            <div className="a-aura-points-head"><span>✦</span><div><small>AURA REWARDS</small><h2>Aura Points</h2></div><strong>{auraPoints.loading ? "…" : Number(auraPoints.data?.balance || 0).toLocaleString()}</strong></div>
            <p>Earn points when your posts are approved, friends visit from your invite, and your orders are fulfilled.</p>
            <div className="a-aura-points-periods"><span>This week <b>{Number(auraPoints.data?.weekPoints || 0)} pts</b></span><span>This month <b>{Number(auraPoints.data?.monthPoints || 0)} pts</b></span></div>
            <div className="a-aura-points-actions"><Button onClick={() => void invite()}>Invite a friend</Button><Button secondary onClick={auraPoints.reload} disabled={auraPoints.loading}>Refresh</Button></div>
            {auraPoints.error && <p className="a-aura-points-error" role="status">{auraPoints.error}</p>}
            {!!auraPoints.data?.recent?.length && <div className="a-aura-points-recent"><h3>Recent earnings</h3>{auraPoints.data.recent.slice(0, 5).map((entry: Row) => <div className="a-aura-points-entry" key={entry.id}><span><b>{({signup:"Welcome to Aura",share_visit:"Friend visited from your link",post:"Post approved",order:"Order fulfilled"} as Record<string,string>)[entry.type] || "Aura activity"}</b><small>{entry.earnedAt && Number.isFinite(Number(entry.earnedAt)) ? new Date(Number(entry.earnedAt)).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" }) : ""}</small></span><strong>+{Number(entry.points || 0)} pts</strong></div>)}</div>}
          </section>
          <section className="a-section a-card">
            <h3>Ready for your next delivery</h3>
            <p>{details.phone || "Add a delivery phone number"}</p>
            <p>
              {details.address ||
                "Save a delivery address for a quicker checkout."}
            </p>
            <Button secondary onClick={() => setEdit(true)}>
              Edit delivery details
            </Button>
          </section>
          <section className="a-section a-card">
            <h3>Your priority app</h3>
            <p>Choose what you want to see first in Food.</p>
            <Select
              label="Priority app"
              value={productPreferences.data?.priorityApp || "none"}
              options={[
                { value: "none", label: "None" },
                { value: "homes", label: "Homes" },
                { value: "shopping", label: "Shopping" },
                { value: "motors", label: "Motors" },
                { value: "rides", label: "Rides" },
                { value: "services", label: "Services" },
                { value: "events", label: "Events" },
                { value: "community", label: "Community" },
                { value: "groceries", label: "Groceries" },
                { value: "live_market", label: "Live Market" },
              ]}
              onChange={async (value) => {
                try {
                  await command("/v1/me/preferences", { priorityApp: value });
                  productPreferences.reload();
                  toast("Priority app updated");
                } catch (e) { setError(friendly(e)); }
              }}
            />
            <label className="a-row" style={{ marginTop: 16 }}>
              <input
                type="checkbox"
                disabled={busy || productPreferences.loading}
                checked={productPreferences.data?.marketingNotifications === true}
                onChange={async (event) => {
                  try {
                    await command("/v1/me/preferences", { marketingNotifications: event.target.checked });
                    productPreferences.reload();
                    toast(event.target.checked ? "Offer notifications enabled" : "Offer notifications disabled");
                  } catch (e) { setError(friendly(e)); }
                }}
              />
              Receive occasional special offer notifications
            </label>
          </section>
          <section className="a-section a-card">
            <h3>Familiar food, wherever you go</h3>
            <p>
              Use your completed food orders to find similar meals at other
              kitchens. Your preferences are private to your account.
            </p>
            <label className="a-row">
              <input
                type="checkbox"
                disabled={busy || preferences.loading}
                checked={preferences.data?.enabled !== false}
                onChange={(e) => void change({ enabled: e.target.checked })}
              />
              Remember my food preferences
            </label>
            <Button
              secondary
              style={{ marginTop: 18 }}
              disabled={busy}
              onClick={async () => {
                if (
                  await confirm(
                    "Forget food preferences?",
                    "Previously learned meals will be cleared. Your order history stays available.",
                    "Forget preferences",
                  )
                )
                  await change({ clear: true });
              }}
            >
              Forget learned preferences
            </Button>
          </section>
        </>
      )}
      <section className="a-section a-card">
        <h3>Appearance</h3>
        <p>Choose the look that feels right for you.</p>
        <Select
          label="Theme"
          value={theme}
          options={[
            { value: "light", label: "Light" },
            { value: "dark", label: "Dark" },
          ]}
          onChange={(v) => setTheme(v as "light" | "dark")}
        />
      </section>
      <section className="a-section a-card" aria-labelledby="account-language">
        <h3 id="account-language">{tr("lang.label")}</h3>
        <p>{tr("lang.intro")}</p>
        <LanguageSwitch />
      </section>
      <div className="a-stack a-section">
        <Button secondary onClick={() => go("/messages")}>
          Messages
        </Button>
        <Button secondary onClick={() => go("/orders")}>
          Your orders
        </Button>
        <Button secondary onClick={() => go("/portal")}>
          Business workspace
        </Button>
        <Button secondary onClick={() => go("/join")}>
          Join a team
        </Button>
        {user && (
          <Button
            secondary
            onClick={async () => {
              await disablePush();
              logout();
              go("/");
            }}
          >
            Sign out
          </Button>
        )}
        {user && (
          <Button danger onClick={() => setDeleting(true)}>
            Delete account
          </Button>
        )}
        {deleting && (
          <DeleteAccountDialog
            onClose={() => setDeleting(false)}
            onDeleted={async () => {
              setDeleting(false);
              await disablePush().catch(() => {});
              logout();
              toast("Your account was deleted.");
              go("/");
            }}
          />
        )}
      </div>
      <section className="a-section a-card">
        <h2>Customer support</h2>
        <p>Get help from the Aura team.</p>
        <div className="a-stack">
          <Button onClick={() => void openSupportChat()} disabled={supportBusy}>
            <MessageCircle size={18} /> {supportBusy ? "Opening chat…" : "Chat with Aura Support"}
          </Button>
          <Button secondary onClick={() => { window.location.href = "mailto:support@auralr.com"; }}>
            <Mail size={18} /> support@auralr.com
          </Button>
          <Button secondary onClick={() => { window.location.href = "tel:+2310770400338"; }}>
            <Phone size={18} /> +2310770400338
          </Button>
        </div>
        <small style={{ display: "block", marginTop: 12 }}>In chat, you can attach images and record voice notes.</small>
      </section>
      <div className="a-section">
        <LegalLinks />
      </div>
      <Notice error={error || delivery.error || preferences.error} />
      {edit && (
        <Dialog
          title="Delivery details"
          onClose={() => {
            if (!busy) setEdit(false);
          }}
        >
          <Field label="Full name">
            <input
              maxLength={100}
              value={details.name}
              onChange={(e) => setDetails({ ...details, name: e.target.value })}
            />
          </Field>
          <Field label="Delivery phone">
            <input
              type="tel"
              maxLength={25}
              value={details.phone}
              onChange={(e) =>
                setDetails({ ...details, phone: e.target.value })
              }
            />
          </Field>
          {details.address && <p>{details.address}</p>}
          <Notice error={error} />
          <div className="a-stack" style={{ marginTop: 14 }}>
            <Button secondary onClick={() => setMap(true)}>
              Choose address &amp; map pin
            </Button>
            <Button
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await command("/v1/me/delivery", details);
                  delivery.reload();
                  setEdit(false);
                  toast("Delivery details saved");
                } catch (e) {
                  setError(friendly(e));
                } finally {
                  setBusy(false);
                }
              }}
            >
              Save delivery details
            </Button>
          </div>
          {map && (
            <LocationDialog
              initial={details}
              onClose={() => setMap(false)}
              onChoose={(v) => {
                setDetails({ ...details, ...v });
                setMap(false);
              }}
            />
          )}
        </Dialog>
      )}
    </section>
  );
}
