// The trip quiz's screen (docs/plans/app-trip-builder.md, stages 3 to 6): the website's questions tapped
// through in its order, Back from each, the bar's progress, a quiz left part way coming back on its step, and
// after the last question the account step for someone not signed in, the wait, and the trip cards, where a pick
// saves the trip and opens it in Trips.
// The real hook, steps and builder run against the library's stand-in store; each step's own options and words
// are pinned in components/tripBuilder/__tests__ (quizSteps, quizStepsSecondHalf, swipeDeck, quizTripSteps,
// accountStep).

// The account step's form is the app's own sign-in, pinned in its own tests (accountStep, and the login screen's):
// here it says which way it is open, the email and line it opened with, and whether it offers a guest's way out.
jest.mock("@/lib/uiKit", () => {
  const base = require("@/test/uiKitMock");
  const React = require("react");
  const { Text } = require("react-native");
  return {
    ...base,
    AuthPanel: ({ mode, email, err, onGuest }: any) =>
      React.createElement(Text, null, `Sign-in form: ${mode}${email ? `, ${email}` : ""}${err ? `, ${err}` : ""}${onGuest ? ", Continue as guest" : ""}`),
  };
});
// With a signal unless a test takes it away (NetInfo, as Add to Trip reads it).
const mockNet = { isConnected: true as boolean | null, isInternetReachable: true as boolean | null };
jest.mock("@react-native-community/netinfo", () => ({ useNetInfo: () => mockNet }));
// Their trips fetched from the api, for a pick made before the app's own copy of the list is in.
const mockListTrips = jest.fn();
jest.mock("@/lib/services/itineraryService", () => ({ itineraryService: { getMyItineraries: () => mockListTrips() } }));
// The app's places. Empty unless a test fills it: a first run with no signal, when every stop the builder picked
// is kept.
let mockLookup: any;
jest.mock("@/lib/hooks/usePlaceLookup", () => ({ usePlaceLookup: () => mockLookup }));
// The real drive tables, as on a phone (jest.config.js swaps them for fixed samples): the trips are really built.
jest.mock("@/assets/data/area-drive-minutes.json", () => jest.requireActual("../../assets/data/area-drive-minutes.json"));
jest.mock("@/assets/data/area-hubs.json", () => jest.requireActual("../../assets/data/area-hubs.json"));
jest.mock("@/assets/data/far-place-minutes.json", () => jest.requireActual("../../assets/data/far-place-minutes.json"));
jest.mock("@/assets/data/leg-minutes.json", () => jest.requireActual("../../assets/data/leg-minutes.json"));
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
// A photo is a plain view here; fetching one ahead is a spy.
const mockPrefetch = jest.fn((_urls: string[]) => Promise.resolve(true));
jest.mock("expo-image", () => {
  const React = require("react");
  const { View } = require("react-native");
  const Image = (props: any) => React.createElement(View, props);
  Image.prefetch = (urls: string[]) => mockPrefetch(urls);
  return { Image };
});
// The taste's day beside the list (GuestDayView) draws its drives with this; its own tests load the engine.
jest.mock("@/components/itinerary/DriveBlock", () => ({ DriveBlock: () => null }));
jest.mock("expo-linear-gradient", () => {
  const React = require("react");
  const { View } = require("react-native");
  return { LinearGradient: (p: any) => React.createElement(View, p) };
});
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: ({ children, style }: any) => require("react").createElement(require("react-native").View, { style }, children),
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
const mockHideSplash = jest.fn((): any => Promise.resolve());
jest.mock("expo-splash-screen", () => ({ hideAsync: () => mockHideSplash() }));

const mockRouter = { back: jest.fn(), replace: jest.fn(), push: jest.fn(), dismissTo: jest.fn(), canGoBack: jest.fn(() => true) };
// The way in, as the tour and the Trips tab hand it over (none unless a test gives one).
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({
  get router() {
    return mockRouter;
  },
  useLocalSearchParams: () => mockParams,
}));
// What goes to analytics (lib/analytics, which has its own tests; collection is off but on the store build).
const mockLog = jest.fn();
jest.mock("@/lib/analytics", () => ({ logEvent: (...args: unknown[]) => mockLog(...args), logSignUp: jest.fn() }));
// Signed in unless a test says otherwise: trips are for someone with an account. Signing in is the session
// changing, as the sign-in sheets and the form all end in it.
const mockSession: { status: string; uid?: string } = { status: "authed", uid: "uid-1" };
const mockEnableGuest = jest.fn(() => Promise.resolve());
jest.mock("@/lib/providers/SessionProvider", () => ({ useSession: () => ({ session: mockSession, enableGuest: mockEnableGuest }) }));
// Their trips, and the app's own save (their own tests: useItineraries, itineraryService). No trips unless a test
// gives some; a save hands back the trip's id.
const mockTrips = { itineraries: [] as any[], addFlow: "create" as string | null, saveItinerary: jest.fn() };
jest.mock("@/lib/hooks/useItineraries", () => ({ useItineraries: () => mockTrips }));
// A new id each time, numbered, so a test can tell which one was made when (a trip's stops, an unlock's spend).
let mockIds = 0;
const mockUUID = jest.fn(() => `uuid-${++mockIds}`);
jest.mock("expo-crypto", () => ({ randomUUID: () => mockUUID() }));
// What the account owns (useEntitlementGate, its own tests): premium and no paid trip unless a test says otherwise, so a
// hand-checked trip saves on pick, as every trip did in 1.6. A test changes it and redraws, as a fresh answer would.
const mockRecheck = jest.fn();
const mockGate = { premium: true, paidTrips: 0, loading: false, unknown: false, fetching: false, failed: false, recheck: () => mockRecheck() };
// A copy at every draw, as the hook's own answer is a new object: what a tap kept from its draw is that draw's.
jest.mock("@/lib/hooks/useEntitlementGate", () => ({ useEntitlementGate: () => ({ ...mockGate }) }));
// The purchase provider as a screen reads it (lib/iap/PurchaseProvider, its own tests). A Buy tap puts the purchase
// under way in the same tap, as the provider does; a test moves it on (granted, cancelled, ...) and redraws.
const buyGoesUnderWay = (productId: string) => {
  mockPurchase.purchasingProductId = productId;
};
const mockBuy = jest.fn(buyGoesUnderWay);
const mockPurchase = {
  prices: {} as Record<string, string>,
  requestBuy: (productId: string) => mockBuy(productId),
  purchasingProductId: null as string | null,
  pendingProductId: null as string | null,
  error: null as { productId: string; message: string } | null,
  lastGrant: null as { productId: string; transactionId: string; at: number } | null,
};
jest.mock("@/lib/iap/PurchaseProvider", () => ({
  usePurchaseContext: () => mockPurchase,
  UNCHECKED_MESSAGE: "Your purchase went through. It will show here once we can check it.",
}));
// The app's query cache, as the screen reads it: a real one, empty unless a test fills it (the account's answer).
const mockQueryClient = new (jest.requireActual("@tanstack/react-query").QueryClient)();
jest.mock("@tanstack/react-query", () => ({ ...jest.requireActual("@tanstack/react-query"), useQueryClient: () => mockQueryClient }));
// A paid trip spent once the trip is saved (@blacksands/client's entitlements.spendTrip).
const mockSpend = jest.fn((_spendId: string): Promise<unknown> => Promise.resolve({ spent: true, paidTrips: 0 }));
jest.mock("@/lib/api", () => ({ client: { entitlements: { spendTrip: (spendId: string) => mockSpend(spendId) } } }));
// What is behind the form, so it loads; nothing here signs in through it. Signing out (when the api says the
// sign-in has run out) is the Account tab's own steps, stood in for here.
jest.mock("@/components/auth/SocialSignInButtons", () => ({ SocialSignInButtons: () => null }));
const ME = { uid: "uid-1", email: "kia@ora.nz" };
const mockAuth = {
  currentUser: ME as typeof ME | null,
  // Firebase's own: no one is signed in after it.
  signOut: jest.fn(() => {
    mockAuth.currentUser = null;
    return Promise.resolve();
  }),
};
jest.mock("@/lib/firebase", () => ({
  get auth() {
    return mockAuth;
  },
}));
// Every sign-out's clean-up (lib/services/userService, which has its own tests): the trip quiz kept on the phone goes
// with it, for real here. A test can hold the clean-up back to land after whatever it likes (mockClearLocalUserData).
const mockClearLocalUserData = jest.fn((_uid: string) => Promise.resolve());
jest.mock("@/lib/services/userService", () => ({
  clearLocalUserData: (uid: string) =>
    mockClearLocalUserData(uid).then(() => require("@/lib/tripBuilder/quizStorage").clearQuiz()),
}));
jest.mock("firebase/auth", () => ({ signInWithEmailAndPassword: jest.fn(), createUserWithEmailAndPassword: jest.fn(), sendPasswordResetEmail: jest.fn() }));
jest.mock("firebase/firestore", () => ({ doc: jest.fn(), getDoc: jest.fn(), setDoc: jest.fn(), serverTimestamp: jest.fn() }));
jest.mock("@sentry/react-native", () => ({ captureException: jest.fn() }));

import React from "react";
import { AccessibilityInfo, Alert, Animated, StyleSheet } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Sentry from "@sentry/react-native";
import { ApiError } from "@blacksands/client";
import { act, fireEvent, render, waitFor, within } from "@testing-library/react-native";

import BuildTripScreen from "@/app/build-trip";
import data from "@/assets/data/builder-data.json";
import { deckNudge } from "@/components/tripBuilder/SwipeDeck";
import { accountStep, answerQuiz, blankQuiz, type Quiz, type QuizAnswer } from "@/lib/tripBuilder/quizFlow";
import { quizTrips, tripSave, tripStart } from "@/lib/tripBuilder/quizTrips";
import { oweSpend, owedSpends } from "@/lib/tripBuilder/quizStorage";
import { replacedCount } from "@/lib/tripReplaced";
import { ITINERARY_TEMPLATES } from "@/lib/itineraryTemplates";
import { PREMIUM_PRODUCT_ID, TRIP_PREMIUM_PRODUCT_ID, TRIP_PRODUCT_ID } from "@/lib/constants/commerce";
import { tokens } from "@/lib/ui/tokens";
import { outline, tappable, unnamed } from "@/test/a11y";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const site = require("@/lib/tripBuilder/quizLogic");
// The builder itself, to count how often it is run.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const builder = require("@/lib/tripBuilder/builder");
const buildAll = builder.buildTrips;
const build = jest.spyOn(builder, "buildTrips");
// The builder today always gives a hand-checked trip with a built one, so one trip alone is a built trip, which has its
// taste first. A trip that saves by itself (1.6's way) is a free one or one theirs already: the hand-checked trip
// alone, here.
const onlyChecked = () => build.mockImplementation((...args: unknown[]) => buildAll(...args).filter((t: { kind: string }) => t.kind === "suggested"));

const KEY = "tripBuilder.quiz";
// The first summer month still to come, as the month step words it.
const NEXT_SUMMER = site.monthsOf("summer", new Date())[0];
const MONTH = `${site.MONTH_NAMES[NEXT_SUMMER.month]} ${NEXT_SUMMER.year}`;
// The swipe cards for a trip that month, and the two said yes to here.
const CARDS: { id: string; label: string }[] = site.cardsFor(data, NEXT_SUMMER.month);
const LIKED = ["Scenic", "wine"];
// The quiz answered as someone taps through it: a week's loop from Queenstown in summer.
const ANSWERS: QuizAnswer[] = [
  { step: "start", value: "queenstown" },
  { step: "band", value: "week" },
  { step: "days", value: 7 },
  { step: "finish", value: "queenstown" },
  { step: "break1" },
  { step: "season", value: "summer" },
  { step: "month", value: NEXT_SUMMER },
  { step: "pace", value: "some" },
  { step: "drive", value: 240 },
  { step: "who", value: "couple" },
  { step: "age", value: "30-44" },
  { step: "vibe", value: ["nature"] },
  { step: "break2" },
  { step: "into", value: site.deckAnswers(CARDS, LIKED) },
  { step: "food", value: true },
];
// Signed in: from the account step on to the trips (quizFlow's accountStep). The calendar after the month is answered
// I don't know my dates yet (Task 8), as the month's answer was before there was one, so after(n) is on the question it
// always was; the calendar's own walks are under "the calendar".
const through = (answers: QuizAnswer[]) =>
  accountStep(
    answers.reduce<Quiz>(
      (quiz, a) => {
        const next = answerQuiz(quiz.state, a);
        return next.step === "dates" ? answerQuiz(next.state, { step: "dates", value: "unsure" }) : next;
      },
      { state: blankQuiz(), step: "start" },
    ),
    true,
  )!;
// On the calendar, the month just answered: these answers' first seven.
const onCalendar = (answers: QuizAnswer[] = ANSWERS): Quiz => answerQuiz(through(answers.slice(0, 6)).state, answers[6]);
const UNSURE = "I don’t know my dates yet";
const CALENDAR = "When does your trip start?";
// The quiz after the first n answers: after(7) is on "How active?", after(15) on the trips.
const after = (n: number) => through(ANSWERS.slice(0, n));
// Every question answered by someone not signed in: the account step.
const onAccount = (quiz: Quiz): Quiz => ({ state: quiz.state, step: "account" });
const saved = async () => JSON.parse((await AsyncStorage.getItem(KEY)) ?? "null");
const BREAK2 = "Over 500 places on the island";
// The photo breaks' buttons, each naming the step it opens (the website's words).
const NEXT1 = "Next: when you’re going";
const NEXT2 = "Next: what you’re into";

// The trips. One fits a week from Queenstown and back, built for the answers, with nowhere for wine on its way:
// a card of its own.
const WEEK = { key: "built-queenstown-7-loop", label: "7 Days: Te Anau, Aoraki / Mount Cook and Wānaka" };
// Two fit the same answers with a long weekend's four days, so there are cards: one of the app's suggested trips,
// and one built for the answers.
const SHORT: QuizAnswer[] = ANSWERS.map((a) => (a.step === "band" ? { step: "band", value: "weekend" } : a.step === "days" ? { step: "days", value: 4 } : a));
// A day in Christchurch, and back: one of its free suggested trips fits (decision 7), with one built for the answers.
const CHCH: QuizAnswer[] = SHORT.map((a) =>
  a.step === "start"
    ? { step: "start", value: "christchurch" }
    : a.step === "days"
      ? { step: "days", value: 1 }
      : a.step === "finish"
        ? { step: "finish", value: "christchurch" }
        : a,
);
const short = (n: number) => through(SHORT.slice(0, n));
const CHECKED = { key: "queenstown-and-wanaka-in-four-days", label: "Queenstown and Wānaka in Four Days" };
const BUILT = { key: "built-queenstown-4-loop", label: "4 Days: Arrowtown, Wānaka and Central Otago" };
// The quiz with a trip picked: in 1.7, its taste on screen.
const picked = (quiz: Quiz, pick: string): Quiz => ({ state: { ...quiz.state, pick }, step: "choice" });
const WAITING = "Picking the places that fit you…";
const CARDS_TITLE = "Which one sounds like you?";
const ACCOUNT_TITLE = "Create your account and we’ll build your trip";
// The waiting screen's whole second: the trips are built a third of a second in, and show at its end.
const wait = () => act(async () => void jest.advanceTimersByTime(1000));
// The screen opened on the trips: its waiting screen, and then what the trips for the answers are.
const openTrips = async (quiz: Quiz) => {
  jest.useFakeTimers();
  await AsyncStorage.setItem(KEY, JSON.stringify(quiz));
  const view = await open(WAITING);
  await wait();
  return view;
};
// The card a trip's name is on.
const cardOf = (view: any, label: string) => {
  for (let n = view.getByText(label); n; n = n.parent) if (n.props?.testID === "trip-card") return n;
  throw new Error("not on a trip card");
};
// A trip they already have, as the Trips tab lists it.
const MINE = { id: "trip-mine", title: "Hot Pools Weekend", startDate: "2027-03-01", endDate: "2027-03-03", days: [] };
// Where a saved trip opens: its own screen on the Trips tab.
const tripScreen = (itineraryId: string) => ({ pathname: "/(app)/(tabs)/itinerary/[itineraryId]", params: { itineraryId } });
// The app's place list as the phone has it (every place the builder knows but `missing`), and what fetching it afresh
// hands back (every place but `stillMissing`).
const placeList = (missing: string[], stillMissing: string[] = missing) => {
  const all = Object.values(data.places as Record<string, any>);
  const on = all.filter((p) => !missing.includes(p.id));
  const byId = new Map(on.map((p) => [p.id, p]));
  return {
    places: (id: string) => byId.get(id),
    list: on,
    ready: true,
    count: on.length,
    err: "",
    refresh: jest.fn(() => Promise.resolve(all.filter((p) => !stillMissing.includes(p.id)))),
  };
};
// The stops a saved trip has, by place.
const savedStops = (call = 0) => mockTrips.saveItinerary.mock.calls[call][0].days.flatMap((d: any) => d.items.map((i: any) => i.siteId));

// The screen once the saved quiz is in, on the question it should show.
const open = async (title = "Where do you start?") => {
  const view = await render(<BuildTripScreen />);
  await waitFor(() => expect(view.getByText(title)).toBeTruthy());
  return view;
};
const from = async (n: number, title: string) => {
  await AsyncStorage.setItem(KEY, JSON.stringify(after(n)));
  return open(title);
};
// One tap after another, each on the words given.
const tap = async (view: any, ...words: string[]) => {
  for (const w of words) await fireEvent.press(view.getByText(w));
};
// The whole deck answered with its buttons: yes to the cards in LIKED, no to the rest.
const swipeAll = async (view: any) => {
  for (const c of CARDS) await fireEvent.press(view.getByLabelText(`${LIKED.includes(c.id) ? "Yes, add" : "No, skip"} ${c.label.toLowerCase()}`));
};
const progress = (view: any) => view.getByLabelText("Quiz progress").props.accessibilityValue.now;
// The website's bar, step by step (PROGRESS in its quiz.js).
const SITE_PROGRESS = {
  start: 5, band: 10, days: 15, finish: 20, break1: 25, season: 30, month: 36, dates: 39, pace: 42, drive: 48,
  who: 53, age: 58, vibe: 63, break2: 67, into: 74, food: 86, account: 93, choice: 95,
};
const focus = AccessibilityInfo.sendAccessibilityEvent as jest.Mock;
// The heading the screen reader was last sent to.
const focused = () => focus.mock.calls[focus.mock.calls.length - 1][0].props.children;
// Every heading it was sent to: each question's, as it was drawn.
const headings = () => focus.mock.calls.map((c) => c[0].props.children);

// The bar's slide and a swipe card's fly-off run frame by frame, which would outlive a test and redraw outside
// it. Here each lands at once and says it finished; "the bar" tests read how it was asked to move.
let timing: jest.SpyInstance;

beforeEach(async () => {
  // The one set of trips the app keeps is another trip's at the start of every test, so each one's own trips
  // are built in it: a wait is a wait whatever ran before.
  quizTrips({ ...after(15).state, days: 2 }, new Date());
  // A save the test before left out (one held to the end, say) let go, as a sign-out lets one go.
  tripSave.reset();
  jest.clearAllMocks();
  mockSession.status = "authed";
  mockAuth.currentUser = ME;
  mockParams = {};
  // Their trips as the api lists them, fetched afresh: as the app's own copy has them, unless a test says otherwise.
  mockListTrips.mockImplementation(() => Promise.resolve(mockTrips.itineraries));
  mockClearLocalUserData.mockImplementation(() => Promise.resolve());
  mockTrips.itineraries = [];
  mockTrips.addFlow = "create";
  mockTrips.saveItinerary = jest.fn(() => Promise.resolve("trip-new"));
  mockNet.isConnected = true;
  mockNet.isInternetReachable = true;
  mockLookup = { places: () => undefined, list: [], ready: false, count: 0, err: "", refresh: jest.fn() };
  mockRouter.canGoBack.mockReturnValue(true);
  Object.assign(mockGate, { premium: true, paidTrips: 0, loading: false, unknown: false, fetching: false, failed: false });
  Object.assign(mockPurchase, {
    prices: { [TRIP_PREMIUM_PRODUCT_ID]: "$25.00", [TRIP_PRODUCT_ID]: "$15.00", [PREMIUM_PRODUCT_ID]: "$20.00" },
    purchasingProductId: null,
    pendingProductId: null,
    error: null,
    lastGrant: null,
  });
  mockBuy.mockImplementation(buyGoesUnderWay);
  mockSpend.mockImplementation(() => Promise.resolve({ spent: true, paidTrips: 0 }));
  mockRecheck.mockImplementation(() => {});
  mockQueryClient.clear();
  mockSession.uid = "uid-1";
  // The first card's nudge has its own tests (swipeDeck.test.tsx).
  deckNudge.seen = true;
  await AsyncStorage.clear();
  timing = jest.spyOn(Animated, "timing").mockImplementation(((value: Animated.Value, config: { toValue: number }) => ({
    start: (done?: (result: { finished: boolean }) => void) => {
      value.setValue(config.toValue);
      done?.({ finished: true });
    },
    stop: jest.fn(),
  })) as never);
});
afterEach(() => {
  timing.mockRestore();
  build.mockImplementation(buildAll);
  // The tests that reach the trips run the waiting screen's second on jest's clock.
  jest.useRealTimers();
});

describe("the splash screen", () => {
  it("is taken down by the quiz itself: the root layout holds it, and this screen is outside (app) and (auth)", async () => {
    await open();
    expect(mockHideSplash).toHaveBeenCalled();
  });

  // Nothing to take down (the splash went long ago): the promise fails, and that is let go.
  it("is let go when it won't come down", async () => {
    const caught = jest.fn();
    mockHideSplash.mockReturnValueOnce({ catch: caught });

    await open();

    expect(caught).toHaveBeenCalledWith(expect.any(Function));
  });
});

describe("while the saved quiz loads", () => {
  const loading = async () => {
    let finishRead: (value: string | null) => void = () => {};
    (AsyncStorage.getItem as jest.Mock).mockImplementationOnce(() => new Promise((resolve) => (finishRead = resolve)));
    return { view: await render(<BuildTripScreen />), finishRead };
  };

  it("shows no question yet", async () => {
    const { view, finishRead } = await loading();

    expect(view.queryByText("Where do you start?")).toBeNull();

    finishRead(JSON.stringify(after(3)));
    await waitFor(() => expect(view.getByText("Where does your trip finish?")).toBeTruthy());
  });

  // A way out from the start: a read that hangs mustn't hold anyone on the screen.
  it("has its Close already, and no Back", async () => {
    const { view } = await loading();

    expect(view.queryByLabelText("Back")).toBeNull();
    await fireEvent.press(view.getByLabelText("Close"));

    expect(mockRouter.back).toHaveBeenCalled();
  });
});

it("walks start, length, days, finish, the photo break, season, month and the calendar in the website's order, the bar moving with it", async () => {
  const view = await open();
  expect(progress(view)).toBe(SITE_PROGRESS.start);

  await tap(view, "Queenstown");
  expect(view.getByText("How long have you got?")).toBeTruthy();
  expect(progress(view)).toBe(SITE_PROGRESS.band);

  await tap(view, "About a week");
  expect(view.getByText("How many days?")).toBeTruthy();
  expect(view.getByTestId("days-count").props.accessibilityLabel).toBe("7 days");
  expect(progress(view)).toBe(SITE_PROGRESS.days);

  await tap(view, "Next");
  expect(view.getByText("Where does your trip finish?")).toBeTruthy();
  expect(progress(view)).toBe(SITE_PROGRESS.finish);

  await tap(view, "Finish back in Queenstown");
  expect(view.getByRole("header", { name: "Your trip so far" })).toBeTruthy();
  expect(progress(view)).toBe(SITE_PROGRESS.break1);

  await tap(view, NEXT1);
  expect(view.getByText("When are you travelling?")).toBeTruthy();
  expect(progress(view)).toBe(SITE_PROGRESS.season);

  await tap(view, "Summer");
  expect(view.getByText("Which month?")).toBeTruthy();
  expect(progress(view)).toBe(SITE_PROGRESS.month);

  await tap(view, MONTH);
  expect(view.getByText(CALENDAR)).toBeTruthy();
  expect(progress(view)).toBe(SITE_PROGRESS.dates);
  await waitFor(async () => expect(await saved()).toEqual(onCalendar()));

  await tap(view, UNSURE);
  expect(view.getByText("How active?")).toBeTruthy();
  expect(progress(view)).toBe(SITE_PROGRESS.pace);

  // every answer is on the phone, on the step it led to
  await waitFor(async () => expect(await saved()).toEqual(after(7)));
  expect(after(7).step).toBe("pace");
});

it("walks on through pace, driving, who, age, the vibe, the second photo break, the cards and food, to the wait and the trip's card", async () => {
  jest.useFakeTimers();
  const view = await from(7, "How active?");
  expect(progress(view)).toBe(SITE_PROGRESS.pace);

  await tap(view, "Some walking");
  expect(view.getByText("How much driving?")).toBeTruthy();
  expect(progress(view)).toBe(SITE_PROGRESS.drive);

  await tap(view, "Some");
  expect(view.getByText("Who’s travelling?")).toBeTruthy();
  expect(view.getByTestId("so-far").props.accessibilityLabel).toBe(`Your trip so far. Queenstown loop, 7 days, ${MONTH}`);
  expect(progress(view)).toBe(SITE_PROGRESS.who);

  await tap(view, "Couple");
  expect(view.getByText("How old are you?")).toBeTruthy();
  expect(progress(view)).toBe(SITE_PROGRESS.age);

  await tap(view, "30–44");
  expect(view.getByText("What’s the vibe?")).toBeTruthy();
  expect(progress(view)).toBe(SITE_PROGRESS.vibe);

  await tap(view, "Nature", "Next");
  expect(view.getByText(BREAK2)).toBeTruthy();
  expect(view.getByTestId("band-photo").props.source).toEqual({ uri: "https://kiwiguide.app/img/photo-wanaka-tree-1200.webp" });
  expect(view.getByText("Photo: That Wānaka Tree, Keerti Siag photography, CC BY-SA 2.0, resized")).toBeTruthy();
  expect(progress(view)).toBe(SITE_PROGRESS.break2);

  await tap(view, NEXT2);
  expect(view.getByText("What are you into?")).toBeTruthy();
  expect(view.getByText("1 of 11 · Swipe right for yes, left for no.")).toBeTruthy();
  expect(progress(view)).toBe(SITE_PROGRESS.into);

  await swipeAll(view);
  expect(view.getByText("Food tips?")).toBeTruthy();
  expect(progress(view)).toBe(SITE_PROGRESS.food);

  await tap(view, "Yes");
  // every answer is on the phone, the cards' two lists among them, on the trips' step
  expect(site.deckAnswers(CARDS, LIKED)).toEqual({ into: ["Scenic"], activities: ["wine"] });
  expect(after(15).step).toBe("choice");
  expect(await saved()).toEqual(after(15));
  // the trips are built behind the website's waiting words
  expect(view.getByText("One moment")).toBeTruthy();
  expect(view.getByText(WAITING)).toBeTruthy();
  expect(progress(view)).toBe(SITE_PROGRESS.choice);

  await wait();
  // one trip fits a week from Queenstown and back: nothing to choose, so no cards. It's built for the answers, so
  // its taste shows, with the price of the trip (1.7; "a trip that is paid for", below), and nothing is saved.
  expect(view.queryByTestId("trip-card")).toBeNull();
  expect(view.getByText(WEEK.label)).toBeTruthy();
  expect(view.getByText("Unlock This Trip")).toBeTruthy();
  expect(view.getByText("Save it to Trips and change anything.")).toBeTruthy();
  // the trip page's top row has no bar
  expect(view.queryByLabelText("Quiz progress")).toBeNull();
  expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
  expect(await saved()).toEqual(after(15));
  // the trip alone's price, on the paywall's button
  await fireEvent.press(view.getByText("Unlock This Trip"));
  expect(within(view.getByTestId("paywall")).getAllByText("Unlock This Trip · $15.00").length).toBeGreaterThan(0);
});

// The whole quiz by hand, with a long weekend's four days: two trips fit, so there are two cards.
it("walks from the first question to a trip: every question, the wait, the trip cards, and the trip saved and opened in Trips", async () => {
  jest.useFakeTimers();
  const view = await open();

  await tap(view, "Queenstown", "A long weekend");
  expect(view.getByTestId("days-count").props.accessibilityLabel).toBe("4 days");
  await tap(view, "Next", "Finish back in Queenstown", NEXT1, "Summer", MONTH, UNSURE);
  await tap(view, "Some walking", "Some", "Couple", "30–44", "Nature", "Next", NEXT2);
  await swipeAll(view);
  expect(view.getByText("Food tips?")).toBeTruthy();

  await tap(view, "Yes");
  expect(view.getByText(WAITING)).toBeTruthy();
  expect(progress(view)).toBe(SITE_PROGRESS.choice);

  await wait();
  expect(view.getByText("2 trips fit a Queenstown loop · 4 days")).toBeTruthy();
  expect(view.getByText(CARDS_TITLE)).toBeTruthy();
  expect(view.getAllByTestId("trip-card")).toHaveLength(2);
  expect(within(view.getAllByTestId("trip-card")[0]).getByText("Hand-checked trip")).toBeTruthy();
  expect(within(view.getAllByTestId("trip-card")[0]).getByText(CHECKED.label)).toBeTruthy();
  expect(within(view.getAllByTestId("trip-card")[1]).getByText("Built for you")).toBeTruthy();
  expect(within(view.getAllByTestId("trip-card")[1]).getByText(BUILT.label)).toBeTruthy();
  expect(progress(view)).toBe(SITE_PROGRESS.choice);

  await tap(view, CHECKED.label);
  await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith(tripScreen("trip-new")));
  expect(mockTrips.saveItinerary).toHaveBeenCalledTimes(1);
  expect(mockTrips.saveItinerary.mock.calls[0][0]).toMatchObject({ title: CHECKED.label, startArea: "queenstown" });
  // saved, the quiz is cleared, so it opens next on its first question
  await waitFor(async () => expect(await saved()).toBeNull());
});

it("skips the month for Not sure yet", async () => {
  const view = await from(5, "When are you travelling?");

  await tap(view, "Not sure yet");

  expect(view.queryByText("Which month?")).toBeNull();
  expect(view.getByText("How active?")).toBeTruthy();
  // nothing said of when: Not sure yet has no when in the trip so far
  expect(view.queryByText("Noted.")).toBeNull();
  expect(view.getByTestId("so-far").props.accessibilityLabel).toBe("Your trip so far. Queenstown loop, 7 days");

  // and Back from there is the season, not a month that was never asked
  await fireEvent.press(view.getByLabelText("Back"));
  expect(view.getByText("When are you travelling?")).toBeTruthy();
});

// Task 8: when the trip starts, after the month (its own screen's tests: components/tripBuilder/__tests__/calendar.test.tsx).
describe("the calendar", () => {
  // pagewire C-3: the date picked is the trip's. A month after the one it opens on is still to come, whatever today is.
  it("saves the trip picked starting on the day picked, its days dated from it", async () => {
    jest.useFakeTimers();
    await AsyncStorage.setItem(KEY, JSON.stringify(onCalendar(SHORT)));
    const view = await open(CALENDAR);
    expect(view.getByLabelText("Back")).toBeTruthy();

    await fireEvent.press(view.getByLabelText("Next month"));
    const ym = site.monthAdd(site.calOpens(onCalendar(SHORT).state, new Date()), 1);
    const first = `${ym}-14`;
    await fireEvent.press(view.getByLabelText(site.dayName(first)));
    await tap(view, "Continue");
    expect(view.getByText("How active?")).toBeTruthy();
    expect((await saved()).state.date).toBe(first);

    await tap(view, "Some walking", "Some", "Couple", "30–44", "Nature", "Next", NEXT2);
    await swipeAll(view);
    await tap(view, "Yes");
    await wait();
    await tap(view, CHECKED.label);
    await waitFor(() => expect(mockTrips.saveItinerary).toHaveBeenCalledTimes(1));

    const body = mockTrips.saveItinerary.mock.calls[0][0];
    expect(body).toMatchObject({ title: CHECKED.label, startDate: first, endDate: site.plusDays(first, 3) });
    expect(body.days.map((d: { date: string }) => d.date)).toEqual([0, 1, 2, 3].map((n) => site.plusDays(first, n)));
  });

  // pagewire C-2: saved before the calendar came in, with every answer but the date: the calendar is asked first, the
  // rest kept, and Back from How active? comes back to it.
  it("is asked first of a quiz saved before it, every other answer kept", async () => {
    const { date: _d, ...old } = short(15).state;
    await AsyncStorage.setItem(KEY, JSON.stringify({ state: old, step: "choice" }));
    const view = await open(CALENDAR);
    expect(progress(view)).toBe(SITE_PROGRESS.dates);

    await tap(view, UNSURE);
    expect(view.getByText("How active?")).toBeTruthy();
    await waitFor(async () => expect(await saved()).toEqual({ state: short(15).state, step: "pace" }));
    await fireEvent.press(view.getByLabelText("Back"));
    expect(view.getByText(CALENDAR)).toBeTruthy();
  });
});

// Christchurch to Picton in two days is a long way in few days: the driving isn't asked, it is Happy to drive.
describe("a long way in few days", () => {
  const far: QuizAnswer[] = [
    { step: "start", value: "christchurch" },
    { step: "band", value: "weekend" },
    { step: "days", value: 2 },
    { step: "finish", value: "picton" },
    { step: "break1" },
    { step: "season", value: "unsure" },
  ];

  it("goes from the pace straight to who, with the trip so far under that question, and Back comes straight back", async () => {
    expect(through(far).step).toBe("pace");
    await AsyncStorage.setItem(KEY, JSON.stringify(through(far)));
    const view = await open("How active?");

    await tap(view, "Easy");

    expect(view.getByText("Who’s travelling?")).toBeTruthy();
    expect(view.queryByText("How much driving?")).toBeNull();
    expect(view.getByTestId("so-far").props.accessibilityLabel).toBe("Your trip so far. Christchurch →\u00a0Picton, 2 days");
    expect(progress(view)).toBe(SITE_PROGRESS.who);
    await waitFor(async () => expect((await saved()).state.drive).toBe(360));

    await fireEvent.press(view.getByLabelText("Back"));
    expect(view.getByText("How active?")).toBeTruthy();
    expect(view.queryByText("How much driving?")).toBeNull();
  });
});

// The website moves focus to each new question's heading; here it is the screen reader's.
it("sends a screen reader to each new question's heading", async () => {
  const view = await open();
  expect(focused()).toBe("Where do you start?");

  await tap(view, "Queenstown");
  expect(focused()).toBe("How long have you got?");

  await tap(view, "About a week");
  expect(focused()).toBe("How many days?");

  await fireEvent.press(view.getByLabelText("Back"));
  expect(focused()).toBe("How long have you got?");
});

describe("the bar", () => {
  // The website's bar: its width slides to the new step in a quarter of a second, and jumps under reduce motion.
  it("slides to the next step's place", async () => {
    const view = await open();
    timing.mockClear();

    await tap(view, "Queenstown");

    expect(timing).toHaveBeenCalledTimes(1);
    expect(timing.mock.calls[0][1]).toEqual(expect.objectContaining({ toValue: SITE_PROGRESS.band, duration: 250 }));
  });

  it("jumps there when the phone is set to reduce motion", async () => {
    (AccessibilityInfo.isReduceMotionEnabled as jest.Mock).mockResolvedValueOnce(true);
    const view = await open();
    timing.mockClear();

    await tap(view, "Queenstown");

    expect(progress(view)).toBe(SITE_PROGRESS.band);
    expect(timing).not.toHaveBeenCalled();
  });
});

// The second photo break is on the page, as the questions are (Task 7): its photo a card under its words, under the top
// row every question has, whose buttons stay as they are on it and after it.
describe("the second photo break", () => {
  it("draws its photo as a card on the page, under the top row every question has", async () => {
    const view = await from(12, BREAK2);

    expect(view.queryByTestId("photo-break")).toBeNull();
    expect(within(view.getByTestId("band-card")).getByTestId("band-photo")).toBeTruthy();
    expect(view.getByLabelText("Close")).toHaveStyle({ backgroundColor: tokens.colors.bgCard });
    expect(view.getByLabelText("Back")).toHaveStyle({ backgroundColor: tokens.colors.bgCard });

    await tap(view, NEXT2);
    expect(view.getByText("What are you into?")).toBeTruthy();
    expect(view.queryByTestId("band-card")).toBeNull();
    expect(view.getByLabelText("Close")).toHaveStyle({ backgroundColor: tokens.colors.bgCard });
  });

  it("is not gone back onto: Back from the cards is the vibe", async () => {
    const view = await from(13, "What are you into?");

    await fireEvent.press(view.getByLabelText("Back"));

    expect(view.getByText("What’s the vibe?")).toBeTruthy();
  });
});

// The website keeps the deck as it was left for the visit: leaving the cards part way and coming back carries
// on from the same card. Held above the questions, which are drawn afresh at every step.
describe("the swipe cards", () => {
  it("carry on from the card they were left on", async () => {
    const view = await from(13, "What are you into?");

    await fireEvent.press(view.getByLabelText("Yes, add scenic"));
    await fireEvent.press(view.getByLabelText("No, skip walks"));
    expect(view.getByText("3 of 11 · Swipe right for yes, left for no.")).toBeTruthy();

    // back to the vibe, and on again through the photo break
    await fireEvent.press(view.getByLabelText("Back"));
    await tap(view, "Next", NEXT2);

    expect(view.getByText("3 of 11 · Swipe right for yes, left for no.")).toBeTruthy();
    expect(within(view.getByTestId("deck-card")).getByText(CARDS[2].label)).toBeTruthy();
  });

  it("show their last card again when gone back to once answered", async () => {
    const view = await from(14, "Food tips?");

    await fireEvent.press(view.getByLabelText("Back"));

    expect(view.getByText("11 of 11 · Swipe right for yes, left for no.")).toBeTruthy();
  });
});

describe("Back", () => {
  it("is not on the first question", async () => {
    const view = await open();
    expect(view.queryByLabelText("Back")).toBeNull();
    expect(view.getByLabelText("Close")).toBeTruthy();
  });

  it("goes back a question at a time, over the photo breaks, the answers kept", async () => {
    const view = await openTrips(short(15));
    const back = () => fireEvent.press(view.getByLabelText("Back"));
    expect(view.getByText(BUILT.label)).toBeTruthy();

    // from the cards, past the account step (signed in), to the last question
    await back();
    expect(view.getByText("Food tips?")).toBeTruthy();
    await back();
    expect(view.getByText("What are you into?")).toBeTruthy();
    // never onto a photo break: from the question after it to the question before it
    await back();
    expect(view.getByText("What’s the vibe?")).toBeTruthy();
    expect(view.queryByText(BREAK2)).toBeNull();
    await back();
    expect(view.getByText("How old are you?")).toBeTruthy();
    await back();
    expect(view.getByText("Who’s travelling?")).toBeTruthy();
    await back();
    expect(view.getByText("How much driving?")).toBeTruthy();
    await back();
    expect(view.getByText("How active?")).toBeTruthy();
    await back();
    expect(view.getByText(CALENDAR)).toBeTruthy();
    await back();
    expect(view.getByText("Which month?")).toBeTruthy();
    await back();
    expect(view.getByText("When are you travelling?")).toBeTruthy();
    await back();
    expect(view.getByText("Where does your trip finish?")).toBeTruthy();
    expect(view.queryByRole("header", { name: "Your trip so far" })).toBeNull();
    await back();
    expect(view.getByText("How many days?")).toBeTruthy();
    expect(view.getByTestId("days-count").props.accessibilityLabel).toBe("4 days");
    await back();
    expect(view.getByText("How long have you got?")).toBeTruthy();
    await back();
    expect(view.getByText("Where do you start?")).toBeTruthy();
    expect(view.queryByLabelText("Back")).toBeNull();

    // the answers are kept, the trip saved last among them, and the step it went back to is saved
    await waitFor(async () => expect(await saved()).toEqual({ state: short(15).state, step: "start" }));
  });

  it("goes from the first photo break to the finish", async () => {
    const view = await from(4, "Your trip so far");
    // break 1's own heading: every question from the length to food has a trip so far with these words too
    expect(view.getByRole("header", { name: "Your trip so far" })).toBeTruthy();

    await fireEvent.press(view.getByLabelText("Back"));

    expect(view.getByText("Where does your trip finish?")).toBeTruthy();
  });

  it("goes from the second photo break to the vibe", async () => {
    const view = await from(12, BREAK2);

    await fireEvent.press(view.getByLabelText("Back"));

    expect(view.getByText("What’s the vibe?")).toBeTruthy();
  });
});

// The website keeps both open for the visit: the finish's shuts when the start town changes, and both on
// Start Again. They are held above the questions, which are drawn afresh at every step.
describe("Somewhere else?", () => {
  it("stays open on the start once the other towns are shown", async () => {
    const view = await open();

    await tap(view, "Somewhere else?");
    expect(view.getByText("Dunedin")).toBeTruthy();
    expect(view.queryByText("Somewhere else?")).toBeNull();

    await tap(view, "Queenstown");
    await fireEvent.press(view.getByLabelText("Back"));

    expect(view.getByText("Where do you start?")).toBeTruthy();
    expect(view.getByText("Dunedin")).toBeTruthy();
    expect(view.queryByText("Somewhere else?")).toBeNull();
  });

  it("stays open on the finish, until the start town changes", async () => {
    // Three weeks from Queenstown: Dunedin, Nelson and Invercargill are behind it.
    const answers: QuizAnswer[] = [{ step: "start", value: "queenstown" }, { step: "band", value: "long" }, { step: "days", value: 21 }];
    await AsyncStorage.setItem(KEY, JSON.stringify(through(answers)));
    const view = await open("Where does your trip finish?");
    const back = () => fireEvent.press(view.getByLabelText("Back"));

    await tap(view, "Somewhere else?");
    expect(view.getByText("Nelson")).toBeTruthy();

    // on with a town that was never behind it, and back: still open
    await tap(view, "Christchurch");
    await back();
    expect(view.getByText("Where does your trip finish?")).toBeTruthy();
    expect(view.getByText("Nelson")).toBeTruthy();
    expect(view.queryByText("Somewhere else?")).toBeNull();

    // another start town: its finishes start shut
    await back();
    await back();
    await back();
    await tap(view, "Picton", "Three weeks", "Next");
    expect(view.getByText("Where does your trip finish?")).toBeTruthy();
    expect(view.getByText("Somewhere else?")).toBeTruthy();
    expect(view.queryByText("Nelson")).toBeNull();
  });

  // Two trips fit a long weekend, so the cards stay up to reach Start Again (one trip is saved as it shows).
  it("is shut again after Start Again", async () => {
    const view = await openTrips(short(15));
    // all the way back from the trip's card to the start (the calendar among the questions), where the other towns are opened
    for (let i = 0; i < 14; i++) await fireEvent.press(view.getByLabelText("Back"));
    await tap(view, "Somewhere else?");
    expect(view.getByText("Dunedin")).toBeTruthy();

    // and all the way on again: the answers are still there, the swipe cards show their last one, and the trip's
    // card is there at once (it was built for these answers on the way in), with Start Again under it
    await tap(view, "Queenstown", "A long weekend", "Next", "Finish back in Queenstown", NEXT1, "Summer", MONTH, UNSURE);
    await tap(view, "Some walking", "Some", "Couple", "30–44", "Next", NEXT2);
    await fireEvent.press(view.getByLabelText("Yes, add wine"));
    await tap(view, "Yes", "Start Again");

    expect(view.getByText("Where do you start?")).toBeTruthy();
    expect(view.getByText("Somewhere else?")).toBeTruthy();
    expect(view.queryByText("Dunedin")).toBeNull();
  });
});

describe("a quiz left part way", () => {
  it.each([
    [1, "How long have you got?"],
    [2, "How many days?"],
    [3, "Where does your trip finish?"],
    [4, "Your trip so far"],
    [5, "When are you travelling?"],
    [6, "Which month?"],
    [7, "How active?"],
    [8, "How much driving?"],
    [9, "Who’s travelling?"],
    [10, "How old are you?"],
    [11, "What’s the vibe?"],
    [12, BREAK2],
    [13, "What are you into?"],
    [14, "Food tips?"],
  ])("opens again on its step (%i answers in)", async (n, title) => {
    const view = await from(n, title);
    // as its heading: break 1's words are on every question's trip so far from the length to food
    expect(view.getByRole("header", { name: title })).toBeTruthy();
  });
});

describe("Close", () => {
  it("leaves the quiz with the answers kept", async () => {
    const view = await from(3, "Where does your trip finish?");

    await fireEvent.press(view.getByLabelText("Close"));

    expect(mockRouter.back).toHaveBeenCalled();
    expect(await saved()).toEqual(after(3));
  });

  // Opened with nothing behind it (a development build reloading onto it): Close still leaves.
  it("goes to the start screen when there is nothing to go back to", async () => {
    mockRouter.canGoBack.mockReturnValue(false);
    const view = await open();

    await fireEvent.press(view.getByLabelText("Close"));

    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(mockRouter.replace).toHaveBeenCalledWith("/");
  });
});

// Trips require an account (owner, 2026-11-27: "account first"): after the last question someone not signed in
// creates an account or signs in, and only then are the trips built, as on the website since 26 Nov.
describe("the account step", () => {
  beforeEach(() => jest.useFakeTimers());
  // A guest on the last question of a long weekend from Queenstown (two trips fit, so there are cards).
  const guestOnFood = async () => {
    mockSession.status = "guest";
    await AsyncStorage.setItem(KEY, JSON.stringify(short(14)));
    return open("Food tips?");
  };
  const signIn = async (view: any) => {
    mockSession.status = "authed";
    await view.rerender(<BuildTripScreen />);
  };

  it("comes after the last question for someone not signed in: the website's words over the app's own sign-in, on Create", async () => {
    const view = await guestOnFood();

    await tap(view, "Yes");

    // the website's title alone, no kicker over it (pagewire.test.js F-2, F-3)
    expect(view.queryByText("Last step")).toBeNull();
    expect(view.getByText(ACCOUNT_TITLE)).toBeTruthy();
    // the email form behind Continue with email, on Create
    expect(view.queryByText(/Sign-in form/)).toBeNull();
    // no way on without an account
    expect(view.queryByText(/Continue as guest/)).toBeNull();
    expect(progress(view)).toBe(SITE_PROGRESS.account);
    expect(focused()).toBe(ACCOUNT_TITLE);
    await waitFor(async () => expect(await saved()).toEqual(onAccount(short(15))));
    await tap(view, "Continue with email");
    expect(view.getByText("Sign-in form: signup")).toBeTruthy();
  });

  it("builds no trips while it is up", async () => {
    const view = await guestOnFood();
    await tap(view, "Yes");

    await wait();

    expect(view.getByText(ACCOUNT_TITLE)).toBeTruthy();
    expect(view.queryByText(WAITING)).toBeNull();
    expect(build).not.toHaveBeenCalled();
  });

  it("goes on to the trips by itself once signed in, with no tap", async () => {
    const view = await guestOnFood();
    await tap(view, "Yes");

    await signIn(view);

    expect(view.queryByText(ACCOUNT_TITLE)).toBeNull();
    expect(view.getByText(WAITING)).toBeTruthy();
    await wait();
    expect(view.getByText(CARDS_TITLE)).toBeTruthy();
    await waitFor(async () => expect(await saved()).toEqual(short(15)));
  });

  it("is never shown to someone signed in: from the last question straight to the wait", async () => {
    const view = await from(14, "Food tips?");

    await tap(view, "Yes");

    expect(view.getByText(WAITING)).toBeTruthy();
    expect(headings()).not.toContain(ACCOUNT_TITLE);
  });

  // Signed in since the quiz was left on it (on the Account tab, say).
  it("opened again, goes on to the trips for someone signed in by then", async () => {
    const view = await openTrips(onAccount(short(15)));

    expect(view.getByText(CARDS_TITLE)).toBeTruthy();
    expect(headings()).not.toContain(ACCOUNT_TITLE);
    await waitFor(async () => expect(await saved()).toEqual(short(15)));
  });

  // Left on the cards, then signed out other than by the app's sign-out (which clears the quiz): no trips without an
  // account. A trip picked, its taste on screen, is its taste again once they are signed in.
  it("is where a quiz left on the cards opens for someone not signed in, nothing built until they are", async () => {
    mockSession.status = "guest";
    await AsyncStorage.setItem(KEY, JSON.stringify(picked(short(15), BUILT.key)));
    const view = await open(ACCOUNT_TITLE);
    await wait();
    expect(build).not.toHaveBeenCalled();
    expect(view.queryByText(BUILT.label)).toBeNull();

    await signIn(view);
    await wait();

    expect(view.queryByText(CARDS_TITLE)).toBeNull();
    expect(view.getByText(BUILT.label)).toBeTruthy();
    expect(view.getByText("Unlock This Trip")).toBeTruthy();
    expect(view.getByText("Save it to Trips and change anything.")).toBeTruthy();
    // the trip alone's price, on the paywall's button
    await fireEvent.press(view.getByText("Unlock This Trip"));
    expect(within(view.getByTestId("paywall")).getAllByText("Unlock This Trip · $15.00").length).toBeGreaterThan(0);
  });

  it("goes Back to the last question", async () => {
    const view = await guestOnFood();
    await tap(view, "Yes");

    await fireEvent.press(view.getByLabelText("Back"));

    expect(view.getByText("Food tips?")).toBeTruthy();
    expect(progress(view)).toBe(SITE_PROGRESS.food);
  });

  // The phone reads who is signed in as the app opens: until it knows, nothing is decided.
  describe("while the sign-in is still being read", () => {
    const loadingOnFood = async () => {
      mockSession.status = "loading";
      const view = await from(14, "Food tips?");
      await tap(view, "Yes");
      return view;
    };

    it("shows neither the account step nor the trips, with Close and no Back", async () => {
      const view = await loadingOnFood();
      await wait();

      expect(view.queryByText(ACCOUNT_TITLE)).toBeNull();
      expect(view.queryByText(WAITING)).toBeNull();
      expect(view.getByText("Loading")).toBeTruthy();
      expect(view.queryByLabelText("Back")).toBeNull();
      expect(view.getByLabelText("Close")).toBeTruthy();
      expect(build).not.toHaveBeenCalled();
    });

    it("shows the account step once it is known no one is signed in", async () => {
      const view = await loadingOnFood();

      mockSession.status = "guest";
      await view.rerender(<BuildTripScreen />);

      expect(view.getByText(ACCOUNT_TITLE)).toBeTruthy();
    });

    it("goes on to the trips once it is known someone is, never showing the account step", async () => {
      const view = await loadingOnFood();

      await signIn(view);

      expect(view.getByText(WAITING)).toBeTruthy();
      await wait();
      // a week from Queenstown: the one trip, built for the answers, so its taste
      expect(view.queryByTestId("trip-card")).toBeNull();
      expect(view.getByText(WEEK.label)).toBeTruthy();
      expect(headings()).not.toContain(ACCOUNT_TITLE);
    });
  });
});

// After the last question the trips are built, behind the website's waiting words. A build holds the phone for
// up to a third of a second, so the waiting screen is drawn first; and it stays up a second in all, long enough
// to be read. Trips already built for the answers show at once.
describe("the wait for the trips", () => {
  beforeEach(() => jest.useFakeTimers());
  // The last question of a long weekend from Queenstown: its answer sets the trips off.
  const food = async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify(short(14)));
    return open("Food tips?");
  };
  const ms = (n: number) => act(async () => void jest.advanceTimersByTime(n));
  const back = (view: any) => fireEvent.press(view.getByLabelText("Back"));

  it("draws its screen first, then builds the trips, and shows them a second after it came up", async () => {
    const view = await food();
    await tap(view, "Yes");

    expect(view.getByText(WAITING)).toBeTruthy();
    expect(build).not.toHaveBeenCalled();
    await ms(299);
    expect(build).not.toHaveBeenCalled();
    mockPrefetch.mockClear();
    await ms(1);
    expect(build).toHaveBeenCalledTimes(1);
    // built, the two cards' photos fetched for when they show, and still the waiting screen until its second is up
    expect(mockPrefetch).toHaveBeenCalledTimes(1);
    expect(mockPrefetch.mock.calls[0][0]).toEqual([expect.stringMatching(/^https:\/\/.+\.webp$/), expect.stringMatching(/^https:\/\/.+\.webp$/)]);
    expect(new Set(mockPrefetch.mock.calls[0][0]).size).toBe(2);
    await ms(699);
    expect(view.getByText(WAITING)).toBeTruthy();
    expect(view.queryByText(CARDS_TITLE)).toBeNull();
    await ms(1);
    expect(view.queryByText(WAITING)).toBeNull();
    expect(view.getByText(CARDS_TITLE)).toBeTruthy();
  });

  it("builds the trips once for a set of answers, however often the cards are come back to", async () => {
    const view = await food();
    await tap(view, "Yes");
    await wait();
    expect(build).toHaveBeenCalledTimes(1);

    // back to the last question and on with the same answer, twice
    for (let i = 0; i < 2; i++) {
      await back(view);
      expect(view.getByText("Food tips?")).toBeTruthy();
      await tap(view, "Yes");
      // the trips already built: there at once, with no wait
      expect(view.queryByText(WAITING)).toBeNull();
      expect(view.getByText(CARDS_TITLE)).toBeTruthy();
    }
    expect(build).toHaveBeenCalledTimes(1);

    // another answer is another set of trips
    await back(view);
    await tap(view, "No");
    expect(view.getByText(WAITING)).toBeTruthy();
    await wait();
    expect(view.getByText(CARDS_TITLE)).toBeTruthy();
    expect(build).toHaveBeenCalledTimes(2);
  });

  // Nothing moves on the waiting screen, but its second is a hold all the same: gone under reduce motion.
  it("is over as soon as the trips are built when the phone is set to reduce motion", async () => {
    const reduce = AccessibilityInfo.isReduceMotionEnabled as jest.Mock;
    reduce.mockImplementation(() => Promise.resolve(true));
    try {
      const view = await food();
      await tap(view, "Yes");
      expect(view.getByText(WAITING)).toBeTruthy();
      expect(build).not.toHaveBeenCalled();

      // the next turn of the phone's clock, and the one after (on jest's clock, a millisecond on)
      await ms(1);

      expect(build).toHaveBeenCalledTimes(1);
      expect(view.queryByText(WAITING)).toBeNull();
      expect(view.getByText(CARDS_TITLE)).toBeTruthy();
    } finally {
      reduce.mockImplementation(() => Promise.resolve(false));
    }
  });

  // The wait isn't a question to go back from (the review's fix: Back from a trip opened again only landed on the
  // same trip once built).
  it("has no Back until the trips show, and Close all the while", async () => {
    const view = await food();
    await tap(view, "Yes");

    expect(view.getByText(WAITING)).toBeTruthy();
    expect(view.queryByLabelText("Back")).toBeNull();
    expect(view.getByLabelText("Close")).toBeTruthy();

    await wait();
    expect(view.getByText(CARDS_TITLE)).toBeTruthy();
    await back(view);
    expect(view.getByText("Food tips?")).toBeTruthy();
  });

  it("has no Back on the cards opened again before they are built", async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify(short(15)));
    const view = await open(WAITING);

    expect(view.queryByLabelText("Back")).toBeNull();

    await wait();
    expect(view.getByText(CARDS_TITLE)).toBeTruthy();
    await back(view);
    expect(view.getByText("Food tips?")).toBeTruthy();
  });

  // A fault in the copied rules for these answers. Thrown in the build's timer, nothing would catch it, and a
  // release build would close.
  it("says so when the trips can't be built, with Start Again, and the app stays up", async () => {
    const fault = new Error("no trips for these answers");
    build.mockImplementationOnce(() => {
      throw fault;
    });
    const view = await food();
    await tap(view, "Yes");

    await wait();

    expect(view.queryByText(WAITING)).toBeNull();
    expect(view.getByText("Something went wrong")).toBeTruthy();
    expect(view.getByText("The trips would not load.")).toBeTruthy();
    expect(focused()).toBe("Something went wrong");
    expect(view.queryByLabelText("Back")).toBeNull();
    expect(view.getByLabelText("Close")).toBeTruthy();
    expect(Sentry.captureException).toHaveBeenCalledWith(fault);

    // and it isn't tried again behind it
    await wait();
    expect(build).toHaveBeenCalledTimes(1);

    await tap(view, "Start Again");
    expect(view.getByText("Where do you start?")).toBeTruthy();
    await waitFor(async () => expect(await AsyncStorage.getItem(KEY)).toBeNull());
  });

  it("sends a screen reader to the waiting words, and then to what the wait was for", async () => {
    const view = await food();
    await tap(view, "Yes");
    expect(focused()).toBe(WAITING);

    await wait();
    expect(focused()).toBe(CARDS_TITLE);
  });
});

// A tap on a trip's card saves it to their account as their trip and opens it in the Trips tab's own trip screen
// (owner, 2026-11-27: "save on pick"). One trip each: one they have already is replaced, after asking.
describe("picking a trip", () => {
  let alertSpy: jest.SpyInstance;
  beforeEach(() => {
    alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  });
  afterEach(() => alertSpy.mockRestore());
  // A button of the alert up last, pressed (Cancel has nothing of its own to do: the alert just goes).
  const press = (text: string) =>
    act(async () => alertSpy.mock.calls[alertSpy.mock.calls.length - 1][2].find((b: any) => b.text === text).onPress?.());

  it("saves it as their trip, with the town it starts from, and opens it in Trips", async () => {
    const view = await openTrips(short(15));

    await tap(view, CHECKED.label);

    await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith(tripScreen("trip-new")));
    const [trip] = quizTrips(short(15).state, new Date());
    expect(trip.key).toBe(CHECKED.key);
    const body = mockTrips.saveItinerary.mock.calls[0][0];
    expect(body).toMatchObject({ title: CHECKED.label, startDate: tripStart(short(15).state, new Date()), startArea: "queenstown" });
    expect(body).not.toHaveProperty("id");
    expect(body.endDate).toBe(body.days[3].date);
    expect(body.days.map((d: any) => d.items.map((i: any) => i.siteId))).toEqual(trip.days.map((d) => d.items.map((i) => i.siteId)));
    expect(alertSpy).not.toHaveBeenCalled();
    // and the quiz is cleared, so it opens next on its first question
    await waitFor(async () => expect(await saved()).toBeNull());
  });

  it("asks first when they have a trip, in Start a New Trip's words, and saves over it on Continue", async () => {
    mockTrips.itineraries = [MINE];
    mockTrips.saveItinerary = jest.fn(() => Promise.resolve(MINE.id));
    const view = await openTrips(short(15));

    await tap(view, CHECKED.label);

    expect(alertSpy).toHaveBeenCalledWith("Start a New Trip?", "This replaces Hot Pools Weekend and its places.", [
      expect.objectContaining({ text: "Cancel", style: "cancel" }),
      expect.objectContaining({ text: "Replace" }),
    ]);
    // nothing until they say so: Cancel leaves them on the cards
    expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
    expect(view.getByText(CARDS_TITLE)).toBeTruthy();

    const before = replacedCount(MINE.id);
    await press("Replace");

    await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith(tripScreen(MINE.id)));
    expect(mockTrips.saveItinerary.mock.calls[0][0]).toMatchObject({ id: MINE.id, title: CHECKED.label, startArea: "queenstown" });
    // marked as saved over, for its screen to drop an edit it still held of the trip replaced (lib/tripReplaced)
    expect(replacedCount(MINE.id)).toBe(before + 1);
  });

  it("saves nothing on Cancel, and leaves them on the cards to pick again", async () => {
    mockTrips.itineraries = [MINE];
    const view = await openTrips(short(15));
    await tap(view, CHECKED.label);

    await press("Cancel");

    expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    expect(view.getByText(CARDS_TITLE)).toBeTruthy();
    expect(within(cardOf(view, CHECKED.label)).queryByTestId("trip-saving")).toBeNull();
    await tap(view, CHECKED.label);
    expect(alertSpy).toHaveBeenCalledTimes(2);
  });

  // Two taps can land before the cards are held, and on iPhone each brings an alert of its own: the trip is saved once.
  it("saves once however often Continue is pressed", async () => {
    mockTrips.itineraries = [MINE];
    let finish: (id: string) => void = () => {};
    mockTrips.saveItinerary = jest.fn(() => new Promise<string>((resolve) => (finish = resolve)));
    const view = await openTrips(short(15));
    await tap(view, CHECKED.label);

    await press("Replace");
    await press("Replace");
    await act(async () => finish(MINE.id));

    expect(mockTrips.saveItinerary).toHaveBeenCalledTimes(1);
    expect(mockRouter.dismissTo).toHaveBeenCalledTimes(1);
  });

  // An account from before one trip each may have several. The Trips tab lists them as the api does, the newest first.
  it("replaces the trip the Trips tab lists first, for an account from before one trip each", async () => {
    mockTrips.itineraries = [MINE, { ...MINE, id: "trip-older", title: "Coast Trip" }];
    mockTrips.saveItinerary = jest.fn(() => Promise.resolve(MINE.id));
    const view = await openTrips(short(15));

    await tap(view, CHECKED.label);
    expect(alertSpy.mock.calls[0][1]).toBe("This replaces Hot Pools Weekend and its places.");
    await press("Replace");

    await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith(tripScreen(MINE.id)));
    expect(mockTrips.saveItinerary).toHaveBeenCalledWith(expect.objectContaining({ id: MINE.id }));
  });

  it("shows the card busy while it saves, takes no second tap, and has no Back", async () => {
    let finish: (id: string) => void = () => {};
    mockTrips.saveItinerary = jest.fn(() => new Promise<string>((resolve) => (finish = resolve)));
    const view = await openTrips(short(15));

    await tap(view, CHECKED.label);

    expect(within(cardOf(view, CHECKED.label)).getByTestId("trip-saving")).toBeTruthy();
    expect(cardOf(view, BUILT.label).props.accessibilityState).toEqual({ selected: false, disabled: true });
    expect(view.queryByLabelText("Back")).toBeNull();
    expect(view.getByLabelText("Close")).toBeTruthy();
    await tap(view, CHECKED.label, BUILT.label);
    expect(mockTrips.saveItinerary).toHaveBeenCalledTimes(1);

    await act(async () => finish("trip-new"));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith(tripScreen("trip-new"));
  });

  // Closed while it saves: the trip is still saved and the quiz cleared, but there is no quiz to move on from.
  it("opens nothing when the quiz was closed before the save came back", async () => {
    let finish: (id: string) => void = () => {};
    mockTrips.saveItinerary = jest.fn(() => new Promise<string>((resolve) => (finish = resolve)));
    const view = await openTrips(short(15));
    await tap(view, CHECKED.label);

    await view.unmount();
    await act(async () => finish("trip-new"));

    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    await waitFor(async () => expect(await saved()).toBeNull());
  });

  it("keeps them on the cards when it can't be saved, in the app's words, the card tappable again", async () => {
    mockTrips.saveItinerary = jest.fn().mockRejectedValueOnce(new Error("no signal")).mockResolvedValueOnce("trip-new");
    const view = await openTrips(short(15));

    await tap(view, CHECKED.label);

    await waitFor(() => expect(alertSpy).toHaveBeenCalledWith("Couldn’t save the trip. Try again."));
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    expect(view.getByText(CARDS_TITLE)).toBeTruthy();
    expect(within(cardOf(view, CHECKED.label)).queryByTestId("trip-saving")).toBeNull();
    expect(cardOf(view, CHECKED.label).props.accessibilityState).toEqual({ selected: false });
    // nothing kept as saved
    expect(await saved()).toEqual(short(15));

    await tap(view, CHECKED.label);
    await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith(tripScreen("trip-new")));
  });

  // The api's date_overlap: another trip of theirs (an account from before one trip each) on those dates.
  it("says so when the dates run into another trip of theirs, and keeps them on the cards", async () => {
    mockTrips.saveItinerary = jest.fn().mockRejectedValue(new ApiError(409, "date_overlap"));
    const view = await openTrips(short(15));

    await tap(view, CHECKED.label);

    await waitFor(() => expect(alertSpy).toHaveBeenCalledWith("Those dates overlap another trip. Pick different dates."));
    expect(view.getByText(CARDS_TITLE)).toBeTruthy();
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
  });

  // The api no longer takes the sign-in: signed out here as the Account tab signs out, so the quiz goes back to its
  // account step, as the website does (quiz.js 961–964): on Sign in, their email in, its line for it, and the trip
  // picked kept for after.
  it("goes back to the account step on Sign in when the api says the sign-in has run out", async () => {
    mockTrips.saveItinerary = jest.fn().mockRejectedValue(new ApiError(401, "unauthorized"));
    const view = await openTrips(short(15));

    await tap(view, CHECKED.label);

    await waitFor(() => expect(mockClearLocalUserData).toHaveBeenCalledWith("uid-1"));
    expect(mockEnableGuest).toHaveBeenCalled();
    expect(mockAuth.signOut).toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    // signed out, as the session then says
    mockSession.status = "guest";
    await view.rerender(<BuildTripScreen />);
    expect(view.getByText("Sign in and we’ll build your trip")).toBeTruthy();
    // the email form open with no tap: their email and the line why (pagewire.test.js:4995, "an error to show")
    expect(view.getByRole("button", { name: "Continue with email" }).props.accessibilityState).toMatchObject({ expanded: true });
    expect(view.getByText("Sign-in form: login, kia@ora.nz, Sign in again to save your trip.")).toBeTruthy();
    // and the answers are still on the phone, on the account step, for after
    await waitFor(async () => expect(await saved()).toEqual(onAccount(short(15))));
  });

  // The sign-out's clean-up clears the quiz on the phone: the answers on screen are saved back once it has landed,
  // however late that is (here, after the account step has already saved itself).
  it("keeps the answers on the phone however late the sign-out's clean-up lands", async () => {
    let land: () => void = () => {};
    mockClearLocalUserData.mockImplementation(() => new Promise<void>((resolve) => (land = resolve)));
    mockTrips.saveItinerary = jest.fn().mockRejectedValue(new ApiError(401, "unauthorized"));
    const view = await openTrips(short(15));
    await tap(view, CHECKED.label);
    await waitFor(() => expect(mockClearLocalUserData).toHaveBeenCalled());
    mockSession.status = "guest";
    await view.rerender(<BuildTripScreen />);
    await waitFor(async () => expect(await saved()).toEqual(onAccount(short(15))));

    await act(async () => land());

    await waitFor(async () => expect(await saved()).toEqual(onAccount(short(15))));
    expect(view.getByText("Sign in and we’ll build your trip")).toBeTruthy();
  });

  // An account from before one trip each, opened from one trip's menu: that trip is the one replaced, and named.
  describe("opened from a trip's menu", () => {
    const OLDER = { ...MINE, id: "trip-older", title: "Coast Trip" };
    beforeEach(() => {
      mockParams = { from: "menu", trip: OLDER.id };
      mockTrips.itineraries = [MINE, OLDER];
      mockTrips.saveItinerary = jest.fn(() => Promise.resolve(OLDER.id));
    });

    it("replaces the trip whose menu it came from", async () => {
      const view = await openTrips(short(15));
      await tap(view, CHECKED.label);

      expect(alertSpy).toHaveBeenCalledWith("Start a New Trip?", "This replaces Coast Trip and its places.", expect.any(Array));
      await press("Replace");

      await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith(tripScreen(OLDER.id)));
      expect(mockTrips.saveItinerary.mock.calls[0][0]).toMatchObject({ id: OLDER.id });
    });

    it("finds it in the list fetched afresh too", async () => {
      mockTrips.addFlow = null;
      const view = await openTrips(short(15));
      await tap(view, CHECKED.label);

      await waitFor(() => expect(alertSpy).toHaveBeenCalledWith("Start a New Trip?", "This replaces Coast Trip and its places.", expect.any(Array)));
    });
  });

  // Closed while its save was out, which the api then turned down: the sign-out clears the phone, and the closed quiz
  // puts nothing back over a quiz begun since.
  it("puts nothing back over a quiz begun since, when a closed quiz's save is turned down", async () => {
    let refuse: (e: Error) => void = () => {};
    mockTrips.saveItinerary = jest.fn(() => new Promise<string>((_resolve, reject) => (refuse = reject)));
    const view = await openTrips(short(15));
    await tap(view, CHECKED.label);
    await view.unmount();
    await AsyncStorage.setItem(KEY, JSON.stringify(after(3)));

    await act(async () => refuse(new ApiError(401, "unauthorized")));
    await waitFor(() => expect(mockClearLocalUserData).toHaveBeenCalled());
    await act(async () => {});

    expect(await saved()).toBeNull();
  });

  // Their trips aren't in yet (just signed in on a slow line, say): the card waits for them, then goes on as ever.
  describe("before their trips are in", () => {
    beforeEach(() => {
      mockTrips.addFlow = null;
    });

    it("waits for them, the card busy, and saves when they have none", async () => {
      let found: (list: any[]) => void = () => {};
      mockListTrips.mockImplementation(() => new Promise((resolve) => (found = resolve)));
      const view = await openTrips(short(15));

      await tap(view, CHECKED.label);

      expect(within(cardOf(view, CHECKED.label)).getByTestId("trip-saving")).toBeTruthy();
      expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
      expect(alertSpy).not.toHaveBeenCalled();

      await act(async () => found([]));

      await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith(tripScreen("trip-new")));
      expect(mockTrips.saveItinerary.mock.calls[0][0]).not.toHaveProperty("id");
    });

    it("asks first when it turns out they have one, as ever", async () => {
      mockListTrips.mockResolvedValue([MINE]);
      mockTrips.saveItinerary = jest.fn(() => Promise.resolve(MINE.id));
      const view = await openTrips(short(15));

      await tap(view, CHECKED.label);

      await waitFor(() => expect(alertSpy).toHaveBeenCalledWith("Start a New Trip?", "This replaces Hot Pools Weekend and its places.", expect.any(Array)));
      expect(within(cardOf(view, CHECKED.label)).queryByTestId("trip-saving")).toBeNull();
      await press("Replace");
      await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith(tripScreen(MINE.id)));
    });

    it("says it couldn't be saved when they can't be fetched, the card tappable again", async () => {
      mockListTrips.mockRejectedValue(new Error("no signal"));
      const view = await openTrips(short(15));

      await tap(view, CHECKED.label);

      await waitFor(() => expect(alertSpy).toHaveBeenCalledWith("Couldn’t save the trip. Try again."));
      expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
      expect(within(cardOf(view, CHECKED.label)).queryByTestId("trip-saving")).toBeNull();
    });
  });

  // A save with no signal would only wait for it, the card spinning: held instead, as Add to Trip holds its own.
  it("holds the cards with no signal, in Add to Trip's words", async () => {
    mockNet.isConnected = false;
    const view = await openTrips(short(15));

    expect(view.getByText("Reconnect to Add")).toBeTruthy();
    await tap(view, CHECKED.label);

    expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  // The phone keeps its copy of the place list for a day: a place newer than that copy, already in the builder's data,
  // isn't one switched off. The list is fetched afresh first, and only a place still missing then is left off.
  describe("the places it is made of", () => {
    const [trip] = quizTrips(short(15).state, new Date());
    const stops = trip.days.flatMap((d) => d.items.map((i) => i.siteId));

    it("are all kept, and nothing fetched again, when the phone's list has every one", async () => {
      mockLookup = placeList([]);
      const view = await openTrips(short(15));

      await tap(view, CHECKED.label);

      await waitFor(() => expect(mockTrips.saveItinerary).toHaveBeenCalled());
      expect(savedStops()).toEqual(stops);
      expect(mockLookup.refresh).not.toHaveBeenCalled();
    });

    it("keep one the phone's list lacks once the list fetched afresh has it", async () => {
      mockLookup = placeList([stops[1]], []);
      const view = await openTrips(short(15));

      await tap(view, CHECKED.label);

      await waitFor(() => expect(mockTrips.saveItinerary).toHaveBeenCalled());
      expect(mockLookup.refresh).toHaveBeenCalledTimes(1);
      expect(savedStops()).toEqual(stops);
    });

    it("leave off only one still missing from the list fetched afresh", async () => {
      mockLookup = placeList([stops[1]]);
      const view = await openTrips(short(15));

      await tap(view, CHECKED.label);

      await waitFor(() => expect(mockTrips.saveItinerary).toHaveBeenCalled());
      expect(mockLookup.refresh).toHaveBeenCalledTimes(1);
      expect(savedStops()).toEqual(stops.filter((id) => id !== stops[1]));
    });
  });

  // One trip fits the answers: nothing to choose, and the cards never show (owner, 2026-11-28: "showing that screen
  // is confusing just skip the trip picking screen if theres only one trip"). The waiting screen leads straight on to
  // saving it, as a tap on its card would. The website skips its cards for one trip too (quiz.js 731), and sends no
  // choice for it.
  describe("when one trip fits", () => {
    // The trip cards' screen, watched: drawn even once (behind the alert, or for a frame), it shows here.
    let cards: jest.SpyInstance;
    beforeEach(() => {
      cards = jest.spyOn(require("@/components/tripBuilder/QuizSteps"), "ChoiceStep");
      // 1.7: one trip that saves by itself is one that is free or theirs already, a hand-checked one (with premium,
      // here). A built one has its taste first ("a trip that is paid for", below).
      onlyChecked();
    });
    afterEach(() => cards.mockRestore());
    const noCards = (view: any) => {
      expect(cards).not.toHaveBeenCalled();
      expect(view.queryByTestId("trip-card")).toBeNull();
      expect(view.queryByText(CARDS_TITLE)).toBeNull();
    };

    // The watch itself: two trips do draw it.
    it("sees the cards drawn for two trips", async () => {
      build.mockImplementation(buildAll);
      await openTrips(short(15));
      expect(cards).toHaveBeenCalled();
    });

    it("is saved with no tap behind the waiting screen, then opened in Trips, for someone with no trip yet", async () => {
      let finish: (id: string) => void = () => {};
      mockTrips.saveItinerary = jest.fn(() => new Promise<string>((resolve) => (finish = resolve)));
      const view = await openTrips(short(15));

      expect(mockTrips.saveItinerary).toHaveBeenCalledTimes(1);
      expect(mockTrips.saveItinerary.mock.calls[0][0]).toMatchObject({ title: CHECKED.label, startArea: "queenstown" });
      expect(view.getByText(WAITING)).toBeTruthy();
      expect(view.queryByLabelText("Back")).toBeNull();
      expect(view.getByLabelText("Close")).toBeTruthy();
      noCards(view);

      await act(async () => finish("trip-new"));
      expect(mockRouter.dismissTo).toHaveBeenCalledWith(tripScreen("trip-new"));
      expect(mockLog.mock.calls.map((c) => c[0])).toEqual(["trip_saved"]);
      expect(alertSpy).not.toHaveBeenCalled();
      noCards(view);
    });

    it("asks over the waiting screen when they have a trip, and saves over it on Continue", async () => {
      mockTrips.itineraries = [MINE];
      mockTrips.saveItinerary = jest.fn(() => Promise.resolve(MINE.id));
      const view = await openTrips(short(15));

      expect(alertSpy).toHaveBeenCalledWith("Start a New Trip?", "This replaces Hot Pools Weekend and its places.", expect.any(Array));
      expect(view.getByText(WAITING)).toBeTruthy();
      expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
      noCards(view);
      await press("Replace");

      await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith(tripScreen(MINE.id)));
      expect(mockTrips.saveItinerary.mock.calls[0][0]).toMatchObject({ id: MINE.id, title: CHECKED.label });
      noCards(view);
    });

    // Their trip stays: back to it, and the quiz cleared, as after a save, so the next way in (the menu's Build a New
    // Trip, say) is its first question, not straight back to this.
    it("closes the quiz on Cancel, back to where they came from, and clears it", async () => {
      mockTrips.itineraries = [MINE];
      const view = await openTrips(short(15));

      await press("Cancel");

      expect(mockRouter.back).toHaveBeenCalledTimes(1);
      expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
      await waitFor(async () => expect(await saved()).toBeNull());
      noCards(view);

      await view.unmount();
      jest.useRealTimers();
      await open("Where do you start?");
      expect(alertSpy).toHaveBeenCalledTimes(1);
    });

    // A slow line: the quiz closed while its save is out, and opened again on the same answers: not saved twice, and
    // not asked about; once that save is done, the quiz opened again opens what it saved.
    it("isn't saved again from a quiz opened while its first save is still out", async () => {
      let finish: (id: string) => void = () => {};
      mockTrips.saveItinerary = jest.fn(() => new Promise<string>((resolve) => (finish = resolve)));
      const first = await openTrips(short(15));
      expect(mockTrips.saveItinerary).toHaveBeenCalledTimes(1);
      await first.unmount();

      const again = await open(WAITING);
      await wait();
      expect(mockTrips.saveItinerary).toHaveBeenCalledTimes(1);
      expect(alertSpy).not.toHaveBeenCalled();
      noCards(again);

      await act(async () => finish("trip-new"));
      await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith(tripScreen("trip-new")));
      expect(mockTrips.saveItinerary).toHaveBeenCalledTimes(1);
    });

    // A trip made since on the website, or on another phone, which the app's own copy doesn't have yet: the list is
    // fetched afresh, so it is asked about, not saved beside.
    it("asks about a trip of theirs the app's own list doesn't have yet", async () => {
      mockTrips.itineraries = [];
      mockListTrips.mockResolvedValue([MINE]);
      const view = await openTrips(short(15));

      await waitFor(() => expect(alertSpy).toHaveBeenCalledWith("Start a New Trip?", "This replaces Hot Pools Weekend and its places.", expect.any(Array)));
      expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
      noCards(view);
    });

    // A save with no signal would only wait for it: held, the waiting screen saying so in Add to Trip's words, and
    // made once the signal is back while the quiz is still open.
    it("is held with no signal, the waiting screen saying so, and saved once the signal is back", async () => {
      mockNet.isConnected = false;
      const view = await openTrips(short(15));

      expect(view.getByText(WAITING)).toBeTruthy();
      expect(view.getByText("Reconnect to Add")).toBeTruthy();
      expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
      noCards(view);

      mockNet.isConnected = true;
      await view.rerender(<BuildTripScreen />);
      await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith(tripScreen("trip-new")));
      expect(mockTrips.saveItinerary).toHaveBeenCalledTimes(1);
      noCards(view);
    });

    // Closed while held for the signal; the signal back before the screen has gone, their trips being fetched as it
    // goes: nothing is saved.
    it("saves nothing once closed while it waited for the signal", async () => {
      mockNet.isConnected = false;
      let list: (trips: any[]) => void = () => {};
      mockListTrips.mockImplementation(() => new Promise((resolve) => (list = resolve)));
      const view = await openTrips(short(15));
      await fireEvent.press(view.getByLabelText("Close"));
      expect(mockRouter.back).toHaveBeenCalledTimes(1);

      mockNet.isConnected = true;
      await view.rerender(<BuildTripScreen />);
      await waitFor(() => expect(mockListTrips).toHaveBeenCalledTimes(1));
      await view.unmount();
      await act(async () => list([]));

      expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
    });

    it("closes with Close while it saves", async () => {
      mockTrips.saveItinerary = jest.fn(() => new Promise<string>(() => {}));
      const view = await openTrips(short(15));
      expect(mockTrips.saveItinerary).toHaveBeenCalledTimes(1);

      await fireEvent.press(view.getByLabelText("Close"));

      expect(mockRouter.back).toHaveBeenCalledTimes(1);
    });

    it("waits for their trips when they aren't in yet, then goes on as ever", async () => {
      mockTrips.addFlow = null;
      mockListTrips.mockResolvedValue([]);
      const view = await openTrips(short(15));

      await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith(tripScreen("trip-new")));
      expect(mockListTrips).toHaveBeenCalledTimes(1);
      expect(mockTrips.saveItinerary.mock.calls[0][0]).not.toHaveProperty("id");
      noCards(view);
    });

    it("goes to the account step on Sign in when the sign-in has run out, then back to the wait and the save", async () => {
      mockTrips.saveItinerary = jest.fn().mockRejectedValueOnce(new ApiError(401, "unauthorized")).mockResolvedValueOnce("trip-new");
      const view = await openTrips(short(15));

      await waitFor(() => expect(mockClearLocalUserData).toHaveBeenCalledWith("uid-1"));
      mockSession.status = "guest";
      await view.rerender(<BuildTripScreen />);
      expect(view.getByText("Sign-in form: login, kia@ora.nz, Sign in again to save your trip.")).toBeTruthy();
      await waitFor(async () => expect(await saved()).toEqual(onAccount(short(15))));

      mockSession.status = "authed";
      await view.rerender(<BuildTripScreen />);
      await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith(tripScreen("trip-new")));
      expect(mockTrips.saveItinerary).toHaveBeenCalledTimes(2);
      noCards(view);
    });

    // Not saved: the waiting screen's own failed look, in the app's words, with Try Again and Start Again.
    it("says on the waiting screen when it can't be saved, and Try Again saves it again", async () => {
      mockTrips.saveItinerary = jest.fn().mockRejectedValueOnce(new Error("no signal")).mockResolvedValueOnce("trip-new");
      const view = await openTrips(short(15));

      await waitFor(() => expect(view.getByText("Couldn’t save the trip. Try again.")).toBeTruthy());
      expect(view.getByText("Something went wrong")).toBeTruthy();
      expect(view.getByText("Start Again")).toBeTruthy();
      expect(view.queryByLabelText("Back")).toBeNull();
      expect(alertSpy).not.toHaveBeenCalled();
      noCards(view);

      await tap(view, "Try Again");

      await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith(tripScreen("trip-new")));
      expect(mockTrips.saveItinerary).toHaveBeenCalledTimes(2);
      expect(mockLog.mock.calls.map((c) => c[0])).toEqual(["trip_saved"]);
      noCards(view);
    });

    it("says so when the dates run into another trip of theirs, and Start Again begins afresh", async () => {
      mockTrips.saveItinerary = jest.fn().mockRejectedValue(new ApiError(409, "date_overlap"));
      const view = await openTrips(short(15));

      await waitFor(() => expect(view.getByText("Those dates overlap another trip. Pick different dates.")).toBeTruthy());
      // the same answers would only run into the same dates: nothing to try again
      expect(view.queryByText("Try Again")).toBeNull();
      await tap(view, "Start Again");

      expect(view.getByText("Where do you start?")).toBeTruthy();
      noCards(view);
    });

    // 5: Start Again from the save's error leaves nothing of it: the same answers again are saved by themselves.
    it("starts afresh from the save's error, and the same answers are saved again by themselves", async () => {
      mockTrips.saveItinerary = jest.fn().mockRejectedValueOnce(new Error("no signal")).mockResolvedValueOnce("trip-new");
      const view = await openTrips(short(15));
      await waitFor(() => expect(view.getByText("Couldn’t save the trip. Try again.")).toBeTruthy());

      await tap(view, "Start Again");
      expect(view.getByText("Where do you start?")).toBeTruthy();
      await tap(view, "Queenstown", "A long weekend", "Next", "Finish back in Queenstown", NEXT1, "Summer", MONTH, UNSURE);
      await tap(view, "Some walking", "Some", "Couple", "30–44", "Nature", "Next", NEXT2);
      await swipeAll(view);
      await tap(view, "Yes");

      expect(view.queryByText("Couldn’t save the trip. Try again.")).toBeNull();
      await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith(tripScreen("trip-new")));
      expect(mockTrips.saveItinerary).toHaveBeenCalledTimes(2);
    });
  });

  // A save still out from a quiz closed while it saved (a slow line): kept outside the screen (quizTrips' tripSave),
  // for this account and these answers only, and let go by a sign-out.
  describe("with a save still out", () => {
    // A save sent from the cards and the quiz closed before it lands; the land is the test's.
    const sendAndClose = async () => {
      let land: (id: string) => void = () => {};
      mockTrips.saveItinerary = jest.fn(() => new Promise<string>((resolve) => (land = resolve)));
      const view = await openTrips(short(15));
      await tap(view, CHECKED.label);
      await view.unmount();
      jest.useRealTimers();
      await AsyncStorage.setItem(KEY, JSON.stringify(short(15)));
      mockTrips.saveItinerary = jest.fn(() => Promise.resolve("trip-other"));
      return (id: string) => act(async () => land(id));
    };

    // 3: opened again on the same answers (the cards there at once, their trips kept): a tap waits for that save,
    // its card busy, then opens what it saved.
    it("has a card tap wait for it when opened again on its answers, then opens its trip", async () => {
      const land = await sendAndClose();
      const view = await open(CARDS_TITLE);

      await tap(view, CHECKED.label);

      expect(within(cardOf(view, CHECKED.label)).getByTestId("trip-saving")).toBeTruthy();
      expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
      expect(alertSpy).not.toHaveBeenCalled();
      await land("trip-new");
      await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith(tripScreen("trip-new")));
      expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
    });

    it("has a tap go on as ever once that save has failed", async () => {
      let fail: (e: Error) => void = () => {};
      mockTrips.saveItinerary = jest.fn(() => new Promise<string>((_resolve, reject) => (fail = reject)));
      const first = await openTrips(short(15));
      await tap(first, CHECKED.label);
      await first.unmount();
      jest.useRealTimers();
      mockTrips.saveItinerary = jest.fn(() => Promise.resolve("trip-other"));
      const view = await open(CARDS_TITLE);

      await tap(view, CHECKED.label);
      await act(async () => fail(new Error("no signal")));

      await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith(tripScreen("trip-other")));
      expect(mockTrips.saveItinerary.mock.calls[0][0]).toMatchObject({ title: CHECKED.label });
    });

    // 2: a sign-out drops a save waiting for the signal without settling it: let go, it holds up nothing after.
    it("holds up nothing after a sign-out lets it go", async () => {
      await sendAndClose();
      tripSave.reset();
      const view = await open(CARDS_TITLE);

      await tap(view, CHECKED.label);

      await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith(tripScreen("trip-other")));
    });

    // A tap already waiting on it when the sign-out lets it go: told it wasn't saved, it goes on as a tap does.
    it("lets a tap already waiting on it go on when a sign-out lets it go", async () => {
      await sendAndClose();
      const view = await open(CARDS_TITLE);
      await tap(view, CHECKED.label);
      expect(within(cardOf(view, CHECKED.label)).getByTestId("trip-saving")).toBeTruthy();

      await act(async () => tripSave.reset());

      await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith(tripScreen("trip-other")));
    });

    it("doesn't hold up a quiz on another account", async () => {
      await sendAndClose();
      mockSession.uid = "uid-2";
      const view = await open(CARDS_TITLE);

      await tap(view, CHECKED.label);

      await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith(tripScreen("trip-other")));
      mockSession.uid = "uid-1";
    });

    it("doesn't hold up a quiz on other answers", async () => {
      await sendAndClose();
      const other = through([...SHORT.slice(0, 14), { step: "food", value: false }]);
      const view = await openTrips(other);

      await fireEvent.press(view.getAllByTestId("trip-card")[0]);

      await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith(tripScreen("trip-other")));
    });
  });

  it("starts the quiz again from the foot of the cards, with nothing kept", async () => {
    const view = await openTrips(short(15));

    await tap(view, "Start Again");

    expect(view.getByText("Where do you start?")).toBeTruthy();
    expect(view.queryByLabelText("Back")).toBeNull();
    await waitFor(async () => expect(await AsyncStorage.getItem(KEY)).toBeNull());
    expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
  });
});

// The trips aren't kept on the phone, only the answers and the trip saved last: they are built again, and the quiz
// opens on its cards.
describe("a quiz left on the trips", () => {
  it("opens again on the trip cards", async () => {
    const view = await openTrips(short(15));

    expect(build).toHaveBeenCalledTimes(1);
    expect(view.getByText(CARDS_TITLE)).toBeTruthy();
    expect(view.getAllByTestId("trip-card")).toHaveLength(2);
    expect(await saved()).toEqual(short(15));
  });

  // An older version showed the trip, read-only, before saving it: a quiz left there opens on that trip's taste, which
  // is what the picked trip is in 1.7.
  it("opens on the trip's taste when it was left on the trip of an older version", async () => {
    const view = await openTrips({ ...picked(short(15), BUILT.key), step: "reveal" } as unknown as Quiz);

    expect(view.queryByText(CARDS_TITLE)).toBeNull();
    expect(view.getByText(BUILT.label)).toBeTruthy();
    expect(view.getByText("Unlock This Trip")).toBeTruthy();
    expect(view.getByText("Save it to Trips and change anything.")).toBeTruthy();
    // the trip alone's price, on the paywall's button
    await fireEvent.press(view.getByText("Unlock This Trip"));
    expect(within(view.getByTestId("paywall")).getAllByText("Unlock This Trip · $15.00").length).toBeGreaterThan(0);
  });
});

// Once its trip is saved, the quiz is done with (owner, 2026-11-28: "the trip builder doesnt really reset"): cleared,
// so the next open, from the Trips tab, the tour or the trip's menu, is its first question with nothing answered. A
// quiz closed before any save opens again where it was left, as ever.
describe("once its trip is saved", () => {
  it("is cleared, and opens next on its first question with nothing answered", async () => {
    const view = await openTrips(short(15));

    await tap(view, CHECKED.label);
    await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalled());
    await waitFor(async () => expect(await saved()).toBeNull());
    await view.unmount();
    jest.useRealTimers();
    mockLog.mockClear();

    const next = await open();
    expect(next.queryByLabelText("Back")).toBeNull();
    expect(next.getAllByTestId("town-card").map((c: any) => c.props.accessibilityState.selected)).toEqual([false, false, false, false]);
    // a new visit: its first answer begins the quiz again
    await tap(next, "Queenstown");
    expect(mockLog.mock.calls[0]).toEqual(["quiz_start", { from: "other" }]);
  });

  // Closed while it saved, and a new quiz begun meanwhile: the save that lands clears only the answers it saved.
  it("leaves a quiz begun since the save went out", async () => {
    let finish: (id: string) => void = () => {};
    mockTrips.saveItinerary = jest.fn(() => new Promise<string>((resolve) => (finish = resolve)));
    const view = await openTrips(short(15));
    await tap(view, CHECKED.label);
    await view.unmount();
    await AsyncStorage.setItem(KEY, JSON.stringify(after(3)));

    await act(async () => finish("trip-new"));

    expect(await saved()).toEqual(after(3));
  });

  it("is cleared when the one trip that fits is saved by itself", async () => {
    onlyChecked();
    await openTrips(short(15));

    await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalled());
    await waitFor(async () => expect(await saved()).toBeNull());
  });

  // Not saved: the answers stay, for the cards again or to try again.
  it("isn't cleared by a Replace cancelled, or a save that failed", async () => {
    const alertSpy: jest.SpyInstance = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const press = (text: string) =>
      act(async () => alertSpy.mock.calls[alertSpy.mock.calls.length - 1][2].find((b: any) => b.text === text).onPress?.());
    mockTrips.itineraries = [MINE];
    mockTrips.saveItinerary = jest.fn().mockRejectedValue(new Error("no signal"));
    const view = await openTrips(short(15));

    await tap(view, CHECKED.label);
    await press("Cancel");
    expect(await saved()).toEqual(short(15));

    await tap(view, CHECKED.label);
    await press("Replace");
    await waitFor(() => expect(alertSpy).toHaveBeenCalledWith("Couldn’t save the trip. Try again."));
    expect(await saved()).toEqual(short(15));
    alertSpy.mockRestore();
  });

  it("keeps a quiz closed before any save, which opens again where it was left", async () => {
    const view = await from(7, "How active?");
    await tap(view, "Some walking");
    await view.unmount();

    const again = await open("How much driving?");
    expect(again.getByLabelText("Back")).toBeTruthy();
  });
});

// The quiz's events: its start and its finish, quiz_start and trip_saved, as the website's quiz names them
// (kiwiguide-site public/plan/quiz.js). Not the website's quiz_step for each answer: in the app only the start and
// the finish count (owner, 2026-11-28: "steps dont matter in the app only start and finish"). Who's travelling and
// how old, asked for analytics only, go with trip_saved.
describe("analytics", () => {
  const logged = (name: string) => mockLog.mock.calls.filter((c) => c[0] === name).map((c) => c[1]);
  // Analytics' limits (Firebase, GA4): names to 40 characters, values to 100, 25 params, and nothing about the person.
  const withinLimits = () => {
    for (const [name, params = {}] of mockLog.mock.calls) {
      expect(name.length).toBeLessThanOrEqual(40);
      expect(Object.keys(params).length).toBeLessThanOrEqual(25);
      for (const [key, value] of Object.entries(params)) {
        expect(key.length).toBeLessThanOrEqual(40);
        expect(String(value).length).toBeLessThanOrEqual(100);
        expect(String(value)).not.toMatch(/kia@ora\.nz|uid-1/);
      }
    }
  };
  // The website's measureParams: what the trip is and the answers it was built for, fixed ids and numbers only; and
  // the two analytics-only answers, as the quiz keeps them.
  const MEASURE = { kind: "suggested", days: 4, start: "queenstown", end: "queenstown", pace: "some", drive: 240, who: "couple", age: "30-44" };

  it.each([
    ["the tour", { from: "tour" }, "tour"],
    ["the Trips tab", { from: "trips" }, "trips"],
    ["the trip's menu", { from: "menu" }, "menu"],
    ["anywhere else", {}, "other"],
    ["an address it doesn't know", { from: "somewhere" }, "other"],
  ])("starts a fresh quiz from %s with quiz_start, once, as its first answer is given", async (_way, params, from) => {
    mockParams = params as Record<string, string>;
    const view = await open();
    expect(mockLog).not.toHaveBeenCalled();

    await tap(view, "Queenstown", "About a week");

    expect(mockLog.mock.calls).toEqual([["quiz_start", { from }]]);
  });

  // The whole quiz, by hand, to a saved trip: its start and its finish, once each, and nothing for the answers on
  // the way.
  it("sends one quiz_start and one trip_saved for the whole quiz, within analytics' limits", async () => {
    jest.useFakeTimers();
    const view = await open();

    await tap(view, "Queenstown", "A long weekend", "Next", "Finish back in Queenstown", NEXT1, "Summer", MONTH, UNSURE);
    await tap(view, "Some walking", "Some", "Couple", "30–44", "Nature", "Next", NEXT2);
    await swipeAll(view);
    await tap(view, "Yes");
    await wait();
    await tap(view, CHECKED.label);
    await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalled());

    expect(mockLog.mock.calls).toEqual([
      ["quiz_start", { from: "other" }],
      ["trip_saved", { trip: CHECKED.key, replaced: "false", ...MEASURE }],
    ]);
    withinLimits();
  });

  // Opened again part way, and its first question answered again: the quiz was begun before.
  it("doesn't start a quiz opened again part way", async () => {
    const view = await from(1, "How long have you got?");

    await fireEvent.press(view.getByLabelText("Back"));
    await tap(view, "Queenstown");

    expect(mockLog).not.toHaveBeenCalled();
  });

  // One quiz_start a visit, as the website sends it (quiz.js 395–396; its Start Again, 921, doesn't send another).
  it("doesn't start again after Start Again: one a visit", async () => {
    mockParams = { from: "trips" };
    const view = await openTrips(short(15));

    await tap(view, "Start Again", "Christchurch");

    expect(mockLog).not.toHaveBeenCalled();
  });

  // Two taps land before the next question is drawn, both on the one before: the quiz takes the first, and only
  // the answer it took begins it.
  it("sends one quiz_start for two taps in one go", async () => {
    const view = await open();
    const town = view.getByText("Queenstown");

    await act(async () => {
      void fireEvent.press(town);
      void fireEvent.press(town);
    });

    expect(view.getByText("How long have you got?")).toBeTruthy();
    expect(mockLog.mock.calls).toEqual([["quiz_start", { from: "other" }]]);
  });

  it("logs nothing on Back", async () => {
    const view = await from(9, "Who’s travelling?");

    await fireEvent.press(view.getByLabelText("Back"));
    await fireEvent.press(view.getByLabelText("Back"));

    expect(view.getByText("How active?")).toBeTruthy();
    expect(mockLog).not.toHaveBeenCalled();
  });

  describe("a trip saved", () => {
    let alertSpy: jest.SpyInstance;
    beforeEach(() => {
      alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    });
    afterEach(() => alertSpy.mockRestore());
    const press = (text: string) =>
      act(async () => alertSpy.mock.calls[alertSpy.mock.calls.length - 1][2].find((b: any) => b.text === text).onPress?.());

    it("sends trip_saved once it is saved, with the trip, that it replaced nothing, and its params", async () => {
      let finish: (id: string) => void = () => {};
      mockTrips.saveItinerary = jest.fn(() => new Promise<string>((resolve) => (finish = resolve)));
      const view = await openTrips(short(15));

      await tap(view, CHECKED.label);
      expect(mockLog).not.toHaveBeenCalled();

      await act(async () => finish("trip-new"));
      expect(mockLog.mock.calls).toEqual([["trip_saved", { trip: CHECKED.key, replaced: "false", ...MEASURE }]]);
      withinLimits();
    });

    it("says when it replaced a trip of theirs", async () => {
      mockTrips.itineraries = [MINE];
      mockTrips.saveItinerary = jest.fn(() => Promise.resolve(MINE.id));
      const view = await openTrips(short(15));
      await tap(view, CHECKED.label);

      await press("Replace");

      await waitFor(() => expect(logged("trip_saved")).toEqual([{ trip: CHECKED.key, replaced: "true", ...MEASURE }]));
    });

    // The age question skipped: "skip", as the quiz keeps it.
    it("says the age was skipped as the quiz keeps it", async () => {
      const view = await openTrips(through([...SHORT.slice(0, 10), { step: "age", value: "skip" }, ...SHORT.slice(11, 15)]));
      await tap(view, CHECKED.label);

      await waitFor(() => expect(logged("trip_saved")).toEqual([{ trip: CHECKED.key, replaced: "false", ...MEASURE, age: "skip" }]));
    });

    // Cancelled, then a save that failed: nothing was saved, so nothing is sent.
    it("sends nothing for a pick that wasn't saved", async () => {
      mockTrips.itineraries = [MINE];
      mockTrips.saveItinerary = jest.fn().mockRejectedValue(new Error("no signal"));
      const view = await openTrips(short(15));
      await tap(view, CHECKED.label);
      await press("Cancel");

      await tap(view, CHECKED.label);
      await press("Replace");
      await waitFor(() => expect(alertSpy).toHaveBeenCalledWith("Couldn’t save the trip. Try again."));

      expect(mockLog).not.toHaveBeenCalled();
    });
  });
});

// 1.7 (docs/plans/1.7-design.md, "The builder in the app"; the build plan's Task 9 and its rulings B1 to B14): a trip
// built for the answers, or a hand-checked one without premium, shows a taste of itself; any tap on it brings the
// paywall, and paying saves the trip and then spends the paid trip. A free trip, or one theirs already, saves on pick
// as in 1.6.
describe("a trip that is paid for (1.7)", () => {
  let alertSpy: jest.SpyInstance;
  beforeEach(() => {
    alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  });
  afterEach(() => alertSpy.mockRestore());
  // A button of the alert up last, pressed.
  const press = (text: string) =>
    act(async () => alertSpy.mock.calls[alertSpy.mock.calls.length - 1][2].find((b: any) => b.text === text).onPress?.());
  const redraw = (view: any) => view.rerender(<BuildTripScreen />);
  const logged = (name: string) => mockLog.mock.calls.filter((c) => c[0] === name).map((c) => c[1]);
  // The paywall, a sheet over the taste, and its own button (after its title, which can be the same words).
  const sheet = (view: any) => within(view.getByTestId("paywall"));
  const noSheet = (view: any) => expect(view.queryByTestId("paywall")).toBeNull();
  const sheetButton = (view: any, label: string) => {
    const all = sheet(view).getAllByText(label);
    return all[all.length - 1];
  };
  // The taste's fixed foot: its button, and the line over it.
  const foot = (view: any) => within(view.getByTestId("taste-foot"));
  // The paywall's button (Task 11, the website's paywall round 4): Unlock This Trip · the App Store's price; the paywall's title
  // and the button of a paid trip not yet used, the website's sentence case.
  const BUNDLE = "Unlock This Trip · $25.00";
  const ALONE = "Unlock This Trip · $15.00";
  const NO_CHARGE = "Unlock This Trip";
  // The trip page's bar (Task 10): its button, with no price (the paywall's button has it), and the line under it by offer.
  const UNLOCK = "Unlock This Trip";
  const MORE_LINE = "Save it, change anything and get every place in the guide.";
  const ALONE_LINE = "Save it to Trips and change anything.";
  const PAID_LINE = "Save it at no charge. You’ve already paid for a trip.";
  const FINISHING = "Finishing your purchase. This can take a moment.";
  const WENT = "Your purchase went through. It will show here once we can check it.";
  const PAID_UNUSED = "You’ve paid for a trip that isn’t saved yet. Unlock this one at no charge.";
  // The two cards for a long weekend from Queenstown, and one tapped: its taste.
  const tasteOf = async (label = BUILT.label) => {
    const view = await openTrips(short(15));
    await tap(view, label);
    return view;
  };
  // Unlock: the taste's button, then the paywall's own, with its price. The id made at that tap is the unlock's spend id.
  const unlock = async (view: any, label: string) => {
    await fireEvent.press(foot(view).getByText(UNLOCK));
    const made = mockUUID.mock.results.length;
    await fireEvent.press(sheetButton(view, label));
    return mockUUID.mock.results[made]?.value as string;
  };
  // The server grants it: a grant later than the tap, and the account's answer emptied and fetched afresh (the gate
  // loading), as the provider does for a trip.
  const granted = async (view: any, productId: string) => {
    mockPurchase.lastGrant = { productId, transactionId: "tx-1", at: Date.now() + 1 };
    Object.assign(mockGate, { loading: true, premium: false, paidTrips: 0 });
    await redraw(view);
  };
  // The fresh answer in: what was bought, on the account, and the purchase over.
  const answered = async (view: any, owned: { premium?: boolean; paidTrips?: number } = {}) => {
    Object.assign(mockGate, { loading: false, unknown: false, premium: true, paidTrips: 1, ...owned });
    mockPurchase.purchasingProductId = null;
    await redraw(view);
  };
  const first = (fn: jest.Mock) => fn.mock.invocationCallOrder[0];
  const opened = (id = "trip-new") => waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith(tripScreen(id)));

  it("a built trip without premium shows the taste, its paywall with Unlock This Trip · the bundle's price; nothing is saved", async () => {
    mockGate.premium = false;
    const view = await tasteOf();

    expect(view.queryByText(CARDS_TITLE)).toBeNull();
    expect(view.getByText(BUILT.label)).toBeTruthy();
    // its days, locked, as the guest's sample trip is drawn
    expect(view.getAllByLabelText(/^Day \d+, .*locked$/)).toHaveLength(4);
    expect(foot(view).getByText(UNLOCK)).toBeTruthy();
    expect(foot(view).getByText(MORE_LINE)).toBeTruthy();
    expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
    expect(mockBuy).not.toHaveBeenCalled();
    expect(mockSpend).not.toHaveBeenCalled();
    expect(logged("trip_saved")).toEqual([]);
    // kept on the phone as the trip picked: the quiz opens on it again
    await waitFor(async () => expect(await saved()).toEqual(picked(short(15), BUILT.key)));
    // the bundle's price, on the paywall's button
    await fireEvent.press(foot(view).getByText(UNLOCK));
    expect(sheetButton(view, BUNDLE)).toBeTruthy();
  });

  it("tapping a day opens the paywall; scrolling doesn't", async () => {
    mockGate.premium = false;
    const view = await tasteOf();

    await fireEvent.scroll(view.getByText("Day 1"), { nativeEvent: { contentOffset: { x: 0, y: 300 } } });
    noSheet(view);

    await fireEvent.press(view.getByText("Day 2"));

    expect(sheet(view).getByText(NO_CHARGE)).toBeTruthy();
    expect(sheet(view).getByText(BUNDLE)).toBeTruthy();
    expect(logged("paywall_shown")).toEqual([{ from: "builder", product: TRIP_PREMIUM_PRODUCT_ID }]);
    expect(mockBuy).not.toHaveBeenCalled();
  });

  // One title, and what each product gives, on its one button. Task 11 (the website's paywall round 4, in the app's
  // words): the line under the trip is the same for every offer, and each offer's own note leads into its list (the
  // plan's call 10 words it replaced); a paid trip not yet used keeps its line.
  it.each([
    ["a built trip, without premium: the bundle", { premium: false, paidTrips: 0 }, BUILT.label, BUNDLE, "You also get:"],
    [
      "a built trip, with premium: the trip alone",
      { premium: true, paidTrips: 0 },
      BUILT.label,
      ALONE,
      "You already have Premium so you only pay for this trip.",
    ],
    ["a hand-checked trip, without premium: premium", { premium: false, paidTrips: 0 }, CHECKED.label, "Unlock This Trip · $20.00", "You also get:"],
    ["a built trip with a paid trip not yet used", { premium: false, paidTrips: 1 }, BUILT.label, NO_CHARGE, PAID_UNUSED],
  ])("words the paywall for %s", async (_name, owned, label, button, body) => {
    Object.assign(mockGate, owned);
    const view = await tasteOf(label);

    await fireEvent.press(view.getByText("Day 1"));

    expect(sheet(view).getAllByText(NO_CHARGE).length).toBeGreaterThan(0);
    expect(sheet(view).getByText(body)).toBeTruthy();
    expect(sheetButton(view, button)).toBeTruthy();
    // what paying does, under the trip, wherever something is sold
    expect(sheet(view).queryByText("Pay once. Your trip is saved to Trips and yours to change.") !== null).toBe(button !== NO_CHARGE);
  });

  // Task 11: the paywall's page is for the trip the unlock is for: its card (its photos, its name a step quieter than the
  // title, where it goes, its days and when), then its days, each named by its best place, and the questions.
  it("shows the trip the unlock is for on the paywall's page: its card, its days by their best places, the questions", async () => {
    mockGate.premium = false;
    const view = await tasteOf();
    const trip = quizTrips(short(15).state, new Date()).find((t) => t.key === BUILT.key)!;
    await fireEvent.press(foot(view).getByText(UNLOCK));

    const card = within(sheet(view).getByTestId("paywall-trip"));
    expect(card.getByText(BUILT.label)).toBeTruthy();
    expect(card.getByText("Queenstown loop")).toBeTruthy();
    expect(card.getByText(`4 days · ${MONTH}`)).toBeTruthy();
    expect(card.getAllByTestId("band-photo").length).toBeGreaterThan(0);
    // each day by its first stop with a photo of its own that isn't a place to eat or stay (the website's best place),
    // with that photo
    const best = trip.days.map((d) => d.items.find((i) => i.thumb && !i.category.includes("Food") && !i.category.includes("Stay")));
    expect(best.every(Boolean)).toBe(true);
    const days = within(sheet(view).getByTestId("paywall-days"));
    expect(sheet(view).getByRole("header", { name: "Your trip, day by day" })).toBeTruthy();
    best.forEach((stop, n) => {
      const day = days.getByLabelText(`Day ${n + 1}, ${stop!.siteName}`);
      expect(within(day).getByTestId("day-photo").props.source).toEqual({ uri: stop!.thumb });
    });
    // the questions, each answer shown and hidden by its question
    expect(sheet(view).getByRole("header", { name: "Questions" })).toBeTruthy();
    expect(sheet(view).queryByText("Apple, through your App Store account.")).toBeNull();
    await fireEvent.press(sheet(view).getByRole("button", { name: "Who takes the payment?" }));
    expect(sheet(view).getByText("Apple, through your App Store account.")).toBeTruthy();
    await fireEvent.press(sheet(view).getByRole("button", { name: "Who takes the payment?" }));
    expect(sheet(view).queryByText("Apple, through your App Store account.")).toBeNull();
    expect(mockBuy).not.toHaveBeenCalled();
  });

  it("shows on the paywall the trip on screen, after Not Now and another pick, never the one before", async () => {
    mockGate.premium = false;
    const view = await tasteOf();
    await fireEvent.press(foot(view).getByText(UNLOCK));
    expect(within(sheet(view).getByTestId("paywall-trip")).getByText(BUILT.label)).toBeTruthy();
    await fireEvent.press(sheet(view).getByRole("button", { name: "Not Now" }));
    noSheet(view);

    await fireEvent.press(view.getByLabelText("Back"));
    await tap(view, CHECKED.label);
    await fireEvent.press(foot(view).getByText(UNLOCK));
    expect(within(sheet(view).getByTestId("paywall-trip")).getByText(CHECKED.label)).toBeTruthy();
    expect(sheet(view).queryByText(BUILT.label)).toBeNull();
    // the round X puts it away too; nothing was bought
    await fireEvent.press(within(sheet(view).getByTestId("paywall-top")).getByRole("button", { name: "Close" }));
    noSheet(view);
    expect(mockBuy).not.toHaveBeenCalled();
  });

  // Premium arriving from elsewhere while the paywall is open: nothing is sold now, so the short card, which never says
  // what paying does over a button that charges nothing (the website's line for a trip of Premium's instead).
  it("says nothing of paying once the trip is theirs while the paywall is open", async () => {
    mockGate.premium = false;
    const view = await tasteOf(CHECKED.label);
    await fireEvent.press(foot(view).getByText(UNLOCK));
    expect(sheet(view).getByText("Pay once. Your trip is saved to Trips and yours to change.")).toBeTruthy();

    mockGate.premium = true;
    await redraw(view);

    expect(sheet(view).queryByTestId("paywall-bar")).toBeNull();
    expect(sheet(view).queryByText(/Pay once/)).toBeNull();
    expect(sheet(view).getByText("Included with your Premium and yours to change.")).toBeTruthy();
    expect(sheetButton(view, NO_CHARGE)).toBeTruthy();
    expect(mockBuy).not.toHaveBeenCalled();
  });

  it("a free Christchurch trip saves on pick, with no paywall", async () => {
    mockGate.premium = false;
    const view = await openTrips(through(CHCH));
    const [free] = quizTrips(through(CHCH).state, new Date());
    expect(free.kind).toBe("suggested");
    expect(ITINERARY_TEMPLATES.find((t) => t.key === free.key)?.free).toBe(true);

    await tap(view, free.label);

    await opened();
    expect(mockTrips.saveItinerary.mock.calls[0][0]).toMatchObject({ title: free.label });
    noSheet(view);
    expect(logged("paywall_shown")).toEqual([]);
    expect(mockBuy).not.toHaveBeenCalled();
    expect(mockSpend).not.toHaveBeenCalled();
  });

  it("a hand-checked trip with premium saves on pick", async () => {
    const view = await openTrips(short(15));

    await tap(view, CHECKED.label);

    await opened();
    expect(mockTrips.saveItinerary.mock.calls[0][0]).toMatchObject({ title: CHECKED.label });
    noSheet(view);
    expect(mockBuy).not.toHaveBeenCalled();
    // never a paid trip spent on a hand-checked trip (B3)
    expect(mockSpend).not.toHaveBeenCalled();
  });

  // B3: premium, which a hand-checked trip sells, never takes a paid trip.
  it("saves a hand-checked trip once premium is bought for it, and spends no paid trip", async () => {
    mockGate.premium = false;
    const view = await tasteOf(CHECKED.label);
    expect(foot(view).getByText(UNLOCK)).toBeTruthy();
    expect(foot(view).getByText(MORE_LINE)).toBeTruthy();

    await unlock(view, "Unlock This Trip · $20.00");
    expect(mockBuy.mock.calls).toEqual([[PREMIUM_PRODUCT_ID]]);
    mockPurchase.lastGrant = { productId: PREMIUM_PRODUCT_ID, transactionId: "tx-1", at: Date.now() + 1 };
    await redraw(view);
    expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
    await answered(view, { premium: true, paidTrips: 0 });

    await opened();
    expect(mockTrips.saveItinerary.mock.calls[0][0]).toMatchObject({ title: CHECKED.label });
    expect(mockSpend).not.toHaveBeenCalled();
  });

  it("buy → grant → save → spendTrip(spend id), in that order", async () => {
    mockGate.premium = false;
    const view = await tasteOf();

    const spendId = await unlock(view, BUNDLE);

    expect(spendId).toMatch(/^uuid-\d+$/);
    expect(mockBuy.mock.calls).toEqual([[TRIP_PREMIUM_PRODUCT_ID]]);
    await granted(view, TRIP_PREMIUM_PRODUCT_ID);
    expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
    await answered(view);

    await opened();
    expect(mockTrips.saveItinerary.mock.calls[0][0]).toMatchObject({ title: BUILT.label, startArea: "queenstown" });
    expect(mockSpend.mock.calls).toEqual([[spendId]]);
    expect(first(mockBuy)).toBeLessThan(first(mockTrips.saveItinerary));
    expect(first(mockTrips.saveItinerary)).toBeLessThan(first(mockSpend));
    expect(first(mockSpend)).toBeLessThan(first(mockRouter.dismissTo));
    // the account is asked again once the trip is spent, so it isn't offered at no charge again
    expect(mockRecheck.mock.invocationCallOrder.some((n) => n > first(mockSpend))).toBe(true);
  });

  it("with a paid trip left: no price; Unlock saves, then spends", async () => {
    Object.assign(mockGate, { premium: false, paidTrips: 1 });
    const view = await tasteOf();

    expect(foot(view).getByText(UNLOCK)).toBeTruthy();
    expect(foot(view).getByText(PAID_LINE)).toBeTruthy();
    expect(view.queryByText(/\$/)).toBeNull();
    await fireEvent.press(foot(view).getByText(UNLOCK));
    expect(sheet(view).getByText(PAID_UNUSED)).toBeTruthy();
    expect(view.queryByText(/\$/)).toBeNull();
    const made = mockUUID.mock.results.length;
    await fireEvent.press(sheetButton(view, NO_CHARGE));

    await opened();
    expect(mockBuy).not.toHaveBeenCalled();
    expect(mockSpend.mock.calls).toEqual([[mockUUID.mock.results[made].value]]);
    expect(first(mockTrips.saveItinerary)).toBeLessThan(first(mockSpend));
    // nothing was offered for sale
    expect(logged("paywall_shown")).toEqual([]);
  });

  it("a failed spend keeps the saved trip and opens it", async () => {
    Object.assign(mockGate, { premium: false, paidTrips: 1 });
    mockSpend.mockImplementation(() => Promise.reject(new ApiError(503, "unavailable")));
    const view = await tasteOf();

    await unlock(view, NO_CHARGE);

    await opened();
    expect(mockTrips.saveItinerary).toHaveBeenCalledTimes(1);
    // sent once; its id is kept, to be settled before the next paid-trip unlock (fix round 2: N1, F5(b) withdrawn)
    expect(mockSpend).toHaveBeenCalledTimes(1);
    expect(await owedSpends("uid-1")).toEqual([mockSpend.mock.calls[0][0]]);
    expect(Sentry.captureException).toHaveBeenCalledWith(expect.any(ApiError));
    expect(alertSpy).not.toHaveBeenCalled();
    await waitFor(async () => expect(await saved()).toBeNull());
  });

  // 1.6's alert, whose Cancel is the "Not Now": asked before any payment, never after (call 8).
  it("with a trip on the account: Start a New Trip? shows before paying; Not Now starts no purchase", async () => {
    mockGate.premium = false;
    mockTrips.itineraries = [MINE];
    mockTrips.saveItinerary = jest.fn(() => Promise.resolve(MINE.id));
    const view = await tasteOf();

    await unlock(view, BUNDLE);

    expect(alertSpy).toHaveBeenCalledWith("Start a New Trip?", "This replaces Hot Pools Weekend and its places.", [
      expect.objectContaining({ text: "Cancel", style: "cancel" }),
      expect.objectContaining({ text: "Replace" }),
    ]);
    expect(mockBuy).not.toHaveBeenCalled();
    await press("Cancel");
    expect(mockBuy).not.toHaveBeenCalled();
    expect(mockTrips.saveItinerary).not.toHaveBeenCalled();

    await fireEvent.press(sheetButton(view, BUNDLE));
    expect(mockBuy).not.toHaveBeenCalled();
    await press("Replace");
    expect(mockBuy.mock.calls).toEqual([[TRIP_PREMIUM_PRODUCT_ID]]);
    expect(alertSpy.mock.invocationCallOrder[1]).toBeLessThan(first(mockBuy));
    await granted(view, TRIP_PREMIUM_PRODUCT_ID);
    await answered(view);

    await opened(MINE.id);
    expect(mockTrips.saveItinerary.mock.calls[0][0]).toMatchObject({ id: MINE.id, title: BUILT.label });
    expect(mockSpend).toHaveBeenCalledTimes(1);
  });

  it("a second bought trip replacing the same saved trip spends with a new spend id", async () => {
    Object.assign(mockGate, { premium: false, paidTrips: 1 });
    mockTrips.itineraries = [MINE];
    mockTrips.saveItinerary = jest.fn(() => Promise.resolve(MINE.id));
    const view = await tasteOf();
    await unlock(view, NO_CHARGE);
    await press("Replace");
    await opened(MINE.id);
    await view.unmount();
    jest.useRealTimers();

    // Later, another trip paid for, saved over the same trip (it keeps its id).
    await AsyncStorage.setItem(KEY, JSON.stringify(short(15)));
    const again = await open(CARDS_TITLE);
    await tap(again, BUILT.label);
    await unlock(again, NO_CHARGE);
    await press("Replace");
    await waitFor(() => expect(mockSpend).toHaveBeenCalledTimes(2));

    expect(mockTrips.saveItinerary.mock.calls.map((c: any) => c[0].id)).toEqual([MINE.id, MINE.id]);
    const [[one], [two]] = mockSpend.mock.calls;
    expect(one).not.toBe(two);
  });

  it("a failed save after paying keeps the paid trip; Unlock again is at no charge", async () => {
    mockGate.premium = false;
    mockTrips.saveItinerary = jest.fn().mockRejectedValueOnce(new Error("no signal")).mockResolvedValueOnce("trip-new");
    const view = await tasteOf();
    await unlock(view, BUNDLE);
    await granted(view, TRIP_PREMIUM_PRODUCT_ID);

    await answered(view);

    await waitFor(() => expect(alertSpy).toHaveBeenCalledWith("Couldn’t save the trip. Try again."));
    expect(mockSpend).not.toHaveBeenCalled();
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    // the same trip, its paid trip still on the account
    expect(view.getByText(BUILT.label)).toBeTruthy();
    expect(foot(view).getByText(UNLOCK)).toBeTruthy();
    expect(foot(view).getByText(PAID_LINE)).toBeTruthy();
    expect(view.queryByText(/\$/)).toBeNull();

    await unlock(view, NO_CHARGE);

    await opened();
    expect(mockBuy).toHaveBeenCalledTimes(1);
    expect(mockSpend).toHaveBeenCalledTimes(1);
  });

  it("purchases can't be checked: Can’t check your purchases with Try Again; no purchase starts", async () => {
    Object.assign(mockGate, { premium: false, unknown: true });
    const view = await tasteOf();

    expect(foot(view).getByText("Can’t check your purchases right now")).toBeTruthy();
    expect(view.queryByText(/\$/)).toBeNull();
    await fireEvent.press(foot(view).getByText("Try Again"));
    expect(mockRecheck).toHaveBeenCalledTimes(1);

    await fireEvent.press(view.getByText("Day 1"));
    expect(sheet(view).getByText("Can’t check your purchases")).toBeTruthy();
    await fireEvent.press(sheet(view).getByText("Try Again"));
    expect(mockRecheck).toHaveBeenCalledTimes(2);
    expect(mockBuy).not.toHaveBeenCalled();
    expect(logged("paywall_shown")).toEqual([]);

    // the check works: the paywall, with the price
    mockGate.unknown = false;
    await redraw(view);
    expect(sheetButton(view, BUNDLE)).toBeTruthy();
  });

  it("killed after paying: the reopened quiz shows the trip with Unlock at no charge", async () => {
    Object.assign(mockGate, { premium: true, paidTrips: 1 });

    const view = await openTrips(picked(short(15), BUILT.key));

    expect(view.queryByText(CARDS_TITLE)).toBeNull();
    expect(view.getByText(BUILT.label)).toBeTruthy();
    expect(foot(view).getByText(UNLOCK)).toBeTruthy();
    expect(foot(view).getByText(PAID_LINE)).toBeTruthy();
    expect(view.queryByText(/\$/)).toBeNull();
    expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
    expect(mockSpend).not.toHaveBeenCalled();

    await unlock(view, NO_CHARGE);

    await opened();
    expect(mockSpend).toHaveBeenCalledTimes(1);
    expect(mockBuy).not.toHaveBeenCalled();
  });

  // B1: nothing is sold until what the account owns is known.
  it("waits while what the account owns is loading: no price, no paywall, no purchase", async () => {
    Object.assign(mockGate, { loading: true, premium: false, paidTrips: 0 });
    const view = await tasteOf();

    expect(foot(view).getByText(UNLOCK)).toBeTruthy();
    expect(foot(view).getByText(ALONE_LINE)).toBeTruthy();
    expect(view.queryByText(/\$/)).toBeNull();
    await fireEvent.press(foot(view).getByText(UNLOCK));
    await fireEvent.press(view.getByText("Day 1"));
    noSheet(view);
    expect(mockBuy).not.toHaveBeenCalled();

    mockGate.loading = false;
    await redraw(view);
    expect(foot(view).getByText(UNLOCK)).toBeTruthy();
    expect(foot(view).getByText(MORE_LINE)).toBeTruthy();
    // the bundle's price, on the paywall's button
    await fireEvent.press(foot(view).getByText(UNLOCK));
    expect(sheetButton(view, BUNDLE)).toBeTruthy();
  });

  // B2: the provider empties the account's answer when a trip is granted, so the gate loads in the middle of it.
  it("holds its place while the gate checks again mid-purchase, says it went through, then unlocks at no charge", async () => {
    const view = await tasteOf();
    await unlock(view, ALONE);
    expect(mockBuy.mock.calls).toEqual([[TRIP_PRODUCT_ID]]);

    await granted(view, TRIP_PRODUCT_ID);

    expect(view.getByText(BUILT.label)).toBeTruthy();
    expect(foot(view).getByText(FINISHING)).toBeTruthy();
    expect(view.queryByText(/\$/)).toBeNull();
    expect(view.queryByLabelText("Back")).toBeNull();
    expect(view.queryByText(CARDS_TITLE)).toBeNull();

    // no fresh answer: the provider's own "went through", with Try Again; the gate can't check
    mockPurchase.purchasingProductId = null;
    mockPurchase.error = { productId: TRIP_PRODUCT_ID, message: WENT };
    Object.assign(mockGate, { loading: false, unknown: true });
    await redraw(view);
    expect(foot(view).getByText(WENT)).toBeTruthy();
    expect(view.queryByText(/\$/)).toBeNull();
    await fireEvent.press(foot(view).getByText("Try Again"));
    expect(mockRecheck).toHaveBeenCalled();
    expect(mockBuy).toHaveBeenCalledTimes(1);
    expect(await saved()).toEqual(picked(short(15), BUILT.key));

    // the check works: unlocked with no other tap, at no charge
    mockPurchase.error = null;
    await answered(view);

    await opened();
    expect(mockTrips.saveItinerary).toHaveBeenCalledTimes(1);
    expect(mockSpend).toHaveBeenCalledTimes(1);
    expect(mockBuy).toHaveBeenCalledTimes(1);
  });

  // B2: the one trip that fits keeps its taste, and its price, while the gate checks again: no waiting screen.
  it("keeps the one trip's taste while the gate checks again", async () => {
    const view = await openTrips(after(15));
    expect(foot(view).getByText(UNLOCK)).toBeTruthy();
    expect(foot(view).getByText(ALONE_LINE)).toBeTruthy();

    Object.assign(mockGate, { loading: true, premium: false, paidTrips: 0 });
    await redraw(view);

    expect(view.getByText(WEEK.label)).toBeTruthy();
    expect(view.queryByText(WAITING)).toBeNull();
    expect(foot(view).getByText(UNLOCK)).toBeTruthy();
    expect(foot(view).getByText(ALONE_LINE)).toBeTruthy();
    await fireEvent.press(foot(view).getByText(UNLOCK));
    noSheet(view);
    expect(mockBuy).not.toHaveBeenCalled();
    // the account's answer back as before (premium): the trip alone's price, on the paywall's button
    Object.assign(mockGate, { loading: false, premium: true });
    await redraw(view);
    await fireEvent.press(foot(view).getByText(UNLOCK));
    expect(sheetButton(view, ALONE)).toBeTruthy();
  });

  // The same for an account without premium: the bundle kept, whose line isn't the one a trip not known yet has.
  it("keeps the one trip's offer while the gate checks again: the bundle's line, not the trip alone's", async () => {
    mockGate.premium = false;
    const view = await openTrips(after(15));
    expect(foot(view).getByText(MORE_LINE)).toBeTruthy();

    Object.assign(mockGate, { loading: true, premium: false, paidTrips: 0 });
    await redraw(view);

    expect(view.getByText(WEEK.label)).toBeTruthy();
    expect(foot(view).getByText(MORE_LINE)).toBeTruthy();
    expect(foot(view).queryByText(ALONE_LINE)).toBeNull();
    await fireEvent.press(foot(view).getByText(UNLOCK));
    noSheet(view);
    expect(mockBuy).not.toHaveBeenCalled();
    // the account's answer back: the bundle's price, on the paywall's button
    mockGate.loading = false;
    await redraw(view);
    await fireEvent.press(foot(view).getByText(UNLOCK));
    expect(sheetButton(view, BUNDLE)).toBeTruthy();
  });

  // After 1.7: purchases that couldn't be checked, and no answer saved. Try again (the bar's or the card's) puts what
  // the account owns back to loading, not unknown; the one trip's taste and its can't-check card stay up through it,
  // the waiting screen never drawn between, and nothing can be bought while it checks.
  describe("Try again with no answer saved", () => {
    const CANT_CHECK = "Can’t check your purchases right now";
    let waits: jest.SpyInstance;
    beforeEach(() => {
      Object.assign(mockGate, { premium: false, unknown: true });
    });
    afterEach(() => waits?.mockRestore());
    // The waiting screen, watched from here on: drawn even once, it shows.
    const watchWaiting = () => (waits = jest.spyOn(require("@/components/tripBuilder/QuizSteps"), "WaitStep"));
    // The check asked again, with no answer saved.
    const reloading = async (view: any) => {
      Object.assign(mockGate, { loading: true, unknown: false });
      await redraw(view);
    };

    it("keeps the one trip's taste and its open card through the card's Try Again; fails again as before", async () => {
      const view = await openTrips(after(15));
      await fireEvent.press(view.getByText("Day 1"));
      expect(sheet(view).getByText("Can’t check your purchases")).toBeTruthy();
      watchWaiting();

      await fireEvent.press(sheet(view).getByText("Try Again"));
      expect(mockRecheck).toHaveBeenCalledTimes(1);
      await reloading(view);

      expect(view.getByText(WEEK.label)).toBeTruthy();
      expect(sheet(view).getByText("Can’t check your purchases")).toBeTruthy();
      expect(foot(view).getByText(CANT_CHECK)).toBeTruthy();
      expect(view.queryByText(WAITING)).toBeNull();
      // the card's Try Again only checks again
      await fireEvent.press(sheet(view).getByText("Try Again"));
      expect(mockRecheck).toHaveBeenCalledTimes(2);

      // it fails again
      Object.assign(mockGate, { loading: false, unknown: true });
      await redraw(view);
      expect(sheet(view).getByText("Can’t check your purchases")).toBeTruthy();
      expect(foot(view).getByText(CANT_CHECK)).toBeTruthy();
      expect(waits).not.toHaveBeenCalled();
      expect(mockBuy).not.toHaveBeenCalled();
      expect(logged("paywall_shown")).toEqual([]);
    });

    it("keeps the one trip's taste through the bar's Try again; nothing opens or buys; a paid trip keeps it after", async () => {
      const view = await openTrips(after(15));
      expect(foot(view).getByText(CANT_CHECK)).toBeTruthy();
      watchWaiting();

      await fireEvent.press(foot(view).getByText("Try Again"));
      expect(mockRecheck).toHaveBeenCalledTimes(1);
      await reloading(view);

      expect(view.getByText(WEEK.label)).toBeTruthy();
      expect(foot(view).getByText(CANT_CHECK)).toBeTruthy();
      await fireEvent.press(view.getByText("Day 1"));
      noSheet(view);
      expect(mockBuy).not.toHaveBeenCalled();

      // the answer, without premium: the trip is paid for, its taste kept, the bundle's price on the paywall
      Object.assign(mockGate, { loading: false, unknown: false });
      await redraw(view);
      expect(view.getByText(WEEK.label)).toBeTruthy();
      expect(foot(view).getByText(MORE_LINE)).toBeTruthy();
      expect(foot(view).queryByText(CANT_CHECK)).toBeNull();
      await fireEvent.press(foot(view).getByText(UNLOCK));
      expect(sheetButton(view, BUNDLE)).toBeTruthy();
      expect(waits).not.toHaveBeenCalled();
      expect(mockBuy).not.toHaveBeenCalled();
    });

    it("takes the one trip once the answer says it's theirs", async () => {
      onlyChecked();
      const view = await openTrips(short(15));
      expect(view.getByText(CHECKED.label)).toBeTruthy();
      watchWaiting();

      await fireEvent.press(foot(view).getByText("Try Again"));
      await reloading(view);
      expect(view.getByText(CHECKED.label)).toBeTruthy();
      expect(waits).not.toHaveBeenCalled();
      expect(mockTrips.saveItinerary).not.toHaveBeenCalled();

      // the answer: premium, so the hand-checked trip is theirs, taken as picked behind the waiting screen
      Object.assign(mockGate, { loading: false, premium: true });
      await redraw(view);

      await opened();
      expect(mockTrips.saveItinerary.mock.calls[0][0]).toMatchObject({ title: CHECKED.label });
      expect(mockBuy).not.toHaveBeenCalled();
    });

    // Another account's first load is no reload of this one's answer: it never takes on "can't check", and waits as
    // any first load does. Straight from one account to the other, as a guest between would forget the answer anyway.
    it("doesn't hand another account's first load this one's can't-check", async () => {
      const view = await openTrips(after(15));
      expect(foot(view).getByText(CANT_CHECK)).toBeTruthy();

      mockSession.uid = "uid-2";
      Object.assign(mockGate, { loading: true, unknown: false });
      await redraw(view);

      expect(view.getByText(WAITING)).toBeTruthy();
      expect(view.queryByText(CANT_CHECK)).toBeNull();
      expect(view.queryByText(WEEK.label)).toBeNull();
    });
  });

  // B5: one unlock at a time.
  it("starts one purchase for two taps, and saves and spends once while the gate flips", async () => {
    mockGate.premium = false;
    let finishSave: (id: string) => void = () => {};
    mockTrips.saveItinerary = jest.fn(() => new Promise<string>((resolve) => (finishSave = resolve)));
    const view = await tasteOf();
    expect(foot(view).getByText(MORE_LINE)).toBeTruthy();
    await fireEvent.press(foot(view).getByText(UNLOCK));
    const button = sheetButton(view, BUNDLE);

    await act(async () => {
      void fireEvent.press(button);
      void fireEvent.press(button);
    });

    expect(mockBuy).toHaveBeenCalledTimes(1);
    await granted(view, TRIP_PREMIUM_PRODUCT_ID);
    await answered(view);
    expect(mockTrips.saveItinerary).toHaveBeenCalledTimes(1);
    Object.assign(mockGate, { loading: true });
    await redraw(view);
    Object.assign(mockGate, { loading: false });
    await redraw(view);
    expect(mockTrips.saveItinerary).toHaveBeenCalledTimes(1);

    await act(async () => finishSave("trip-new"));

    await opened();
    await redraw(view);
    expect(mockTrips.saveItinerary).toHaveBeenCalledTimes(1);
    expect(mockSpend).toHaveBeenCalledTimes(1);
    expect(mockBuy).toHaveBeenCalledTimes(1);
  });

  // B6: only the App Store's own price, and none when it hasn't given one.
  it("names no price the store hasn't given", async () => {
    mockGate.premium = false;
    mockPurchase.prices = {};
    const view = await tasteOf();

    expect(foot(view).getByText(MORE_LINE)).toBeTruthy();
    await fireEvent.press(foot(view).getByText(UNLOCK));
    expect(view.queryByText(/\$|NZD|USD/)).toBeNull();
    await fireEvent.press(sheetButton(view, NO_CHARGE));

    expect(mockBuy.mock.calls).toEqual([[TRIP_PREMIUM_PRODUCT_ID]]);
  });

  describe("after the purchase is asked for (B13, B14)", () => {
    it("waits for a grant the account doesn't show yet: no price, no second purchase, then saves and spends once", async () => {
      const view = await tasteOf();
      await unlock(view, ALONE);
      // The page asked once as it opened (final review I1); the wait's own asks from here.
      expect(mockRecheck).toHaveBeenCalledTimes(1);
      mockRecheck.mockClear();

      // granted, but the payment service still says no paid trip
      mockPurchase.lastGrant = { productId: TRIP_PRODUCT_ID, transactionId: "tx-1", at: Date.now() + 1 };
      mockPurchase.purchasingProductId = null;
      await redraw(view);

      expect(foot(view).getByText(FINISHING)).toBeTruthy();
      expect(view.queryByText(/\$/)).toBeNull();
      await fireEvent.press(view.getByText("Day 2"));
      noSheet(view);
      expect(mockBuy).toHaveBeenCalledTimes(1);
      // asked again at a steady pace
      await act(async () => void jest.advanceTimersByTime(2000));
      expect(mockRecheck).toHaveBeenCalledTimes(1);
      await act(async () => void jest.advanceTimersByTime(2000));
      expect(mockRecheck).toHaveBeenCalledTimes(2);

      mockGate.paidTrips = 1;
      await redraw(view);

      await opened();
      await redraw(view);
      expect(mockTrips.saveItinerary).toHaveBeenCalledTimes(1);
      expect(mockSpend).toHaveBeenCalledTimes(1);
      expect(first(mockTrips.saveItinerary)).toBeLessThan(first(mockSpend));
      expect(mockBuy).toHaveBeenCalledTimes(1);
    });

    it("brings the button and its price back after a cancel, and a tap can buy", async () => {
      // a grant from earlier, before this tap, isn't this purchase's
      mockPurchase.lastGrant = { productId: TRIP_PRODUCT_ID, transactionId: "tx-0", at: Date.now() - 60000 };
      const view = await tasteOf();
      await unlock(view, ALONE);
      expect(sheet(view).getByText(FINISHING)).toBeTruthy();

      // cancelled: the purchase is over, with no grant
      mockPurchase.purchasingProductId = null;
      await redraw(view);

      expect(foot(view).getByText(UNLOCK)).toBeTruthy();
      expect(foot(view).getByText(ALONE_LINE)).toBeTruthy();
      await fireEvent.press(sheetButton(view, ALONE));
      expect(mockBuy).toHaveBeenCalledTimes(2);
      expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
    });

    it("gives up waiting at its limit with the went-through message, and a later check that shows the trip carries on at no charge", async () => {
      const view = await tasteOf();
      await unlock(view, ALONE);
      mockPurchase.lastGrant = { productId: TRIP_PRODUCT_ID, transactionId: "tx-1", at: Date.now() + 1 };
      mockPurchase.purchasingProductId = null;
      await redraw(view);

      await act(async () => void jest.advanceTimersByTime(30000));
      expect(view.queryByText(WENT)).toBeNull();
      await act(async () => void jest.advanceTimersByTime(2000));

      expect(foot(view).getByText(WENT)).toBeTruthy();
      expect(view.queryByText(/\$/)).toBeNull();
      const asked = mockRecheck.mock.calls.length;
      await act(async () => void jest.advanceTimersByTime(20000));
      expect(mockRecheck).toHaveBeenCalledTimes(asked);
      await fireEvent.press(foot(view).getByText("Try Again"));
      expect(mockRecheck).toHaveBeenCalledTimes(asked + 1);
      expect(mockBuy).toHaveBeenCalledTimes(1);

      mockGate.paidTrips = 1;
      await redraw(view);

      await opened();
      expect(mockSpend).toHaveBeenCalledTimes(1);
      expect(mockBuy).toHaveBeenCalledTimes(1);
    });

    // A tap the provider holds for Ask to Buy: nothing goes under way, only its message.
    it("shows Ask to Buy's message on the taste, saves and spends nothing, and the button still works", async () => {
      const APPROVAL = "Your purchase is waiting for someone to approve it. It unlocks once they do.";
      mockBuy.mockImplementation((productId: string) => {
        mockPurchase.error = { productId, message: APPROVAL };
      });
      const view = await tasteOf();

      await unlock(view, ALONE);

      expect(foot(view).getByText(APPROVAL)).toBeTruthy();
      expect(foot(view).getByText(UNLOCK)).toBeTruthy();
      expect(foot(view).getByText(ALONE_LINE)).toBeTruthy();
      expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
      expect(mockSpend).not.toHaveBeenCalled();
      await fireEvent.press(foot(view).getByText(UNLOCK));
      await fireEvent.press(sheetButton(view, ALONE));
      expect(mockBuy).toHaveBeenCalledTimes(2);
    });

    // A tap the provider holds for a trip paid for and not settled: under way with no App Store sheet, then granted.
    it("saves then spends once when a held tap goes under way, is granted, and the paid trip shows", async () => {
      const view = await tasteOf();
      await unlock(view, ALONE);
      expect(foot(view).getByText(FINISHING)).toBeTruthy();

      mockPurchase.lastGrant = { productId: TRIP_PRODUCT_ID, transactionId: "tx-held", at: Date.now() + 1 };
      await redraw(view);
      mockPurchase.purchasingProductId = null;
      mockGate.paidTrips = 1;
      await redraw(view);

      await opened();
      await redraw(view);
      await redraw(view);
      expect(mockTrips.saveItinerary).toHaveBeenCalledTimes(1);
      expect(mockSpend).toHaveBeenCalledTimes(1);
      expect(first(mockTrips.saveItinerary)).toBeLessThan(first(mockSpend));
      expect(mockBuy).toHaveBeenCalledTimes(1);
    });

    it("asks for no other purchase while one is under way, purchasing and then pending", async () => {
      const view = await tasteOf();
      await unlock(view, ALONE);
      // The trip page's own days (the paywall's page, still up, has day cards of its own: Task 11).
      const tasteDay = (words: string) => within(view.getByTestId("trip-list-pane")).getByText(words);

      await fireEvent.press(tasteDay("Day 1"));
      expect(sheet(view).queryByText(ALONE)).toBeNull();
      expect(foot(view).queryByText(UNLOCK)).toBeNull();
      mockPurchase.purchasingProductId = null;
      mockPurchase.pendingProductId = TRIP_PRODUCT_ID;
      await redraw(view);
      expect(foot(view).getByText(FINISHING)).toBeTruthy();
      await fireEvent.press(tasteDay("Day 2"));
      expect(view.queryByText(ALONE)).toBeNull();

      expect(mockBuy).toHaveBeenCalledTimes(1);
    });

    it("offers no purchase of a trip already under way when the taste opens", async () => {
      mockPurchase.pendingProductId = TRIP_PRODUCT_ID;
      const view = await tasteOf();

      expect(foot(view).getByText(FINISHING)).toBeTruthy();
      expect(view.queryByText(ALONE)).toBeNull();
      await fireEvent.press(view.getByText("Day 1"));
      expect(view.queryByText(ALONE)).toBeNull();
      expect(mockBuy).not.toHaveBeenCalled();
    });

    it("shows the provider's message for the trip's product on the taste, with the paywall closed", async () => {
      mockPurchase.error = { productId: TRIP_PRODUCT_ID, message: "This purchase is linked to another Kiwi Guide account." };
      const view = await tasteOf();

      noSheet(view);
      expect(foot(view).getByText("This purchase is linked to another Kiwi Guide account.")).toBeTruthy();
      expect(foot(view).getByText(UNLOCK)).toBeTruthy();
      expect(foot(view).getByText(ALONE_LINE)).toBeTruthy();

      // another product's isn't this trip's
      mockPurchase.error = { productId: PREMIUM_PRODUCT_ID, message: "About premium." };
      await redraw(view);
      expect(view.queryByText("About premium.")).toBeNull();
      // the trip alone's price, on the paywall's button
      await fireEvent.press(foot(view).getByText(UNLOCK));
      expect(sheetButton(view, ALONE)).toBeTruthy();
    });
  });

  // B12: the screen's own events stay 1.6's; the paywall and the provider log theirs.
  it("logs trip_saved once, for the trip saved and never for a taste; the paywall logs itself, from the builder", async () => {
    mockGate.premium = false;
    const view = await tasteOf();
    expect(logged("trip_saved")).toEqual([]);

    await unlock(view, BUNDLE);
    expect(logged("paywall_shown")).toEqual([{ from: "builder", product: TRIP_PREMIUM_PRODUCT_ID }]);
    await granted(view, TRIP_PREMIUM_PRODUCT_ID);
    await answered(view);

    await opened();
    expect(logged("trip_saved")).toEqual([
      { trip: BUILT.key, replaced: "false", kind: "built", days: 4, start: "queenstown", end: "queenstown", pace: "some", drive: 240, who: "couple", age: "30-44" },
    ]);
    expect(mockLog.mock.calls.map((c) => c[0])).toEqual(["paywall_shown", "trip_saved"]);
  });

  // Task 9 fix round 1 (task-9-rulings.md, F1 to F5; the review of ec9b209).
  describe("fix round 1", () => {
    // The account's answer as the app keeps it (useEntitlements' query), and what it says of paid trips.
    const ENT = (uid = "uid-1") => ["southislandguide", "entitlements", uid];
    const OWNS = (paidTrips: number, premium = false) => ({ entitlements: premium ? [{ productId: TRIP_PREMIUM_PRODUCT_ID }] : [], paidTrips });
    const cachedTrips = (uid = "uid-1") => (mockQueryClient.getQueryData(ENT(uid)) as { paidTrips?: number } | undefined)?.paidTrips;
    const signedInAs = (uid: string) => {
      mockSession.uid = uid;
      mockAuth.currentUser = { uid, email: `${uid}@ora.nz` };
    };
    // Bought, and the account's answer doesn't show it yet: the screen waits.
    const boughtAndWaiting = async (view: any, productId: string) => {
      mockPurchase.lastGrant = { productId, transactionId: "tx-1", at: Date.now() + 1 };
      mockPurchase.purchasingProductId = null;
      await redraw(view);
      expect(foot(view).getByText(FINISHING)).toBeTruthy();
    };

    // F1 (I1): the alert can be answered long after the tap; the account is read again when it is.
    it("buys nothing at Continue when a paid trip came in while Start a New Trip? was up, and unlocks it at no charge", async () => {
      mockGate.premium = false;
      mockTrips.itineraries = [MINE];
      mockTrips.saveItinerary = jest.fn(() => Promise.resolve(MINE.id));
      const view = await tasteOf();
      await unlock(view, BUNDLE);
      expect(alertSpy).toHaveBeenCalledTimes(1);

      // while it's up, the account's answer is fetched afresh, and has a paid trip (the launch's registration, say)
      Object.assign(mockGate, { loading: true });
      await redraw(view);
      Object.assign(mockGate, { loading: false, paidTrips: 1 });
      await redraw(view);
      await press("Replace");

      await opened(MINE.id);
      expect(mockBuy).not.toHaveBeenCalled();
      expect(mockTrips.saveItinerary.mock.calls[0][0]).toMatchObject({ id: MINE.id, title: BUILT.label });
      expect(mockSpend).toHaveBeenCalledTimes(1);
    });

    it.each([
      ["what the account owns is loading", () => Object.assign(mockGate, { loading: true })],
      // final review I1: the answer held may miss a purchase made on the website since
      ["a check of what the account owns is on its way", () => Object.assign(mockGate, { fetching: true })],
      // R67: or the last one failed (no signal included)
      ["the last check of what the account owns failed", () => Object.assign(mockGate, { failed: true })],
      ["the account now has premium, so the trip alone is on offer", () => Object.assign(mockGate, { premium: true })],
      ["a purchase of the bundle is under way", () => (mockPurchase.pendingProductId = TRIP_PREMIUM_PRODUCT_ID)],
      // whose own answer is in, with the same price: still not theirs to buy (F2)
      ["another account has signed in", () => signedInAs("uid-2")],
    ])("buys nothing at Continue when %s", async (_why, change) => {
      mockGate.premium = false;
      mockTrips.itineraries = [MINE];
      const view = await tasteOf();
      await unlock(view, BUNDLE);

      change();
      await redraw(view);
      await press("Replace");

      expect(mockBuy).not.toHaveBeenCalled();
      expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
    });

    // M4(a): the paywall's own button, open with a price, while the account's answer reloads: held (Task S), so a tap
    // starts nothing (start's own refusal stays behind it); live again once the answer is in.
    it("holds the paywall's button while what the account owns is loading: a tap starts nothing", async () => {
      mockGate.premium = false;
      mockTrips.itineraries = [MINE];
      const view = await tasteOf();
      expect(foot(view).getByText(MORE_LINE)).toBeTruthy();
      await fireEvent.press(foot(view).getByText(UNLOCK));
      Object.assign(mockGate, { loading: true });
      await redraw(view);

      expect(sheet(view).queryByText(BUNDLE)).toBeNull();
      const held = within(sheet(view).getByTestId("paywall-bar")).getByRole("button", { name: "Loading…" });
      expect(held.props.accessibilityState).toMatchObject({ disabled: true });
      await fireEvent.press(held);

      expect(alertSpy).not.toHaveBeenCalled();
      expect(mockBuy).not.toHaveBeenCalled();

      mockGate.loading = false;
      await redraw(view);
      await fireEvent.press(sheetButton(view, BUNDLE));
      expect(alertSpy).toHaveBeenCalledTimes(1);
    });

    // Final review I1: the page asks again as it opens. While that check is on its way its button is held, as for a
    // load, and start refuses too; a check that failed is "can't check" over a price, never a sale.
    it("asks as the paywall opens, holds its button till the check lands, and can't check when it failed", async () => {
      mockGate.premium = false;
      const view = await tasteOf();
      await fireEvent.press(foot(view).getByText(UNLOCK));
      expect(mockRecheck).toHaveBeenCalledTimes(1);
      Object.assign(mockGate, { fetching: true });
      await redraw(view);

      expect(sheet(view).queryByText(BUNDLE)).toBeNull();
      await fireEvent.press(within(sheet(view).getByTestId("paywall-bar")).getByRole("button", { name: "Loading…" }));
      expect(alertSpy).not.toHaveBeenCalled();
      expect(mockBuy).not.toHaveBeenCalled();

      Object.assign(mockGate, { fetching: false, failed: true });
      await redraw(view);
      expect(sheet(view).getByText("Can’t check your purchases")).toBeTruthy();
      expect(sheet(view).queryByText(BUNDLE)).toBeNull();
      expect(mockBuy).not.toHaveBeenCalled();

      await redraw(view);
      expect(mockRecheck).toHaveBeenCalledTimes(1);
    });

    // A paid trip not used yet sells nothing, so a failed check leaves its card as it is.
    it("keeps the paid card when the last check failed", async () => {
      Object.assign(mockGate, { premium: false, paidTrips: 1, failed: true });
      const view = await tasteOf();
      await fireEvent.press(foot(view).getByText(UNLOCK));

      expect(sheet(view).getByText(PAID_UNUSED)).toBeTruthy();
      expect(sheet(view).queryByText("Can’t check your purchases")).toBeNull();
      expect(mockRecheck).not.toHaveBeenCalled();

      // and its button still unlocks it: pay stops on a failed check only over a price (R67)
      await fireEvent.press(sheetButton(view, NO_CHARGE));
      await opened();
      expect(mockSpend).toHaveBeenCalledTimes(1);
      expect(mockBuy).not.toHaveBeenCalled();
    });

    // The same for the paid card (a paid trip not used yet), open while the account's answer reloads: its button is
    // held too (Task S, fix round 1), so start is never reached: no ask, no save, no spend. The answer in, it asks.
    it("holds the paid card's button while what the account owns is loading: no ask, no spend", async () => {
      Object.assign(mockGate, { premium: false, paidTrips: 1 });
      mockTrips.itineraries = [MINE];
      const view = await tasteOf();
      await fireEvent.press(foot(view).getByText(UNLOCK));
      expect(sheet(view).getByText(PAID_UNUSED)).toBeTruthy();
      Object.assign(mockGate, { loading: true });
      await redraw(view);

      expect(sheet(view).getByText(PAID_UNUSED)).toBeTruthy();
      const held = sheet(view).getByRole("button", { name: NO_CHARGE });
      expect(held).toBeDisabled();
      await fireEvent.press(held);

      expect(alertSpy).not.toHaveBeenCalled();
      expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
      expect(mockSpend).not.toHaveBeenCalled();
      expect(mockBuy).not.toHaveBeenCalled();

      mockGate.loading = false;
      await redraw(view);
      await fireEvent.press(sheet(view).getByRole("button", { name: NO_CHARGE }));
      expect(alertSpy).toHaveBeenCalledTimes(1);
    });

    // M4(b): two taps before the first alert is answered: two alerts, each Continued.
    it("buys once for two Start a New Trip? alerts, both Continued", async () => {
      mockGate.premium = false;
      mockTrips.itineraries = [MINE];
      const view = await tasteOf();
      expect(foot(view).getByText(MORE_LINE)).toBeTruthy();
      await fireEvent.press(foot(view).getByText(UNLOCK));
      await fireEvent.press(sheetButton(view, BUNDLE));
      await fireEvent.press(sheetButton(view, BUNDLE));
      expect(alertSpy).toHaveBeenCalledTimes(2);

      await act(async () => {
        for (const call of alertSpy.mock.calls) call[2].find((b: any) => b.text === "Replace").onPress();
      });

      expect(mockBuy).toHaveBeenCalledTimes(1);
    });

    // F2 (I2): an unlock is the account's that tapped.
    it("drops an unlock waiting for its paid trip when another account signs in: nothing saved, nothing spent", async () => {
      mockGate.premium = false;
      const view = await tasteOf();
      await unlock(view, BUNDLE);
      await boughtAndWaiting(view, TRIP_PREMIUM_PRODUCT_ID);

      // signed out by itself, and another account, with a paid trip of its own, signs in on the quiz
      signedInAs("uid-2");
      Object.assign(mockGate, { premium: true, paidTrips: 1 });
      await redraw(view);
      await act(async () => void jest.advanceTimersByTime(5000));
      await redraw(view);

      expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
      expect(mockSpend).not.toHaveBeenCalled();
      expect(foot(view).queryByText(FINISHING)).toBeNull();
    });

    it("saves and spends nothing for another account signed in before the screen hears of it", async () => {
      mockGate.premium = false;
      const view = await tasteOf();
      await unlock(view, BUNDLE);
      await boughtAndWaiting(view, TRIP_PREMIUM_PRODUCT_ID);

      // Firebase has another account; the session hasn't told the screen yet
      mockAuth.currentUser = { uid: "uid-2", email: "uid-2@ora.nz" };
      Object.assign(mockGate, { premium: true, paidTrips: 1 });
      await redraw(view);

      expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
      expect(mockSpend).not.toHaveBeenCalled();
    });

    it("shuts the paywall when the account changes", async () => {
      mockGate.premium = false;
      const view = await tasteOf();
      await fireEvent.press(view.getByText("Day 1"));
      expect(sheetButton(view, BUNDLE)).toBeTruthy();

      signedInAs("uid-2");
      await redraw(view);

      noSheet(view);
    });

    // M3: what a guest owns isn't what the account signing in owns.
    it("shows no price from a guest's 'owns nothing' while a new sign-in's answer loads", async () => {
      jest.useFakeTimers();
      mockSession.status = "guest";
      Object.assign(mockGate, { premium: false, paidTrips: 0, loading: false });
      await AsyncStorage.setItem(KEY, JSON.stringify(onAccount(picked(short(15), BUILT.key))));
      const view = await open(ACCOUNT_TITLE);

      mockSession.status = "authed";
      Object.assign(mockGate, { loading: true });
      await redraw(view);
      await wait();

      expect(view.getByText(BUILT.label)).toBeTruthy();
      expect(view.queryByText(/\$/)).toBeNull();
    });

    // F3 (I3): premium and the bundle keep the account's old answer while it's read afresh; a recheck over that read
    // would throw it away and start again. A real query cache here, with a read slower than the wait's tick.
    it("never throws away the account's check on its way: a slow read lands, and the trip unlocks then", async () => {
      mockGate.premium = false;
      mockQueryClient.setQueryData(ENT(), OWNS(0));
      let reads = 0;
      const slowRead = () => {
        reads += 1;
        return new Promise((resolve) => setTimeout(() => resolve(OWNS(1, true)), 5000));
      };
      const view = await tasteOf();
      await unlock(view, BUNDLE);
      // The page's own ask as it opened (final review I1) landed long before the grant; the wait's go to the cache.
      mockRecheck.mockImplementation(() => void mockQueryClient.refetchQueries({ queryKey: ENT() }));
      mockPurchase.lastGrant = { productId: TRIP_PREMIUM_PRODUCT_ID, transactionId: "tx-1", at: Date.now() + 1 };
      await redraw(view);
      // the provider's own read after the grant
      void mockQueryClient.fetchQuery({ queryKey: ENT(), queryFn: slowRead, staleTime: 0 }).catch(() => {});
      mockPurchase.purchasingProductId = null;
      await redraw(view);

      await act(async () => void jest.advanceTimersByTime(5000));

      expect(reads).toBe(1);
      expect(cachedTrips()).toBe(1);
      // the gate reads it: unlocked with no other tap
      Object.assign(mockGate, { premium: true, paidTrips: 1 });
      await redraw(view);
      await opened();
      expect(mockSpend).toHaveBeenCalledTimes(1);
    });

    // F4 (I4): a bundle first answered pending, then seen on the account by the provider's poll (which now names it).
    it("saves and spends once when the bundle was first answered pending, with no second tap or alert", async () => {
      mockGate.premium = false;
      mockTrips.itineraries = [MINE];
      mockTrips.saveItinerary = jest.fn(() => Promise.resolve(MINE.id));
      const view = await tasteOf();
      await unlock(view, BUNDLE);
      await press("Replace");
      expect(mockBuy).toHaveBeenCalledTimes(1);

      mockPurchase.purchasingProductId = null;
      mockPurchase.pendingProductId = TRIP_PREMIUM_PRODUCT_ID;
      await redraw(view);
      expect(foot(view).getByText(FINISHING)).toBeTruthy();
      mockPurchase.lastGrant = { productId: TRIP_PREMIUM_PRODUCT_ID, transactionId: "tx-1", at: Date.now() + 1 };
      mockPurchase.pendingProductId = null;
      Object.assign(mockGate, { premium: true, paidTrips: 1 });
      await redraw(view);

      await opened(MINE.id);
      expect(mockTrips.saveItinerary).toHaveBeenCalledTimes(1);
      expect(mockSpend).toHaveBeenCalledTimes(1);
      expect(alertSpy).toHaveBeenCalledTimes(1);
      expect(mockBuy).toHaveBeenCalledTimes(1);
    });

    it("shows no price on the sheet for a hand-checked trip that turns out to be theirs once the check works", async () => {
      Object.assign(mockGate, { premium: false, unknown: true });
      const view = await tasteOf(CHECKED.label);
      await fireEvent.press(view.getByText("Day 1"));
      expect(sheet(view).getByText("Can’t check your purchases")).toBeTruthy();

      // Try Again: the check works, and the account has premium
      Object.assign(mockGate, { premium: true, unknown: false });
      await fireEvent.press(sheet(view).getByText("Try Again"));
      await redraw(view);

      expect(view.queryByText(/\$/)).toBeNull();
      await fireEvent.press(sheetButton(view, NO_CHARGE));
      await opened();
      expect(mockBuy).not.toHaveBeenCalled();
      expect(mockSpend).not.toHaveBeenCalled();
    });

    // F5 (I5): a paid trip unlocks one trip.
    it("writes 0 into the account's answer when the spend says no paid trip is left, and the next built trip has its price", async () => {
      Object.assign(mockGate, { premium: false, paidTrips: 1 });
      mockQueryClient.setQueryData(ENT(), OWNS(1));
      mockSpend.mockImplementation(() => Promise.reject(new ApiError(409, "no_paid_trip")));
      const view = await tasteOf();

      await unlock(view, NO_CHARGE);

      await opened();
      expect(cachedTrips()).toBe(0);
      expect(mockSpend).toHaveBeenCalledTimes(1);
      expect(await owedSpends("uid-1")).toEqual([]);
      await view.unmount();
      jest.useRealTimers();
      // the gate reads the account's answer: the next built trip has its price
      mockGate.paidTrips = cachedTrips()!;
      await AsyncStorage.setItem(KEY, JSON.stringify(picked(short(15), BUILT.key)));
      const next = await open(BUILT.label);
      expect(foot(next).getByText(UNLOCK)).toBeTruthy();
      expect(foot(next).getByText(MORE_LINE)).toBeTruthy();
      // the bundle's price, on the paywall's button
      await fireEvent.press(foot(next).getByText(UNLOCK));
      expect(sheetButton(next, BUNDLE)).toBeTruthy();
    });

    it("writes the count a good spend answers with", async () => {
      Object.assign(mockGate, { premium: false, paidTrips: 2 });
      mockQueryClient.setQueryData(ENT(), OWNS(2));
      mockSpend.mockImplementation(() => Promise.resolve({ spent: true, paidTrips: 1 }));
      const view = await tasteOf();

      await unlock(view, NO_CHARGE);

      await opened();
      expect(cachedTrips()).toBe(1);
    });

    // Fix round 2 (F5(b) withdrawn): sent once, its id kept.
    it("counts a spend with no answer as not spent: its id kept, nothing written, and reported", async () => {
      Object.assign(mockGate, { premium: false, paidTrips: 1 });
      mockQueryClient.setQueryData(ENT(), OWNS(1));
      mockSpend.mockImplementationOnce(() => Promise.resolve(undefined));
      const view = await tasteOf();

      const spendId = await unlock(view, NO_CHARGE);

      await opened();
      expect(mockSpend.mock.calls).toEqual([[spendId]]);
      expect(Sentry.captureException).toHaveBeenCalledTimes(1);
      expect(cachedTrips()).toBe(1);
      expect(await owedSpends("uid-1")).toEqual([spendId]);
    });

    // Fix round 2 (F5(b) withdrawn): sent once, its id kept.
    it("opens the trip when the spend fails, and keeps its id for the account", async () => {
      Object.assign(mockGate, { premium: false, paidTrips: 1 });
      mockSpend.mockImplementation(() => Promise.reject(new ApiError(0, "network_error")));
      const view = await tasteOf();

      const spendId = await unlock(view, NO_CHARGE);

      await opened();
      expect(mockTrips.saveItinerary).toHaveBeenCalledTimes(1);
      expect(mockSpend.mock.calls).toEqual([[spendId]]);
      expect(await owedSpends("uid-1")).toEqual([spendId]);
    });

    it("settles a kept spend first, with its own id; with no paid trip left then, nothing is saved and the price shows", async () => {
      Object.assign(mockGate, { premium: false, paidTrips: 1 });
      mockQueryClient.setQueryData(ENT(), OWNS(1));
      await oweSpend("uid-1", "spend-kept");
      mockSpend.mockImplementation(() => Promise.resolve({ spent: true, paidTrips: 0 }));
      const view = await tasteOf();

      await unlock(view, NO_CHARGE);

      await waitFor(async () => expect(await owedSpends("uid-1")).toEqual([]));
      await act(async () => {});
      expect(mockSpend.mock.calls).toEqual([["spend-kept"]]);
      expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
      expect(cachedTrips()).toBe(0);
      // the account is asked again after the settle, so a read already on its way can't put the old count back (N4)
      expect(mockRecheck.mock.invocationCallOrder.some((n) => n > first(mockSpend))).toBe(true);
      mockGate.paidTrips = cachedTrips()!;
      await redraw(view);
      expect(foot(view).getByText(UNLOCK)).toBeTruthy();
      expect(foot(view).getByText(MORE_LINE)).toBeTruthy();
      expect(mockBuy).not.toHaveBeenCalled();
      // the bundle's price, on the paywall's button
      await fireEvent.press(foot(view).getByText(UNLOCK));
      expect(sheetButton(view, BUNDLE)).toBeTruthy();
    });

    it("unlocks nothing while a kept spend can't be settled: the can't-check line, and Try Again settles it", async () => {
      Object.assign(mockGate, { premium: false, paidTrips: 2 });
      mockQueryClient.setQueryData(ENT(), OWNS(2));
      await oweSpend("uid-1", "spend-kept");
      mockSpend.mockImplementation(() => Promise.reject(new ApiError(0, "network_error")));
      const view = await tasteOf();

      await unlock(view, NO_CHARGE);

      await waitFor(() => expect(foot(view).getByText("Can’t check your purchases right now")).toBeTruthy());
      // the sheet shut, so the line isn't under it (N2); sent once (F5(b) withdrawn)
      noSheet(view);
      expect(mockSpend.mock.calls).toEqual([["spend-kept"]]);
      expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
      expect(await owedSpends("uid-1")).toEqual(["spend-kept"]);

      mockSpend.mockImplementation(() => Promise.resolve({ spent: true, paidTrips: 1 }));
      await fireEvent.press(foot(view).getByText("Try Again"));

      await waitFor(async () => expect(await owedSpends("uid-1")).toEqual([]));
      await act(async () => {});
      expect(cachedTrips()).toBe(1);
      expect(foot(view).queryByText("Can’t check your purchases right now")).toBeNull();
      expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
      // the paid trip left unlocks this one, with a new tap and a new id
      const fresh = await unlock(view, NO_CHARGE);
      await opened();
      expect(mockSpend.mock.calls[2]).toEqual([fresh]);
    });

    it("leaves another account's kept spend alone", async () => {
      signedInAs("uid-2");
      Object.assign(mockGate, { premium: false, paidTrips: 1 });
      await oweSpend("uid-1", "spend-kept");
      const view = await tasteOf();

      const spendId = await unlock(view, NO_CHARGE);

      await opened();
      expect(mockSpend.mock.calls).toEqual([[spendId]]);
      expect(await owedSpends("uid-1")).toEqual(["spend-kept"]);
    });

    it("keeps a spend that didn't settle on the phone: the quiz opened again settles it first", async () => {
      Object.assign(mockGate, { premium: false, paidTrips: 1 });
      mockSpend.mockImplementation(() => Promise.reject(new ApiError(0, "network_error")));
      const view = await tasteOf();
      const kept = await unlock(view, NO_CHARGE);
      await opened();
      await view.unmount();
      jest.useRealTimers();

      mockSpend.mockImplementation(() => Promise.resolve({ spent: true, paidTrips: 1 }));
      await AsyncStorage.setItem(KEY, JSON.stringify(picked(short(15), BUILT.key)));
      const again = await open(BUILT.label);
      const fresh = await unlock(again, NO_CHARGE);

      await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledTimes(2));
      expect(mockSpend.mock.calls.slice(1)).toEqual([[kept], [fresh]]);
      expect(await owedSpends("uid-1")).toEqual([]);
    });

    // Fix round 2 (task-9-rulings.md "Fix round 2"; re-review 1 of 931becc, N1 to N7).
    describe("fix round 2", () => {
      const held = <T,>() => {
        let settle!: { resolve: (v: T) => void; reject: (e: unknown) => void };
        const promise = new Promise<T>((resolve, reject) => (settle = { resolve, reject }));
        return { promise, ...settle };
      };

      // N1: kept once the trip is saved and before the spend is sent, so an app killed during the spend loses nothing.
      it("keeps the spend's id before it's sent: a spend that never answers, and the quiz opened again settles it first", async () => {
        Object.assign(mockGate, { premium: false, paidTrips: 1 });
        mockSpend.mockImplementation(() => new Promise(() => {}));
        const view = await tasteOf();

        const kept = await unlock(view, NO_CHARGE);

        await waitFor(() => expect(mockSpend).toHaveBeenCalledTimes(1));
        expect(mockTrips.saveItinerary).toHaveBeenCalledTimes(1);
        expect(await owedSpends("uid-1")).toEqual([kept]);
        // the app is killed with the spend still out; opened again, the kept id goes first
        await view.unmount();
        jest.useRealTimers();
        mockSpend.mockImplementation(() => Promise.resolve({ spent: true, paidTrips: 1 }));
        await AsyncStorage.setItem(KEY, JSON.stringify(picked(short(15), BUILT.key)));
        const again = await open(BUILT.label);
        const fresh = await unlock(again, NO_CHARGE);

        await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledTimes(1));
        expect(mockSpend.mock.calls).toEqual([[kept], [kept], [fresh]]);
        expect(await owedSpends("uid-1")).toEqual([]);
      });

      // ...and never before the save: a trip that wasn't saved keeps nothing to spend.
      it("keeps nothing when the save after paying fails", async () => {
        Object.assign(mockGate, { premium: false, paidTrips: 1 });
        mockTrips.saveItinerary = jest.fn().mockRejectedValue(new Error("no signal"));
        const view = await tasteOf();

        await unlock(view, NO_CHARGE);

        await waitFor(() => expect(alertSpy).toHaveBeenCalledWith("Couldn’t save the trip. Try again."));
        expect(mockSpend).not.toHaveBeenCalled();
        expect(await owedSpends("uid-1")).toEqual([]);
      });

      // N3: the spend is checked against the account it's for, before the send and before its answer is used.
      it("sends no spend once another account is signed in, and keeps the id for its own account", async () => {
        Object.assign(mockGate, { premium: false, paidTrips: 1 });
        const save = held<string>();
        mockTrips.saveItinerary = jest.fn(() => save.promise);
        const view = await tasteOf();
        const spendId = await unlock(view, NO_CHARGE);
        expect(mockTrips.saveItinerary).toHaveBeenCalledTimes(1);

        // Firebase has another account by the time the save answers
        mockAuth.currentUser = { uid: "uid-2", email: "uid-2@ora.nz" };
        await act(async () => save.resolve("trip-new"));

        await opened();
        expect(mockSpend).not.toHaveBeenCalled();
        expect(await owedSpends("uid-1")).toEqual([spendId]);
        expect(await owedSpends("uid-2")).toEqual([]);
      });

      it.each([
        ["a count", () => Promise.resolve({ spent: true, paidTrips: 0 })],
        ["a 409", () => Promise.reject(new ApiError(409, "no_paid_trip"))],
      ])("uses no answer that comes back after the account changed (%s): nothing written, the id kept", async (_what, answer) => {
        Object.assign(mockGate, { premium: false, paidTrips: 1 });
        mockQueryClient.setQueryData(ENT(), OWNS(1));
        mockSpend.mockImplementation(() => {
          mockAuth.currentUser = { uid: "uid-2", email: "uid-2@ora.nz" };
          return answer();
        });
        const view = await tasteOf();

        const spendId = await unlock(view, NO_CHARGE);

        await opened();
        expect(mockSpend.mock.calls).toEqual([[spendId]]);
        expect(cachedTrips()).toBe(1);
        expect(await owedSpends("uid-1")).toEqual([spendId]);
      });

      it("settles no kept spend on an answer that comes back after the account changed", async () => {
        Object.assign(mockGate, { premium: false, paidTrips: 1 });
        mockQueryClient.setQueryData(ENT(), OWNS(1));
        await oweSpend("uid-1", "spend-kept");
        mockSpend.mockImplementation(() => {
          mockAuth.currentUser = { uid: "uid-2", email: "uid-2@ora.nz" };
          return Promise.resolve({ spent: true, paidTrips: 0 });
        });
        const view = await tasteOf();

        await unlock(view, NO_CHARGE);

        await waitFor(() => expect(mockSpend).toHaveBeenCalledTimes(1));
        await act(async () => {});
        expect(mockSpend.mock.calls).toEqual([["spend-kept"]]);
        expect(await owedSpends("uid-1")).toEqual(["spend-kept"]);
        expect(cachedTrips()).toBe(1);
        expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
      });

      // N5: a settle that ends after the account changed says nothing to the next account.
      it("says nothing to the next account when the settle Unlock started ends after the account changed", async () => {
        Object.assign(mockGate, { premium: false, paidTrips: 1 });
        await oweSpend("uid-1", "spend-kept");
        const spend = held<unknown>();
        mockSpend.mockImplementation(() => spend.promise);
        const view = await tasteOf();
        await unlock(view, NO_CHARGE);
        await waitFor(() => expect(mockSpend).toHaveBeenCalledTimes(1));

        signedInAs("uid-2");
        await redraw(view);
        await act(async () => spend.reject(new ApiError(0, "network_error")));
        await redraw(view);

        expect(view.queryByText("Can’t check your purchases right now")).toBeNull();
        expect(foot(view).getByText(UNLOCK)).toBeTruthy();
        expect(foot(view).getByText(PAID_LINE)).toBeTruthy();
      });

      it("says nothing to the next account when a Try Again settle ends after the account changed", async () => {
        Object.assign(mockGate, { premium: false, paidTrips: 1 });
        await oweSpend("uid-1", "spend-kept");
        mockSpend.mockImplementation(() => Promise.reject(new ApiError(0, "network_error")));
        const view = await tasteOf();
        await unlock(view, NO_CHARGE);
        await waitFor(() => expect(foot(view).getByText("Can’t check your purchases right now")).toBeTruthy());
        const spend = held<unknown>();
        mockSpend.mockImplementation(() => spend.promise);
        await fireEvent.press(foot(view).getByText("Try Again"));
        await waitFor(() => expect(mockSpend).toHaveBeenCalledTimes(2));

        signedInAs("uid-2");
        await redraw(view);
        await act(async () => spend.reject(new ApiError(0, "network_error")));
        await redraw(view);

        expect(view.queryByText("Can’t check your purchases right now")).toBeNull();
      });

      // N7(a): a tick that asks for nothing still counts: the limit comes when something is fetching at every tick.
      it("still says it went through at the wait's limit when the account's check is on its way at every tick", async () => {
        const view = await tasteOf();
        await unlock(view, ALONE);
        // The page asked once as it opened (final review I1); the wait asks nothing from here.
        expect(mockRecheck).toHaveBeenCalledTimes(1);
        mockRecheck.mockClear();
        mockPurchase.lastGrant = { productId: TRIP_PRODUCT_ID, transactionId: "tx-1", at: Date.now() + 1 };
        mockPurchase.purchasingProductId = null;
        await redraw(view);
        void mockQueryClient.fetchQuery({ queryKey: ENT(), queryFn: () => new Promise(() => {}) }).catch(() => {});

        await act(async () => void jest.advanceTimersByTime(30000));
        expect(view.queryByText(WENT)).toBeNull();
        await act(async () => void jest.advanceTimersByTime(2000));

        expect(foot(view).getByText(WENT)).toBeTruthy();
        expect(mockRecheck).not.toHaveBeenCalled();
      });
    });
  });

  describe("Back", () => {
    it("goes from a card's taste to the cards, the pick let go", async () => {
      const view = await tasteOf();

      await fireEvent.press(view.getByLabelText("Back"));

      expect(view.getByText(CARDS_TITLE)).toBeTruthy();
      expect(cardOf(view, BUILT.label).props.accessibilityState).toEqual({ selected: false });
      await waitFor(async () => expect(await saved()).toEqual(short(15)));
    });

    it("goes from the one trip's taste to the last question", async () => {
      const view = await openTrips(after(15));
      expect(view.getByText(WEEK.label)).toBeTruthy();

      await fireEvent.press(view.getByLabelText("Back"));

      expect(view.getByText("Food tips?")).toBeTruthy();
    });

    it("isn't there while a purchase is under way", async () => {
      const view = await tasteOf();

      await unlock(view, ALONE);

      expect(view.queryByLabelText("Back")).toBeNull();
      // the screen's own Close, in its top row (the paywall's page, still up, has a Close of its own: A-6)
      expect(within(view.getByTestId("quiz-top")).getByLabelText("Close")).toBeTruthy();
    });
  });

  // The trip page's Start Again (Task 10, the website's), under the trip: never while it's being unlocked or saved.
  describe("Start Again", () => {
    it("starts the quiz again from its first question, buying and saving nothing", async () => {
      const view = await tasteOf();

      await fireEvent.press(view.getByText("Start Again"));

      expect(view.getByText("Where do you start?")).toBeTruthy();
      expect(mockBuy).not.toHaveBeenCalled();
      expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
    });

    it("isn't there while a purchase is under way", async () => {
      const view = await tasteOf();
      expect(view.getByText("Start Again")).toBeTruthy();

      await unlock(view, ALONE);

      expect(view.queryByText("Start Again")).toBeNull();
    });

    // A purchase waited on that this visit didn't start (Ask to Buy, then the app opened again): the banner, no Start Again.
    it("isn't there beside a purchase waited on from before", async () => {
      mockPurchase.pendingProductId = TRIP_PRODUCT_ID;
      const view = await tasteOf();

      expect(foot(view).getByText(FINISHING)).toBeTruthy();
      expect(view.queryByText("Start Again")).toBeNull();
    });
  });
});

// eslint-disable-next-line @typescript-eslint/no-require-imports
const RN = require("react-native");

// Stage 8's checks (docs/plans/app-trip-builder.md): what a phone, an iPad and the Duo, VoiceOver and no signal ask of
// the quiz, as far as a test can see them. Dark is components/tripBuilder/__tests__/quizDark.test.tsx.

// Every question and the screens after them: the saved quiz each opens on, and words only that one shows.
const EVERY_STEP: [string, () => Quiz, string][] = [
  ["start", () => after(0), "Where do you start?"],
  ["band", () => after(1), "How long have you got?"],
  ["days", () => after(2), "How many days?"],
  ["finish", () => after(3), "Where does your trip finish?"],
  ["break1", () => after(4), "Your trip so far"],
  ["season", () => after(5), "When are you travelling?"],
  ["month", () => after(6), "Which month?"],
  ["dates", () => onCalendar(), CALENDAR],
  ["pace", () => after(7), "How active?"],
  ["drive", () => after(8), "How much driving?"],
  ["who", () => after(9), "Who’s travelling?"],
  ["age", () => after(10), "How old are you?"],
  ["vibe", () => after(11), "What’s the vibe?"],
  ["break2", () => after(12), BREAK2],
  ["into", () => after(13), "What are you into?"],
  ["food", () => after(14), "Food tips?"],
  ["account", () => onAccount(after(15)), ACCOUNT_TITLE],
  // Two trips: one alone would be saved as it shows.
  ["choice", () => short(15), CARDS_TITLE],
];
// The screen opened on one of them: someone not signed in for the account step, the trips built for the cards.
const openOn = async ([step, quiz, title]: (typeof EVERY_STEP)[number]) => {
  if (step === "account") mockSession.status = "guest";
  if (step === "choice") return openTrips(quiz());
  await AsyncStorage.setItem(KEY, JSON.stringify(quiz()));
  return open(title);
};
// Whether these words sit in a column of the quiz: this width at most (the website's phone width unless said), in the
// middle of the screen or its page.
const inColumn = (node: any, width = 520) => {
  for (let n = node; n; n = n.parent) {
    const style = StyleSheet.flatten(n.props?.style) ?? {};
    if (style.maxWidth === width && style.alignSelf === "center") return true;
  }
  return false;
};

// The quiz's page is laid out for the window (QuizLayout, Tasks 4, 6 and 7; its sizes are pinned in
// components/tripBuilder/__tests__/quizLayout.test.tsx). This is a render check at each size: every step drawn, in a
// centred column (the iPad's 760 upright for the questions laid out with their band, the phone's 520 for the rest: the
// two photo breaks, which the website keeps to 520 at every size, the swipe cards, which have no band, and a book's
// pages), the top row across the window; and the first photo break's photos, the start town's card photo first, which
// take the page's spare height (200 at the least) in its card, or sideways the whole left page.
const LAID_OUT = ["start", "band", "days", "finish", "season", "month", "dates", "pace", "drive", "who", "age", "vibe", "food", "choice"];
describe("at every screen size", () => {
  const SCREENS: [string, boolean, { width: number; height: number }, number][] = [
    ["an iPad sideways", true, { width: 1376, height: 1032 }, 520],
    ["an iPad upright", true, { width: 1032, height: 1376 }, 760],
    ["the Duo open upright", true, { width: 669, height: 951 }, 520],
    ["the Duo open sideways", true, { width: 951, height: 669 }, 520],
    ["the Duo folded (a phone)", false, { width: 393, height: 852 }, 520],
  ];
  let size: jest.SpyInstance | undefined;
  afterEach(() => size?.mockRestore());

  it.each(SCREENS)("renders every step on %s, in its centred column, the top row across the window", async (_name, wide, window, column) => {
    require("@blacksands/ui").__setWide(wide, window);
    size = jest.spyOn(RN, "useWindowDimensions").mockReturnValue({ ...window, scale: 3, fontScale: 1 });

    for (const entry of EVERY_STEP) {
      const view = await openOn(entry);
      expect([entry[0], inColumn(view.getByText(entry[2]), LAID_OUT.includes(entry[0]) ? column : 520)]).toEqual([entry[0], true]);
      expect(inColumn(view.getByLabelText("Close"))).toBe(false);
      if (entry[0] === "break1") {
        const photos = view.getByTestId("trip-photos");
        expect(within(photos).getAllByTestId("band-photo")[0].props.source).toEqual({ uri: site.TOWNS.find((t: { id: string }) => t.id === "queenstown").img });
        expect(StyleSheet.flatten(photos.props.style)).toMatchObject({ flexGrow: 1, minHeight: 200 });
        // sideways the left page is the photos', and nothing else
        if (wide && window.width > window.height) expect(within(view.getByTestId("quiz-left")).queryByText(entry[2])).toBeNull();
        expect(within(view.getByTestId(wide && window.width > window.height ? "quiz-left" : "quiz-page")).getByTestId("trip-photos")).toBe(photos);
      }
      await view.unmount();
      jest.useRealTimers();
      mockSession.status = "authed";
      await AsyncStorage.clear();
    }
  });

  // The open Duo sideways: the top row across the window, then a book, the question and the trip so far on the left
  // page and the picker and Next on the right. Next goes on to the finish, a book too.
  it("draws How many days? as a book on the open Duo sideways, under the top row, and goes on from Next", async () => {
    require("@blacksands/ui").__setWide(true, { width: 951, height: 669 });
    const view = await from(2, "How many days?");

    expect(within(view.getByTestId("quiz-left")).getByText("How many days?")).toBeTruthy();
    expect(outline(view.root as never)).toMatchInlineSnapshot(`
"quiz-top > button "Back"
quiz-top > progressbar "Quiz progress"
quiz-top > button "Close"
quiz-left > quiz-band > header "How many days?"
quiz-left > quiz-band > line "Pick anything from 2 to 21."
quiz-left > quiz-band > so-far "Your trip so far. From Queenstown, About a week"
quiz-right > quiz-body > button "One day fewer"
quiz-right > quiz-body > days-count "7 days"
quiz-right > quiz-body > button "One day more"
quiz-right > quiz-body > adjustable "Number of days" 7 days
quiz-right > quiz-body > button "3 days"
quiz-right > quiz-body > button "5 days"
quiz-right > quiz-body > button "7 days" selected
quiz-right > quiz-body > button "10 days"
quiz-right > quiz-body > button "12 days"
quiz-right > quiz-body > button "14 days"
quiz-right > quiz-body > button "17 days"
quiz-right > quiz-body > button "21 days"
quiz-right > quiz-body > quiz-foot > button "Next""
`);
    await fireEvent.press(view.getByLabelText("One day more"));
    await tap(view, "Next");

    expect(within(view.getByTestId("quiz-left")).getByText("Where does your trip finish?")).toBeTruthy();
    expect(within(view.getByTestId("quiz-right")).getByText("Finish back in Queenstown")).toBeTruthy();
    expect((await saved()).state.days).toBe(8);
  });
});

// VoiceOver: every button says what it is and what it does (test/a11y.ts: the kit's own button is a stand-in here
// whose role is fixed, its real role pinned in the kit's tests), a picked answer says it is picked, and nothing needs
// a swipe (the swipe cards have their No and Yes, the trips their cards).
describe("with VoiceOver", () => {
  const sweep = (view: any, where: string) => {
    expect(tappable(view.root).length).toBeGreaterThan(0);
    expect([where, ...unnamed(view.root)]).toEqual([where]);
  };
  // The button a line of words is in, and what it tells VoiceOver of its state.
  const stateOf = (view: any, label: string) => {
    for (let n = view.getByText(label); n; n = n.parent) if (n.props?.accessibilityRole === "button") return n.props.accessibilityState;
    throw new Error(`${label} isn't in a button`);
  };
  // Every question answered from the first, each screen swept before it is; the swipe cards with their buttons.
  const answerAll = async (view: any) => {
    const steps: [string, string[]][] = [
      ["start", ["Queenstown"]],
      ["band", ["A long weekend"]],
      ["days", ["Next"]],
      ["finish", ["Finish back in Queenstown"]],
      ["break1", [NEXT1]],
      ["season", ["Summer"]],
      ["month", [MONTH]],
      ["dates", [UNSURE]],
      ["pace", ["Some walking"]],
      ["drive", ["Some"]],
      ["who", ["Couple"]],
      ["age", ["30–44"]],
      ["vibe", ["Nature"]],
    ];
    for (const [where, taps] of steps) {
      sweep(view, where);
      // The days: a slider VoiceOver turns up and down, not a row of buttons.
      if (where === "days") expect(view.getByRole("adjustable")).toBeTruthy();
      await tap(view, ...taps);
    }
    expect(stateOf(view, "Nature")).toEqual({ selected: true });
    expect(stateOf(view, "Relax")).toEqual({ selected: false });
    await tap(view, "Next");
    sweep(view, "break2");
    await tap(view, NEXT2);
    sweep(view, "into");
    expect(view.getByLabelText(/^No, skip /)).toBeTruthy();
    expect(view.getByLabelText(/^Yes, add /)).toBeTruthy();
    await swipeAll(view);
    sweep(view, "food");
    await tap(view, "Yes");
  };

  it("can be taken from the first question to the trip cards and back, every button named, the answers said to be picked", async () => {
    jest.useFakeTimers();
    const view = await open();
    await answerAll(view);
    await wait();
    sweep(view, "choice");
    // Each trip is one button that says all that is on its card.
    const cards = view.getAllByTestId("trip-card");
    expect(cards).toHaveLength(2);
    for (const card of cards) {
      expect(card.props.accessibilityRole).toBe("button");
      expect(card.props.accessibilityLabel).toMatch(/^(Built for you|Hand-checked trip)\. .+\. .+\. \d+ days, /);
      expect(card.props.accessibilityState).toEqual({ selected: false });
    }

    // Back, a question at a time: the answer given is said to be the one picked.
    const back = () => fireEvent.press(view.getByLabelText("Back"));
    const given: [string, string][] = [
      ["Food tips?", "Yes"],
      ["What are you into?", ""],
      ["What’s the vibe?", "Nature"],
      ["How old are you?", "30–44"],
      ["Who’s travelling?", "Couple"],
      ["How much driving?", "Some"],
      ["How active?", "Some walking"],
      [CALENDAR, ""],
      ["Which month?", MONTH],
      ["When are you travelling?", "Summer"],
      ["Where does your trip finish?", "Finish back in Queenstown"],
      ["How many days?", ""],
      ["How long have you got?", "A long weekend"],
      ["Where do you start?", "Queenstown"],
    ];
    for (const [title, answer] of given) {
      await back();
      expect(view.getByText(title)).toBeTruthy();
      sweep(view, title);
      if (answer) expect(stateOf(view, answer)).toEqual({ selected: true });
    }
  });

  // Someone not signed in: the same questions, then the account step. Its form is the app's sign-in, a stand-in
  // here; the real one is swept in components/tripBuilder/__tests__/accountStep.test.tsx.
  it("can be taken to the account step by a guest, every button named", async () => {
    mockSession.status = "guest";
    const view = await open();

    await answerAll(view);

    expect(view.getByText(ACCOUNT_TITLE)).toBeTruthy();
    sweep(view, "account");
    await tap(view, "Continue with email");
    expect(view.getByText("Sign-in form: signup")).toBeTruthy();
    sweep(view, "account, the email form open");
    expect(view.getByLabelText("Back")).toBeTruthy();
  });
});

// No signal: the builder and its data are in the app, so the whole quiz can be answered and its trips built, and
// saving waits for the signal (stage 6). The photos load from the api: each keeps its dark fill under it, what shows
// when it can't load (the quiz has nothing of its own to do then, so only a phone shows it).
it("can be answered to the trip cards with no signal, the save held", async () => {
  mockNet.isConnected = false;
  mockNet.isInternetReachable = false;
  mockPrefetch.mockImplementation(() => Promise.reject(new Error("no signal")));
  jest.useFakeTimers();
  const view = await open();
  for (const card of view.getAllByTestId("town-card")) expect(card).toHaveStyle({ backgroundColor: tokens.colors.scrim });

  await tap(view, "Queenstown", "A long weekend", "Next", "Finish back in Queenstown", NEXT1, "Summer", MONTH, UNSURE);
  await tap(view, "Some walking", "Some", "Couple", "30–44", "Nature", "Next", NEXT2);
  await swipeAll(view);
  await tap(view, "Yes");
  await wait();

  expect(view.getAllByTestId("trip-card")).toHaveLength(2);
  for (const photo of view.getAllByTestId("trip-photo")) expect(photo).toHaveStyle({ backgroundColor: tokens.colors.scrim });
  expect(view.getByText("Reconnect to Add")).toBeTruthy();
  await tap(view, CHECKED.label);
  expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
  expect(mockListTrips).not.toHaveBeenCalled();
  expect(mockPrefetch).toHaveBeenCalled();
});
