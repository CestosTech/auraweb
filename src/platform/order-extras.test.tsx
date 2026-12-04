import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const command = vi.hoisted(() => vi.fn());
vi.mock("../utils/commandApi", () => ({ command }));
vi.mock("../firebase/config", () => ({ auth: { currentUser: null }, app: {} }));

import { PromoField, RateOrderDialog, TipPicker, tipLabel, TIP_CHOICES } from "./OrderExtras";
import { canRate } from "./Commerce";

afterEach(() => {
  cleanup();
  command.mockReset();
});

describe("checkout extras", () => {
  it("labels tips and reports the one picked", () => {
    expect(TIP_CHOICES.map(tipLabel)).toEqual(["No tip", "$0.50", "$1", "$2", "$3"]);
    const onChange = vi.fn();
    render(<TipPicker value={0} onChange={onChange} />);
    expect(screen.getByRole("button", { name: "No tip" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "$2" }));
    expect(onChange).toHaveBeenCalledWith(200);
  });

  it("sends the code in capitals and shows why one was refused", () => {
    const onApply = vi.fn();
    const { rerender } = render(<PromoField applied={null} onApply={onApply} onRemove={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Promo code"), { target: { value: " welcome5 " } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply).toHaveBeenCalledWith("WELCOME5");
    rerender(
      <PromoField applied={null} error="That code has expired." onApply={onApply} onRemove={vi.fn()} />,
    );
    expect(screen.getByRole("alert").textContent).toBe("That code has expired.");
  });

  it("shows an applied code with its saving and lets it be removed", () => {
    const onRemove = vi.fn();
    render(<PromoField applied="WELCOME5" saving="$5.00" onApply={vi.fn()} onRemove={onRemove} />);
    expect(screen.getByRole("status").textContent).toContain("WELCOME5 applied · saves $5.00");
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(onRemove).toHaveBeenCalled();
  });
});

describe("rating an order", () => {
  it("posts the business and rider stars with the review", async () => {
    command.mockResolvedValue({ rating: {} });
    const onRated = vi.fn();
    render(
      <RateOrderDialog
        order={{ id: "o1", restaurantName: "Mama Kitchen", assignedDriverId: "r1", diningMode: "delivery" }}
        onClose={vi.fn()}
        onRated={onRated}
      />,
    );
    const send = screen.getByRole("button", { name: "Send rating" }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    fireEvent.click(screen.getByRole("radio", { name: "Mama Kitchen: 5 stars" }));
    fireEvent.click(screen.getByRole("radio", { name: "Your rider (optional): 4 stars" }));
    fireEvent.change(screen.getByLabelText("Your review (optional)"), { target: { value: " Hot and fast " } });
    fireEvent.click(send);
    await waitFor(() => expect(onRated).toHaveBeenCalledWith(5));
    expect(command).toHaveBeenCalledWith("/v1/orders/o1/rating", {
      merchantStars: 5,
      merchantComment: "Hot and fast",
      riderStars: 4,
    });
  });

  it("has no rider stars for pickup and shows a refusal", async () => {
    command.mockRejectedValue(Object.assign(new Error("Ratings close 30 days after an order."), { code: "RATING_CLOSED" }));
    render(
      <RateOrderDialog order={{ id: "o2", restaurantName: "Shop", diningMode: "pickup" }} onClose={vi.fn()} onRated={vi.fn()} />,
    );
    expect(screen.queryByRole("radiogroup", { name: "Your rider (optional)" })).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "Shop: 3 stars" }));
    fireEvent.click(screen.getByRole("button", { name: "Send rating" }));
    expect(await screen.findByText(/30 days/)).toBeTruthy();
  });

  it("offers a rating only on recent completed orders not yet rated", () => {
    const now = Date.parse("2026-12-04T12:00:00Z");
    const recent = "2026-12-01T12:00:00Z";
    expect(canRate({ status: "completed", updatedAt: recent }, now)).toBe(true);
    expect(canRate({ status: "completed", updatedAt: recent, rating: { merchantStars: 4 } }, now)).toBe(false);
    expect(canRate({ status: "preparing", updatedAt: recent }, now)).toBe(false);
    expect(canRate({ status: "completed", updatedAt: "2026-10-01T12:00:00Z" }, now)).toBe(false);
  });
});
