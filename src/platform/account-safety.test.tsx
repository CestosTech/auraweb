import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const fixture = vi.hoisted(() => ({ command: vi.fn() }));
vi.mock("../firebase/config", () => ({ auth: { currentUser: { uid: "tester" } }, app: {} }));
vi.mock("../utils/commandApi", () => ({ command: fixture.command }));

import { DeleteAccountDialog } from "./DeleteAccount";
import { ErrorBoundary, isChunkError } from "./ErrorBoundary";

afterEach(() => {
  cleanup();
  fixture.command.mockReset();
});

describe("delete account", () => {
  it("asks for DELETE, then deletes", async () => {
    fixture.command.mockImplementation(async (path: string) =>
      path === "/v1/me/deletion" ? { blockers: [] } : { deleted: true },
    );
    const onDeleted = vi.fn();
    render(<DeleteAccountDialog onClose={() => {}} onDeleted={onDeleted} />);
    const button = await screen.findByRole("button", { name: "Delete my account forever" });
    expect(button).toHaveProperty("disabled", true);
    fireEvent.change(screen.getByLabelText("Type DELETE to confirm"), { target: { value: "DELETE" } });
    expect(button).toHaveProperty("disabled", false);
    fireEvent.click(button);
    await waitFor(() => expect(onDeleted).toHaveBeenCalled());
    expect(fixture.command).toHaveBeenLastCalledWith("/v1/me/delete", { confirm: "DELETE" });
  });

  it("shows what blocks deletion instead of the confirm box", async () => {
    fixture.command.mockResolvedValue({ blockers: ["You have an order in progress."] });
    render(<DeleteAccountDialog onClose={() => {}} onDeleted={() => {}} />);
    expect(await screen.findByText("You have an order in progress.")).toBeTruthy();
    expect(screen.queryByLabelText("Type DELETE to confirm")).toBeNull();
  });
});

describe("error boundary", () => {
  it("shows a way back instead of a blank page", () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const Boom = () => {
      throw new Error("boom");
    };
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    );
    expect(screen.getByText("Something went wrong")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reload" })).toBeTruthy();
    quiet.mockRestore();
  });

  it("recognises a missing page file after a deploy", () => {
    expect(isChunkError(new TypeError("Failed to fetch dynamically imported module: /assets/x.js"))).toBe(true);
    expect(isChunkError(new Error("boom"))).toBe(false);
  });
});
