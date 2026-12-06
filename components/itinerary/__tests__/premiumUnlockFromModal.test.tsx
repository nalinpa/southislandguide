// The premium paywall buys with itself still on screen, and shows how the purchase goes. Ported from rotorua-guide:
// closing first made every outcome invisible. StoreKit shows no sheet when the Apple ID already owns the product, and
// the 403 that follows (a purchase bound to another account) had nowhere to show.
// The kit's button held (loading) puts its own "Loading…" in place of a string label, as the real one does
// (@blacksands/ui's AppButton loadingLabel): the stand-in draws the label as given otherwise.
jest.mock("@/lib/uiKit", () => {
  const kit = require("@/test/uiKitMock");
  const AppButton = (p: any) => kit.AppButton({ ...p, children: p.loading && typeof p.children === "string" ? "Loading…" : p.children });
  return { ...kit, AppButton };
});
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
import { fireEvent, render, within } from "@testing-library/react-native";

import { PremiumFeatureModal } from "@/components/itinerary/PremiumFeatureModal";
import { PREMIUM_PRODUCT_ID, TRIP_PREMIUM_PRODUCT_ID, TRIP_PRODUCT_ID } from "@/lib/constants/commerce";
import { logEvent } from "@/lib/analytics";
import { ITINERARY_TEMPLATES } from "@/lib/itineraryTemplates";

// checking: what the account owns is being checked (the host's gate loading); not, unless a test says so.
const handlers = { onClose: jest.fn(), onBuy: jest.fn(), onRetry: jest.fn(), checking: false };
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

// Task S (owner, 2026-12-06): nothing on a paywall can be bought while what the account owns is being checked. A reload
// after a known answer (the provider's forgetOwned, after a trip's grant or a restore) is no "can't check", so the host
// says it's checking (its own gate loading) and the page holds its button, as the builder's trip page holds its own.
describe("while what the account owns is being checked", () => {
  const bar = (view: any) => within(view.getByTestId("paywall-bar"));

  it("holds the page's button: still there, saying Loading…, dimmed to VoiceOver, and a tap buys nothing", async () => {
    mockPurchase.prices = { [PREMIUM_PRODUCT_ID]: "NZ$24.99" };
    const view = await open({ checking: true });

    const held = bar(view).getByRole("button", { name: "Loading…" });
    expect(held.props.accessibilityState).toMatchObject({ disabled: true });
    expect(view.queryByText(/Unlock Trip Planning/)).toBeNull();
    await fireEvent.press(held);
    expect(handlers.onBuy).not.toHaveBeenCalled();
  });

  it("is live again once the answer is known and not owned", async () => {
    const view = await open({ checking: true });

    await view.rerender(<PremiumFeatureModal visible from="trip" {...handlers} checking={false} />);
    expect(bar(view).queryByText("Loading…")).toBeNull();
    await fireEvent.press(bar(view).getByRole("button", { name: "Unlock Trip Planning" }));
    expect(handlers.onBuy).toHaveBeenCalledTimes(1);
  });

  it("still shows a purchase under way in place of the button", async () => {
    mockPurchase.pendingProductId = PREMIUM_PRODUCT_ID;
    const view = await open({ checking: true });

    expect(bar(view).getByText("Finishing your purchase")).toBeTruthy();
    expect(view.queryByText("Loading…")).toBeNull();
  });

  it("leaves the can't-check card's Try Again live: it only looks again", async () => {
    const view = await open({ unverified: true, checking: true });

    expect(view.queryByText("Loading…")).toBeNull();
    expect(view.getByRole("button", { name: "Try Again" })).not.toBeDisabled();
    await fireEvent.press(view.getByRole("button", { name: "Try Again" }));
    expect(handlers.onRetry).toHaveBeenCalledTimes(1);
    expect(handlers.onBuy).not.toHaveBeenCalled();
  });

  // The builder's paid trip not yet used: nothing is sold, but its button spends that trip, so it waits as the page's
  // does, in the kit's own held look, and is live again once the answer is in.
  it("holds the paid card's button too, and gives it back when the answer is in", async () => {
    const paid = { paid: true, from: "builder" as const, buyLabel: "Unlock this trip" };
    const view = await open({ ...paid, checking: true });

    expect(view.queryByRole("button", { name: "Unlock this trip" })).toBeNull();
    const held = view.getByRole("button", { name: "Loading…" });
    expect(held.props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(held);
    expect(handlers.onBuy).not.toHaveBeenCalled();

    await view.rerender(<PremiumFeatureModal visible {...handlers} {...paid} checking={false} />);
    expect(view.queryByText("Loading…")).toBeNull();
    await fireEvent.press(view.getByRole("button", { name: "Unlock this trip" }));
    expect(handlers.onBuy).toHaveBeenCalledTimes(1);
  });
});

// Task P, the long paywall: what the purchase includes, in a list that scrolls, with the price fixed at the bottom.
describe("what's included", () => {
  const NAMES = [
    "Your custom trip",
    "Every place in the guide",
    "Every suggested trip",
    "Plan your own trips",
    "Change anything",
    "Every place on the map",
  ];
  const LINES = [
    "Built from your answers, saved to Trips, yours to change.",
    "The full write-up, opening hours and reviews for every place, not just Christchurch.",
    `All ${ITINERARY_TEMPLATES.length} hand-checked trips, from a day in one town to three weeks around the island.`,
    "Start from scratch or from a suggested trip, and add any place.",
    "Reorder a day, move stops between days, change how many days.",
    "See what's near you, wherever you are.",
  ];
  const ONE_PAYMENT = "One payment. No subscription.";
  // The item names on screen, in order.
  const listed = (view: any) => view.queryAllByText(new RegExp(`^(${NAMES.join("|")})$`)).map((n: any) => n.props.children);

  it.each([
    ["Premium", PREMIUM_PRODUCT_ID, [1, 2, 3, 4, 5]],
    ["the bundle", TRIP_PREMIUM_PRODUCT_ID, [0, 1, 2, 3, 4, 5]],
    ["a custom trip alone", TRIP_PRODUCT_ID, [0]],
  ])("%s lists exactly its items, each read as its name then its line, and says it's one payment", async (_n, productId, items) => {
    const view = await open({ productId });

    expect(view.getByRole("header", { name: "What's included" })).toBeTruthy();
    expect(listed(view)).toEqual(items.map((i) => NAMES[i]));
    for (const i of items) {
      const row = within(view.getByLabelText(`${NAMES[i]}. ${LINES[i]}`));
      expect(row.getByText(NAMES[i])).toBeTruthy();
      expect(row.getByText(LINES[i])).toBeTruthy();
    }
    expect(view.getByText(ONE_PAYMENT)).toBeTruthy();
  });

  it.each([
    ["a paid trip not used yet", { paid: true, productId: TRIP_PREMIUM_PRODUCT_ID }],
    ["can't check", { unverified: true }],
  ])("%s sells nothing: no list and no one-payment line", async (_n, over) => {
    const view = await open(over);

    expect(view.queryByText("What's included")).toBeNull();
    expect(listed(view)).toEqual([]);
    expect(view.queryByText(ONE_PAYMENT)).toBeNull();
  });

  it("keeps the button, the purchase message and the pending banner in the fixed bar, out of the part that scrolls", async () => {
    mockPurchase.error = { productId: PREMIUM_PRODUCT_ID, message: "linked to another account" };
    const view = await open();
    const bar = () => within(view.getByTestId("paywall-bar"));
    const scroll = () => within(view.getByTestId("paywall-scroll"));

    for (const words of ["linked to another account", "Unlock Trip Planning", ONE_PAYMENT]) {
      expect(bar().getByText(words)).toBeTruthy();
      expect(scroll().queryByText(words)).toBeNull();
    }
    // the title, the line and the list scroll
    for (const words of ["Rearranging is a Premium feature", "What's included", "Every place on the map"]) {
      expect(scroll().getByText(words)).toBeTruthy();
      expect(bar().queryByText(words)).toBeNull();
    }

    mockPurchase.pendingProductId = PREMIUM_PRODUCT_ID;
    await view.rerender(<PremiumFeatureModal visible from="trip" {...handlers} />);
    expect(bar().getByText("Finishing your purchase")).toBeTruthy();
    expect(scroll().queryByText("Finishing your purchase")).toBeNull();
  });
  // (the page's layout, the cap on the bar's words and its states: paywallPage.test.tsx)
});
