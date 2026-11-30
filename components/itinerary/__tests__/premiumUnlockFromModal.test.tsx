// The premium paywall buys with itself still on screen, and shows how the purchase goes. Ported from rotorua-guide:
// closing first made every outcome invisible. StoreKit shows no sheet when the Apple ID already owns the product, and
// the 403 that follows (a purchase bound to another account) had nowhere to show.
jest.mock("@/lib/uiKit", () => require("@/test/uiKitMock"));
jest.mock("@/lib/analytics", () => ({ logEvent: jest.fn() }));
const mockPurchase = {
  prices: {} as Record<string, string>,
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
import { logEvent } from "@/lib/analytics";

const handlers = { onClose: jest.fn(), onBuy: jest.fn(), onRetry: jest.fn() };
const open = (over: object = {}) => render(<PremiumFeatureModal visible from="trip" {...handlers} {...over} />);

beforeEach(() => {
  jest.clearAllMocks();
  mockPurchase.purchasingProductId = null;
  mockPurchase.pendingProductId = null;
  mockPurchase.error = null;
  mockPurchase.prices = {};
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
  await view.rerender(<PremiumFeatureModal visible from="trip" {...handlers} />);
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

it("the paywall button shows the store's price when known", async () => {
  mockPurchase.prices = { [PREMIUM_PRODUCT_ID]: "NZ$24.99", [TRIP_PRODUCT_ID]: "NZ$9.99" };
  const view = await open();
  expect(view.getByText("Unlock Trip Planning · NZ$24.99")).toBeTruthy();

  await view.rerender(<PremiumFeatureModal visible from="builder" productId={TRIP_PRODUCT_ID} buyLabel="Unlock This Trip" {...handlers} />);
  expect(view.getByText("Unlock This Trip · NZ$9.99")).toBeTruthy();
});

it("keeps the plain button when the store has given no price", async () => {
  const view = await open();
  expect(view.getByText("Unlock Trip Planning")).toBeTruthy();
});

describe("paywall_shown", () => {
  it("paywall_shown is logged with from and product, once each time it is shown", async () => {
    const view = await open({ visible: false, from: "map" });
    expect(logEvent).not.toHaveBeenCalled();

    await view.rerender(<PremiumFeatureModal visible from="map" {...handlers} />);
    await view.rerender(<PremiumFeatureModal visible from="map" {...handlers} title="Another" />);
    expect(logEvent).toHaveBeenCalledTimes(1);
    expect(logEvent).toHaveBeenCalledWith("paywall_shown", { from: "map", product: PREMIUM_PRODUCT_ID });

    await view.rerender(<PremiumFeatureModal visible={false} from="map" {...handlers} />);
    await view.rerender(<PremiumFeatureModal visible from="map" productId={TRIP_PRODUCT_ID} {...handlers} />);
    expect(logEvent).toHaveBeenCalledTimes(2);
    expect(logEvent).toHaveBeenLastCalledWith("paywall_shown", { from: "map", product: TRIP_PRODUCT_ID });
  });

  it("is not logged for the can't-check card, which sells nothing", async () => {
    await open({ unverified: true });
    expect(logEvent).not.toHaveBeenCalled();
  });
});

it("follows its own product's purchase state, not premium's", async () => {
  mockPurchase.purchasingProductId = PREMIUM_PRODUCT_ID;
  const view = await open({ productId: TRIP_PRODUCT_ID, buyLabel: "Unlock This Trip" });
  expect(view.getByText("Unlock This Trip")).toBeTruthy();
  expect(view.queryByText("Finishing your purchase")).toBeNull();

  mockPurchase.purchasingProductId = TRIP_PRODUCT_ID;
  await view.rerender(<PremiumFeatureModal visible from="trip" productId={TRIP_PRODUCT_ID} {...handlers} />);
  expect(view.getByText("Finishing your purchase")).toBeTruthy();
});

it("shows the went-through message while purchases can't be checked", async () => {
  mockPurchase.error = { productId: PREMIUM_PRODUCT_ID, message: "Your purchase went through." };
  const view = await open({ unverified: true });
  expect(view.getByText("Your purchase went through.")).toBeTruthy();
  expect(view.getByText("Try Again")).toBeTruthy();
});
