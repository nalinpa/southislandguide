// The paywall as a page (Task 11: docs/plans/1.7-app-flow.md; Part A of .superpowers/sdd/1.7-build/task-pages-brief.md,
// updated to the website's paywall round 4): when something is sold, a page over the whole screen with its close X
// fixed at the top, what's included in the part that scrolls, and the bar fixed under it. Paid and not used, and can't
// check, stay the short card. What only a phone can show (the safe areas inside a Modal, the fold, the real text sizes)
// is in the task's report.
jest.mock("@/lib/uiKit", () => require("@/test/uiKitMock"));
jest.mock("@/lib/analytics", () => ({ logEvent: jest.fn() }));
const mockPurchase = {
  prices: {} as Record<string, string>,
  purchasingProductId: null as string | null,
  pendingProductId: null as string | null,
  error: null as { productId: string; message: string } | null,
};
jest.mock("@/lib/iap/PurchaseProvider", () => ({ usePurchaseContext: () => mockPurchase }));
// What the account owns, which the page reads itself (Task S): loading holds its button.
const mockGate = { loading: false };
jest.mock("@/lib/hooks/useEntitlementGate", () => ({ useEntitlementGate: () => mockGate }));
jest.mock("@/lib/providers/SessionProvider", () => ({ useSession: () => ({ session: { status: "authed", uid: "uid-1" } }) }));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: (props: any) => require("react").createElement(require("react-native").View, props),
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
// The pictures as plain views carrying their colours, so those can be looked at.
jest.mock("react-native-svg", () => {
  const React = require("react");
  const { View } = require("react-native");
  const part =
    (kind: string) =>
    ({ children, fill, stroke, fillOpacity }: any) =>
      React.createElement(View, { testID: `svg-${kind}`, fill, stroke, fillOpacity }, children);
  return { __esModule: true, default: part("svg"), Svg: part("svg"), Path: part("path"), Circle: part("circle"), Rect: part("rect") };
});
jest.mock("expo-image", () => {
  const React = require("react");
  const { View } = require("react-native");
  const Image = (props: any) => React.createElement(View, props);
  Image.prefetch = () => Promise.resolve(true);
  return { Image };
});
jest.mock("expo-linear-gradient", () => {
  const React = require("react");
  const { View } = require("react-native");
  return { LinearGradient: (p: any) => React.createElement(View, p) };
});

import React from "react";
import { AccessibilityInfo, StatusBar, StyleSheet, Text } from "react-native";
import { fireEvent, render, within } from "@testing-library/react-native";

import { PremiumFeatureModal } from "@/components/itinerary/PremiumFeatureModal";
import { IncludedIcon } from "@/components/itinerary/IncludedIcon";
import { PurchasePendingBanner } from "@/components/purchase/PurchasePendingBanner";
import { PREMIUM_PRODUCT_ID, TRIP_PREMIUM_PRODUCT_ID, TRIP_PRODUCT_ID } from "@/lib/constants/commerce";
import { includedIn } from "@/lib/constants/paywall";
import { tokens } from "@/lib/ui/tokens";
import { logEvent } from "@/lib/analytics";
import { outline, unnamed } from "@/test/a11y";

const handlers = { onClose: jest.fn(), onBuy: jest.fn(), onRetry: jest.fn() };
// The map's paywall: Premium, its own title and line, and nothing in the builder's slots.
const MAP = { from: "map" as const, title: "Planning trips is a Premium feature", message: "Unlock Premium to add places and plan your trip." };
// The builder's: the bundle, its own words, and its trip and the rest of its page in the slots.
const BUILDER = {
  from: "builder" as const,
  productId: TRIP_PREMIUM_PRODUCT_ID,
  title: "Unlock this trip",
  buyLabel: "Unlock this trip",
  message: "Pay once and your trip is saved to Trips, ready to change.",
  trip: <Text>The trip's card</Text>,
  more: <Text>Its days and the questions</Text>,
};
const draw = (over: object = {}) => <PremiumFeatureModal visible {...MAP} {...handlers} {...over} />;
const open = (over: object = {}) => render(draw(over));
// The Modal itself (the preset draws it as a host "Modal").
const modalOf = (view: any) => view.container.queryAll((n: any) => n.type === "Modal")[0];
const isPage = (view: any) => view.queryByTestId("paywall-bar") !== null;
const style = (node: any) => StyleSheet.flatten(node.props.style) ?? {};
const FINISHING = "Finishing your purchase — this can take a moment.";
// Every line of words in a part, with the cap on its size (the kit's stand-in button wraps its label in a Text of its
// own: only Texts with words of their own count).
const capsIn = (node: any) =>
  node
    .queryAll((n: any) => n.type === "Text" && [n.props.children].flat().some((c: unknown) => typeof c === "string"))
    .map((t: any) => [[t.props.children].flat().join(""), t.props.maxFontSizeMultiplier]);

beforeEach(() => {
  jest.clearAllMocks();
  Object.assign(mockPurchase, { prices: {}, purchasingProductId: null, pendingProductId: null, error: null });
  mockGate.loading = false;
});

describe("page or card", () => {
  it.each([
    ["Premium, from the map", {}, {}],
    ["the bundle, from the builder", BUILDER, {}],
    ["a trip alone, from the builder", { ...BUILDER, productId: TRIP_PRODUCT_ID }, {}],
    ["Premium, its purchase under way", {}, { purchasingProductId: PREMIUM_PRODUCT_ID }],
    ["Premium, waiting on the server", {}, { pendingProductId: PREMIUM_PRODUCT_ID }],
    ["Premium, with the provider's message", {}, { error: { productId: PREMIUM_PRODUCT_ID, message: "linked to another account" } }],
  ])("sells %s on a page over the whole screen, in the page's colour", async (_n, over, purchase) => {
    Object.assign(mockPurchase, purchase);
    const view = await open(over);

    expect(isPage(view)).toBe(true);
    expect(style(view.getByTestId("paywall-page"))).toMatchObject({ flex: 1, backgroundColor: tokens.colors.page });
    expect(view.getByTestId("paywall-scroll")).toBeTruthy();
    // the Modal stays see-through: the page is drawn inside it (A-1)
    expect(modalOf(view).props.transparent).toBe(true);
  });

  it.each([
    ["a paid trip not used yet", { ...BUILDER, paid: true, message: "You've paid for a trip that isn't saved yet. Unlock this one at no charge." }],
    ["can't check", { unverified: true }],
  ])("keeps %s the short card, as today", async (_n, over) => {
    const view = await open(over);

    expect(isPage(view)).toBe(false);
    expect(view.queryByTestId("paywall-page")).toBeNull();
    expect(view.getByTestId("paywall")).toBeTruthy();
    // nothing of the page: no trip, no list, no one-payment line, no Not now
    for (const words of ["The trip's card", "Its days and the questions", "What's included", "One payment. No subscription.", "Not now"]) {
      expect(view.queryByText(words)).toBeNull();
    }
  });

  it("goes from card to page and back while open, without closing or losing the purchase under way", async () => {
    mockPurchase.pendingProductId = TRIP_PREMIUM_PRODUCT_ID;
    const view = await open({ ...BUILDER, unverified: true });
    const modal = () => modalOf(view).props;
    expect([isPage(view), modal().visible, modal().transparent]).toEqual([false, true, true]);

    await view.rerender(draw(BUILDER));
    expect([isPage(view), modal().visible, modal().transparent]).toEqual([true, true, true]);
    expect(within(view.getByTestId("paywall-bar")).getByText(FINISHING)).toBeTruthy();

    await view.rerender(draw({ ...BUILDER, paid: true }));
    expect([isPage(view), modal().visible, modal().transparent]).toEqual([false, true, true]);
    expect(handlers.onClose).not.toHaveBeenCalled();
  });

  // A-3: the short card's spacing as it was before the page (the paused draft had lost its 12 pt gaps).
  it("draws the short card with today's spacing", async () => {
    const view = await open({ unverified: true });
    const card = view.getByTestId("paywall");

    expect(style(card)).toMatchObject({ margin: tokens.space.md, marginBottom: 40 });
    expect(style(card.children[0] as any)).toMatchObject({ alignItems: "center", padding: tokens.space.lg, paddingTop: tokens.space.xl });
    expect(style(view.getByRole("button", { name: "Close" }))).toMatchObject({ position: "absolute", top: 12, right: 12 });
  });
});

describe("the page", () => {
  it("has its round X fixed at the top and its bar fixed at the foot, both outside the part that scrolls", async () => {
    const view = await open();
    const scroll = within(view.getByTestId("paywall-scroll"));
    const close = view.getByRole("button", { name: "Close" });

    expect(within(view.getByTestId("paywall-top")).getByRole("button", { name: "Close" })).toBe(close);
    expect(scroll.queryByRole("button", { name: "Close" })).toBeNull();
    expect(scroll.queryByTestId("paywall-bar")).toBeNull();
    expect(scroll.queryByText("Not now")).toBeNull();

    await fireEvent.press(close);
    await fireEvent.press(view.getByRole("button", { name: "Not now" }));
    expect(handlers.onClose).toHaveBeenCalledTimes(2);
    expect(handlers.onBuy).not.toHaveBeenCalled();
  });

  // The website's order (quiz.js showPrice), less what section 2 leaves out: the title, their trip, the line, What's
  // included with the offer's note and its list, then the builder's days and questions; the bar: the provider's
  // message, the button with the App Store's price, One payment, Not now.
  it("reads in the website's order, for the builder", async () => {
    mockPurchase.prices = { [TRIP_PREMIUM_PRODUCT_ID]: "$25.00" };
    mockPurchase.error = { productId: TRIP_PREMIUM_PRODUCT_ID, message: "linked to another account" };
    const view = await open(BUILDER);
    const items = includedIn(TRIP_PREMIUM_PRODUCT_ID).map(({ name, line }) => `paywall > paywall-scroll > paywall-included > line "${name}. ${line}"`);

    expect(outline(view.getByTestId("paywall") as never).split("\n")).toEqual([
      'paywall > paywall-top > button "Close"',
      'paywall > paywall-scroll > header "Unlock this trip"',
      `paywall > paywall-scroll > line "The trip's card"`,
      'paywall > paywall-scroll > line "Pay once and your trip is saved to Trips, ready to change."',
      `paywall > paywall-scroll > header "What's included"`,
      'paywall > paywall-scroll > line "You also get all of this:"',
      ...items,
      'paywall > paywall-scroll > line "Its days and the questions"',
      'paywall > paywall-bar > paywall-column > paywall-message > line "linked to another account"',
      'paywall > paywall-bar > paywall-column > button "Unlock for $25.00"',
      'paywall > paywall-bar > paywall-column > line "One payment. No subscription."',
      'paywall > paywall-bar > paywall-column > button "Not now"',
    ]);
  });

  // Each offer's note leads into its list only under a trip (the builder's page; ruling R32): the trip alone's, the
  // bundle's; Premium from another caller has no lead-in, as the draft had none.
  it("says each offer's note under the builder's trip, and none for another caller", async () => {
    const alone = await open({ ...BUILDER, productId: TRIP_PRODUCT_ID });
    expect(alone.getByText("Your account has Premium already, so you pay for this trip only.")).toBeTruthy();
    expect(within(alone.getByTestId("paywall-included")).getAllByText(/./).map((t) => t.props.children)).toEqual([
      "Your custom trip",
      "Built from your answers, saved to Trips, yours to change.",
    ]);
    await alone.unmount();

    const bundle = await open(BUILDER);
    expect(bundle.getByText("You also get all of this:")).toBeTruthy();
    await bundle.unmount();

    const premium = await open();
    expect(premium.queryByText("You also get all of this:")).toBeNull();
    expect(premium.queryByText(/Your account has Premium already/)).toBeNull();
    expect(premium.queryByText("Your custom trip")).toBeNull();
    expect(premium.getByText("Every place on the map")).toBeTruthy();
  });

  // The other callers (map, place, saved trip, New Trip) give no trip and nothing more: nothing of the builder's shows,
  // and no lead-in to the list.
  it("draws nothing of the builder's for another caller", async () => {
    const view = await open();
    const words = capsIn(view.getByTestId("paywall-scroll")).map(([w]: [string]) => w);

    expect(words.slice(0, 3)).toEqual(["Planning trips is a Premium feature", "Unlock Premium to add places and plan your trip.", "What's included"]);
    expect(words.slice(3)).toEqual(includedIn(PREMIUM_PRODUCT_ID).flatMap(({ name, line }) => [name, line]));
  });

  // Ruling R32 (A-7: the price label stays as it is): "Unlock for {price}" is the builder's trip page's alone.
  it("buys only from its button: on the builder's page Unlock for the App Store's price, or the plain label before the store answers", async () => {
    const view = await open(BUILDER);
    await fireEvent.press(view.getByRole("button", { name: "Unlock this trip" }));
    expect(handlers.onBuy).toHaveBeenCalledTimes(1);

    mockPurchase.prices = { [TRIP_PREMIUM_PRODUCT_ID]: "NZ$39.99", [PREMIUM_PRODUCT_ID]: "NZ$24.99" };
    await view.rerender(draw(BUILDER));
    await fireEvent.press(view.getByRole("button", { name: "Unlock for NZ$39.99" }));
    expect(handlers.onBuy).toHaveBeenCalledTimes(2);
    expect(handlers.onClose).not.toHaveBeenCalled();
  });

  it("keeps another caller's button words as they were: its label, then its price", async () => {
    const view = await open();
    expect(view.getByRole("button", { name: "Unlock Trip Planning" })).toBeTruthy();

    mockPurchase.prices = { [PREMIUM_PRODUCT_ID]: "NZ$24.99" };
    await view.rerender(draw());
    await fireEvent.press(view.getByRole("button", { name: "Unlock Trip Planning · NZ$24.99" }));
    expect(view.queryByText(/Unlock for/)).toBeNull();
    expect(handlers.onBuy).toHaveBeenCalledTimes(1);
    // the builder's own product without its trip (no page of its own): its label and price as before too
    mockPurchase.prices = { [TRIP_PREMIUM_PRODUCT_ID]: "NZ$39.99" };
    await view.rerender(draw({ from: "builder", productId: TRIP_PREMIUM_PRODUCT_ID, buyLabel: "Unlock This Trip" }));
    expect(view.getByRole("button", { name: "Unlock This Trip · NZ$39.99" })).toBeTruthy();
  });

  it("shows the purchase under way in place of the button, in the bar", async () => {
    mockPurchase.purchasingProductId = TRIP_PREMIUM_PRODUCT_ID;
    const view = await open(BUILDER);
    const bar = within(view.getByTestId("paywall-bar"));

    expect(bar.getByText(FINISHING)).toBeTruthy();
    expect(bar.queryByRole("button", { name: /^Unlock/ })).toBeNull();
    expect(bar.getByText("One payment. No subscription.")).toBeTruthy();
    expect(bar.getByRole("button", { name: "Not now" })).toBeTruthy();
  });

  // A-4: the bar's words stop growing at 1.35 times, so a large text size leaves the list room; the title, the line and
  // the list grow fully.
  it("caps every word in the bar at 1.35 times and nothing in the part that scrolls", async () => {
    mockPurchase.error = { productId: TRIP_PREMIUM_PRODUCT_ID, message: "linked to another account" };
    const view = await open(BUILDER);
    const bar = capsIn(view.getByTestId("paywall-bar"));
    expect(bar.map(([w]: [string]) => w)).toEqual(["linked to another account", "Unlock this trip", "One payment. No subscription.", "Not now"]);
    expect(bar.every(([, cap]: [string, number]) => cap === 1.35)).toBe(true);
    expect(capsIn(view.getByTestId("paywall-scroll")).filter(([, cap]: [string, number]) => cap !== undefined)).toEqual([]);

    mockPurchase.error = null;
    mockPurchase.pendingProductId = TRIP_PREMIUM_PRODUCT_ID;
    await view.rerender(draw(BUILDER));
    expect(capsIn(view.getByTestId("paywall-bar"))).toEqual([
      [FINISHING, 1.35],
      ["One payment. No subscription.", 1.35],
      ["Not now", 1.35],
    ]);
  });

  // A capped label is drawn in place of the kit's own: the same size, weight and colour (the main button's white, the
  // same in light and dark), and the kit button's dimming when it's off still covers it.
  it("draws its capped label as the kit button draws its own", async () => {
    const view = await open(BUILDER);
    const label = within(view.getByTestId("paywall-bar")).getByText("Unlock this trip");

    expect(style(label)).toEqual({ fontSize: 18, fontWeight: "800", textAlign: "center", color: tokens.button.primary.text });
    expect(label.props.maxFontSizeMultiplier).toBe(1.35);
  });

  // Task S: while what the account owns is being checked, the button is held as the builder's trip page holds its own
  // (the kit's "Loading…", dimmed), in the same capped label; VoiceOver reads it dimmed, and the rest of the bar is as it was.
  it("holds its button while what the account owns is being checked, in the same label", async () => {
    mockPurchase.prices = { [TRIP_PREMIUM_PRODUCT_ID]: "$25.00" };
    mockGate.loading = true;
    const view = await open(BUILDER);
    const label = within(view.getByTestId("paywall-bar")).getByText("Loading…");

    expect(style(label)).toEqual({ fontSize: 18, fontWeight: "800", textAlign: "center", color: tokens.button.primary.text });
    expect(label.props.maxFontSizeMultiplier).toBe(1.35);
    expect(outline(view.getByTestId("paywall-bar") as never).split("\n")).toEqual([
      'paywall-bar > paywall-column > button "Loading…" disabled',
      'paywall-bar > paywall-column > line "One payment. No subscription."',
      'paywall-bar > paywall-column > button "Not now"',
    ]);
    expect(unnamed(view.getByTestId("paywall") as never)).toEqual([]);
  });

  // A store error has no length limit: the whole of it in its own box, which scrolls; the button stays on screen.
  it.each([
    // the app's own longest (PurchaseProvider's UID_MISMATCH_MESSAGE, as of Task 11)
    [
      "the longest of the provider's own",
      "This purchase is linked to another Kiwi Guide account, or one that's been deleted. Sign in with that account, or email info@blacksandsdigital.nz and we'll move it to this one.",
    ],
    ["a 1,000-character one", "The App Store said no. ".repeat(44).slice(0, 1000)],
  ])("keeps %s in its own scrolling box, with the button still in the bar", async (_n, long) => {
    expect(long.length).toBeGreaterThan(170);
    mockPurchase.error = { productId: PREMIUM_PRODUCT_ID, message: long };
    const view = await open();
    const box = view.getByTestId("paywall-message");

    expect(within(box).getByText(long)).toBeTruthy();
    expect(box.type).toBe("RCTScrollView");
    expect(style(box)).toMatchObject({ maxHeight: 72, flexGrow: 0 });
    expect(within(view.getByTestId("paywall-bar")).getByRole("button", { name: "Unlock Trip Planning" })).toBeTruthy();
  });

  it("is for VoiceOver a page of its own: every button named, its headings, each item read as its name then its line", async () => {
    const view = await open(BUILDER);
    const page = view.getByTestId("paywall");

    expect(page.props.accessibilityViewIsModal).toBe(true);
    expect(unnamed(page as never)).toEqual([]);
    expect(view.getByRole("header", { name: "Unlock this trip" })).toBeTruthy();
    expect(view.getByRole("header", { name: "What's included" })).toBeTruthy();
    for (const { name, line } of includedIn(TRIP_PREMIUM_PRODUCT_ID)) expect(view.getByLabelText(`${name}. ${line}`)).toBeTruthy();
  });

  // Open point 3: the place page's clock is white; the page's own is the phone's default (dark words on the light
  // page, light on the dark), on RN's stack of status bar settings while the page is up, and off it after. The short card
  // leaves it as it is.
  it("sets the clock's colour for itself, and the short card doesn't", async () => {
    const push = jest.spyOn(StatusBar, "pushStackEntry");
    const pop = jest.spyOn(StatusBar, "popStackEntry");
    const view = await open({ unverified: true });
    expect(push).not.toHaveBeenCalled();

    await view.rerender(draw());
    expect(push).toHaveBeenCalledTimes(1);
    expect(push.mock.calls[0][0]).toMatchObject({ barStyle: "default" });
    await view.rerender(draw({ visible: false }));
    expect(pop).toHaveBeenCalledTimes(1);
    push.mockRestore();
    pop.mockRestore();
  });

  it("keeps clear of the clock and the home indicator, and on a wide screen keeps its words in a centred column up to 520", async () => {
    const columns = (view: any) => [
      style(view.getByTestId("paywall-top")),
      StyleSheet.flatten(view.getByTestId("paywall-scroll").props.contentContainerStyle),
      style(view.getByTestId("paywall-column")),
    ];
    const phone = await open();
    const safe = phone.getByTestId("paywall-page");
    expect(safe.props.edges).toEqual({ top: "maximum", bottom: "additive", left: "additive", right: "additive" });
    expect(style(safe).paddingTop).toBe(0);
    for (const c of columns(phone)) expect(c).toMatchObject({ width: "100%", maxWidth: 520, alignSelf: "center", paddingHorizontal: 20 });
    await phone.unmount();

    for (const window of [{ width: 669, height: 951 }, { width: 951, height: 669 }]) {
      require("@blacksands/ui").__setWide(true, window);
      const wide = await open();
      // sideways there is no clock inset: 32 at least from the top, as every wide screen keeps (lib/ui/wideTop)
      expect(style(wide.getByTestId("paywall-page"))).toMatchObject({ flex: 1, paddingTop: 32 });
      for (const c of columns(wide)) expect(c).toMatchObject({ width: "100%", maxWidth: 520, alignSelf: "center" });
      await wide.unmount();
    }
  });
});

// The website's error line is an alert (role="alert"); iOS has no live region, so each new message for this product is
// said aloud once, as it comes.
describe("the message, to VoiceOver", () => {
  it("says each new message once, and nothing with none or for another product", async () => {
    const say = AccessibilityInfo.announceForAccessibility as jest.Mock;
    say.mockClear();
    const view = await open();
    expect(say).not.toHaveBeenCalled();

    mockPurchase.error = { productId: TRIP_PRODUCT_ID, message: "another product's" };
    await view.rerender(draw());
    expect(say).not.toHaveBeenCalled();

    mockPurchase.error = { productId: PREMIUM_PRODUCT_ID, message: "linked to another account" };
    await view.rerender(draw());
    await view.rerender(draw({ title: "Redrawn" }));
    expect(say.mock.calls).toEqual([["linked to another account"]]);

    mockPurchase.error = { productId: PREMIUM_PRODUCT_ID, message: "Couldn't start purchase. Please try again." };
    await view.rerender(draw());
    expect(say.mock.calls).toEqual([["linked to another account"], ["Couldn't start purchase. Please try again."]]);

    // shut, nothing is said
    mockPurchase.error = { productId: PREMIUM_PRODUCT_ID, message: "while shut" };
    await view.rerender(draw({ visible: false }));
    expect(say).toHaveBeenCalledTimes(2);
  });
});

describe("paywall_shown", () => {
  it("is logged once each time the paywall opens selling, and never for the short card", async () => {
    const view = await open({ unverified: true });
    expect(logEvent).not.toHaveBeenCalled();

    await view.rerender(draw());
    await view.rerender(draw({ unverified: true }));
    await view.rerender(draw());
    expect(logEvent).toHaveBeenCalledTimes(1);
    expect(logEvent).toHaveBeenCalledWith("paywall_shown", { from: "map", product: PREMIUM_PRODUCT_ID });

    await view.rerender(draw({ visible: false }));
    await view.rerender(draw({ paid: true }));
    expect(logEvent).toHaveBeenCalledTimes(1);
    await view.rerender(draw({ visible: false }));
    await view.rerender(draw());
    expect(logEvent).toHaveBeenCalledTimes(2);
  });
});

describe("IncludedIcon", () => {
  const NAMES = includedIn(TRIP_PREMIUM_PRODUCT_ID).map((i) => i.name);
  // What the website's pictures are drawn in: its yellow and white parts white, its red and teal parts the tile's teal.
  const COLOURS = new Set([undefined, "none", "#FFFFFF", tokens.colors.accent]);

  it.each(NAMES)("draws %s in white and the tile's teal only, on a teal tile", async (name) => {
    const view = await render(<IncludedIcon name={name} />);
    const parts = view.container.queryAll((n: any) => /^svg-(path|circle|rect)$/.test(n.props.testID ?? "") && typeof n.type === "string");

    expect(parts.length).toBeGreaterThan(1);
    expect(parts.filter((p: any) => !COLOURS.has(p.props.fill) || !COLOURS.has(p.props.stroke))).toEqual([]);
    expect(parts.some((p: any) => p.props.fill === "#FFFFFF" || p.props.stroke === "#FFFFFF")).toBe(true);
    expect(style(view.getByTestId("included-icon"))).toMatchObject({ width: 40, height: 40, borderRadius: 12, backgroundColor: tokens.colors.accent });
  });

  it("draws each of the six differently, and nothing for a name it doesn't know", async () => {
    const drawn = [];
    for (const name of NAMES) drawn.push(JSON.stringify((await render(<IncludedIcon name={name} />)).toJSON()));
    expect(new Set(drawn).size).toBe(6);
    const none = await render(<IncludedIcon name="Something else" />);
    expect(none.container.queryAll((n: any) => /^svg-(path|circle|rect)$/.test(n.props.testID ?? ""))).toEqual([]);
  });
});

// A-4's one opt-in: the paywall's bar caps the banner's words; every other caller draws it as before.
it("PurchasePendingBanner caps its words only when asked", async () => {
  const plain = await render(<PurchasePendingBanner />);
  expect(plain.getByText(FINISHING).props.maxFontSizeMultiplier).toBeUndefined();
  const capped = await render(<PurchasePendingBanner maxFontSizeMultiplier={1.35} />);
  expect(capped.getByText(FINISHING).props.maxFontSizeMultiplier).toBe(1.35);
});
