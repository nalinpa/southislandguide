// The trip quiz in dark (stage 8 of docs/plans/app-trip-builder.md). Tests read a paired colour as its light side
// (test/lightColors.js); here every pair is read as its dark side, as a phone set to dark draws it, and the light
// sides are kept. No part of any step may still wear a colour only light mode has, but what is on a photo or on a
// fill made for white words: those are the same in light and dark.

// The kit, with the engine's real sign-in form (the account step's), so its colours are looked at too. The engine bundle
// loads moti, FlashList, maps and svg for its other components: stubbed as the login screen's tests stub them.
jest.mock("@/lib/uiKit", () => {
  const kit = require("@/test/uiKitMock");
  const { createAuthPanel } = require("@blacksands/components");
  const { formTokens, tokens: t } = require("@/lib/ui/tokens");
  const React = require("react");
  const { View } = require("react-native");
  // The main button on its orange, as the kit draws it: a label drawn for it (the paywall's, capped) is white on that.
  const AppButton = (p: any) =>
    React.createElement(View, { style: { backgroundColor: (p.variant ?? "primary") === "primary" ? t.button.primary.bg : undefined } }, kit.AppButton(p));
  return { ...kit, AppButton, AuthPanel: createAuthPanel(formTokens, kit) };
});
jest.mock("moti", () => {
  const { View } = require("react-native");
  return { MotiView: View, AnimatePresence: ({ children }: any) => children };
});
jest.mock("@shopify/flash-list", () => {
  const { View } = require("react-native");
  return { FlashList: View };
});
jest.mock("react-native-maps", () => {
  const { View } = require("react-native");
  return { __esModule: true, default: View, Marker: View, Circle: View, Polyline: View };
});
jest.mock("react-native-svg", () => {
  const { View } = require("react-native");
  return { __esModule: true, default: View, Svg: View, Path: View, Circle: View, G: View, Text: View, Defs: View, RadialGradient: View, Stop: View, Rect: View };
});
jest.mock("expo-haptics", () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: {} }));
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
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
  // (the paywall's page and card)
  SafeAreaView: (p: any) => require("react").createElement(require("react-native").View, p),
}));
// The paywall (1.7, Task 11): the purchase as the provider has it, as each case sets it.
const mockPurchase: Record<string, unknown> = {};
jest.mock("@/lib/iap/PurchaseProvider", () => ({ usePurchaseContext: () => mockPurchase }));
jest.mock("@/lib/analytics", () => ({ logEvent: () => {} }));
// Icons are drawn as a plain view carrying their colours, so those are looked at too (the app's own stand-in draws
// nothing: __mocks__/lucide-react-native.js).
jest.mock("lucide-react-native", () => {
  const React = require("react");
  const { View } = require("react-native");
  return new Proxy(
    {},
    { get: (_t, name) => ({ color, stroke, fill }: any) => React.createElement(View, { testID: `icon-${String(name)}`, color, stroke, fill }) },
  );
});
// The account step: Apple and Google are their brands' own colours (their own tests); the form's state is set here,
// what it opens with (an email, the line why) or as a test says (mockForm), so each way of it is drawn.
jest.mock("@/components/auth/SocialSignInButtons", () => ({ SocialSignInButtons: () => null }));
// (the email box's words come from useEmailOptIn, which reaches Firebase as it loads)
jest.mock("@/lib/firebase", () => ({ auth: {}, db: {} }));
jest.mock("@/lib/providers/SessionProvider", () => ({ useSession: () => ({ session: { status: "guest" } }) }));
const mockForm: Record<string, unknown> = {};
jest.mock("@/lib/hooks/useAuthForm", () => ({
  useAuthForm: (mode: string, start?: { email?: string; err?: string }) => ({
    mode,
    email: start?.email ?? "",
    err: start?.err ?? null,
    password: "",
    confirm: "",
    emailOptIn: false,
    busy: false,
    notice: null,
    canSubmit: false,
    setMode() {},
    setEmail() {},
    setPassword() {},
    setConfirm() {},
    setEmailOptIn() {},
    setErr() {},
    submit() {},
    ...mockForm,
  }),
}));
// The trip page (1.7): the app's places (none here), and the day's drives (the engine's).
jest.mock("@/lib/hooks/usePlaceLookup", () => ({
  usePlaceLookup: () => ({ places: () => undefined, list: [], ready: true, count: 0, err: "", refresh: () => {} }),
}));
jest.mock("@/components/itinerary/DriveBlock", () => ({ DriveBlock: () => null }));

import React from "react";
import { StyleSheet, View } from "react-native";
import { fireEvent, render } from "@testing-library/react-native";

// Every light side and every dark side, as the colours are made.
const lights = new Set<string>();
const darks = new Set<string>();
Object.defineProperty(require("react-native"), "DynamicColorIOS", {
  configurable: true,
  value: ({ light, dark }: { light: string; dark: string }) => {
    lights.add(light);
    darks.add(dark);
    return dark;
  },
});
/* eslint-disable @typescript-eslint/no-require-imports */
const { cardLift, tokens } = require("@/lib/ui/tokens");
const Q = require("@/components/tripBuilder/QuizSteps");
const { QuizHeader } = require("@/components/tripBuilder/quizParts");
const { AccountStep } = require("@/components/tripBuilder/AccountStep");
const { TripTaste } = require("@/components/tripBuilder/TripTaste");
const { PaywallMore, PaywallTrip } = require("@/components/tripBuilder/PaywallTrip");
const { PremiumFeatureModal } = require("@/components/itinerary/PremiumFeatureModal");
const { TRIP_PREMIUM_PRODUCT_ID } = require("@/lib/constants/commerce");
const { blankQuiz } = require("@/lib/tripBuilder/quizFlow");
const { quizTrips } = require("@/lib/tripBuilder/quizTrips");
const site = require("@/lib/tripBuilder/quizLogic");
const data = require("@/assets/data/builder-data.json");
/* eslint-enable @typescript-eslint/no-require-imports */

const TODAY = new Date(2026, 10, 27);
// A long weekend's loop from Queenstown in January, every answer given (each step shows its answer picked).
const ALL = {
  ...blankQuiz(),
  start: "queenstown",
  band: "weekend",
  days: 4,
  end: "queenstown",
  season: "summer",
  month: { month: 0, year: 2027 },
  pace: "some",
  drive: 240,
  who: "couple",
  age: "30-44",
  vibes: ["nature", "relax"],
  into: ["Scenic"],
  activities: ["wine"],
  food: true,
};
const noop = () => {};

// A colour only light mode has: a light side that is no dark side too (the dark page's words are light mode's pale
// fill, so that one can't tell).
const lightOnly = () => new Set([...lights].filter((c) => !darks.has(c)));
// What carries white words in light and dark alike, so what is on it isn't looked at: a photo's dark fill, and the
// fills made for white words (tokens.ts: the red fill, which stays light's red in dark, the success and accent fills,
// the main button's orange).
const WHITE_WORDS = () =>
  new Set([tokens.colors.scrim, tokens.colors.dangerFill, tokens.colors.success, tokens.colors.accent, tokens.button.primary.bg]);
// Every colour drawn that only light mode has, with where.
function lightColours(node: any, onFill = false, found: string[] = []): string[] {
  if (!node || typeof node === "string") return found;
  if (Array.isArray(node)) {
    for (const n of node) lightColours(n, onFill, found);
    return found;
  }
  const style = (StyleSheet.flatten(node.props.style) ?? {}) as Record<string, unknown>;
  const fill = onFill || WHITE_WORDS().has(style.backgroundColor);
  if (!fill) {
    const light = lightOnly();
    for (const [key, value] of Object.entries(style)) {
      // The app's lift (tokens.ts cardLift, the pauses' card): a shadow, the same in light and dark. It shows nothing on
      // the dark page, where the card's line is its edge, so its colour is no colour drawn.
      if (key === "shadowColor" && value === cardLift.shadowColor) continue;
      if (/color$/i.test(key) && typeof value === "string" && light.has(value)) found.push(`${node.type} ${key} ${value}`);
    }
    // An icon's or a spinner's own colours, given as props rather than a style.
    for (const key of ["color", "stroke", "fill"]) {
      const value = node.props[key];
      if (typeof value === "string" && light.has(value)) found.push(`${node.type} ${node.props.testID ?? ""} ${key} ${value}`);
    }
    for (const c of node.props.colors ?? []) if (light.has(c)) found.push(`${node.type} gradient ${c}`);
  }
  for (const child of node.children ?? []) lightColours(child, fill, found);
  return found;
}

const STEPS: [string, React.ReactElement][] = [
  ["the start, every town showing", <Q.StartStep state={ALL} onAnswer={noop} open onOpen={noop} />],
  ["the length", <Q.BandStep state={ALL} onAnswer={noop} />],
  ["the days", <Q.DaysStep state={ALL} onAnswer={noop} />],
  ["the finish, every town showing", <Q.FinishStep state={ALL} onAnswer={noop} open onOpen={noop} />],
  ["the first photo break", <Q.BreakStep state={ALL} onAnswer={noop} />],
  ["the season", <Q.SeasonStep state={ALL} onAnswer={noop} />],
  ["the month", <Q.MonthStep state={ALL} onAnswer={noop} today={TODAY} />],
  // tomorrow's month (the days before it off), a trip picked that runs into the month below
  ["the calendar", <Q.DatesStep state={{ ...ALL, season: "spring", month: { month: 10, year: 2026 }, date: "2026-11-29" }} onAnswer={noop} today={TODAY} />],
  ["how active", <Q.PaceStep state={ALL} onAnswer={noop} />],
  ["the driving", <Q.DriveStep state={ALL} onAnswer={noop} />],
  ["who", <Q.WhoStep state={ALL} onAnswer={noop} />],
  ["how old", <Q.AgeStep state={ALL} onAnswer={noop} />],
  ["the vibe", <Q.VibeStep state={ALL} onAnswer={noop} />],
  ["the second photo break", <Q.Break2Step state={ALL} onAnswer={noop} today={TODAY} />],
  ["the swipe cards", <Q.IntoStep state={ALL} onAnswer={noop} deck={null} onDeck={noop} today={TODAY} />],
  ["food", <Q.FoodStep state={ALL} onAnswer={noop} />],
  ["the account step", <AccountStep state={ALL} onAnswer={noop} today={TODAY} />],
  ["the account step, signing in again with its line why", <AccountStep state={ALL} onAnswer={noop} today={TODAY} again={{ email: "kia@ora.nz" }} />],
  ["the wait", <Q.WaitStep />],
  ["a build that failed", <Q.WaitStep failed onAgain={noop} />],
  ["the top row", <QuizHeader progress={42} onBack={noop} onClose={noop} />],
];

describe("the quiz in dark", () => {
  // The check itself: the colours are dark, and light mode's words and white cards are among what it looks for.
  it("knows light mode's colours to look for", () => {
    expect(tokens.colors.bgCard).toBe("#0E2A2E");
    expect(tokens.colors.text).toBe("#EEF6F3");
    expect(lightOnly().has("#0A1F1B")).toBe(true);
    expect(lightOnly().has("#FFFFFF")).toBe(true);
  });

  // And it sees an icon's colour: a picked answer's tick, and the chevron on the rest.
  it("looks at the icons' colours", async () => {
    const view = await render(<Q.BandStep state={ALL} onAnswer={noop} />);

    expect(view.getByTestId("icon-Check").props.color).toBe(tokens.colors.selected);
    expect(view.getAllByTestId("icon-ChevronRight")[0].props.color).toBe(tokens.colors.text2);
  });

  // The trip so far under the answers (its dots too), on every question that has it.
  it.each([
    ["the length", <Q.BandStep state={ALL} onAnswer={noop} />],
    ["the days", <Q.DaysStep state={ALL} onAnswer={noop} />],
    ["the finish", <Q.FinishStep state={ALL} onAnswer={noop} />],
    ["the season", <Q.SeasonStep state={ALL} onAnswer={noop} />],
    ["the month", <Q.MonthStep state={ALL} onAnswer={noop} today={TODAY} />],
    ["how active", <Q.PaceStep state={ALL} onAnswer={noop} />],
    ["the driving", <Q.DriveStep state={ALL} onAnswer={noop} />],
    ["who", <Q.WhoStep state={ALL} onAnswer={noop} />],
    ["how old", <Q.AgeStep state={ALL} onAnswer={noop} />],
    ["the vibe", <Q.VibeStep state={ALL} onAnswer={noop} />],
    ["food", <Q.FoodStep state={ALL} onAnswer={noop} />],
  ])("draws the trip so far on %s in dark colours only", async (_name, step) => {
    const view = await render(step);

    expect(view.getByTestId("so-far")).toHaveStyle({ backgroundColor: tokens.colors.bgSurface });
    expect(lightColours(view.getByTestId("so-far"))).toEqual([]);
  });

  it.each(STEPS)("draws %s in dark colours only", async (_name, step) => {
    const view = await render(step);

    expect(lightColours(view.toJSON())).toEqual([]);
  });

  // The account step's email form (the engine's) on each of its ways: Create with the box ticked, Sign in with what went
  // wrong, the reset with its line; the eye on the password with them.
  it.each([
    ["Create, the box ticked", { email: "kia@ora.nz", emailOptIn: true }],
    ["Sign in, the email or password wrong", { mode: "login", email: "kia@ora.nz", err: "The email or password is wrong." }],
    ["the reset, its link on its way", { mode: "reset", email: "kia@ora.nz", notice: "If that email has an account, a reset link is on its way." }],
  ])("draws the account step's email form on %s in dark colours only", async (_name, form) => {
    Object.assign(mockForm, form);
    try {
      const view = await render(<AccountStep state={ALL} onAnswer={noop} today={TODAY} />);

      expect(view.getByLabelText("Email")).toBeTruthy();
      expect(lightColours(view.toJSON())).toEqual([]);
    } finally {
      for (const key of Object.keys(mockForm)) delete mockForm[key];
    }
  });

  // The photo breaks are on the page now, under the top row every question has (no white row over a photo): sideways, a
  // book, the photos' card on the left page and the words on the right, each in dark colours only; and the card itself
  // is the card colour, its photos on their dark fill.
  it.each([
    ["the first photo break", <Q.BreakStep state={ALL} onAnswer={noop} />],
    ["the second photo break", <Q.Break2Step state={ALL} onAnswer={noop} today={TODAY} />],
  ])("draws %s sideways in dark colours only, its card the card colour", async (_name, step) => {
    require("@blacksands/ui").__setWide(true, { width: 951, height: 669 });
    const view = await render(step);

    expect(lightColours(view.getByTestId("quiz-left"))).toEqual([]);
    expect(lightColours(view.getByTestId("quiz-right"))).toEqual([]);
    for (const card of view.getAllByTestId("band-card")) expect(card).toHaveStyle({ backgroundColor: tokens.colors.bgCard });
    for (const p of view.getAllByTestId("band-photo")) expect(p).toHaveStyle({ backgroundColor: tokens.colors.scrim });
  });

  // The trip on the calendar: its ends the teal fill made for white words, the days between the picked answer's pale teal,
  // the whole band edged in the picked answer's teal (light in dark, where the fill's teal on the pale teal was 1.6:1);
  // and I don't know my dates yet's line in the quiet words.
  it("draws the calendar's trip in pairs made for dark, its ends white on the teal, the band edged in the picked teal", async () => {
    const view = await render(<Q.DatesStep state={{ ...ALL, date: "2027-01-14" }} onAnswer={noop} today={TODAY} />);
    const dayOf = (label: string) => view.getByLabelText(new RegExp(`^${label}`));

    expect(tokens.colors.selected).not.toBe(tokens.colors.accent);
    expect(dayOf("Thursday 14 January 2027")).toHaveStyle({ backgroundColor: tokens.colors.accent, borderColor: tokens.colors.selected });
    // no light line between the filled ends and the pale middle: the ends' inner sides are their own fill
    expect(StyleSheet.flatten(dayOf("Thursday 14 January 2027").props.style)).toMatchObject({ borderRightColor: tokens.colors.accent });
    expect(StyleSheet.flatten(dayOf("Sunday 17 January 2027").props.style)).toMatchObject({ borderLeftColor: tokens.colors.accent, borderColor: tokens.colors.selected });
    expect(view.getByText("14")).toHaveStyle({ color: "#FFFFFF" });
    expect(dayOf("Friday 15 January 2027")).toHaveStyle({ backgroundColor: tokens.colors.selFill, borderColor: tokens.colors.selected });
    expect(view.getByText("Set your dates later in Trips.")).toHaveStyle({ color: tokens.colors.text2 });
    expect([tokens.colors.accent, tokens.colors.selected, tokens.colors.selFill, tokens.colors.text2].every((c) => darks.has(c))).toBe(true);
  });

  // How old's Skip: the quiet link, in the words' colour.
  it("draws how old's quiet Skip in a paired colour", async () => {
    const view = await render(<Q.AgeStep state={ALL} onAnswer={noop} />);

    expect(view.getByText("Skip")).toHaveStyle({ color: tokens.colors.text });
  });

  it("draws the trip cards in dark colours only, one picked, one being saved and the rest held", async () => {
    const trips = quizTrips(ALL, TODAY);
    expect(trips.length).toBeGreaterThan(0);
    const view = await render(
      <Q.ChoiceStep state={{ ...ALL, pick: trips[0].key }} trips={trips} onAnswer={noop} saving={trips[0].key} offline onAgain={noop} />,
    );

    expect(lightColours(view.toJSON())).toEqual([]);
  });

  // 1.7: the trip page of a trip not paid for yet, on a phone and on a wide screen: its card, its Why rows, what the
  // route has nothing for, the season tip and Start Again; its button, the line under it and a message over it, and a
  // purchase under way.
  it("draws a trip's page in dark colours only, on a phone and on a wide screen", async () => {
    const trips = quizTrips(ALL, TODAY);
    expect(trips.length).toBeGreaterThan(0);
    for (const wide of [false, true]) {
      require("@blacksands/ui").__setWide(wide, { width: 669, height: 951 });
      for (const props of [{ message: "Couldn’t start the purchase. Try again." }, { busy: true }]) {
        const view = await render(
          <TripTaste
            trip={trips[0]}
            trips={trips}
            state={ALL}
            today={TODAY}
            line="Save it, change anything and get every place in the guide."
            onUnlock={noop}
            onAgain={noop}
            {...props}
          />,
        );
        expect(view.getAllByText(/Day 1/).length).toBeGreaterThan(0);
        expect(view.getByText("Why this trip?")).toBeTruthy();
        expect(view.getByText(/^Summer: /)).toBeTruthy();
        expect(lightColours(view.toJSON())).toEqual([]);
        await view.unmount();
      }
    }
  });

  // 1.7, Task 11: the paywall's page for the builder's trip, on a phone and on a wide screen: its card, What’s included
  // and its pictures, its days, a question open; its bar with a message over the button, a purchase under way, and its
  // button held while what the account owns is checked (Task S). And the short cards: can't check, and paid with its
  // button held.
  it("draws the paywall's page and its short card in dark colours only", async () => {
    const trips = quizTrips(ALL, TODAY);
    expect(trips.length).toBeGreaterThan(0);
    const paywall = (over: object) => (
      <PremiumFeatureModal
        visible
        from="builder"
        productId={TRIP_PREMIUM_PRODUCT_ID}
        title="Unlock This Trip"
        buyLabel="Unlock This Trip"
        message="Pay once. Your trip is saved to Trips and yours to change."
        onClose={noop}
        onBuy={noop}
        onRetry={noop}
        checking={false}
        trip={<PaywallTrip trip={trips[0]} trips={trips} state={ALL} today={TODAY} />}
        more={<PaywallMore trip={trips[0]} />}
        {...over}
      />
    );
    for (const wide of [false, true]) {
      require("@blacksands/ui").__setWide(wide, { width: 669, height: 951 });
      for (const [purchase, checking] of [
        [{ error: { productId: TRIP_PREMIUM_PRODUCT_ID, message: "Couldn’t start the purchase. Try again." } }, false],
        [{ pendingProductId: TRIP_PREMIUM_PRODUCT_ID }, false],
        [{}, true],
      ] as const) {
        Object.assign(mockPurchase, { prices: { [TRIP_PREMIUM_PRODUCT_ID]: "$25.00" }, purchasingProductId: null, pendingProductId: null, error: null }, purchase);
        const view = await render(paywall({ checking }));
        expect(view.queryAllByTestId("faq-sign-down")).toHaveLength(view.getAllByTestId("faq-sign").length); // every one a +
        await fireEvent.press(view.getByRole("button", { name: "Is it a subscription?" }));
        expect(view.getByText("No. You pay once.")).toBeTruthy();
        // The opened one's sign is a minus: its bar down goes (the bars are drawn, so they sit in the circle's middle).
        expect(view.queryAllByTestId("faq-sign-down")).toHaveLength(view.getAllByTestId("faq-sign").length - 1);
        expect(view.getByText("Your trip, day by day")).toBeTruthy();
        if (checking) expect(view.getByText("Loading…")).toBeTruthy();
        expect(lightColours(view.toJSON())).toEqual([]);
        await view.unmount();
      }
      Object.assign(mockPurchase, { pendingProductId: null, error: null });
      const card = await render(paywall({ unverified: true }));
      expect(card.getByText("Try Again")).toBeTruthy();
      expect(lightColours(card.toJSON())).toEqual([]);
      await card.unmount();
      // The paid card, its button held while what the account owns is checked.
      const paid = await render(paywall({ paid: true, checking: true }));
      expect(paid.getByRole("button", { name: "Unlock This Trip" })).toBeDisabled();
      expect(lightColours(paid.toJSON())).toEqual([]);
      await paid.unmount();
    }
  });

  // Each of the website's swipe cards for every month, in case one has a look of its own.
  it("draws every month's first swipe card in dark colours only", async () => {
    for (let month = 0; month < 12; month++) {
      expect(site.cardsFor(data, month).length).toBeGreaterThan(0);
      const view = await render(<Q.IntoStep state={{ ...ALL, month: { month, year: 2027 } }} onAnswer={noop} deck={null} onDeck={noop} today={TODAY} />);
      expect(lightColours(view.toJSON())).toEqual([]);
      await view.unmount();
    }
  });
});
