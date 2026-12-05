import React, { useEffect, useState } from "react";
import { command } from "../utils/commandApi";
import { friendly } from "./hooks";
import { Button, Dialog, Field, Notice } from "./ui";

const WHAT_GOES = [
  "Your profile, saved places, saved items, notifications, points and preferences are erased.",
  "Services you offer are taken off the marketplace.",
  "Past orders stay with the businesses for their records, without your name, phone or address.",
  "You can sign up again later, but nothing here can be restored.",
];

/**
 * Deleting an Aura account from the web, matching the phone app. The server
 * says first what would block it (an order in progress, a business they
 * own); otherwise the person types DELETE to confirm.
 */
export function DeleteAccountDialog({
  onClose,
  onDeleted,
}: {
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [blockers, setBlockers] = useState<string[] | null>(null),
    [typed, setTyped] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null);
  const load = async () => {
    setError(null);
    try {
      const res = await command<{ blockers?: string[] }>("/v1/me/deletion");
      setBlockers((res?.blockers ?? []).map(String));
    } catch (e) {
      setError(friendly(e));
    }
  };
  useEffect(() => {
    void load();
  }, []);
  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await command("/v1/me/delete", { confirm: "DELETE" });
      onDeleted();
    } catch (e) {
      setBusy(false);
      setError(friendly(e));
    }
  };
  return (
    <Dialog title="Delete account" onClose={() => !busy && onClose()}>
      <p>
        <strong>This permanently deletes your Aura account.</strong>
      </p>
      <ul className="a-delete-list">
        {WHAT_GOES.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {blockers === null && !error && <p aria-live="polite">Checking your account…</p>}
      {blockers && blockers.length > 0 && (
        <>
          <h3>Before you can delete your account</h3>
          <ul className="a-delete-blockers">
            {blockers.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
          <Button secondary onClick={() => void load()}>
            Check again
          </Button>
        </>
      )}
      {blockers && blockers.length === 0 && (
        <>
          <Field label="Type DELETE to confirm">
            <input
              value={typed}
              autoComplete="off"
              disabled={busy}
              placeholder="DELETE"
              onChange={(e) => setTyped(e.target.value)}
            />
          </Field>
          <Button danger disabled={busy || typed.trim() !== "DELETE"} onClick={() => void remove()}>
            {busy ? "Deleting…" : "Delete my account forever"}
          </Button>
        </>
      )}
      <Notice error={error} retry={blockers === null ? () => void load() : undefined} />
    </Dialog>
  );
}
