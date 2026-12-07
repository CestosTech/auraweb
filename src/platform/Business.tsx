import React, { useEffect, useRef, useState } from "react";
import {
  Store,
  Plus,
  ArrowLeft,
  ArrowRight,
  Truck,
  Users,
  Tag,
  Settings,
  MapPin,
  Copy,
  MessageCircle,
  Table2,
  RefreshCw,
  ChevronDown,
} from "lucide-react";
import { command } from "../utils/commandApi";
import { MerchantMoney, MomoPaymentCheck, momoToCheck } from "./Money";
import { MerchantHelp } from "./Safety";
import { AvailabilityControl, PrintTicketButton, SalesReport } from "./MerchantTools";
import { usePlatform, go } from "./context";
import { useAuth } from "../context/AuthContext";
import { useRemote, friendly } from "./hooks";
import { Row, money, label, imageOf, nameOf } from "./model";
import {
  Button,
  Dialog,
  Field,
  Select,
  Photo,
  Notice,
  Empty,
  Busy,
} from "./ui";
import { MediaEditor, DateTimeField } from "./EditorFields";
import { LocationDialog } from "./Location";
import { OrderDetail } from "./Commerce";
import { ScheduledNote } from "./CustomerPolish";
import { TablesEditor } from "./Tables";
import { businessShareUrl } from "./share";
import { DeliveryFeesEditor } from "./Pricing";
import { OnSaleManager, saleCount } from "./OnSale";
import { Enquiries, ShopOrders, newRequestCount, useShopOrders } from "./ShopOrders";

function BusinessShareButton({ kind, id }: { kind: string; id: string }) {
  const { toast } = usePlatform();
  const [open, setOpen] = useState(false);
  const url = businessShareUrl(kind, id);
  return <>
    <Button secondary onClick={() => setOpen(true)}>Share business link</Button>
    {open && <Dialog title="Share business link" onClose={() => setOpen(false)}>
      <Field label="Public link"><input readOnly value={url} onFocus={(event) => event.target.select()} /></Field>
      <Button onClick={async () => {
        try {
          await navigator.clipboard.writeText(url);
          toast("Business link copied.");
        } catch {
          toast("Select the public link to copy it.");
        }
      }}>Copy link</Button>
    </Dialog>}
  </>;
}
const kinds = [
  ["restaurant", "Restaurant / kitchen"],
  ["supermarket", "Supermarket"],
  ["property", "Homes & real estate"],
  ["motors", "Motors dealer"],
  ["lifestyle", "Shopping seller"],
  ["driver", "Delivery rider"],
  ["rides", "Ride operator"],
];
function BusinessLogo({
  src,
  alt,
  className = "a-workspace-logo",
  fallback,
}: {
  src?: string;
  alt: string;
  className?: string;
  fallback?: React.ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (!src || failed) return <>{fallback || null}</>;
  return (
    <img
      src={src}
      alt={alt}
      className={className}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}
const workspaceLogo = (commerce: boolean, ...sources: (Row | undefined | null)[]) => {
  for (const s of sources) {
    const url = commerce
      ? s?.logoImage || s?.logoUrl || s?.logo
      : s?.logoImage || s?.logoUrl || s?.logo || s?.heroImage || s?.businessImage;
    if (typeof url === "string" && url.trim()) return url.trim();
  }
  return "";
};
export function BusinessCenter({
  initialId,
  initialKind,
  initialCreate = false,
}: {
  initialId?: string;
  initialKind?: string;
  initialCreate?: boolean;
}) {
  const portals = useRemote("/v1/portals"),
    { user } = useAuth(),
    { requireLogin } = usePlatform(),
    [selected, setSelected] = useState<Row | null>(null),
    [register, setRegister] = useState(false),
    [kind, setKind] = useState(initialKind || "restaurant"),
    [name, setName] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null),
    [firstProfile, setFirstProfile] = useState(false),
    [firstCreate, setFirstCreate] = useState(initialCreate);
  const key = useRef(crypto.randomUUID());
  const createFlowStarted = useRef(false);
  useEffect(() => {
    if (!user) void requireLogin();
    else portals.reload();
  }, [user]);
  useEffect(() => {
    if (!initialCreate || !initialKind || !user || !portals.data || createFlowStarted.current) return;
    createFlowStarted.current = true;
    const own = (portals.data.associations || []).filter(
      (a: Row) => a.kind === initialKind && ["active", "pending"].includes(a.status),
    );
    if (own.length === 1) {
      setFirstCreate(true);
      setSelected(own[0]);
    } else if (own.length === 0) {
      setKind(initialKind);
      setRegister(true);
    }
  }, [initialCreate, initialKind, user, portals.data]);
  useEffect(() => {
    if (initialId && portals.data && !selected) {
      const a = portals.data.associations.find(
        (a: Row) => a.merchantId === initialId,
      );
      if (a) setSelected(a);
    }
  }, [portals.data, initialId]);
  const create = async () => {
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const response = await command(
        "/v1/portals/register",
        { kind, name: name.trim() },
        key.current,
      );
      setRegister(false);
      portals.reload();
      setSelected(response.association);
      setFirstProfile(true);
      setFirstCreate(initialCreate);
      key.current = crypto.randomUUID();
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (
      selected &&
      ["driver", "rides", "merchant_delivery"].includes(selected.kind)
    )
      go("/driver?mode=" + (selected.kind === "rides" ? "rides" : "delivery"));
  }, [selected]);
  if (selected) {
    if (["driver", "rides", "merchant_delivery"].includes(selected.kind))
      return null;
    const leave = () => {
      setSelected(null);
      setFirstProfile(false);
      setFirstCreate(false);
      portals.reload();
    };
    return ["restaurant", "supermarket"].includes(selected.kind) ? (
      <CommerceWorkspace
        association={selected}
        onBack={leave}
        initialProfile={firstProfile}
        initialCreate={firstCreate}
      />
    ) : (
      <ListingWorkspace
        association={selected}
        onBack={leave}
        initialProfile={firstProfile}
        initialCreate={firstCreate}
      />
    );
  }
  const links = (portals.data?.associations || []).filter(
    (a: Row) => a.kind !== "customer" && (!initialKind || a.kind === initialKind),
  );
  return (
    <section className="a-page">
      <span className="a-eyebrow">ONE ACCOUNT. ROOM TO GROW.</span>
      <h1>{initialCreate ? "Start selling on Aura" : "Your business workspace"}</h1>
      <p>
        {initialCreate
          ? `Set up ${kinds.find(([value]) => value === initialKind)?.[1] || "your business"}, then publish your first item.`
          : "Run your kitchen, shop or listings with the same Aura account you use for shopping."}
      </p>
      <div className="a-row" style={{ margin: "24px 0", flexWrap: "wrap" }}>
        <Button
          onClick={() => {
            setRegister(true);
            setError(null);
          }}
        >
          <Plus size={18} />
          Register a business
        </Button>
        <Button secondary onClick={() => go("/join")}>
          Join with an invitation
        </Button>
      </div>
      <Notice error={portals.error} retry={portals.reload} />
      {portals.loading ? (
        <Busy />
      ) : links.length ? (
        <div className="a-grid">
          {links.map((a: Row) => {
            const cardLogo = workspaceLogo(
              ["restaurant", "supermarket"].includes(a.kind),
              a,
            );
            return (
              <button
                className="a-card"
                style={{ textAlign: "left" }}
                key={a.id}
                onClick={() => setSelected(a)}
              >
                <div className="a-workspace-card-head">
                  <BusinessLogo
                    src={cardLogo}
                    alt={`${a.name} logo`}
                    className="a-workspace-card-logo"
                    fallback={
                      <span className="a-workspace-card-icon" aria-hidden="true">
                        <Store size={20} />
                      </span>
                    }
                  />
                  <h3>{a.name}</h3>
                </div>
                <p>{kinds.find((k) => k[0] === a.kind)?.[1] || label(a.kind)}</p>
                <span className={`a-status ${a.businessStatus || a.status}`}>
                  {label(a.businessStatus || a.status)}
                </span>
                <span
                  className="a-text-link"
                  style={{ display: "flex", marginTop: 22 }}
                >
                  Open workspace <ArrowRight size={16} />
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <Empty title="Your next chapter starts here">
          <p>Register your business. Your customer account stays with you.</p>
        </Empty>
      )}
      {register && (
        <Dialog
          title="Register your business"
          onClose={() => {
            if (!busy) setRegister(false);
          }}
        >
          <Select
            label="Business type"
            value={kind}
            disabled={initialCreate && !!initialKind}
            onChange={(v) => {
              setKind(v);
              key.current = crypto.randomUUID();
            }}
            options={kinds.map(([value, label]) => ({ value, label }))}
          />
          <Field label={kind === "driver" ? "Delivery rider name" : kind === "rides" ? "Ride operator name" : "Business name"}>
            <input
              maxLength={100}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                key.current = crypto.randomUUID();
              }}
            />
          </Field>
          <p>
            Complete your business profile next. Your business goes live as
            soon as the profile is done.
          </p>
          <Notice error={error} />
          <Button disabled={busy || name.trim().length < 2} onClick={create}>
            {busy ? "Registering..." : initialCreate ? "Continue to business details" : "Create workspace"}
          </Button>
        </Dialog>
      )}
    </section>
  );
}
function CommerceWorkspace({
  association,
  onBack,
  initialProfile,
  initialCreate,
}: {
  association: Row;
  onBack: () => void;
  initialProfile: boolean;
  initialCreate: boolean;
}) {
  const id = association.merchantId,
    dash = useRemote(`/v1/business/${id}`, undefined, 8000),
    data = dash.data,
    { toast, confirm } = usePlatform(),
    [tab, setTab] = useState("orders"),
    [profile, setProfile] = useState(false),
    [tables, setTables] = useState(false),
    [fees, setFees] = useState(false),
    [moneyOpen, setMoney] = useState(false),
    [helpOpen, setHelpOpen] = useState(false),
    [reportOpen, setReportOpen] = useState(false),
    [item, setItem] = useState<Row | null>(null),
    [promotion, setPromotion] = useState<Row | null>(null),
    [rider, setRider] = useState(false),
    [invite, setInvite] = useState(false),
    [riderContact, setRiderContact] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null),
    [order, setOrder] = useState<string | null>(null);
  const asked = useRef(false),
    createAsked = useRef(false),
    profileCompleted = useRef(!initialProfile),
    grocery = association.kind === "supermarket";
  useEffect(() => {
    if (data && (initialProfile || data.profileRequired) && !asked.current) {
      asked.current = true;
      setProfile(true);
    }
  }, [data]);
  useEffect(() => {
    if (!initialCreate || !data || data.profileRequired || !data.canManage || !profileCompleted.current || createAsked.current) return;
    createAsked.current = true;
    setTab("menu");
    setItem({});
  }, [data, initialCreate]);
  const toggleOpen = async () => {
    setBusy(true);
    try {
      await command(`/v1/business/${id}/profile`, {
        isOpen: !data.restaurant.isOpen,
      });
      dash.reload();
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };
  const addRider = async () => {
    setBusy(true);
    setError(null);
    try {
      await command(`/v1/business/${id}/drivers`, { uid: riderContact.trim() });
      setRider(false);
      setRiderContact("");
      dash.reload();
      toast("Registered rider attached to your business.");
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="a-page">
      <button className="a-text-link" onClick={onBack}>
        <ArrowLeft size={16} />
        Business workspaces
      </button>
      <div className="a-admin-intro">
        <div>
          <span className="a-eyebrow">
            {grocery ? "YOUR GROCERY SHOP" : "YOUR KITCHEN"}
          </span>
          <div className="a-workspace-title">
            <BusinessLogo
              src={workspaceLogo(true, data?.restaurant, association)}
              alt={`${data?.restaurant?.name || association.name} logo`}
            />
            <h1>{data?.restaurant?.name || association.name}</h1>
          </div>
          <span
            className={`a-status ${data?.businessStatus || association.businessStatus}`}
          >
            {label(
              data?.businessStatus || association.businessStatus || "pending",
            )}
          </span>
        </div>
        <div className="a-row" style={{ flexWrap: "wrap" }}>
          {data?.canManage && !data.profileRequired && (
            <Button
              secondary={data.restaurant?.isOpen}
              disabled={busy}
              onClick={toggleOpen}
            >
              {data.restaurant?.isOpen ? "Set as closed" : "Open for orders"}
            </Button>
          )}
          {data?.restaurant?.published === true && <BusinessShareButton kind={association.kind} id={id} />}
          <Button
            secondary
            disabled={!data || !data.canManage}
            onClick={() => setProfile(true)}
          >
            <Settings size={17} />
            Edit business details
          </Button>
          {!grocery && (
            <Button
              secondary
              disabled={!data || !data.canManage || data.profileRequired}
              onClick={() => setTables(true)}
            >
              <Table2 size={17} />
              Tables & seating zones
            </Button>
          )}
          <Button
            secondary
            disabled={!data || data.profileRequired}
            onClick={() => setFees(true)}
          >
            <Truck size={17} />
            Delivery fees by neighbourhood
          </Button>
          <Button secondary disabled={!data || data.profileRequired} onClick={() => setMoney(true)}>
            Money
          </Button>
          <Button secondary disabled={!data || data.profileRequired} onClick={() => setHelpOpen(true)}>
            Help requests
          </Button>
          {data?.canManage && !data.profileRequired && (
            <Button secondary onClick={() => setReportOpen(true)}>
              Sales report
            </Button>
          )}
          <Button secondary onClick={dash.reload}>
            <RefreshCw size={17} />
            Refresh
          </Button>
        </div>
      </div>
      <Notice error={error || dash.error} retry={dash.reload} />
      {dash.loading ? (
        <Busy />
      ) : (
        data && (
          <>
            {data.profileRequired && (
              <div className="a-warning">
                <strong>Complete your business profile first.</strong>
                <p>
                  Add your contact details, address and map pin before creating
                  products.
                </p>
                <Button secondary onClick={() => setProfile(true)}>
                  Complete profile
                </Button>
              </div>
            )}
            {!data.profileRequired && data.restaurant?.isOpen === false && (
              <div className="a-warning a-row between" style={{ flexWrap: "wrap", marginBottom: 16 }}>
                <div>
                  <strong>Your {grocery ? "shop" : "kitchen"} is currently set to Closed.</strong>
                  <p style={{ margin: "4px 0 0" }}>
                    Customers see you as closed until you open for orders, even during your listed business hours.
                  </p>
                </div>
                {data.canManage && (
                  <Button disabled={busy} onClick={toggleOpen}>
                    Open for orders
                  </Button>
                )}
              </div>
            )}
            {data.canManage && !data.profileRequired && data.restaurant?.isOpen !== false && (
              <AvailabilityControl merchantId={id} merchant={data.restaurant} onChanged={dash.reload} />
            )}
            <div className="a-tabs">
              {["orders", "menu", "sales", "riders", "team"].map((v) => (
                <button
                  key={v}
                  className={tab === v ? "active" : ""}
                  onClick={() => setTab(v)}
                >
                  {v === "menu"
                    ? grocery ? "Products" : "Menu"
                    : v === "sales"
                      ? `On sale${saleCount(data.menu || []) ? ` (${saleCount(data.menu || [])})` : ""}`
                      : label(v)}
                </button>
              ))}
            </div>
            {tab === "orders" && (
              <>
                {!data.orders?.length ? (
                  <Empty title="Orders will appear here">
                    <p>
                      New orders arrive here and trigger your notifications.
                    </p>
                  </Empty>
                ) : (
                  data.orders.map((o: Row) => (
                    <MerchantOrder
                      key={o.id}
                      order={o}
                      drivers={data.drivers || []}
                      merchantId={id}
                      onUpdated={dash.reload}
                      onDetails={() => setOrder(o.id)}
                    />
                  ))
                )}
              </>
            )}
            {tab === "menu" && (
              <>
                <div className="a-row between" style={{ marginBottom: 24 }}>
                  <h2>{grocery ? "Your products" : "Your menu"}</h2>
                  {data.canManage && (
                    <Button
                      className="a-mobile-icon-btn"
                      aria-label={grocery ? "Add product" : "Add dish"}
                      title={grocery ? "Add product" : "Add dish"}
                      disabled={data.profileRequired}
                      onClick={() => setItem({})}
                    >
                      <Plus size={18} />
                      <span>{grocery ? "Add product" : "Add dish"}</span>
                    </Button>
                  )}
                </div>
                <div className="a-grid">
                  {(data.menu || []).map((p: Row) => (
                    <article className="a-card" key={p.id}>
                      <Photo
                        src={imageOf(p)}
                        alt={p.name}
                        className="a-business-photo"
                      />
                      <h3>{p.name}</h3>
                      <p>
                        {money(p.price)} ·{" "}
                        {p.isAvailable ? "Available" : "Unavailable"}
                      </p>
                      <div className="a-order-actions">
                        {data.canManage && (
                          <>
                            <Button secondary onClick={() => setItem(p)}>
                              Edit item
                            </Button>
                            <Button secondary onClick={() => setPromotion(p)}>
                              <Tag size={15} />
                              Promotion
                            </Button>
                          </>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
                {!data.menu?.length && (
                  <Empty
                    title={
                      grocery
                        ? "List your first product"
                        : "Add your first dish"
                    }
                  />
                )}
              </>
            )}
            {tab === "sales" && (
              <OnSaleManager
                items={data.menu || []}
                canManage={!!data.canManage}
                onManage={setPromotion}
              />
            )}
            {tab === "riders" && (
              <>
                <div className="a-row between" style={{ marginBottom: 24 }}>
                  <h2>Your delivery team</h2>
                  {data.canManage && (
                    <Button
                      className="a-mobile-icon-btn"
                      aria-label="Add platform rider"
                      title="Add platform rider"
                      onClick={() => setRider(true)}
                    >
                      <Plus size={18} />
                      <span>Add platform rider</span>
                    </Button>
                  )}
                </div>
                <p>
                  Riders must be registered on Aura. Availability reflects their
                  current location and work status.
                </p>
                {(data.drivers || []).map((d: Row) => (
                  <div className="a-list-card a-row between" key={d.uid}>
                    <div>
                      <strong>{d.name || d.uid}</strong>
                      <p>{d.phone || ""}</p>
                    </div>
                    <span
                      className={`a-status ${d.availability === "available" ? "approved" : "pending"}`}
                    >
                      {label(d.availability)}
                    </span>
                    {data.canManage && (
                      <Button
                        secondary
                        danger
                        onClick={async () => {
                          if (
                            !(await confirm(
                              "Remove this rider?",
                              "The rider will no longer receive this business’s orders.",
                              "Remove rider",
                            ))
                          )
                            return;
                          try {
                            await command(`/v1/business/${id}/remove-driver`, {
                              uid: d.uid,
                            });
                            dash.reload();
                          } catch (e) {
                            setError(friendly(e));
                          }
                        }}
                      >
                        Remove
                      </Button>
                    )}
                  </div>
                ))}
              </>
            )}
            {tab === "team" && (
              <>
                <div className="a-row between">
                  <h2>Your team</h2>
                  {data.canManage && (
                    <Button onClick={() => setInvite(true)}>
                      <Users size={17} />
                      Invite team member
                    </Button>
                  )}
                </div>
                {(data.staff || []).map((s: Row) => (
                  <div className="a-list-card a-row between" key={s.uid}>
                    <span>{s.name || s.uid}</span>
                    <span className="a-status">
                      {s.active ? "Active" : "Removed"}
                    </span>
                    {data.canManage && s.active && (
                      <Button
                        secondary
                        danger
                        onClick={async () => {
                          try {
                            await command(`/v1/business/${id}/staff`, {
                              uid: s.uid,
                              remove: true,
                            });
                            dash.reload();
                          } catch (e) {
                            setError(friendly(e));
                          }
                        }}
                      >
                        Remove access
                      </Button>
                    )}
                  </div>
                ))}
              </>
            )}
          </>
        )
      )}
      {profile && data && (
        <BusinessProfile
          association={association}
          value={data.restaurant}
          items={data.menu || []}
          onClose={() => setProfile(false)}
          onSaved={() => {
            profileCompleted.current = true;
            setProfile(false);
            dash.reload();
          }}
        />
      )}
      {moneyOpen && <MerchantMoney merchantId={id} onClose={() => setMoney(false)} />}
      {helpOpen && <MerchantHelp merchantId={id} onClose={() => setHelpOpen(false)} />}
      {reportOpen && <SalesReport merchantId={id} onClose={() => setReportOpen(false)} />}
      {fees && data && (
        <DeliveryFeesEditor
          merchantId={id}
          canEdit={data.canManage === true}
          onClose={() => setFees(false)}
          onSaved={() => {
            toast("Delivery fees saved.");
            dash.reload();
          }}
        />
      )}
      {tables && data && (
        <TablesEditor
          merchantId={id}
          restaurant={data.restaurant}
          onClose={() => setTables(false)}
          onSaved={() => {
            setTables(false);
            dash.reload();
          }}
        />
      )}
      {item && (
        <ItemEditor
          association={association}
          item={item}
          onClose={() => setItem(null)}
          onSaved={() => {
            setItem(null);
            dash.reload();
          }}
        />
      )}
      {promotion && (
        <PromotionEditor
          association={association}
          item={promotion}
          onClose={() => setPromotion(null)}
          onSaved={() => {
            setPromotion(null);
            dash.reload();
          }}
        />
      )}
      {rider && (
        <Dialog
          title="Add a platform rider"
          onClose={() => {
            if (!busy) setRider(false);
          }}
        >
          <p>
            Use the email or phone on their registered Aura rider account. A
            rider can only belong to one business.
          </p>
          <div style={{ minHeight: 80 }} />
          <Field label="Rider email or phone">
            <input
              autoComplete="off"
              value={riderContact}
              onChange={(e) => setRiderContact(e.target.value)}
              placeholder="Email or +231 phone number"
            />
          </Field>
          <Notice error={error} />
          <Button disabled={busy || !riderContact.trim()} onClick={addRider}>
            {busy ? "Adding..." : "Add rider"}
          </Button>
        </Dialog>
      )}
      {invite && (
        <TeamInvite merchantId={id} onClose={() => setInvite(false)} />
      )}
      {order && <OrderDetail id={order} onClose={() => setOrder(null)} printable />}
    </section>
  );
}

// Opens a chat with the customer of an order (one thread per business and customer).
export function MessageCustomerButton({ orderId }: { orderId: string }) {
  const { toast } = usePlatform();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      secondary
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const r = await command<Row>(`/v1/orders/${orderId}/conversation`, {});
          go(`/messages/${r.conversation.id}`);
        } catch (e) {
          toast(friendly(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <MessageCircle size={16} />
      Message customer
    </Button>
  );
}
export function MerchantOrder({
  order: o,
  drivers,
  merchantId,
  onUpdated,
  onDetails,
}: {
  order: Row;
  drivers: Row[];
  merchantId: string;
  onUpdated: () => void;
  onDetails: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null),
    [assign, setAssign] = useState(false),
    [driver, setDriver] = useState(""),
    [reject, setReject] = useState(false),
    [reason, setReason] = useState(""),
    [payment, setPayment] = useState(false);
  const grocery = o.orderType === "supermarket" || o.orderType === "lifestyle";
  const stage = o.fulfillmentStage || "awaiting_confirmation";
  const next = grocery
    ? (
        {
          awaiting_confirmation: ["accepted"],
          accepted: ["processing", "preparing"],
          processing: ["preparing"],
          preparing: [
            o.diningMode === "pickup"
              ? "ready_for_pickup"
              : "ready_for_dispatch",
          ],
          ready_for_pickup: ["delivered"],
          ready_for_dispatch: ["dispatched"],
          dispatched: ["out_for_delivery"],
          out_for_delivery: ["delivered"],
        } as Row
      )[stage] || []
    : o.status === "received"
      ? ["preparing"]
      : o.status === "preparing"
        ? ["plating"]
        : o.status === "plating" && o.diningMode !== "delivery"
          ? ["completed"]
          : [];
  const update = async (status: string) => {
    setBusy(true);
    setError(null);
    try {
      await command(
        `/v1/orders/${o.id}/${grocery ? "fulfillment" : "transition"}`,
        grocery
          ? { stage: status, expectedVersion: o.version, reason }
          : { status, expectedVersion: o.version, reason },
      );
      setReject(false);
      onUpdated();
      if (
        status === "plating" &&
        o.diningMode === "delivery" &&
        !o.assignedDriverId &&
        drivers.length
      )
        setAssign(true);
    } catch (e) {
      setError(friendly(e));
      onUpdated();
    } finally {
      setBusy(false);
    }
  };
  return (
    <article className="a-list-card">
      <div className="a-row between">
        <div>
          <span className="a-eyebrow">{label(o.diningMode)}</span>
          <h3>{o.customerName || "Customer"}</h3>
          <small>
            {o.id} ·{" "}
            {new Date(o.createdAt).toLocaleTimeString(undefined, {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </small>
          {/* Orders for later: the kitchen sees when to have it ready. */}
          <ScheduledNote at={o.scheduledFor} />
        </div>
        <span className="a-status">{label(grocery ? stage : o.status)}</span>
      </div>
      {momoToCheck(o) && (
        <Button secondary onClick={() => setPayment(true)}>
          {o.paymentStatus === "receipt_uploaded" ? "Review MoMo receipt" : "Check MoMo payment"}
        </Button>
      )}
      {payment && (
        <MomoPaymentCheck
          order={o}
          onClose={() => setPayment(false)}
          onDone={() => {
            setPayment(false);
            onUpdated();
          }}
        />
      )}
      {o.diningTable && (
        <p>
          {o.diningTable.area} · {o.diningTable.name}
        </p>
      )}
      <section style={{ margin: "20px 0" }}>
        {(o.items || []).map((l: Row, i: number) => (
          <div className="a-cart-line" style={{ marginBottom: 12 }} key={i}>
            <Photo src={imageOf(l.menuItem || {})} alt={l.menuItem?.name} />
            <div>
              <strong>
                {l.quantity} × {l.menuItem?.name}
              </strong>
              {l.specialInstructions && (
                <small style={{ display: "block" }}>
                  {l.specialInstructions}
                </small>
              )}
            </div>
            <strong>{money(l.itemTotal)}</strong>
          </div>
        ))}
      </section>
      <div className="a-row between">
        <strong>{money(o.total)}</strong>
        <button className="a-text-link" onClick={onDetails}>
          View full details <ArrowRight size={15} />
        </button>
      </div>
      {o.assignedDriverId && (
        <p>
          <Truck size={15} />
          {o.assignedDriverName || "Assigned courier"}{" "}
          {o.assignedDriverPhone && (
            <a href={`tel:${o.assignedDriverPhone}`} className="a-text-link">
              Call rider
            </a>
          )}
        </p>
      )}
      {!o.assignedDriverId &&
        o.diningMode === "delivery" &&
        o.status === "plating" &&
        !grocery && (
          <p>
            Finding an available rider near your kitchen. Your own team is
            checked first.
          </p>
        )}
      <div className="a-order-actions">
        <PrintTicketButton orderId={o.id} />
        <MessageCustomerButton orderId={o.id} />
        {o.customerPhone && (
          <a className="a-button secondary" href={`tel:${o.customerPhone}`}>
            Call customer
          </a>
        )}
        {next.map((v: string) => (
          <Button key={v} disabled={busy} onClick={() => update(v)}>
            {v === "preparing" && !grocery
              ? "Accept & prepare"
              : v === "plating"
                ? "Food is ready"
                : label(v)}
          </Button>
        ))}
        {(o.status === "received" ||
          (grocery && stage === "awaiting_confirmation")) && (
          <Button
            secondary
            danger
            disabled={busy}
            onClick={() => setReject(true)}
          >
            Decline order
          </Button>
        )}
        {o.orderType !== "lifestyle" &&
          o.diningMode === "delivery" &&
          !o.assignedDriverId &&
          !["cancelled", "completed"].includes(o.status) && (
            <Button secondary disabled={busy} onClick={() => setAssign(true)}>
              Assign rider
            </Button>
          )}
        {o.assignedDriverId &&
          !grocery &&
          ["preparing", "plating"].includes(o.status) && (
            <Button
              secondary
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await command(`/v1/orders/${o.id}/delivery-reassign`, {
                    expectedVersion: o.version,
                  });
                  onUpdated();
                } catch (e) {
                  setError(friendly(e));
                } finally {
                  setBusy(false);
                }
              }}
            >
              Find another rider
            </Button>
          )}
      </div>
      <Notice error={error} />
      {assign && (
        <Dialog
          title="Assign a delivery rider"
          onClose={() => setAssign(false)}
        >
          <p>
            Only available registered riders attached to this business can be
            assigned.
          </p>
          <Select
            label="Available rider"
            value={driver}
            onChange={setDriver}
            options={drivers
              .filter((d) => d.availability === "available")
              .map((d) => ({ value: d.uid, label: d.name || d.uid }))}
          />
          {!drivers.some((d) => d.availability === "available") && (
            <p>
              No attached rider is available right now. Food orders continue
              automatic matching in the background.
            </p>
          )}
          <Notice error={error} />
          <Button
            disabled={busy || !driver}
            onClick={async () => {
              setBusy(true);
              try {
                await command(`/v1/business/${merchantId}/assign`, {
                  orderId: o.id,
                  driverId: driver,
                  expectedVersion: o.version,
                });
                setAssign(false);
                onUpdated();
              } catch (e) {
                setError(friendly(e));
                onUpdated();
              } finally {
                setBusy(false);
              }
            }}
          >
            Assign rider
          </Button>
        </Dialog>
      )}
      {reject && (
        <Dialog title="Decline this order" onClose={() => setReject(false)}>
          <Field label="Reason for the customer">
            <textarea
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
          <Button
            danger
            disabled={busy || reason.trim().length < 3}
            onClick={() => update(grocery ? "rejected" : "cancelled")}
          >
            Decline and notify customer
          </Button>
          <Notice error={error} />
        </Dialog>
      )}
    </article>
  );
}
function ListingWorkspace({
  association,
  onBack,
  initialProfile,
  initialCreate,
}: {
  association: Row;
  onBack: () => void;
  initialProfile: boolean;
  initialCreate: boolean;
}) {
  const kind = association.kind === "motors" ? "motor" : association.kind,
    id = association.merchantId,
    list = useRemote(`/v1/owner-listings/${kind}`),
    profile = useRemote(`/v1/business-profiles/${id}`),
    [editing, setEditing] = useState<Row | null>(null),
    [promotion, setPromotion] = useState<Row | null>(null),
    [editProfile, setEditProfile] = useState(false),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all"),
    shop = kind === "lifestyle",
    // Shops start on their orders; homes and motors start on their listings.
    [tab, setTab] = useState(shop ? "orders" : "listings"),
    orders = useShopOrders(shop ? id : null),
    [orderDetail, setOrderDetail] = useState<string | null>(null);
  const fresh = newRequestCount(orders.data?.requests || []);
  const asked = useRef(false),
    createAsked = useRef(false),
    profileCompleted = useRef(!initialProfile);
  useEffect(() => {
    if (
      profile.data &&
      (initialProfile || profile.data.profileRequired) &&
      !asked.current
    ) {
      asked.current = true;
      setEditProfile(true);
    } else if (
      initialCreate && profile.data && !profile.data.profileRequired && profileCompleted.current && !createAsked.current
    ) {
      createAsked.current = true;
      setEditing({});
    }
  }, [profile.data, initialCreate]);
  const rows = (list.data?.listings || [])
    .filter(
      (p: Row) =>
        p.workspaceId === id || (kind === "lifestyle" && p.vendorId === id),
    )
    .filter(
      (p: Row) =>
        (filter === "all" ||
          filter === "on_sale" ||
          (filter === "published" ? p.published : !p.published)) &&
        nameOf(p).toLowerCase().includes(query.toLowerCase()),
    );
  return (
    <section className="a-page">
      <button className="a-text-link" onClick={onBack}>
        <ArrowLeft size={16} />
        Business workspaces
      </button>
      <div className="a-admin-intro">
        <div>
          <span className="a-eyebrow">
            YOUR{" "}
            {kind === "property"
              ? "HOMES"
              : kind === "motor"
                ? "MOTORS"
                : "SHOPPING"}{" "}
            WORKSPACE
          </span>
          <div className="a-workspace-title">
            <BusinessLogo
              src={workspaceLogo(false, profile.data?.profile, association)}
              alt={`${profile.data?.profile?.name || association.name} logo`}
            />
            <h1>{profile.data?.profile?.name || association.name}</h1>
          </div>
          <span
            className={`a-status ${association.businessStatus || association.status}`}
          >
            {label(association.businessStatus || association.status)}
          </span>
        </div>
        <div className="a-row" style={{ flexWrap: "wrap" }}>
          {(list.data?.listings || []).some((row: Row) => row.published === true && (row.workspaceId === id || (kind === "lifestyle" && row.vendorId === id))) &&
            <BusinessShareButton kind={association.kind} id={id} />}
          <Button secondary onClick={() => setEditProfile(true)}>
            <Settings size={17} />
            Edit business details
          </Button>
        </div>
      </div>
      {profile.data?.profileRequired && (
        <div className="a-warning">
          Complete your business details before adding listings.
        </div>
      )}
      <Notice error={list.error || profile.error} retry={list.reload} />
      <div className="a-tabs">
        {(shop ? ["orders", "listings"] : ["listings", "enquiries"]).map((v) => (
          <button key={v} className={tab === v ? "active" : ""} onClick={() => setTab(v)}>
            {v === "orders"
              ? `Orders${fresh ? ` (${fresh} new)` : ""}`
              : v === "enquiries"
                ? "Enquiries"
                : shop
                  ? "Products"
                  : "Listings"}
          </button>
        ))}
      </div>
      {tab === "orders" && (
        <ShopOrders
          remote={orders}
          renderLiveOrder={(o, reload) => (
            <MerchantOrder
              order={o}
              drivers={[]}
              merchantId={id}
              onUpdated={reload}
              onDetails={() => setOrderDetail(o.id)}
            />
          )}
        />
      )}
      {tab === "enquiries" && <Enquiries kind={kind} listings={(list.data?.listings || []).filter((p: Row) => p.workspaceId === id)} />}
      {tab === "listings" && <>
      <div className="a-catalog-top">
        <input
          placeholder="Search your listings"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Button
          className="a-mobile-icon-btn"
          aria-label="Add listing"
          title="Add listing"
          disabled={profile.data?.profileRequired || !profile.data}
          onClick={() => setEditing({})}
        >
          <Plus size={18} />
          <span>Add listing</span>
        </Button>
      </div>
      <div className="a-chips">
        {["all", "published", "drafts", "on_sale"].map((v) => (
          <button
            key={v}
            className={filter === v ? "active" : ""}
            onClick={() => setFilter(v)}
          >
            {v === "on_sale"
              ? `On sale${saleCount(rows) ? ` (${saleCount(rows)})` : ""}`
              : label(v)}
          </button>
        ))}
      </div>
      {filter === "on_sale" && (
        <OnSaleManager items={rows} canManage onManage={setPromotion} />
      )}
      <div className="a-grid" style={filter === "on_sale" ? { display: "none" } : undefined}>
        {rows.map((p: Row) => (
          <article className="a-card" key={p.id}>
            <Photo
              src={imageOf(p)}
              alt={nameOf(p)}
              className="a-business-photo"
            />
            <h3>{nameOf(p)}</h3>
            <p>
              {money(p.priceUsd)} · {p.published ? "Published" : "Draft"}
            </p>
            <div className="a-order-actions">
              <Button secondary onClick={() => setEditing(p)}>
                Edit / publish
              </Button>
              <Button secondary onClick={() => setPromotion(p)}>
                <Tag size={16} />
                Promotion
              </Button>
            </div>
          </article>
        ))}
      </div>
      {!rows.length && !list.loading && filter !== "on_sale" && (
        <Empty title="Room for your next great listing">
          <p>
            Create a listing with photos and a video, then publish it for
            customers to see.
          </p>
        </Empty>
      )}
      </>}
      {orderDetail && <OrderDetail id={orderDetail} onClose={() => setOrderDetail(null)} printable />}
      {editProfile && (
        <BusinessProfile
          association={association}
          value={profile.data?.profile || { name: association.name }}
          onClose={() => setEditProfile(false)}
          onSaved={() => {
            profileCompleted.current = true;
            setEditProfile(false);
            profile.reload();
          }}
        />
      )}
      {editing && (
        <ItemEditor
          association={association}
          item={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            list.reload();
          }}
        />
      )}
      {promotion && (
        <PromotionEditor
          association={association}
          item={promotion}
          onClose={() => setPromotion(null)}
          onSaved={() => {
            setPromotion(null);
            list.reload();
          }}
        />
      )}
    </section>
  );
}
const neighborhoodOptions = ["Sinkor", "Mamba Point", "Congo Town", "Paynesville", "Central Monrovia"];
const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function HoursSelect({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const slots = Array.from({ length: 48 }, (_, index) =>
    `${String(Math.floor(index / 2)).padStart(2, "0")}:${index % 2 ? "30" : "00"}`);
  const times = [...new Set([...slots, ...(/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) ? [value] : [])])].sort();
  const formatTime = (time: string) => {
    const hour = Number(time.slice(0, 2));
    return `${hour % 12 || 12}:${time.slice(3)} ${hour < 12 ? "AM" : "PM"}`;
  };
  return (
    <Select
      label={label}
      value={value}
      onChange={onChange}
      options={[
        { value: "", label: "Choose a time" },
        ...times.map((time) => ({ value: time, label: formatTime(time) })),
      ]}
    />
  );
}

function NeighborhoodPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState("");
  const selected = value.split(",").map((entry) => entry.trim()).filter(Boolean);
  const contains = (name: string) => selected.some((entry) => entry.toLowerCase() === name.toLowerCase());
  const toggle = (name: string) => {
    if (contains(name)) {
      onChange(selected.filter((entry) => entry.toLowerCase() !== name.toLowerCase()).join(", "));
      return;
    }
    if ([...selected, name].join(", ").length <= 500) {
      onChange([...selected, name].join(", "));
    }
  };
  const remove = (name: string) => onChange(selected.filter((entry) => entry.toLowerCase() !== name.toLowerCase()).join(", "));
  const customName = custom.trim();
  const canAdd = !!customName && !customName.includes(",") && !contains(customName) &&
    [...selected, customName].join(", ").length <= 500;
  const addCustom = () => {
    if (!canAdd) return;
    onChange([...selected, customName].join(", "));
    setCustom("");
  };
  return (
    <section className="a-card">
      <h3>Neighborhoods</h3>
      <Field label="Service neighborhoods">
        <button
          type="button"
          className="a-select"
          onClick={() => setOpen(true)}
        >
          <span>
            {selected.length
              ? `${selected.length} ${selected.length === 1 ? "neighborhood" : "neighborhoods"} selected`
              : "Choose neighborhoods"}
          </span>
          <ChevronDown size={18} />
        </button>
      </Field>
      {selected.length > 0 && (
        <div className="a-chips a-chips-wrap">
          {selected.map((name, index) => (
            <button
              key={`${name}:${index}`}
              type="button"
              onClick={() => remove(name)}
              aria-label={`Remove ${name}`}
            >
              {name} ×
            </button>
          ))}
        </div>
      )}
      {open && (
        <Dialog title="Choose neighborhoods" onClose={() => setOpen(false)}>
          <div style={{ display: "grid", gap: 6 }}>
            {neighborhoodOptions.map((name) => {
              const active = contains(name);
              const disabled = !active && [...selected, name].join(", ").length > 500;
              return (
                <button
                  type="button"
                  key={name}
                  disabled={disabled}
                  className={`a-option ${active ? "selected" : ""}`}
                  onClick={() => toggle(name)}
                >
                  <span>{name}</span>
                  {active && <span>✓</span>}
                </button>
              );
            })}
          </div>
          <div className="a-row" style={{ alignItems: "flex-end", marginTop: 14 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <Field label="Add custom neighborhood">
                <input
                  value={custom}
                  maxLength={100}
                  placeholder="e.g. Old Road"
                  onChange={(event) => setCustom(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addCustom();
                    }
                  }}
                />
              </Field>
            </div>
            <Button
              type="button"
              secondary
              disabled={!canAdd}
              onClick={addCustom}
              style={{ marginBottom: 14 }}
            >
              Add
            </Button>
          </div>
        </Dialog>
      )}
    </section>
  );
}

function BusinessProfile({
  association,
  value,
  items = [],
  onClose,
  onSaved,
}: {
  association: Row;
  value: Row;
  items?: Row[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [data, setData] = useState<Row>({ ...value }),
    [location, setLocation] = useState(false),
    [fees, setFees] = useState(false),
    [busy, setBusy] = useState(false),
    [uploadingLogo, setUploadingLogo] = useState(false),
    [uploadingPhoto, setUploadingPhoto] = useState(false),
    [error, setError] = useState<string | null>(null);
  const commerce = ["restaurant", "supermarket"].includes(association.kind),
    kind = association.kind === "motors" ? "motor" : association.kind,
    id = association.merchantId;
  const uploading = uploadingLogo || uploadingPhoto;
  const patch = (p: Row) => setData((old) => ({ ...old, ...p }));
  const storefrontCategories = [
    ...new Set(
      items
        .map((item) => String(item.categoryLabel || item.category || "").trim())
        .filter(Boolean),
    ),
  ];
  const fields = [
    "name",
    "phone",
    ...(!commerce ? ["whatsapp", "description"] : []),
  ];
  const save = async () => {
    setBusy(true);
    try {
      const body = Object.fromEntries(
        [
          "name",
          "address",
          "neighborhood",
          "phone",
          "whatsapp",
          "description",
          "heroImage",
          "coords",
          ...(commerce
            ? [
                "cuisine",
                "openingTime",
                "closingTime",
                "openDays",
                "openOnHolidays",
                "minOrderUsd",
                "logoImage",
                "tagline",
                "categoryOrder",
                "featuredItemIds",
              ]
            : []),
        ]
          .filter((k) => data[k] !== undefined)
          .map((k) => [k, data[k]]),
      );
      await command(
        commerce ? `/v1/business/${id}/profile` : `/v1/business-profiles/${id}`,
        body,
      );
      onSaved();
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      title="Business profile"
      onClose={() => {
        if (!busy && !uploading) onClose();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <MediaEditor
          scope={commerce ? `/v1/business/${id}` : `/v1/listing-workspaces/${kind}/${id}`}
          imagesOnly
          photoLabel="Business logo"
          photoHelp={commerce ? "Use a square logo to identify your storefront." : "Use your logo or a recognizable image to identify your business on listings."}
          uploadLabel="Upload logo"
          value={{ images: (commerce ? data.logoImage : data.heroImage) ? [commerce ? data.logoImage : data.heroImage] : [] }}
          onChange={(v) => patch({ [commerce ? "logoImage" : "heroImage"]: v.images[0] || "" })}
          onBusy={setUploadingLogo}
        />
        {commerce && <MediaEditor
          scope={`/v1/business/${id}`}
          imagesOnly
          photoLabel="Storefront cover photo"
          photoHelp="Use a wide photo of your business, food, or shop for the storefront banner."
          uploadLabel="Upload cover photo"
          value={{ images: data.heroImage ? [data.heroImage] : [] }}
          onChange={(v) => patch({ heroImage: v.images[0] || "" })}
          onBusy={setUploadingPhoto}
        />}
      </div>
      {commerce && (
        <section className="a-card" style={{ marginTop: 18 }}>
          <h3>Storefront</h3>
          <Field label="Short tagline">
            <input
              maxLength={120}
              value={data.tagline || ""}
              onChange={(e) => patch({ tagline: e.target.value })}
              placeholder="What makes this place special?"
            />
          </Field>
          {storefrontCategories.length > 0 && (
            <>
              <h4>Category order</h4>
              <p>Tap categories in the order customers should see them.</p>
              <div className="a-chips">
                {storefrontCategories.map((category) => {
                  const order = Array.isArray(data.categoryOrder)
                    ? (data.categoryOrder as string[])
                    : [];
                  return (
                    <button
                      key={category}
                      className={order.includes(category) ? "active" : ""}
                      onClick={() =>
                        patch({
                          categoryOrder: order.includes(category)
                            ? order.filter((v) => v !== category)
                            : [...order, category],
                        })
                      }
                    >
                      {order.includes(category)
                        ? `${order.indexOf(category) + 1}. `
                        : ""}
                      {category}
                    </button>
                  );
                })}
              </div>
            </>
          )}
          {items.length > 0 && (
            <>
              <h4>Featured items</h4>
              <p>Choose a few items to highlight on your storefront.</p>
              <div className="a-stack">
                {items.slice(0, 40).map((item) => {
                  const selected =
                    Array.isArray(data.featuredItemIds) &&
                    data.featuredItemIds.includes(item.id);
                  const atLimit =
                    Array.isArray(data.featuredItemIds) &&
                    data.featuredItemIds.length >= 12;
                  return (
                    <label className="a-row" key={item.id}>
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={(e) => {
                          const current = Array.isArray(data.featuredItemIds)
                            ? (data.featuredItemIds as string[])
                            : [];
                          patch({
                            featuredItemIds: e.target.checked
                              ? [...current, item.id]
                              : current.filter((id) => id !== item.id),
                          });
                        }}
                        disabled={!selected && atLimit}
                      />
                      <Photo
                        src={imageOf(item)}
                        alt=""
                        style={{ width: 42, height: 42, borderRadius: 10 }}
                      />
                      <span>{nameOf(item)}</span>
                    </label>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}
      {commerce && association.kind === "restaurant" && (
        <>
          <h3 style={{ marginTop: 24 }}>Cuisine</h3>
          <div className="a-chips">
            {[
              "Liberian",
              "West African",
              "Pizza",
              "Grill",
              "Seafood",
              "Vegetarian",
              "Drinks",
            ].map((c) => (
              <button
                className={
                  String(data.cuisine || "").includes(c) ? "active" : ""
                }
                key={c}
                onClick={() => {
                  const current = String(data.cuisine || "")
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean);
                  patch({
                    cuisine: (current.includes(c)
                      ? current.filter((v) => v !== c)
                      : [...current, c]
                    ).join(", "),
                  });
                }}
              >
                {c}
              </button>
            ))}
          </div>
          <Field label="Cuisine (you can add your own)">
            <input
              value={data.cuisine || ""}
              onChange={(e) => patch({ cuisine: e.target.value })}
            />
          </Field>
        </>
      )}
      {fields.map((f) => (
        <Field key={f} label={f === "phone" ? "Business phone" : f === "whatsapp" ? "Business WhatsApp (optional)" : label(f)}
          hint={f === "phone" || f === "whatsapp" ? "+231 is added automatically to local numbers." : undefined}>
          <input
            type={f === "phone" || f === "whatsapp" ? "tel" : "text"}
            maxLength={f === "description" ? 500 : 150}
            value={data[f] || ""}
            onChange={(e) => patch({ [f]: e.target.value })}
          />
        </Field>
      ))}
      <NeighborhoodPicker value={String(data.neighborhood || "")} onChange={(neighborhood) => patch({ neighborhood })} />
      <section className="a-card">
        <h3>Business address</h3>
        <p>{data.address || "Choose your address and map pin."}</p>
        <Button secondary onClick={() => setLocation(true)}>
          <MapPin size={17} />
          {data.coords ? "Change business address" : "Choose business address"}
        </Button>
      </section>
      {commerce && (
        <>
          <Field label="Minimum order (USD)">
            <input
              type="number"
              min={0}
              max={1000}
              step="0.01"
              value={data.minOrderUsd ?? 0}
              onChange={(e) => patch({ minOrderUsd: Number(e.target.value) })}
            />
          </Field>
          <section className="a-card">
            <h3>Delivery fees by neighbourhood</h3>
            <p>
              {value.coords
                ? "Set a fee for each neighbourhood near you, or turn off places you do not deliver to."
                : "Save your business address on the map first, then set a fee for each neighbourhood near you."}
            </p>
            <Button secondary disabled={!value.coords} onClick={() => setFees(true)}>
              <Truck size={17} />
              Delivery fees by neighbourhood
            </Button>
          </section>
        </>
      )}
      {commerce && (
        <section className="a-card space-y-3">
          <h3>Business hours</h3>
          <div className="a-two">
          {["openingTime", "closingTime"].map((f) => (
            <HoursSelect
              key={f}
              label={f === "openingTime" ? "Opens at" : "Closes at"}
              value={data[f] || ""}
              onChange={(v) => patch({ [f]: v })}
            />
          ))}
          </div>
          <fieldset>
            <legend style={{ fontSize: 12, color: "var(--muted)", marginBottom: 4 }}>Opening days</legend>
            <div className="a-chips a-chips-wrap">
              {weekdays.map((day) => {
                const selected: string[] = Array.isArray(data.openDays) ? data.openDays : [];
                const active = selected.includes(day);
                return <button key={day} type="button" className={active ? "active" : ""} aria-pressed={active}
                  onClick={() => patch({ openDays: active ? selected.filter((item) => item !== day) : [...selected, day] })}>
                  {day}
                </button>;
              })}
            </div>
          </fieldset>
          <Select
            label="Open on holidays"
            value={data.openOnHolidays == null ? "" : data.openOnHolidays ? "yes" : "no"}
            onChange={(value) => patch({ openOnHolidays: value ? value === "yes" : null })}
            options={[
              { value: "", label: "Not specified" },
              { value: "yes", label: "Yes" },
              { value: "no", label: "No" },
            ]}
          />
        </section>
      )}
      <Notice error={error} />
      <Button
        style={{ width: "100%", marginTop: 22 }}
        disabled={busy || uploading}
        onClick={save}
      >
        {busy ? "Saving..." : "Save business details"}
      </Button>
      {fees && (
        <DeliveryFeesEditor merchantId={id} onClose={() => setFees(false)} />
      )}
      {location && (
        <LocationDialog
          initial={data}
          title="Business address"
          onClose={() => setLocation(false)}
          onChoose={(v) => {
            patch({ ...v, neighborhood: data.neighborhood || v.area || "" });
            setLocation(false);
          }}
        />
      )}
    </Dialog>
  );
}

// Shopping item conditions, stored as the words customers see.
export const CONDITIONS = ["New", "Slightly used", "Old", "Some damages"];
const SWATCHES: Record<string, string> = {
  Black: "#111827", White: "#ffffff", Grey: "#9ca3af", Silver: "#c0c4cc", Gold: "#d4a72c",
  Red: "#dc2626", Blue: "#2563eb", Navy: "#1e3a8a", Green: "#16a34a", Yellow: "#facc15",
  Pink: "#ec4899", Purple: "#9333ea", Orange: "#f97316", Brown: "#8b5a2b", Beige: "#e8d8b8",
  Tan: "#c8a27a", Wood: "#a0703c", Cream: "#f5ecd7", Nude: "#e3bc9a",
};
// Suggested sizes and colours for each department (kids get their own sizes).
export function sizeSuggestions(department: string, audience: string) {
  const kids = audience === "kids";
  switch (department) {
    case "fashion":
      return kids ? ["0-6M", "6-12M", "1-2Y", "3-4Y", "5-6Y", "7-8Y", "9-10Y", "11-12Y"] : ["XS", "S", "M", "L", "XL", "XXL", "3XL"];
    case "shoes":
      return kids ? ["24", "26", "28", "30", "32", "34", "35"] : ["37", "38", "39", "40", "41", "42", "43", "44", "45", "46"];
    case "electronics":
      return ["64GB", "128GB", "256GB", "512GB", "1TB"];
    case "beauty":
      return ["30ml", "50ml", "100ml", "200ml", "500ml"];
    case "appliances":
      return ["Small", "Medium", "Large", "1 burner", "2 burner", "4 burner"];
    case "accessories":
      return ["One size", "Small", "Medium", "Large"];
    case "furniture":
      return ["1 seater", "2 seater", "3 seater", "Single", "Double", "Queen", "King"];
    default:
      return ["Small", "Medium", "Large"];
  }
}
export function colourSuggestions(department: string) {
  switch (department) {
    case "electronics":
      return ["Black", "White", "Silver", "Gold", "Blue", "Grey"];
    case "beauty":
      return ["Nude", "Red", "Pink", "Brown", "Black", "Gold"];
    case "appliances":
      return ["White", "Black", "Silver", "Grey", "Red"];
    case "accessories":
      return ["Black", "Brown", "Tan", "Gold", "Silver", "White"];
    case "furniture":
      return ["Black", "Brown", "Grey", "Beige", "Cream", "White", "Wood"];
    case "shoes":
      return ["Black", "White", "Brown", "Tan", "Blue", "Red", "Grey"];
    default:
      return ["Black", "White", "Red", "Blue", "Navy", "Green", "Yellow", "Pink", "Purple", "Brown", "Beige", "Grey"];
  }
}
const splitList = (text: string) => text.split(",").map((v) => v.trim()).filter(Boolean);
// Tap a badge to add or remove it from the comma-separated list.
export function SuggestionBadges({
  label,
  options,
  text,
  onChange,
  swatches = false,
}: {
  label: string;
  options: string[];
  text: string;
  onChange: (text: string) => void;
  swatches?: boolean;
}) {
  const chosen = splitList(text);
  const has = (o: string) => chosen.some((c) => c.toLowerCase() === o.toLowerCase());
  return (
    <div className="a-suggest" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o}
          type="button"
          className={`a-suggest-badge${has(o) ? " active" : ""}`}
          aria-pressed={has(o)}
          onClick={() =>
            onChange((has(o) ? chosen.filter((c) => c.toLowerCase() !== o.toLowerCase()) : [...chosen, o]).join(", "))
          }
        >
          {swatches && SWATCHES[o] && <span className="a-swatch" style={{ background: SWATCHES[o] }} aria-hidden="true" />}
          {o}
        </button>
      ))}
    </div>
  );
}
function ItemEditor({
  association,
  item,
  onClose,
  onSaved,
}: {
  association: Row;
  item: Row;
  onClose: () => void;
  onSaved: () => void;
}) {
  const commerce = ["restaurant", "supermarket"].includes(association.kind),
    kind = association.kind === "motors" ? "motor" : association.kind,
    id = association.merchantId,
    grocery = association.kind === "supermarket";
  const [data, setData] = useState<Row>({
      name: "",
      title: "",
      description: "",
      price: 0,
      priceUsd: 0,
      category: "",
      categoryLabel: "",
      subcategory: "",
      images: [],
      videoUrl: null,
      videoPosition: null,
      isAvailable: true,
      published: false,
      dealType: "rent",
      propertyType: "apartment",
      isAgent: false,
      pricePeriod: "month",
      type: "sale",
      listingType: "sale",
      department: "electronics",
      audience: "all",
      inventoryCount: commerce && !grocery ? null : 0,
      availableAddons: [],
      ...item,
    }),
    [sizesText, setSizesText] = useState(() => (item.availableSizes ?? item.sizes ?? []).join(", ")),
    [colorsText, setColorsText] = useState(() => (item.availableColors ?? item.colors ?? []).join(", ")),
    [busy, setBusy] = useState(false),
    [uploading, setUploading] = useState(false),
    [error, setError] = useState<string | null>(null);
  const pending = useRef<{ body: Row; key: string } | null>(null),
    [uncertain, setUncertain] = useState(false),
    key = useRef(crypto.randomUUID()),
    patch = (p: Row) => {
      setData((old) => ({ ...old, ...p }));
      key.current = crypto.randomUUID();
    };
  const presets = commerce
    ? grocery
      ? ["Fresh produce", "Dairy", "Pantry", "Household", "Frozen", "Drinks"]
      : [
          "Rice",
          "Pizza",
          "Grill",
          "Seafood",
          "Pasta",
          "Breakfast",
          "Dessert",
          "Drinks",
        ]
    : kind === "lifestyle"
      ? data.department === "electronics"
        ? ["Phones", "Computers", "Accessories", "Home appliances"]
        : data.department === "shoes"
          ? ["Sneakers", "Sandals", "Formal shoes", "Kids shoes"]
          : data.department === "beauty"
            ? ["Skincare", "Haircare", "Makeup", "Fragrance"]
            : data.department === "appliances"
              ? ["Kitchen appliances", "Cooling", "Laundry", "Home appliances"]
              : data.department === "accessories"
                ? ["Bags", "Watches", "Jewelry", "Tech accessories"]
                : data.department === "furniture"
                  ? ["Living room", "Bedroom", "Dining", "Office"]
                  : ["Dresses", "Shirts", "Trousers", "Bags"]
      : kind === "property"
        ? ["Apartment", "House", "Commercial", "Land"]
        : ["Cars", "SUVs", "Motorbikes", "Parts"];
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const body = commerce
        ? {
            ...(data.id ? { id: data.id } : {}),
            name: data.name,
            price: Number(data.price),
            description: data.description,
            category: data.category,
            images: data.images,
            videoUrl: data.videoUrl,
            videoPosition: data.videoPosition,
            isAvailable: data.isAvailable,
            inventoryCount: data.inventoryCount,
            availableAddons: data.availableAddons,
            prepTimeMinutes: Number(data.prepTimeMinutes || 15),
            availableSpiceLevels: data.availableSpiceLevels || [],
            unitWeight: data.unitWeight || "",
          }
        : {
            ...data,
            priceUsd: Number(data.priceUsd),
            workspaceId: id,
            ownerUid: undefined,
            ownerId: undefined,
            publicationApproved: undefined,
            rating: undefined,
            reviewsCount: undefined,
            agentName: undefined, agentPhone: undefined, agentWhatsapp: undefined,
            dealerName: undefined, dealerPhone: undefined, dealerWhatsapp: undefined,
            vendorName: undefined, vendorPhone: undefined, vendorWhatsapp: undefined,
            location: undefined, vendorLocation: undefined,
            ...(kind === "lifestyle" ? {
              availableSizes: sizesText.split(",").map((value: string) => value.trim()).filter(Boolean),
              availableColors: colorsText.split(",").map((value: string) => value.trim()).filter(Boolean),
            } : {}),
          };
      pending.current ??= { body, key: key.current };
      setUncertain(true);
      await command(
        commerce
          ? `/v1/business/${id}/menu`
          : item.id
            ? `/v1/listings/${kind}/${item.id}/manage`
            : `/v1/listings/${kind}`,
        pending.current.body,
        pending.current.key,
      );
      setUncertain(false);
      onSaved();
    } catch (e: any) {
      setError(friendly(e));
      if (e.status && e.status < 500) {
        pending.current = null;
        setUncertain(false);
      }
    } finally {
      setBusy(false);
    }
  };
  const input = (field: string, title: string, type = "text") => (
    <Field key={field} label={title}>
      <input
        type={type}
        maxLength={160}
        min={type === "number" ? 0 : undefined}
        step={field === "price" || field === "priceUsd" ? "0.01" : undefined}
        value={data[field] ?? ""}
        onChange={(e) =>
          patch({
            [field]:
              type === "number"
                ? field === "inventoryCount" && e.target.value === ""
                  ? null
                  : Number(e.target.value)
                : e.target.value,
          })
        }
      />
    </Field>
  );
  return (
    <Dialog
      title={
        item.id
          ? "Edit item"
          : commerce
            ? grocery
              ? "Add a product"
              : "Add a dish"
            : "Create a listing"
      }
      onClose={() => {
        if (!busy && !uploading) onClose();
      }}
      wide
    >
      <fieldset disabled={busy || uncertain}>
        <div className="a-two">
          <div>
            <MediaEditor
              scope={
                commerce
                  ? `/v1/business/${id}`
                  : `/v1/listing-workspaces/${kind}/${id}`
              }
              value={data}
              onChange={patch}
              onBusy={setUploading}
            />
            {input(
              commerce ? "name" : "title",
              commerce ? "Item name" : "Listing title",
            )}
            {input(
              commerce ? "price" : "priceUsd",
              "Listed price (USD)",
              "number",
            )}
            <Field label="Description">
              <textarea
                rows={4}
                maxLength={2000}
                value={data.description || ""}
                onChange={(e) => patch({ description: e.target.value })}
              />
            </Field>
            {!commerce && (
              <label className="a-row" style={{ margin: "20px 0" }}>
                <input
                  style={{ width: 18 }}
                  type="checkbox"
                  checked={!!data.published}
                  onChange={(e) => patch({ published: e.target.checked })}
                />
                Publish this listing (approved businesses)
              </label>
            )}
          </div>
          <div>
            {kind === "lifestyle" && (
              <>
                <Select
                  label="Department"
                  value={data.department}
                  onChange={(v) => patch({ department: v, category: v })}
                  options={[
                    "electronics",
                    "fashion",
                    "shoes",
                    "beauty",
                    "appliances",
                    "accessories",
                    "furniture",
                  ]}
                />
                <Select
                  label="Who is it for?"
                  value={data.audience}
                  onChange={(v) => patch({ audience: v })}
                  options={[
                    { value: "all", label: "Everyone" },
                    { value: "kids", label: "Kids" },
                    { value: "men", label: "Men" },
                    { value: "women", label: "Women" },
                    { value: "unisex", label: "Unisex" },
                  ]}
                />
              </>
            )}
            <h3>Category</h3>
            <div className="a-chips">
              {presets.map((c) => (
                <button
                  key={c}
                  className={
                    (commerce ? data.category : data.categoryLabel) === c
                      ? "active"
                      : ""
                  }
                  onClick={() =>
                    patch({ [commerce ? "category" : "categoryLabel"]: c })
                  }
                >
                  {c}
                </button>
              ))}
            </div>
            {input(
              commerce ? "category" : "categoryLabel",
              "Category (or enter your own)",
            )}
            {!commerce && input("subcategory", "Subcategory, e.g. iPhone X")}
            {commerce && (
              <>
                {input("inventoryCount", "Stock quantity", "number")}
                <label className="a-row">
                  <input
                    style={{ width: 18 }}
                    type="checkbox"
                    checked={data.isAvailable}
                    onChange={(e) => patch({ isAvailable: e.target.checked })}
                  />
                  Available to order
                </label>
                {!grocery && (
                  <>
                    {input(
                      "prepTimeMinutes",
                      "Preparation time (minutes)",
                      "number",
                    )}
                    <h3 style={{ marginTop: 24 }}>Add-ons</h3>
                    <p>Optional extras with clear names and prices.</p>
                    <div className="a-chips">
                      {(String(data.category).toLowerCase().includes("pizza")
                        ? [
                            ["Coke 1L", 2.5],
                            ["Extra cheese", 1],
                            ["Water", 1],
                          ]
                        : [
                            ["Water", 1],
                            ["Extra rice", 1.5],
                          ]
                      ).map(([name, price]) => (
                        <button
                          key={name}
                          onClick={() =>
                            patch({
                              availableAddons: [
                                ...data.availableAddons,
                                { id: crypto.randomUUID(), name, price },
                              ],
                            })
                          }
                        >
                          + {name} · {money(Number(price))}
                        </button>
                      ))}
                    </div>
                    {(data.availableAddons || []).map((a: Row, i: number) => (
                      <div
                        className="a-row"
                        key={a.id}
                        style={{ margin: "10px 0" }}
                      >
                        <input
                          aria-label="Add-on name"
                          placeholder="Name"
                          value={a.name}
                          onChange={(e) =>
                            patch({
                              availableAddons: data.availableAddons.map(
                                (x: Row, n: number) =>
                                  n === i ? { ...x, name: e.target.value } : x,
                              ),
                            })
                          }
                        />
                        <input
                          aria-label="Add-on price"
                          type="number"
                          min={0}
                          step="0.01"
                          style={{ width: 90 }}
                          value={a.price}
                          onChange={(e) =>
                            patch({
                              availableAddons: data.availableAddons.map(
                                (x: Row, n: number) =>
                                  n === i
                                    ? { ...x, price: Number(e.target.value) }
                                    : x,
                              ),
                            })
                          }
                        />
                        <button
                          aria-label="Remove add-on"
                          onClick={() =>
                            patch({
                              availableAddons: data.availableAddons.filter(
                                (_: Row, n: number) => n !== i,
                              ),
                            })
                          }
                        >
                          ×
                        </button>
                      </div>
                    ))}
                    <Button
                      secondary
                      onClick={() =>
                        patch({
                          availableAddons: [
                            ...data.availableAddons,
                            { id: crypto.randomUUID(), name: "", price: 0 },
                          ],
                        })
                      }
                    >
                      Add an extra
                    </Button>
                  </>
                )}
              </>
            )}
            {kind === "property" && (
              <>
                <Select
                  label="Deal type"
                  value={data.dealType}
                  options={["rent", "buy", "shortStay"]}
                  onChange={(v) =>
                    patch({
                      dealType: v,
                      pricePeriod: v === "buy" ? "total" : "month",
                    })
                  }
                />
                <Select
                  label="Property type"
                  value={data.propertyType}
                  options={["apartment", "house", "commercial", "land", "shopping", "officeSpace"]}
                  onChange={(v) => patch({ propertyType: v })}
                />
                <label className="a-row"><input type="checkbox" checked={data.isAgent === true} onChange={(event) => patch({ isAgent: event.target.checked })} /> I am a property agent</label>
                {!["land", "shopping", "officeSpace"].includes(data.propertyType) && (
                  <div className="a-two">
                    {input("bedrooms", "Bedrooms", "number")}
                    {input("bathrooms", "Bathrooms", "number")}
                  </div>
                )}
                {input("sizeSqm", "Size (m²)", "number")}
                {input("neighborhood", "Property neighborhood")}
                {input("address", "Property address")}
                <Select
                  label="Price period"
                  value={data.pricePeriod}
                  options={["total", "month", "year", "night"]}
                  onChange={(v) => patch({ pricePeriod: v })}
                />
              </>
            )}
            {kind === "motor" && (
              <>
                <Select
                  label="Listing type"
                  value={data.type}
                  options={["sale", "rental", "parts"]}
                  onChange={(v) => patch({ type: v, listingType: v })}
                />
                {input("make", "Make / compatible make")}
                {input("model", "Model / compatible model")}
                {data.type !== "parts" && (
                  <>
                    {input("year", "Year", "number")}
                    <Select
                      label="Transmission"
                      value={data.transmission || "automatic"}
                      options={["automatic", "manual"]}
                      onChange={(v) => patch({ transmission: v })}
                    />
                    <Select
                      label="Fuel"
                      value={data.fuelType || "petrol"}
                      options={["petrol", "diesel", "hybrid", "electric"]}
                      onChange={(v) => patch({ fuelType: v })}
                    />
                    {input("mileage", "Mileage")}
                  </>
                )}
                {input("condition", "Condition")}
              </>
            )}
            {kind === "lifestyle" && (
              <>
                {input("brand", "Brand")}
                <Select
                  label="Condition"
                  value={data.condition || ""}
                  onChange={(v) => patch({ condition: v })}
                  options={[
                    ...CONDITIONS,
                    // Keep an older free-text condition selectable.
                    ...(data.condition && !CONDITIONS.includes(data.condition) ? [data.condition] : []),
                  ]}
                />
                {input("inventoryCount", "Available stock", "number")}
                <Field label="Sizes (separate with commas)">
                  <input
                    value={sizesText}
                    placeholder="Tap the suggestions below or type your own"
                    onChange={(e) => {
                      setSizesText(e.target.value);
                      key.current = crypto.randomUUID();
                    }}
                  />
                </Field>
                <SuggestionBadges
                  label="Suggested sizes"
                  options={sizeSuggestions(data.department, data.audience)}
                  text={sizesText}
                  onChange={(t) => {
                    setSizesText(t);
                    key.current = crypto.randomUUID();
                  }}
                />
                <Field label="Colours (separate with commas)">
                  <input
                    value={colorsText}
                    placeholder="Tap the suggestions below or type your own"
                    onChange={(e) => {
                      setColorsText(e.target.value);
                      key.current = crypto.randomUUID();
                    }}
                  />
                </Field>
                <SuggestionBadges
                  label="Suggested colours"
                  options={colourSuggestions(data.department)}
                  text={colorsText}
                  swatches
                  onChange={(t) => {
                    setColorsText(t);
                    key.current = crypto.randomUUID();
                  }}
                />
              </>
            )}
          </div>
        </div>
      </fieldset>
      <Notice error={error} />
      <Button
        disabled={busy || uploading}
        onClick={save}
        style={{ width: "100%", marginTop: 24 }}
      >
        {busy
          ? "Saving..."
          : uncertain
            ? "Retry save confirmation"
            : data.published && !commerce
              ? "Save & publish"
              : "Save item"}
      </Button>
    </Dialog>
  );
}
export function PromotionEditor({
  association,
  item,
  onClose,
  onSaved,
}: {
  association: Row;
  item: Row;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [type, setType] = useState(item.promotion?.type || "sale"),
    [price, setPrice] = useState(String(item.promotion?.salePriceUsd ?? "")),
    [title, setTitle] = useState(item.promotion?.label || ""),
    [starts, setStarts] = useState(item.promotion?.startsAt || Date.now()),
    [ends, setEnds] = useState(
      item.promotion?.endsAt || Date.now() + 7 * 86400000,
    ),
    [year, setYear] = useState(String(new Date().getFullYear())),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null);
  const key = useRef(crypto.randomUUID()),
    kind = association.kind === "motors" ? "motor" : association.kind,
    commerce = ["restaurant", "supermarket"].includes(kind);
  const save = async (cancel = false) => {
    setBusy(true);
    try {
      await command(
        commerce
          ? `/v1/business/${association.merchantId}/menu/${item.id}/promotion`
          : `/v1/listings/${kind}/${item.id}/promotion`,
        cancel
          ? { cancel: true }
          : {
              type,
              salePriceUsd: Number(price),
              label: title || undefined,
              startsAt: starts,
              endsAt: ends,
              year: Number(year),
              expectedPriceUsd: Number(item.priceUsd ?? item.price),
            },
        key.current,
      );
      onSaved();
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      title="A little more value"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <h3>{nameOf(item)}</h3>
      <p>
        Regular price {money(item.priceUsd ?? item.price)}. Offers become
        visible only while active.
      </p>
      <Select
        label="Offer type"
        value={type}
        onChange={setType}
        options={[
          { value: "sale", label: "On sale" },
          { value: "black_friday", label: "Black Friday" },
        ]}
      />
      <Field label="Sale price (USD)">
        <input
          type="number"
          min={0}
          step="0.01"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
        />
      </Field>
      <Field label="Offer label">
        <input
          maxLength={60}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="A good find, for less"
        />
      </Field>
      {type === "black_friday" ? (
        <>
          <Select
            label="Black Friday year"
            value={year}
            onChange={setYear}
            options={[0, 1, 2].map((n) => String(new Date().getFullYear() + n))}
          />
          <p>
            The offer runs from Black Friday through Cyber Monday. The server
            sets the exact dates.
          </p>
        </>
      ) : (
        <>
          <DateTimeField label="Starts" value={starts} onChange={setStarts} />
          <DateTimeField label="Ends" value={ends} onChange={setEnds} />
        </>
      )}
      <Notice error={error} />
      <div className="a-row">
        <Button disabled={busy || price === ""} onClick={() => save()}>
          {busy ? "Saving..." : "Save offer"}
        </Button>
        {item.promotion && (
          <Button secondary danger disabled={busy} onClick={() => save(true)}>
            End offer
          </Button>
        )}
      </div>
    </Dialog>
  );
}

function TeamInvite({
  merchantId,
  onClose,
}: {
  merchantId: string;
  onClose: () => void;
}) {
  const [contact, setContact] = useState(""),
    [invite, setInvite] = useState<Row | null>(null),
    [error, setError] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    { toast } = usePlatform();
  const list = useRemote(`/v1/business/${merchantId}/invitations`),
    url = invite
      ? `${location.origin}/join?token=${encodeURIComponent(invite.token)}`
      : "";
  return (
    <Dialog title="Invite a team member" onClose={onClose}>
      <p>
        Enter their email or verified phone. They can register or sign in with
        that same identity to join.
      </p>
      <Field label="Email or phone">
        <input
          value={contact}
          onChange={(e) => setContact(e.target.value)}
          placeholder="name@example.com or +231..."
        />
      </Field>
      <Button
        disabled={busy || !contact.trim()}
        onClick={async () => {
          setBusy(true);
          try {
            const r = await command(`/v1/business/${merchantId}/invitations`, {
              contact: contact.trim(),
            });
            setInvite(r.invitation);
            list.reload();
          } catch (e) {
            setError(friendly(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Creating invitation..." : "Create join link"}
      </Button>
      {invite && (
        <section className="a-card" style={{ marginTop: 18 }}>
          <h3>Ready to share</h3>
          <p style={{ overflowWrap: "anywhere" }}>{url}</p>
          <div className="a-row">
            <Button
              secondary
              onClick={async () => {
                await navigator.clipboard.writeText(url);
                toast("Invitation link copied.");
              }}
            >
              <Copy size={16} />
              Copy link
            </Button>
            <a
              className="a-button"
              href={`https://wa.me/?text=${encodeURIComponent("Join our team on Aura: " + url)}`}
              target="_blank"
              rel="noreferrer"
            >
              <MessageCircle size={16} />
              WhatsApp
            </a>
          </div>
          <small>Expires {new Date(invite.expiresAt).toLocaleString()}</small>
        </section>
      )}
      <Notice error={error || list.error} />
      {(list.data?.invitations || []).map((i: Row) => (
        <div key={i.id} className="a-list-card">
          <strong>{i.contact}</strong>
          <p>{label(i.status)}</p>
          {i.status === "pending" && (
            <Button
              secondary
              danger
              onClick={async () => {
                try {
                  await command(
                    `/v1/business/${merchantId}/invitations/${i.id}/revoke`,
                    {},
                  );
                  list.reload();
                } catch (e) {
                  setError(friendly(e));
                }
              }}
            >
              Revoke invitation
            </Button>
          )}
        </div>
      ))}
    </Dialog>
  );
}
export function JoinTeam() {
  const token = new URLSearchParams(location.search).get("token") || "",
    [value, setValue] = useState(token),
    [preview, setPreview] = useState<Row | null>(null),
    [error, setError] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    { requireLogin, toast } = usePlatform();
  return (
    <section className="a-page narrow">
      <h1>A place on the team.</h1>
      <p>Use the same verified email or phone that received this invitation.</p>
      <Field label="Invitation link or token">
        <input
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setPreview(null);
          }}
        />
      </Field>
      <Notice error={error} />
      <Button
        disabled={busy}
        onClick={async () => {
          if (!(await requireLogin())) return;
          setBusy(true);
          try {
            const t = value.includes("?")
              ? new URL(value).searchParams.get("token")
              : value;
            const r = await command(
              preview
                ? "/v1/team-invitations/accept"
                : "/v1/team-invitations/preview",
              { token: t },
            );
            if (preview) {
              toast("You joined " + r.businessName);
              go("/portal");
            } else setPreview(r.invitation);
          } catch (e) {
            setError(friendly(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy
          ? "Please wait..."
          : preview
            ? "Accept invitation"
            : "Review invitation"}
      </Button>
      {preview && (
        <div className="a-card">
          <h2>{preview.businessName}</h2>
          <p>Invitation {label(preview.status)}</p>
        </div>
      )}
    </section>
  );
}
