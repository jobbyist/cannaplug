// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { add, recent } = vi.hoisted(() => ({ add: vi.fn(), recent: vi.fn() }));
vi.mock("@/lib/loyalty-desk.functions", () => ({
  addLoyaltyPointsFn: add,
  recentManualGrantsFn: recent,
}));

import { AddPointsCard } from "@/components/admin/loyalty/AddPointsCard";
import { parsePoints } from "@/components/admin/loyalty/loyalty-logic";

const flush = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
beforeEach(() => {
  add.mockReset();
  recent
    .mockReset()
    .mockResolvedValue([
      { points: 2, reason: "Earlier fix", at: "2026-12-01T10:00:00Z", by: "Thabo" },
    ]);
});
afterEach(cleanup);

describe("Add points card", () => {
  it("accepts whole points from 1 to 500 only", () => {
    expect(parsePoints("4")).toBe(4);
    expect(parsePoints("500")).toBe(500);
    for (const bad of ["", "0", "501", "-3", "2.5", "abc"]) expect(parsePoints(bad)).toBeNull();
  });

  it("needs points and a reason, sends them once with a key, and reports the new balance", async () => {
    add.mockResolvedValue({ grant_id: "g", points: 4, balance: 18 });
    const onAdded = vi.fn();
    render(
      <AddPointsCard
        customer={{ id: "11111111-1111-4111-8111-111111111111", name: "Elias Mogashoa" }}
        onAdded={onAdded}
      />,
    );
    await flush();
    expect(screen.getByText(/Earlier fix/)).toBeTruthy();
    const button = () => screen.getByRole("button", { name: /Add/ }) as HTMLButtonElement;
    expect(button().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Points"), { target: { value: "4" } });
    expect(button().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Owner request" } });
    expect(button().textContent).toBe("Add 4 points");
    fireEvent.click(button());
    await flush();
    expect(add).toHaveBeenCalledTimes(1);
    const sent = add.mock.calls[0]![0].data;
    expect(sent).toMatchObject({ points: 4, reason: "Owner request" });
    expect(sent.key).toMatch(/^add-points-/);
    expect(onAdded).toHaveBeenCalledWith("4 points added for Elias Mogashoa. New balance: 18.");
  });

  it("a failed attempt keeps the same key for the retry, so points are never added twice", async () => {
    add
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce({ grant_id: "g", points: 1, balance: 1 });
    render(
      <AddPointsCard
        customer={{ id: "11111111-1111-4111-8111-111111111111", name: "M" }}
        onAdded={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText("Points"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Retry test" } });
    fireEvent.click(screen.getByRole("button", { name: /Add 1 point/ }));
    await flush();
    expect(screen.getByRole("alert").textContent).toBe("network");
    fireEvent.click(screen.getByRole("button", { name: /Add 1 point/ }));
    await flush();
    expect(add.mock.calls[1]![0].data.key).toBe(add.mock.calls[0]![0].data.key);
  });
});
