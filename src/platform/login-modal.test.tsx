// The sign-in dialog never gets stuck when Google or the phone check never answers.
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

const fx = vi.hoisted(() => ({ popup: vi.fn(), phone: vi.fn(), setUser: vi.fn() }));
vi.mock("firebase/auth", () => ({
  GoogleAuthProvider: class {},
  RecaptchaVerifier: class { clear() {} },
  signInWithPopup: fx.popup,
  signInWithPhoneNumber: fx.phone,
}));
vi.mock("../firebase/config", () => ({ auth: {} }));
vi.mock("../context/AuthContext", () => ({ useAuth: () => ({ setUserDirectly: fx.setUser }) }));

import { LoginModal } from "../components/LoginModal";

const open = (onClose = vi.fn()) => {
  render(<LoginModal isOpen onClose={onClose} restaurants={[]} onOpenRestaurantPortal={() => {}} />);
  return onClose;
};
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.useRealTimers(); });

describe("LoginModal", () => {
  it("can be closed while Google sign-in is still waiting", () => {
    fx.popup.mockReturnValue(new Promise(() => {}));
    const onClose = open();
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    const close = screen.getByRole("button", { name: "Close" }) as HTMLButtonElement;
    expect(close.disabled).toBe(false);
    fireEvent.click(close);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("Cancel gives the buttons back, and a late answer is ignored", async () => {
    let finishLate: () => void = () => {};
    fx.popup.mockReturnValue(new Promise<void>((resolve) => { finishLate = resolve; }));
    const onClose = open();
    const google = screen.getByRole("button", { name: "Continue with Google" }) as HTMLButtonElement;
    fireEvent.click(google);
    expect(google.disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(google.disabled).toBe(false);
    await act(async () => { finishLate(); });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("comes back by itself when the Google window was closed without an answer", () => {
    vi.useFakeTimers();
    fx.popup.mockReturnValue(new Promise(() => {}));
    open();
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    act(() => { window.dispatchEvent(new Event("focus")); vi.advanceTimersByTime(4100); });
    expect((screen.getByRole("button", { name: "Continue with Google" }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByRole("alert").textContent).toMatch(/did not finish/);
  });

  it("a failed sign-in shows the reason and keeps every button working", async () => {
    fx.popup.mockRejectedValue(Object.assign(new Error("closed"), { code: "auth/popup-closed-by-user" }));
    const onClose = open();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Continue with Google" })); });
    expect(screen.getByRole("alert").textContent).toMatch(/closed/);
    expect((screen.getByRole("button", { name: "Continue with phone" }) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });
});
