// The trip page (docs/plans/1.7-app-flow.md, Task 10; the website's quiz.js reveal), built the taste way (owner,
// 2026-12-04, answer 2): "Your trip" and its name, the trip's card with "Why this trip?" joined under it, "Nothing
// for … on this route.", then "Day by day" over the locked day list (TripOverview locked, with GuestDayView beside it
// on a wide screen), where each activity is, the season tip and Start Again; a bar fixed at the foot with "Unlock this
// trip" (no price) and the line under it. Scrolling and reading call nothing; a tap on a day asks to unlock, as the
// button does.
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
// Icons drawn as a plain view named for the icon, carrying its colour (the app's own stand-in draws nothing).
jest.mock("lucide-react-native", () => {
  const React = require("react");
  const { View } = require("react-native");
  return new Proxy({}, { get: (_t, name) => ({ color }: any) => React.createElement(View, { testID: `icon-${String(name)}`, color }) });
});
// A photo as a plain view, so its source can be read.
jest.mock("expo-image", () => {
  const React = require("react");
  const { View } = require("react-native");
  return { Image: (props: any) => React.createElement(View, props) };
});
const mockRouter = { push: jest.fn() };
jest.mock("expo-router", () => ({
  get router() {
    return mockRouter;
  },
}));

import React from "react";
import { StyleSheet } from "react-native";
import { fireEvent, render, within } from "@testing-library/react-native";

import { TripTaste } from "@/components/tripBuilder/TripTaste";
import { ON_PHOTO } from "@/components/tripBuilder/quizParts";
import { tokens } from "@/lib/ui/tokens";
import { blankQuiz, type QuizState } from "@/lib/tripBuilder/quizFlow";
import { quizTrips } from "@/lib/tripBuilder/quizTrips";

/* eslint-disable @typescript-eslint/no-require-imports */
const ui = () => require("@blacksands/ui");
const site = require("@/lib/tripBuilder/quizLogic");
/* eslint-enable @typescript-eslint/no-require-imports */

const TODAY = new Date(2026, 10, 27);
// pagewire.test.js's ANSWERS, CHRIST_QT and its G-2 answers: Christchurch to Queenstown in 4, Scenic and Walks,
// stargazing and wine (none on the route).
const ANSWERS = (start: string, end: string, days: number): QuizState => ({
  ...blankQuiz(),
  start,
  end,
  band: "weekend",
  days,
  season: "unsure",
  month: null,
  pace: "some",
  drive: 240,
  who: "couple",
  age: "30-44",
  vibes: ["relax"],
  into: [],
  food: true,
  activities: [],
  pick: null,
});
const CHRIST_QT = () => ANSWERS("christchurch", "queenstown", 4);
const G2 = { ...CHRIST_QT(), into: ["Scenic", "Walks"], activities: ["stargazing", "wine"] };
const BUILT4 = "built-christchurch-4-oneway";
const HAND = "christchurch-to-queenstown-via-tekapo-and-mount-cook";
// A trip built for the answers. The tests' drive times are fixed stand-ins with no legs (jest.config.js), so no day
// drives: each day after the first is given the drive the real data has, as the Driving row reads it.
const tripOf = (state: QuizState, key: string) => {
  const trip = quizTrips(state, TODAY).find((t) => t.key === key);
  if (!trip) throw new Error(`no ${key}`);
  return { ...trip, days: trip.days.map((d, i) => ({ ...d, driveMinutes: i ? 90 : 0 })) };
};
const TRIP = tripOf(G2, BUILT4);
const LINE = "Save it, change anything and get every place in the guide.";

let onUnlock: jest.Mock;
beforeEach(() => {
  jest.clearAllMocks();
  onUnlock = jest.fn();
});
afterEach(() => ui().__setWide(false));

const taste = (props: Partial<React.ComponentProps<typeof TripTaste>> = {}) =>
  render(<TripTaste trip={TRIP} state={G2} today={TODAY} line={LINE} onUnlock={onUnlock} {...props} />);
const days = (view: any) => view.getAllByLabelText(/, locked$/);
const foot = (view: any) => within(view.getByTestId("taste-foot"));
// Each piece of words on the page, in the order it is drawn (a Text with Text inside it is one piece).
const pieces = (view: any): string[] => {
  const out: string[] = [];
  const words = (n: any): string => (typeof n === "string" ? n : (n?.children ?? []).map(words).join(""));
  const walk = (n: any) => {
    if (!n || typeof n === "string") return;
    if (Array.isArray(n)) return n.forEach(walk);
    if (n.type === "Text") out.push(words(n));
    else (n.children ?? []).forEach(walk);
  };
  walk(view.toJSON());
  return out;
};
// The "Why this trip?" rows, by their subject.
const rows = (view: any) => view.queryAllByTestId(/^why-(Pace|Driving|Interests|Food)$/).map((r: any) => r.props.testID.slice(4));

describe("the page", () => {
  it("reads as the website's trip page, top to bottom, with the bar after it", async () => {
    // a trip in a month, so the card says it and there's a season tip
    const state = { ...G2, season: "summer", month: { month: 0, year: 2027 } };
    const trip = tripOf(state, BUILT4);
    const view = await taste({ trip, state, onAgain: jest.fn() });
    const why = site.whyBoxes(trip, state, () => ({ category: [], activities: [] }));
    const all = pieces(view);
    const at = (want: string | RegExp) => {
      const n = all.findIndex((p) => (typeof want === "string" ? p === want : want.test(p)));
      expect([want, n]).not.toEqual([want, -1]);
      return n;
    };

    const order = [
      at("Your trip"),
      at(trip.label),
      at("Christchurch → Queenstown"),
      at("4 days · January 2027"),
      at("Why this trip?"),
      at("Some walking, so your days keep their walks."),
      at("Nothing for wine on this route."),
      at("Day by day"),
      at("Day 1"),
      at("Day 4"),
      at(/^Stargazing: .+ \(Day \d\)$/),
      at(/^Summer: /),
      at("Start Again"),
      at("Unlock This Trip"),
      at(LINE),
    ];
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(why.length).toBeGreaterThan(0);
    // the trip's name is the page's heading, said once
    expect(view.getAllByText(trip.label)).toHaveLength(1);
    expect(view.getByText(trip.label).props.accessibilityRole).toBe("header");
    // and "Day by day" heads the days, for a screen reader too (the website's h2)
    expect(view.getByRole("header", { name: "Day by day" })).toBeTruthy();
  });

  it("shows the trip's own photos on its card: its card's photo first, then two of its days'", async () => {
    const trips = quizTrips(G2, TODAY);
    const trip = trips.find((t) => t.key === BUILT4)!;
    const view = await taste({ trip, trips });
    const n = trips.indexOf(trip);
    const want = site.heroPhotos(trip, site.tripPhotos(trips)[n]);
    expect(want.length).toBeGreaterThan(1);

    const card = within(view.getByTestId("band-card"));
    expect(card.getAllByTestId("band-photo").map((p: any) => p.props.source.uri)).toEqual(want);
  });

  it("has no season tip when they're not sure when, and its days alone on the card", async () => {
    const view = await taste();

    expect(view.getByText("4 days")).toBeTruthy();
    expect(view.queryByText(/^(Summer|Autumn|Winter|Spring): /)).toBeNull();
  });
});

// The website's G-2 cases (pagewire.test.js 3651 and 3672): a row only when it's true of the trip.
describe("Why this trip?", () => {
  it("has Pace, Driving, Interests and Food for a built trip, and no Driving for a hand-checked one", async () => {
    for (const [key, want] of [
      [BUILT4, ["Pace", "Driving", "Interests", "Food"]],
      [HAND, ["Pace", "Interests", "Food"]],
    ] as const) {
      const trip = tripOf(G2, key);
      const view = await taste({ trip });
      expect([key, rows(view)]).toEqual([key, want]);
      // each row its answer in bold, then what the trip does with it
      for (const b of site.whyBoxes(trip, G2, (id: string) => trip.days.flatMap((d) => d.items).find((i) => i.siteId === id))) {
        const row = within(view.getByTestId(`why-${b.label}`));
        expect(row.getByText(`${b.said}, ${b.line}`)).toBeTruthy();
        expect(StyleSheet.flatten(row.getByText(b.said).props.style).fontWeight).toBe("700");
      }
      await view.unmount();
    }
  });

  it.each([
    [{ drive: 240 }, "Some driving, so drives are kept to a medium length where possible."],
    [{ drive: 120 }, "A little driving, so drives are kept short where possible."],
    [{ drive: 360 }, "Happy to drive, so longer drives are fine."],
  ])("says what a built trip aims for with the driving answer %j, with no hours", async (more, line) => {
    const state = { ...ANSWERS("queenstown", "queenstown", 12), band: "fortnight", ...more } as QuizState;
    const view = await taste({ trip: tripOf(state, "built-queenstown-12-loop"), state });

    expect(within(view.getByTestId("why-Driving")).getByText(line)).toBeTruthy();
  });

  it("has no Driving row for a hand-checked trip, whatever the answer", async () => {
    for (const drive of [120, 240, 360] as const) {
      const state = { ...CHRIST_QT(), drive };
      const view = await taste({ trip: tripOf(state, HAND), state });
      expect([drive, rows(view).includes("Driving")]).toEqual([drive, false]);
      await view.unmount();
    }
  });

  it("has no Driving row when the question was skipped (a long way in two days)", async () => {
    const state = { ...ANSWERS("christchurch", "picton", 2), drive: 360 } as QuizState;
    const view = await taste({ trip: tripOf(state, "built-christchurch-2-oneway"), state });

    expect(within(view.getByTestId("why-Pace")).getByText("Some walking, so your days keep their walks.")).toBeTruthy();
    expect(rows(view)).not.toContain("Driving");
  });

  it("puts each row's icon in white on a teal circle", async () => {
    const view = await taste();
    for (const [label, icon] of [
      ["Pace", "Footprints"],
      ["Driving", "Car"],
      ["Interests", "Camera"],
      ["Food", "Utensils"],
    ]) {
      const circle = within(view.getByTestId(`why-${label}`)).getByTestId(`why-icon-${label}`);
      expect([label, within(circle).getByTestId(`icon-${icon}`).props.color]).toEqual([label, ON_PHOTO]);
      expect(StyleSheet.flatten(view.getByTestId(`why-icon-${label}`).props.style).backgroundColor).toBe(tokens.colors.accent);
    }
  });

  // Its heading is for a screen reader only (the website's .q-vh): out of sight in a 1 pt box that clips.
  it("has its heading for a screen reader only", async () => {
    const view = await taste();
    const heading = view.getByText("Why this trip?");

    expect(heading.props.accessibilityRole).toBe("header");
    expect(StyleSheet.flatten(view.getByTestId("why-unseen").props.style)).toMatchObject({ position: "absolute", width: 1, height: 1, overflow: "hidden" });
    expect(within(view.getByTestId("why-unseen")).getByText("Why this trip?")).toBe(heading);
  });

  it("has no heading and no rows when there's no row to show", async () => {
    const spy = jest.spyOn(site, "whyBoxes").mockReturnValue([]);
    try {
      const view = await taste();

      expect(view.queryByText("Why this trip?")).toBeNull();
      expect(rows(view)).toEqual([]);
      expect(view.getByText("Nothing for wine on this route.")).toBeTruthy();
    } finally {
      spy.mockRestore();
    }
  });
});

describe("the trip", () => {
  it("tapping a day opens the paywall; scrolling and reading the page don't", async () => {
    const view = await taste({ state: { ...G2, season: "summer", month: { month: 0, year: 2027 } } });

    // fired inside the list, they reach the list's own handlers
    for (const name of ["scroll", "scrollBeginDrag", "scrollEndDrag", "momentumScrollEnd"]) {
      await fireEvent(view.getByText("Day 3"), name, { nativeEvent: { contentOffset: { x: 0, y: 200 } } });
    }
    // a tap on the head, the card, its rows and the lines under the trip asks nothing
    for (const words of [TRIP.label, "Your trip", "Christchurch → Queenstown", "Some walking, so your days keep their walks.", "Nothing for wine on this route.", "Day by day", LINE]) {
      await fireEvent.press(view.getByText(words));
    }
    await fireEvent.press(view.getByText(/^Stargazing: /));
    await fireEvent.press(view.getByText(/^Summer: /));
    expect(onUnlock).not.toHaveBeenCalled();

    await fireEvent.press(view.getByText("Day 2"));
    expect(onUnlock).toHaveBeenCalledTimes(1);
  });

  it("on a phone the days list only; on a wide screen the card and rows head the list, day 1 beside it", async () => {
    const phone = await taste();
    expect(days(phone)).toHaveLength(4);
    expect(phone.queryByTestId("trip-day-pane")).toBeNull();
    await phone.unmount();

    for (const [size, list, day] of [
      [{ width: 669, height: 951 }, 1, 1],
      [{ width: 951, height: 669 }, 2, 3],
    ] as const) {
      ui().__setWide(true, size);
      const wide = await taste();
      const pane = within(wide.getByTestId("trip-list-pane"));
      expect(pane.getByText(TRIP.label)).toBeTruthy();
      expect(pane.getByTestId("band-card")).toBeTruthy();
      expect(pane.getByTestId("why-Pace")).toBeTruthy();
      expect(pane.getByText("Day by day")).toBeTruthy();
      expect(pane.getAllByLabelText(/, locked$/)).toHaveLength(4);
      expect(within(wide.getByTestId("day-heading")).getByText("Day 1")).toBeTruthy();
      expect(within(wide.getByTestId("trip-day-pane")).getByTestId("stop-" + TRIP.days[0].items[0].siteId)).toBeTruthy();
      expect([StyleSheet.flatten(wide.getByTestId("trip-list-pane").props.style).flex, StyleSheet.flatten(wide.getByTestId("trip-day-pane").props.style).flex]).toEqual([list, day]);
      await wide.unmount();
    }
  });

  // On a wide screen the rows don't open another day beside it, as the guest's sample does: a tap asks to unlock.
  it("asks to unlock from a row, a stop and the day beside it on a wide screen, and stays on day 1", async () => {
    ui().__setWide(true, { width: 669, height: 951 });
    const view = await taste();
    const firstStop = TRIP.days[0].items[0].siteId;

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

  it("has Start Again under the trip when it's given, which only starts again", async () => {
    const onAgain = jest.fn();
    const view = await taste({ onAgain });

    await fireEvent.press(view.getByText("Start Again"));
    expect(onAgain).toHaveBeenCalledTimes(1);
    expect(onUnlock).not.toHaveBeenCalled();
    await view.unmount();

    // left out while an unlock or a save is under way
    expect((await taste()).queryByText("Start Again")).toBeNull();
  });

  // A purchase waited on (Ask to Buy after a relaunch, say) shows the banner with no unlock of this visit's.
  it("has no Start Again beside a purchase under way, even when it's given", async () => {
    const view = await taste({ onAgain: jest.fn(), busy: true });

    expect(foot(view).getByText("Finishing your purchase. This can take a moment.")).toBeTruthy();
    expect(view.queryByText("Start Again")).toBeNull();
  });
});

describe("the bar", () => {
  it("reads Unlock This Trip, with no price, and the line under it; a tap asks to unlock once", async () => {
    const view = await taste();

    expect(foot(view).getByText(LINE)).toBeTruthy();
    expect(view.queryByText(/\$/)).toBeNull();
    await fireEvent.press(foot(view).getByText("Unlock This Trip"));

    expect(onUnlock).toHaveBeenCalledTimes(1);
  });

  it("has the line it's given for the offer under the button", async () => {
    for (const line of ["Save it to Trips and change anything.", "Save it at no charge. You’ve already paid for a trip."]) {
      const view = await taste({ line });
      expect(foot(view).getByText(line)).toBeTruthy();
      expect(view.queryByText(LINE)).toBeNull();
      await view.unmount();
    }
  });

  it("waits while what the account owns is loading: no tap goes through", async () => {
    const view = await taste({ held: true });

    await fireEvent.press(foot(view).getByText("Unlock This Trip"));
    expect(onUnlock).not.toHaveBeenCalled();
  });

  it("shows a purchase under way in the purchase's own words, with no button", async () => {
    const view = await taste({ busy: true });

    expect(foot(view).getByText("Finishing your purchase. This can take a moment.")).toBeTruthy();
    expect(view.queryByText("Unlock This Trip")).toBeNull();
  });

  it("shows a message over the button, and Try again in its place when there is one", async () => {
    const onRetry = jest.fn();
    const view = await taste({ message: "Your purchase is waiting for someone to approve it. It unlocks once they do.", onRetry });

    expect(foot(view).getByText("Your purchase is waiting for someone to approve it. It unlocks once they do.")).toBeTruthy();
    expect(view.queryByText("Unlock This Trip")).toBeNull();
    await fireEvent.press(foot(view).getByText("Try Again"));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onUnlock).not.toHaveBeenCalled();
  });

  it("keeps the button under the provider's message when there's nothing to try again", async () => {
    const view = await taste({ message: "This purchase is linked to another Kiwi Guide account." });

    expect(foot(view).getByText("This purchase is linked to another Kiwi Guide account.")).toBeTruthy();
    await fireEvent.press(foot(view).getByText("Unlock This Trip"));
    expect(onUnlock).toHaveBeenCalledTimes(1);
  });
});
