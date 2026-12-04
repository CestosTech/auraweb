import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const command = vi.hoisted(() => vi.fn());
vi.mock("../utils/commandApi", () => ({ command }));
vi.mock("../firebase/config", () => ({ auth: { currentUser: { uid: "tester" } }, app: {} }));
vi.mock("../context/AuthContext", () => ({ useAuth: () => ({ user: { uid: "tester" } }) }));

import { AdminMoney, MerchantMoney, MomoPaymentCheck, momoToCheck, needsMomoPayment } from "./Money";

afterEach(() => {
  cleanup();
  command.mockReset();
});

const momoOrder = {
  id: "AU-1",
  version: 3,
  total: 12,
  status: "received",
  paymentMethod: "momo-mtn",
  paymentStatus: "pending",
  paymentReference: "PAY-ABC",
  manualPayment: { network: "momo-mtn", number: "+231881234567", recipientName: "Mama Kitchen Ltd" },
};

describe("manual MoMo payments", () => {
  it("knows which orders still need paying or checking", () => {
    expect(needsMomoPayment(momoOrder)).toBe(true);
    expect(needsMomoPayment({ ...momoOrder, paymentStatus: "receipt_uploaded" })).toBe(false);
    expect(needsMomoPayment({ ...momoOrder, liveSessionId: "live-1" })).toBe(false);
    expect(needsMomoPayment({ ...momoOrder, manualPayment: undefined })).toBe(false);
    expect(momoToCheck({ ...momoOrder, paymentStatus: "receipt_uploaded" })).toBe(true);
    expect(momoToCheck({ ...momoOrder, paymentStatus: "confirmed_manual" })).toBe(false);
    expect(momoToCheck({ ...momoOrder, status: "completed" })).toBe(false);
  });

  it("lets the merchant mark an order paid after checking their account", async () => {
    command.mockResolvedValue({ confirmed: true });
    const onDone = vi.fn();
    render(<MomoPaymentCheck order={momoOrder} onClose={vi.fn()} onDone={onDone} />);
    expect(screen.getByText(/Mama Kitchen Ltd/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /mark as paid/ }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(command).toHaveBeenCalledWith("/v1/orders/AU-1/review", { action: "mark_paid", receiptId: undefined, expectedVersion: 3 });
  });

  it("asks the merchant to open the receipt before confirming it", async () => {
    command.mockResolvedValueOnce({ url: "https://storage.example/receipt.png" }).mockResolvedValueOnce({ confirmed: true });
    const onDone = vi.fn();
    render(
      <MomoPaymentCheck order={{ ...momoOrder, paymentStatus: "receipt_uploaded", receiptId: "r1" }} onClose={vi.fn()} onDone={onDone} />,
    );
    const received = screen.getByRole("button", { name: "Money received" }) as HTMLButtonElement;
    expect(received.disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Open the receipt" }));
    expect(await screen.findByAltText("Customer payment receipt")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Money received" }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(command).toHaveBeenLastCalledWith("/v1/orders/AU-1/review", { action: "confirm", receiptId: "r1", expectedVersion: 3 });
  });
});

describe("statements", () => {
  it("shows the business what Aura owes it", async () => {
    command.mockResolvedValue({
      account: { orders: 4, salesMinor: 8000, commissionMinor: 800, auraFundedMinor: 1100, riderOwedMinor: 900, balanceMinor: -300 },
      entries: [],
      settlements: [],
    });
    render(<MerchantMoney merchantId="kitchen-1" onClose={vi.fn()} />);
    expect(await screen.findByText("Aura owes you")).toBeTruthy();
    expect(screen.getByTestId("money-balance").textContent).toBe("$3");
  });

  it("lets an admin record a rider payout in cents with a reference", async () => {
    command.mockImplementation(async (path: string) =>
      path === "/v1/admin/money"
        ? {
            merchants: [],
            riders: [{ uid: "rex", deliveries: 1, feesMinor: 200, tipsMinor: 100, paidMinor: 0, balanceMinor: 300 }],
            settlements: [],
            commission: { food: 1000, supermarket: 0, lifestyle: 0 },
          }
        : { settlement: { id: "s1" } },
    );
    render(<AdminMoney />);
    expect(await screen.findByText("Owed $3")).toBeTruthy();
    expect((screen.getByLabelText("Food (%)") as HTMLInputElement).value).toBe("10");
    fireEvent.click(screen.getByLabelText("Rider"));
    fireEvent.click(await screen.findByRole("button", { name: /^rex · owed/ }));
    fireEvent.change(screen.getByLabelText("Amount (USD)"), { target: { value: "3" } });
    fireEvent.change(screen.getByLabelText("MoMo transaction ID or note"), { target: { value: "MoMo 12345" } });
    fireEvent.click(screen.getByRole("button", { name: "Record settlement" }));
    expect(await screen.findByText("Settlement recorded.")).toBeTruthy();
    expect(command).toHaveBeenCalledWith(
      "/v1/admin/settlements",
      { kind: "rider_paid", accountId: "rex", amountMinor: 300, reference: "MoMo 12345" },
      expect.any(String),
    );
  });
});
