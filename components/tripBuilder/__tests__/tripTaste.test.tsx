// The taste of a built trip (docs/plans/1.7-design.md, decision 3 and calls 1 and 2): the guest's locked trip view
// (TripOverview locked, with GuestDayView beside it on a wide screen), a tap anywhere on it asking to unlock, scrolling
// free, and a fixed Unlock This Trip button with the App Store's price.
jest.mock("@/lib/uiKit", () => {
  const base = require("@/test/uiKitMock");
  const React = require("react");
  const { Text, TouchableOpacity } = require("react-native");
  return {
    ...base,
    components: {
      ...base.components,
      // A stop on the day side: a tap is its onEdit, as the real block's.
      TimelineBlock: ({ item, onEdit }: any) =>
        React.createElement(TouchableOpacity, { testID: "stop-" + item.siteId, onPress: () => onEdit(item) }, React.createElement(Text, null, "Stop: " + item.siteName)),
      TransitBlock: () => null,
    },
  };
});
jest.mock("@/components/itinerary/DriveBlock", () => ({ DriveBlock: () => null }));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }),
}));
jest.mock("@/lib/hooks/usePlaceLookup", () => ({
  usePlaceLookup: () => ({ places: () => undefined, list: [], ready: true, count: 0, err: "", refresh: jest.fn() }),
}));
const mockPrices: Record<string, string> = {};
jest.mock("@/lib/iap/PurchaseProvider", () => ({ usePurchaseContext: () => ({ prices: mockPrices }) }));
const mockRouter = { push: jest.fn() };
jest.mock("expo-router", () => ({
  get router() {
    return mockRouter;
  },
}));

import React from "react";
import { fireEvent, render, within } from "@testing-library/react-native";

import { TripTaste } from "@/components/tripBuilder/TripTaste";
import { PREMIUM_PRODUCT_ID, TRIP_PREMIUM_PRODUCT_ID, TRIP_PRODUCT_ID } from "@/lib/constants/commerce";
import { ITINERARY_TEMPLATES } from "@/lib/itineraryTemplates";
import type { QuizTrip } from "@/lib/tripBuilder/quizTrips";

const ui = () => require("@blacksands/ui");
// A built trip of four days, made of a suggested trip's stops.
const sample = ITINERARY_TEMPLATES.find((t) => t.key === "south-island-in-7-days-from-christchurch")!;
const TRIP = {
  kind: "built",
  key: "built-christchurch-4-oneway",
  label: "South Island in 4 Days",
  start: "christchurch",
  end: "queenstown",
  missing: [],
  days: sample.days.slice(0, 4).map((d) => ({
    town: "christchurch",
    block: "x",
    items: d.items.map((i) => ({ ...i, timeLabel: "9:00 AM", durationLabel: "1h", category: [], activities: [] })),
  })),
} as unknown as QuizTrip;
const firstStop = sample.days[0].items[0].siteId;
const BUNDLE = { kind: "buy", productId: TRIP_PREMIUM_PRODUCT_ID } as const;

let onUnlock: jest.Mock;
beforeEach(() => {
  jest.clearAllMocks();
  onUnlock = jest.fn();
  for (const k of Object.keys(mockPrices)) delete mockPrices[k];
  Object.assign(mockPrices, { [TRIP_PREMIUM_PRODUCT_ID]: "$25.00", [TRIP_PRODUCT_ID]: "$15.00", [PREMIUM_PRODUCT_ID]: "$20.00" });
});
afterEach(() => ui().__setWide(false));

const taste = (props: Partial<React.ComponentProps<typeof TripTaste>> = {}) =>
  render(<TripTaste trip={TRIP} offer={BUNDLE} onUnlock={onUnlock} {...props} />);
const days = (view: any) => view.getAllByLabelText(/, locked$/);

describe("the trip", () => {
  it("tapping a day opens the paywall; scrolling doesn't", async () => {
    const view = await taste();

    // fired inside the list, they reach the list's own handlers
    for (const name of ["scroll", "scrollBeginDrag", "scrollEndDrag", "momentumScrollEnd"]) {
      await fireEvent(view.getByText("Day 3"), name, { nativeEvent: { contentOffset: { x: 0, y: 200 } } });
    }
    expect(onUnlock).not.toHaveBeenCalled();

    await fireEvent.press(view.getByText("Day 2"));
    expect(onUnlock).toHaveBeenCalledTimes(1);
  });

  it("on a phone the days list only; on a wide screen day 1 beside it", async () => {
    const phone = await taste();
    expect(days(phone)).toHaveLength(4);
    expect(phone.getByText("South Island in 4 Days")).toBeTruthy();
    expect(phone.queryByTestId("trip-day-pane")).toBeNull();
    await phone.unmount();

    ui().__setWide(true, { width: 669, height: 951 });
    const wide = await taste();
    expect(days(wide)).toHaveLength(4);
    const pane = within(wide.getByTestId("trip-day-pane"));
    expect(within(wide.getByTestId("day-heading")).getByText("Day 1")).toBeTruthy();
    expect(pane.getByTestId("stop-" + firstStop)).toBeTruthy();
  });

  // On a wide screen the rows don't open another day beside it, as the guest's sample does: a tap asks to unlock.
  it("asks to unlock from a row, a stop and the day beside it on a wide screen, and stays on day 1", async () => {
    ui().__setWide(true, { width: 669, height: 951 });
    const view = await taste();

    await fireEvent.press(view.getByText("Day 3"));
    expect(onUnlock).toHaveBeenCalledTimes(1);
    expect(within(view.getByTestId("day-heading")).getByText("Day 1")).toBeTruthy();

    await fireEvent.press(view.getByTestId("stop-" + firstStop));
    expect(onUnlock).toHaveBeenCalledTimes(2);
    // never the place's own page
    expect(mockRouter.push).not.toHaveBeenCalled();

    await fireEvent.press(view.getByTestId("day-heading"));
    expect(onUnlock).toHaveBeenCalledTimes(3);

    // and scrolling the day doesn't
    const stop = view.getByTestId("stop-" + firstStop);
    await fireEvent(stop, "scroll", { nativeEvent: { contentOffset: { x: 0, y: 200 } } });
    await fireEvent(stop, "scrollBeginDrag", { nativeEvent: { contentOffset: { x: 0, y: 200 } } });
    expect(onUnlock).toHaveBeenCalledTimes(3);
  });
});

describe("the button", () => {
  it("reads Unlock This Trip with the store's price for what is sold, and asks to unlock", async () => {
    const view = await taste();

    await fireEvent.press(view.getByText("Unlock This Trip · $25.00"));

    expect(onUnlock).toHaveBeenCalledTimes(1);
  });

  it("names the price of the product on offer: the trip alone, or premium for a hand-checked trip", async () => {
    const alone = await taste({ offer: { kind: "buy", productId: TRIP_PRODUCT_ID } });
    expect(alone.getByText("Unlock This Trip · $15.00")).toBeTruthy();
    await alone.unmount();

    const premium = await taste({ offer: { kind: "buy", productId: PREMIUM_PRODUCT_ID } });
    expect(premium.getByText("Unlock This Trip · $20.00")).toBeTruthy();
  });

  // B6: no price for a paid trip not yet used, nor when the store hasn't given one: never one of our own.
  it("has no price for a paid trip, nor when the store hasn't answered", async () => {
    const credit = await taste({ offer: { kind: "credit" } });
    expect(credit.getByText("Unlock This Trip")).toBeTruthy();
    expect(credit.queryByText(/\$/)).toBeNull();
    await credit.unmount();

    delete mockPrices[TRIP_PREMIUM_PRODUCT_ID];
    const unpriced = await taste();
    expect(unpriced.getByText("Unlock This Trip")).toBeTruthy();
    expect(unpriced.queryByText(/\$/)).toBeNull();
  });

  it("has no price while what the account owns isn't known, and waits", async () => {
    const view = await taste({ offer: null, held: true });

    expect(view.queryByText(/\$/)).toBeNull();
    await fireEvent.press(view.getByText("Unlock This Trip"));
    expect(onUnlock).not.toHaveBeenCalled();
  });

  it("shows a purchase under way in the purchase's own words, with no button", async () => {
    const view = await taste({ busy: true });

    expect(view.getByText("Finishing your purchase — this can take a moment.")).toBeTruthy();
    expect(view.queryByText(/Unlock This Trip/)).toBeNull();
  });

  it("shows a message over the button, and Try Again in its place when there is one", async () => {
    const onRetry = jest.fn();
    const view = await taste({ message: "Your purchase is waiting for someone to approve it. It unlocks once they do.", onRetry });

    expect(view.getByText("Your purchase is waiting for someone to approve it. It unlocks once they do.")).toBeTruthy();
    expect(view.queryByText(/Unlock This Trip/)).toBeNull();
    await fireEvent.press(view.getByText("Try Again"));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onUnlock).not.toHaveBeenCalled();
  });
});
