// The premium paywall buys with itself still on screen, and shows how the purchase goes. Ported from rotorua-guide:
// closing first made every outcome invisible. StoreKit shows no sheet when the Apple ID already owns the product, and
// the 403 that follows (a purchase bound to another account) had nowhere to show.
jest.mock("@/lib/uiKit", () => require("@/test/uiKitMock"));
const mockPurchase = {
  purchasingProductId: null as string | null,
  pendingProductId: null as string | null,
  error: null as { productId: string; message: string } | null,
};
jest.mock("@/lib/iap/PurchaseProvider", () => ({ usePurchaseContext: () => mockPurchase }));
jest.mock("@/components/purchase/PurchasePendingBanner", () => ({
  PurchasePendingBanner: () =>
    require("react").createElement(require("react-native").Text, null, "Finishing your purchase"),
}));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: (props: any) => require("react").createElement(require("react-native").View, props),
}));

import React from "react";
import { fireEvent, render } from "@testing-library/react-native";

import { PremiumFeatureModal } from "@/components/itinerary/PremiumFeatureModal";
import { PREMIUM_PRODUCT_ID, TRIP_PRODUCT_ID } from "@/lib/constants/commerce";

const handlers = { onClose: jest.fn(), onBuy: jest.fn(), onRetry: jest.fn() };
const open = (over: object = {}) => render(<PremiumFeatureModal visible {...handlers} {...over} />);

beforeEach(() => {
  jest.clearAllMocks();
  mockPurchase.purchasingProductId = null;
  mockPurchase.pendingProductId = null;
  mockPurchase.error = null;
});

it("buys without closing itself", async () => {
  const view = await open();

  await fireEvent.press(view.getByText("Unlock Trip Planning"));

  expect(handlers.onBuy).toHaveBeenCalledTimes(1);
  expect(handlers.onClose).not.toHaveBeenCalled();
});

it("shows premium's failed purchase, and not another product's", async () => {
  mockPurchase.error = { productId: TRIP_PRODUCT_ID, message: "linked to another account" };
  const view = await open();
  expect(view.queryByText("linked to another account")).toBeNull();

  mockPurchase.error = { productId: PREMIUM_PRODUCT_ID, message: "linked to another account" };
  await view.rerender(<PremiumFeatureModal visible {...handlers} />);
  expect(view.getByText("linked to another account")).toBeTruthy();
});

it.each(["purchasingProductId", "pendingProductId"] as const)(
  "shows progress in place of the button while premium is the %s",
  async (state) => {
    mockPurchase[state] = PREMIUM_PRODUCT_ID;
    const view = await open();

    expect(view.getByText("Finishing your purchase")).toBeTruthy();
    expect(view.queryByText("Unlock Trip Planning")).toBeNull();
  },
);

it("checks again instead of buying while what's owned can't be checked", async () => {
  const view = await open({ unverified: true });

  await fireEvent.press(view.getByText("Try Again"));

  expect(handlers.onRetry).toHaveBeenCalledTimes(1);
  expect(handlers.onBuy).not.toHaveBeenCalled();
});
