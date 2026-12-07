import React, { useState } from "react";
import { MessageCircle } from "lucide-react";
import { command } from "../utils/commandApi";
import { useRemote, friendly } from "./hooks";
import { go, usePlatform } from "./context";
import { Row, money } from "./model";
import { Button, Dialog, Empty, Field, Notice, Photo } from "./ui";

// Shopping order requests: sent from the Shopping cart, handled by the shop here and in the chat.
export const REQUEST_STATUS: Record<string, string> = {
  requested: "New",
  confirmed: "Confirmed",
  sent: "On its way",
  completed: "Completed",
  declined: "Declined",
  cancelled: "Cancelled",
};
const OPEN = ["requested", "confirmed", "sent"];
const NEXT: Record<string, { status: string; text: string }[]> = {
  requested: [{ status: "confirmed", text: "Confirm order" }],
  confirmed: [
    { status: "sent", text: "Mark as sent" },
    { status: "completed", text: "Mark completed" },
  ],
  sent: [{ status: "completed", text: "Mark completed" }],
};
const when = (at: number) =>
  new Date(at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function newRequestCount(requests: Row[] = []) {
  return requests.filter((r) => r.status === "requested").length;
}

export async function changeRequest(id: string, status: string, expectedVersion?: number, reason = "") {
  return command<Row>(`/v1/lifestyle-requests/${id}/status`, { status, expectedVersion, reason });
}

function StopDialog({
  title,
  onClose,
  onConfirm,
}: {
  title: string;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null);
  return (
    <Dialog title={title} onClose={onClose}>
      <Field label="Tell the customer why">
        <textarea
          rows={3}
          maxLength={300}
          value={reason}
          placeholder="For example: this item is sold out"
          onChange={(e) => setReason(e.target.value)}
        />
      </Field>
      <Notice error={error} />
      <Button
        danger
        disabled={busy || !reason.trim()}
        onClick={async () => {
          setBusy(true);
          try {
            await onConfirm(reason.trim());
          } catch (e) {
            setError(friendly(e));
            setBusy(false);
          }
        }}
      >
        {title}
      </Button>
    </Dialog>
  );
}

function RequestCard({ request: r, onChanged }: { request: Row; onChanged: () => void }) {
  const { toast } = usePlatform();
  const [busy, setBusy] = useState(false),
    [stop, setStop] = useState<"declined" | "cancelled" | null>(null),
    [error, setError] = useState<string | null>(null);
  const move = async (status: string, reason = "") => {
    setBusy(true);
    setError(null);
    try {
      await changeRequest(r.id, status, r.version, reason);
      toast(`Order ${r.reference}: ${REQUEST_STATUS[status].toLowerCase()}. The customer has been told.`);
      setStop(null);
      onChanged();
    } catch (e) {
      setError(friendly(e));
      onChanged();
    } finally {
      setBusy(false);
    }
  };
  return (
    <article className="a-list-card" data-testid={`request-${r.id}`}>
      <div className="a-row between">
        <div>
          <span className="a-eyebrow">Shopping order</span>
          <h3>{r.customerName || "Customer"}</h3>
          <small>
            {r.reference} · {when(r.createdAt)}
          </small>
        </div>
        <span className={`a-status ${r.status}`}>{REQUEST_STATUS[r.status] || r.status}</span>
      </div>
      <section style={{ margin: "16px 0" }}>
        {(r.items || []).map((i: Row) => (
          <div className="a-cart-line" style={{ marginBottom: 10 }} key={`${i.itemId}-${i.size}-${i.color}`}>
            <Photo src={i.image} alt={i.name} />
            <div>
              <strong>
                {i.quantity} × {i.name}
              </strong>
              {(i.size || i.color) && (
                <small style={{ display: "block" }}>{[i.size, i.color].filter(Boolean).join(" · ")}</small>
              )}
            </div>
            <strong>{money(i.lineTotalMinor / 100)}</strong>
          </div>
        ))}
      </section>
      <div className="a-row between">
        <strong>Total {money(r.totalMinor / 100)}</strong>
      </div>
      {r.reason && ["declined", "cancelled"].includes(r.status) && <p>Reason: {r.reason}</p>}
      {r.status === "requested" && (
        <p>Check you have the items, then confirm. Agree delivery and payment with the customer in the chat.</p>
      )}
      <div className="a-order-actions">
        {(NEXT[r.status] || []).map((n) => (
          <Button key={n.status} disabled={busy} onClick={() => move(n.status)}>
            {n.text}
          </Button>
        ))}
        {r.conversationId && (
          <Button secondary onClick={() => go(`/messages/${r.conversationId}`)}>
            <MessageCircle size={16} />
            Open chat
          </Button>
        )}
        {r.status === "requested" && (
          <Button secondary danger disabled={busy} onClick={() => setStop("declined")}>
            Decline
          </Button>
        )}
        {["confirmed", "sent"].includes(r.status) && (
          <Button secondary danger disabled={busy} onClick={() => setStop("cancelled")}>
            Cancel order
          </Button>
        )}
      </div>
      <Notice error={error} />
      {stop && (
        <StopDialog
          title={stop === "declined" ? "Decline order" : "Cancel order"}
          onClose={() => setStop(null)}
          onConfirm={(reason) => move(stop, reason)}
        />
      )}
    </article>
  );
}

export function useShopOrders(vendorId: string | null) {
  return useRemote(vendorId ? `/v1/business/${vendorId}/order-requests` : null, undefined, 10000);
}

export function ShopOrders({
  remote,
  renderLiveOrder,
}: {
  remote: ReturnType<typeof useShopOrders>;
  renderLiveOrder: (order: Row, reload: () => void) => React.ReactNode;
}) {
  const [view, setView] = useState("new");
  const requests: Row[] = remote.data?.requests || [];
  const live: Row[] = remote.data?.liveOrders || [];
  const groups: Record<string, Row[]> = {
    new: requests.filter((r) => r.status === "requested"),
    active: requests.filter((r) => OPEN.includes(r.status) && r.status !== "requested"),
    done: requests.filter((r) => !OPEN.includes(r.status)),
  };
  const liveOpen = live.filter((o) => !["completed", "cancelled"].includes(o.status));
  return (
    <section data-testid="shop-orders">
      <Notice error={remote.error} retry={remote.reload} />
      <div className="a-chips">
        {[
          ["new", "New"],
          ["active", "In progress"],
          ["done", "Done"],
        ].map(([v, text]) => (
          <button key={v} className={view === v ? "active" : ""} onClick={() => setView(v)}>
            {text}
            {v !== "done" && groups[v].length ? ` (${groups[v].length})` : ""}
          </button>
        ))}
      </div>
      {groups[view].map((r) => (
        <RequestCard key={r.id} request={r} onChanged={remote.reload} />
      ))}
      {!groups[view].length && !remote.loading && (
        <Empty title={view === "new" ? "No new orders" : view === "active" ? "Nothing in progress" : "No finished orders yet"}>
          <p>
            {view === "new"
              ? "When a customer checks out from your shop, the order appears here and in your messages."
              : view === "active"
                ? "Orders you confirm stay here until you mark them completed."
                : "Completed, declined and cancelled orders appear here."}
          </p>
        </Empty>
      )}
      {liveOpen.length > 0 && view !== "done" && (
        <>
          <h2 style={{ marginTop: 28 }}>Live sale orders</h2>
          {liveOpen.map((o) => (
            <React.Fragment key={o.id}>{renderLiveOrder(o, remote.reload)}</React.Fragment>
          ))}
        </>
      )}
    </section>
  );
}

// Chats customers started about this business's homes or vehicles.
export function Enquiries({ kind, listings }: { kind: string; listings: Row[] }) {
  const inbox = useRemote("/v1/conversations", undefined, 15000);
  const names = new Map(listings.map((l) => [l.id, l.title || l.name || "Listing"]));
  const rows: Row[] = (inbox.data?.conversations || []).filter(
    (c: Row) => c.kind === kind && names.has(c.listingId),
  );
  return (
    <section data-testid="enquiries">
      <Notice error={inbox.error} retry={inbox.reload} />
      {rows.map((c) => (
        <button
          key={c.id}
          className="a-list-card a-enquiry"
          style={{ display: "block", width: "100%", textAlign: "left" }}
          onClick={() => go(`/messages/${c.id}`)}
        >
          <div className="a-row between">
            <div>
              <span className="a-eyebrow">About {names.get(c.listingId)}</span>
              <h3 style={{ margin: "4px 0" }}>{c.lastMessage || "New enquiry"}</h3>
              {c.updatedAt && <small>{when(c.updatedAt)}</small>}
            </div>
            {c.unread ? <span className="a-status requested">New message</span> : <MessageCircle size={18} />}
          </div>
        </button>
      ))}
      {!rows.length && !inbox.loading && (
        <Empty title="No enquiries yet">
          <p>When someone messages you about one of your listings, the chat appears here.</p>
        </Empty>
      )}
    </section>
  );
}

// Status line and customer cancel button under the order card in a chat.
export function OrderRequestStatus({ reference, status, mine }: { reference: string; status: string; mine: boolean }) {
  const { toast, confirm } = usePlatform();
  const [busy, setBusy] = useState(false),
    [current, setCurrent] = useState(status);
  return (
    <div className="a-row between" style={{ marginTop: 8, gap: 8, flexWrap: "wrap" }}>
      <span className={`a-status ${current}`}>{REQUEST_STATUS[current] || current}</span>
      {mine && current === "requested" && (
        <Button
          secondary
          disabled={busy}
          onClick={async () => {
            if (!(await confirm("Cancel this order?", "The shop will see that you cancelled it.", "Cancel order"))) return;
            setBusy(true);
            try {
              await changeRequest(reference, "cancelled");
              setCurrent("cancelled");
              toast("Order request cancelled.");
            } catch (e) {
              toast(friendly(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          Cancel order
        </Button>
      )}
    </div>
  );
}
