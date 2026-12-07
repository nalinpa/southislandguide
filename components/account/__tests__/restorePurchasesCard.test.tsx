// Restore Purchases on the Account tab, ported from rotorua-guide: what it says for each way a restore can end.
jest.mock("@/lib/iap/PurchaseProvider", () => ({
  UID_MISMATCH_MESSAGE: "This purchase is linked to another account.",
  usePurchaseContext: () => ({ restore: mockRestore }),
}));
jest.mock("@sentry/react-native", () => ({ captureException: jest.fn() }));

const mockRestore = jest.fn();

import React from "react";
import { StyleSheet } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import * as Sentry from "@sentry/react-native";

import { RestorePurchasesCard } from "@/components/account/RestorePurchasesCard";

const outcome = (over: object) => ({ restored: 0, failed: 0, mismatch: false, ...over });

async function restoring() {
  const view = await render(<RestorePurchasesCard />);
  await fireEvent.press(view.getByRole("button", { name: "Restore Purchases" }));
  return view;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockRestore.mockResolvedValue(outcome({}));
});

it("says what restoring is for, in premium's name", async () => {
  const view = await render(<RestorePurchasesCard />);

  expect(view.getByText("Purchases")).toBeTruthy();
  expect(view.getByText("Already bought Premium? Restore it here.")).toBeTruthy();
  expect(view.queryByText(/full guide/i)).toBeNull();
});

it.each([
  ["one purchase came back", outcome({ restored: 1 }), "Restored 1 purchase."],
  ["more than one did", outcome({ restored: 2 }), "Restored 2 purchases."],
  // Not "Nothing to restore.": a purchase made on the website has just come in with the same tap (final review M2).
  ["there was nothing, rather than a failure", outcome({}), "Your purchases are up to date."],
  ["it's another account's", outcome({ restored: 1, mismatch: true }), "This purchase is linked to another account."],
  ["it failed", outcome({ failed: 1 }), "Couldn’t restore your purchases. Try again."],
])("says so when %s", async (_label, result, words) => {
  mockRestore.mockResolvedValue(result);

  expect((await restoring()).getByText(words)).toBeTruthy();
});

it("says so when the store can't be reached, and reports it", async () => {
  mockRestore.mockRejectedValue(new Error("StoreKit unavailable"));
  const view = await restoring();

  expect(view.getByText("Couldn’t restore your purchases. Try again.")).toBeTruthy();
  expect(Sentry.captureException).toHaveBeenCalled();
});

it("can't be pressed again while it's restoring, and can once it's done", async () => {
  let done!: (value: object) => void;
  mockRestore.mockReturnValue(new Promise((resolve) => (done = resolve)));
  const view = await render(<RestorePurchasesCard />);
  const pressed = fireEvent.press(view.getByRole("button", { name: "Restore Purchases" }));

  const busy = await view.findByRole("button", { name: "Restoring…" });
  expect(busy).toBeDisabled();
  await fireEvent.press(busy);
  expect(mockRestore).toHaveBeenCalledTimes(1);

  await act(async () => done(outcome({})));
  await pressed;
  expect(view.getByRole("button", { name: "Restore Purchases" })).toBeEnabled();
});

// The card's neighbours' 44-point button (OfflineMapCard), not Rotorua's small one.
it("has the Account tab's full-width button", async () => {
  const view = await render(<RestorePurchasesCard />);

  expect(StyleSheet.flatten(view.getByRole("button", { name: "Restore Purchases" }).props.style)).toMatchObject({
    alignSelf: "stretch",
    height: 44,
  });
});
