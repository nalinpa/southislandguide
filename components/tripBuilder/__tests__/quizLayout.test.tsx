// The quiz's page at every size the builder meets (docs/plans/1.7-app-flow.md, Task 4): a phone (the folded Duo, Split
// View), wide and upright (the open Duo, an iPad), and wide and sideways, a book split at the fold. Each screen's
// structure is an outline (test/a11y.ts) kept here for a reviewer to read; the widths, which an outline doesn't show,
// are checked by their styles.

jest.mock("@/lib/uiKit", () => require("@/test/uiKitMock"));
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
// The clock's inset: an iPhone's unless a test says (sideways the Duo's clock is in the rail, and the inset is 0).
const mockInsets = { top: 47, bottom: 34, left: 0, right: 0 };
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => mockInsets,
}));

import React from "react";
import { AccessibilityInfo, StyleSheet, Text, View } from "react-native";
import { fireEvent, render, within } from "@testing-library/react-native";

import { QuizLayout } from "@/components/tripBuilder/QuizLayout";
import {
  AgeStep,
  BandStep,
  Break2Step,
  BreakStep,
  ChoiceStep,
  DatesStep,
  DaysStep,
  DriveStep,
  FinishStep,
  FoodStep,
  IntoStep,
  MonthStep,
  PaceStep,
  SeasonStep,
  StartStep,
  VibeStep,
  WhoStep,
} from "@/components/tripBuilder/QuizSteps";
import { QuizHeader } from "@/components/tripBuilder/quizParts";
import { WIDE_TOP_MIN } from "@/lib/ui/wideTop";
import { blankQuiz, type QuizState } from "@/lib/tripBuilder/quizFlow";
import type { QuizTrip } from "@/lib/tripBuilder/quizTrips";
import { outline } from "@/test/a11y";

const { __setWide } = require("@blacksands/ui");

// The sizes the builder meets, as the window gives them, and whether the engine calls each wide (600 and over).
const SIZES = {
  phone: [false, { width: 393, height: 852 }],
  splitView: [false, { width: 469, height: 1024 }],
  duoUpright: [true, { width: 669, height: 951 }],
  duoSideways: [true, { width: 951, height: 669 }],
  iPadUpright: [true, { width: 1024, height: 1366 }],
  iPadSideways: [true, { width: 1366, height: 1024 }],
} as const;
type Size = keyof typeof SIZES;
const at = (size: Size) => __setWide(...SIZES[size]);

const st = (over: Partial<QuizState> = {}): QuizState => ({ ...blankQuiz(), ...over });
const onAnswer = jest.fn();
const FROM = st({ start: "christchurch" });
const WEEK = st({ start: "christchurch", band: "week" });
const WHO = st({
  start: "christchurch",
  band: "week",
  days: 7,
  end: "queenstown",
  season: "summer",
  month: { month: 0, year: 2027 },
  pace: "some",
  drive: 240,
  who: "solo",
});
// Every question after who's, a week's loop from Christchurch in January, nothing picked from the pace on.
const LOOP = st({ start: "christchurch", band: "week", days: 7, end: "christchurch" });
const JANUARY = st({ ...LOOP, season: "summer", month: { month: 0, year: 2027 } });
const TODAY = new Date(2026, 10, 27);
// Two trips that fit it, made up: the cards are what is looked at here, not the trips.
const tripOf = (kind: QuizTrip["kind"], key: string, label: string): QuizTrip => ({
  kind,
  key,
  label,
  start: "christchurch",
  end: "christchurch",
  days: [{ town: "christchurch", block: "christchurch", items: [] }, { town: "christchurch", block: "christchurch", items: [] }],
  missing: [],
});
const TRIPS = [tripOf("suggested", "two-days", "Two Days in Christchurch"), tripOf("built", "built-2", "2 Days: Christchurch")];
const style = (n: any) => StyleSheet.flatten(n.props.style) ?? {};

// The screen's outline at each size.
async function outlines(step: React.ReactElement) {
  const out = {} as Record<Size, string>;
  for (const size of Object.keys(SIZES) as Size[]) {
    at(size);
    const view = await render(step);
    out[size] = outline(view.root as never);
    await view.unmount();
  }
  return out;
}
// One page on a phone, Split View and the open Duo upright, the iPad upright too (where answers two to a row are its
// one difference: quiz-pairs for quiz-body); a book sideways. Neither changes with the size within its kind.
const ONE_PAGE: Size[] = ["phone", "splitView", "duoUpright"];
function sameWithinKind(o: Record<Size, string>, pairs = true) {
  for (const size of ONE_PAGE) expect([size, o[size]]).toEqual([size, o.phone]);
  expect(o.iPadUpright).toBe(pairs ? o.phone.replaceAll("quiz-body", "quiz-pairs") : o.phone);
  expect(o.iPadSideways).toBe(o.duoSideways);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockInsets.top = 47;
});

// The top row spans the window. On a wide screen it keeps Back and Close at least WIDE_TOP_MIN (32) from the window's
// top, as every wide screen does (lib/ui/wideTop, owner 2026-11-16): sideways the clock is in the rail, the inset 0,
// and the row would sit 8 from the corners. With a clock's inset it stays 8 under it, and a phone is as it was.
describe("the top row", () => {
  it.each([
    ["phone", 47, 8],
    ["duoUpright", 47, 8],
    ["duoSideways", 0, 32],
    ["iPadUpright", 24, 8],
    ["iPadSideways", 24, 8],
  ] as [Size, number, number][])("on %s, under a clock inset of %d, starts %d below it", async (size, inset, pad) => {
    at(size);
    mockInsets.top = inset;
    const view = await render(<QuizHeader progress={10} onBack={() => {}} onClose={() => {}} />);
    const row = view.getByLabelText("Close").parent;

    expect(style(row).paddingTop).toBe(pad);
    if (SIZES[size][0]) expect(inset + pad).toBeGreaterThanOrEqual(WIDE_TOP_MIN);
  });

  // Named, so a screen's outline shows it is the top row's.
  it("is quiz-top in an outline", async () => {
    const view = await render(<QuizHeader progress={10} onBack={() => {}} onClose={() => {}} />);

    expect(outline(view.root as never)).toBe('quiz-top > button "Back"\nquiz-top > progressbar "Quiz progress"\nquiz-top > button "Close"');
  });
});

// test/a11y's outline is the screen as VoiceOver reaches it. A view that isn't a stop itself (accessible={false}) still
// has its words and buttons reached; only what is hidden from VoiceOver is left out.
describe("an outline", () => {
  it("reaches inside a view that isn't a stop, and leaves out only what is hidden", async () => {
    const view = await render(
      <View testID="page">
        <View accessible={false} testID="not-a-stop">
          <Text>Seen and read</Text>
        </View>
        <View accessibilityElementsHidden>
          <Text>Hidden by iOS</Text>
        </View>
        <View importantForAccessibility="no-hide-descendants">
          <Text>Hidden by Android</Text>
        </View>
        <Text accessible={false}>Not read</Text>
      </View>,
    );

    expect(outline(view.root as never)).toBe('page > not-a-stop > line "Seen and read"');
  });
});

describe("the screens' outlines", () => {
  it("Where do you start?", async () => {
    const o = await outlines(<StartStep state={FROM} onAnswer={onAnswer} />);
    sameWithinKind(o);
    expect(o.phone).toMatchInlineSnapshot(`
"quiz-page > quiz-band > line "Plan your South Island trip in a minute"
quiz-page > quiz-band > header "Where do you start?"
quiz-page > quiz-body > button "Queenstown. Lakes, mountains and Milford Sound"
quiz-page > quiz-body > button "Christchurch. The Garden City, Tekapo and Kaikōura" selected
quiz-page > quiz-body > button "Picton. Off the ferry and into the Marlborough Sounds"
quiz-page > quiz-body > button "Somewhere else?. Dunedin, Nelson or Invercargill""
`);
    expect(o.duoSideways).toMatchInlineSnapshot(`
"quiz-left > quiz-band > line "Plan your South Island trip in a minute"
quiz-left > quiz-band > header "Where do you start?"
quiz-right > quiz-body > button "Queenstown. Lakes, mountains and Milford Sound"
quiz-right > quiz-body > button "Christchurch. The Garden City, Tekapo and Kaikōura" selected
quiz-right > quiz-body > button "Picton. Off the ferry and into the Marlborough Sounds"
quiz-right > quiz-body > button "Somewhere else?. Dunedin, Nelson or Invercargill""
`);
  });

  it("How long have you got?", async () => {
    const o = await outlines(<BandStep state={WEEK} onAnswer={onAnswer} />);
    sameWithinKind(o);
    expect(o.phone).toMatchInlineSnapshot(`
"quiz-page > quiz-band > header "How long have you got?"
quiz-page > quiz-body > button "A long weekend. Three or four days"
quiz-page > quiz-body > button "About a week. Five to seven days" selected
quiz-page > quiz-body > button "Ten days or so. A good chunk of the island"
quiz-page > quiz-body > button "A couple of weeks. Time to slow down"
quiz-page > quiz-body > button "Three weeks. The whole island"
quiz-page > quiz-body > so-far "Your trip so far. From Christchurch""
`);
    expect(o.duoSideways).toMatchInlineSnapshot(`
"quiz-left > quiz-band > header "How long have you got?"
quiz-left > quiz-band > so-far "Your trip so far. From Christchurch"
quiz-right > quiz-body > button "A long weekend. Three or four days"
quiz-right > quiz-body > button "About a week. Five to seven days" selected
quiz-right > quiz-body > button "Ten days or so. A good chunk of the island"
quiz-right > quiz-body > button "A couple of weeks. Time to slow down"
quiz-right > quiz-body > button "Three weeks. The whole island""
`);
  });

  it("How many days?", async () => {
    const o = await outlines(<DaysStep state={WEEK} onAnswer={onAnswer} />);
    sameWithinKind(o, false);
    expect(o.phone).toMatchInlineSnapshot(`
"quiz-page > quiz-band > header "How many days?"
quiz-page > quiz-band > line "Pick anything from 2 to 21."
quiz-page > quiz-body > button "One day fewer"
quiz-page > quiz-body > days-count "7 days"
quiz-page > quiz-body > button "One day more"
quiz-page > quiz-body > adjustable "Number of days" 7 days
quiz-page > quiz-body > button "3 days"
quiz-page > quiz-body > button "5 days"
quiz-page > quiz-body > button "7 days" selected
quiz-page > quiz-body > button "10 days"
quiz-page > quiz-body > button "12 days"
quiz-page > quiz-body > button "14 days"
quiz-page > quiz-body > button "17 days"
quiz-page > quiz-body > button "21 days"
quiz-page > quiz-body > so-far "Your trip so far. From Christchurch, About a week"
quiz-page > quiz-body > quiz-foot > button "Next""
`);
    expect(o.duoSideways).toMatchInlineSnapshot(`
"quiz-left > quiz-band > header "How many days?"
quiz-left > quiz-band > line "Pick anything from 2 to 21."
quiz-left > quiz-band > so-far "Your trip so far. From Christchurch, About a week"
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
  });

  it("Who’s travelling?", async () => {
    const o = await outlines(<WhoStep state={WHO} onAnswer={onAnswer} />);
    sameWithinKind(o);
    expect(o.phone).toMatchInlineSnapshot(`
"quiz-page > quiz-band > header "Who’s travelling?"
quiz-page > quiz-body > button "Solo. Just me" selected
quiz-page > quiz-body > button "Couple. The two of us"
quiz-page > quiz-body > button "Family. With kids"
quiz-page > quiz-body > button "Group. Friends travelling together"
quiz-page > quiz-body > so-far "Your trip so far. Christchurch → Queenstown, 7 days, January 2027""
`);
    expect(o.duoSideways).toMatchInlineSnapshot(`
"quiz-left > quiz-band > header "Who’s travelling?"
quiz-left > quiz-band > so-far "Your trip so far. Christchurch → Queenstown, 7 days, January 2027"
quiz-right > quiz-body > button "Solo. Just me" selected
quiz-right > quiz-body > button "Couple. The two of us"
quiz-right > quiz-body > button "Family. With kids"
quiz-right > quiz-body > button "Group. Friends travelling together""
`);
  });

  it("Where does your trip finish?", async () => {
    const o = await outlines(<FinishStep state={{ ...LOOP, end: null }} onAnswer={onAnswer} />);
    sameWithinKind(o);
    expect(o.phone).toMatchInlineSnapshot(`
"quiz-page > quiz-band > header "Where does your trip finish?"
quiz-page > quiz-body > button "Finish back in Christchurch. A loop, back where you started"
quiz-page > quiz-body > button "Queenstown. Fly out of Queenstown"
quiz-page > quiz-body > button "Picton. Take the ferry back to Wellington"
quiz-page > quiz-body > button "Somewhere else?. Dunedin, Nelson or Invercargill"
quiz-page > quiz-body > so-far "Your trip so far. From Christchurch, 7 days""
`);
    expect(o.duoSideways).toMatchInlineSnapshot(`
"quiz-left > quiz-band > header "Where does your trip finish?"
quiz-left > quiz-band > so-far "Your trip so far. From Christchurch, 7 days"
quiz-right > quiz-body > button "Finish back in Christchurch. A loop, back where you started"
quiz-right > quiz-body > button "Queenstown. Fly out of Queenstown"
quiz-right > quiz-body > button "Picton. Take the ferry back to Wellington"
quiz-right > quiz-body > button "Somewhere else?. Dunedin, Nelson or Invercargill""
`);
  });

  it("When are you travelling?", async () => {
    const o = await outlines(<SeasonStep state={{ ...LOOP, season: "summer" }} onAnswer={onAnswer} />);
    sameWithinKind(o);
    expect(o.phone).toMatchInlineSnapshot(`
"quiz-page > quiz-band > header "When are you travelling?"
quiz-page > quiz-band > line "Summer here is December to February."
quiz-page > quiz-body > button "Summer. December to February. Warm days for swimming and long evenings. Peak season, so book ahead." selected
quiz-page > quiz-body > button "Autumn. March to May. Quieter roads, settled weather and gold trees in Central Otago."
quiz-page > quiz-body > button "Winter. June to August. Snow on the mountains and the ski fields. Cold nights, and some passes close."
quiz-page > quiz-body > button "Spring. September to November. Lambs, waterfalls in full flow and fewer crowds. The weather changes fast."
quiz-page > quiz-body > button "Not sure yet. Set your dates later in the app."
quiz-page > quiz-body > so-far "Your trip so far. Christchurch loop, 7 days""
`);
    expect(o.duoSideways).toMatchInlineSnapshot(`
"quiz-left > quiz-band > header "When are you travelling?"
quiz-left > quiz-band > line "Summer here is December to February."
quiz-left > quiz-band > so-far "Your trip so far. Christchurch loop, 7 days"
quiz-right > quiz-body > button "Summer. December to February. Warm days for swimming and long evenings. Peak season, so book ahead." selected
quiz-right > quiz-body > button "Autumn. March to May. Quieter roads, settled weather and gold trees in Central Otago."
quiz-right > quiz-body > button "Winter. June to August. Snow on the mountains and the ski fields. Cold nights, and some passes close."
quiz-right > quiz-body > button "Spring. September to November. Lambs, waterfalls in full flow and fewer crowds. The weather changes fast."
quiz-right > quiz-body > button "Not sure yet. Set your dates later in the app.""
`);
  });

  it("Which month?", async () => {
    const o = await outlines(<MonthStep state={JANUARY} onAnswer={onAnswer} today={TODAY} />);
    sameWithinKind(o);
    expect(o.phone).toMatchInlineSnapshot(`
"quiz-page > quiz-band > header "Which month?"
quiz-page > quiz-body > button "December 2026"
quiz-page > quiz-body > button "January 2027" selected
quiz-page > quiz-body > button "February 2027"
quiz-page > quiz-body > button "Not sure which month"
quiz-page > quiz-body > so-far "Your trip so far. Christchurch loop, 7 days, Summer""
`);
  });

  // The calendar (Task 8): the question alone in the band, no trip so far; the calendar, its line, Continue and I don't
  // know my dates yet under it. Sideways the band is the left page and all the rest the right. February 2027 starts on a
  // Monday: four rows of seven.
  it("When does your trip start?", async () => {
    const o = await outlines(<DatesStep state={{ ...LOOP, season: "summer", month: { month: 1, year: 2027 } }} onAnswer={onAnswer} today={TODAY} />);
    sameWithinKind(o, false);
    const feb = Array.from({ length: 28 }, (_, i) => {
      const d = new Date(Date.UTC(2027, 1, i + 1));
      return `quiz-page > quiz-body > calendar > cal-week > button "${["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d.getUTCDay()]} ${i + 1} February 2027"`;
    });
    expect(o.phone).toBe(
      [
        'quiz-page > quiz-band > header "When does your trip start?"',
        'quiz-page > quiz-body > calendar > button "Previous month"',
        'quiz-page > quiz-body > calendar > header "February 2027"',
        'quiz-page > quiz-body > calendar > button "Next month"',
        ...feb,
        'quiz-page > quiz-body > cal-sum "7 days, Christchurch"',
        'quiz-page > quiz-body > quiz-foot > button "Continue" disabled',
        'quiz-page > quiz-body > quiz-foot > button "I don’t know my dates yet. Set your dates later in Trips."',
      ].join("\n"),
    );
    const [band, ...rest] = o.phone.split("\n");
    expect(o.duoSideways).toBe([band.replace("quiz-page", "quiz-left"), ...rest.map((l) => l.replace("quiz-page", "quiz-right"))].join("\n"));
  });

  it("How active?", async () => {
    const o = await outlines(<PaceStep state={JANUARY} onAnswer={onAnswer} />);
    sameWithinKind(o);
    expect(o.phone).toMatchInlineSnapshot(`
"quiz-page > quiz-band > header "How active?"
quiz-page > quiz-body > button "Easy. Short walks, mostly flat. Skips the longest walk on a busy day."
quiz-page > quiz-body > button "Some walking. A mix: a few good walks, nothing all day."
quiz-page > quiz-body > button "Lots of walking. Adds the long walks of two hours or more in each town."
quiz-page > quiz-body > so-far "Your trip so far. Christchurch loop, 7 days, January 2027""
`);
  });

  it("How much driving?", async () => {
    const o = await outlines(<DriveStep state={JANUARY} onAnswer={onAnswer} />);
    sameWithinKind(o);
    expect(o.phone).toMatchInlineSnapshot(`
"quiz-page > quiz-band > header "How much driving?"
quiz-page > quiz-body > button "A little. Up to 2 hours a day"
quiz-page > quiz-body > button "Some. Up to 4 hours a day"
quiz-page > quiz-body > button "Happy to drive. Up to 6 hours a day"
quiz-page > quiz-body > so-far "Your trip so far. Christchurch loop, 7 days, January 2027""
`);
  });

  // Skip at the foot, under the trip so far; in a book, on the right page with the ages.
  it("How old are you?", async () => {
    const o = await outlines(<AgeStep state={JANUARY} onAnswer={onAnswer} />);
    sameWithinKind(o);
    expect(o.phone).toMatchInlineSnapshot(`
"quiz-page > quiz-band > header "How old are you?"
quiz-page > quiz-body > button "18–29"
quiz-page > quiz-body > button "30–44"
quiz-page > quiz-body > button "45–59"
quiz-page > quiz-body > button "60+"
quiz-page > quiz-body > so-far "Your trip so far. Christchurch loop, 7 days, January 2027"
quiz-page > quiz-body > quiz-foot > button "Skip""
`);
    expect(o.duoSideways).toMatchInlineSnapshot(`
"quiz-left > quiz-band > header "How old are you?"
quiz-left > quiz-band > so-far "Your trip so far. Christchurch loop, 7 days, January 2027"
quiz-right > quiz-body > button "18–29"
quiz-right > quiz-body > button "30–44"
quiz-right > quiz-body > button "45–59"
quiz-right > quiz-body > button "60+"
quiz-right > quiz-body > quiz-foot > button "Skip""
`);
  });

  it("What’s the vibe?", async () => {
    const o = await outlines(<VibeStep state={JANUARY} onAnswer={onAnswer} />);
    sameWithinKind(o);
    expect(o.phone).toMatchInlineSnapshot(`
"quiz-page > quiz-band > header "What’s the vibe?"
quiz-page > quiz-band > line "Pick as many as you like."
quiz-page > quiz-body > button "Relax. Beaches, cafés, a slower day"
quiz-page > quiz-body > button "Sightseeing. Lookouts, towns and the famous views"
quiz-page > quiz-body > button "Nature. Forest, lakes, wildlife and quiet"
quiz-page > quiz-body > button "Adventure. Jet boats, bungy and big days out"
quiz-page > quiz-body > so-far "Your trip so far. Christchurch loop, 7 days, January 2027"
quiz-page > quiz-body > quiz-foot > button "Skip""
`);
    expect(o.duoSideways).toMatchInlineSnapshot(`
"quiz-left > quiz-band > header "What’s the vibe?"
quiz-left > quiz-band > line "Pick as many as you like."
quiz-left > quiz-band > so-far "Your trip so far. Christchurch loop, 7 days, January 2027"
quiz-right > quiz-body > button "Relax. Beaches, cafés, a slower day"
quiz-right > quiz-body > button "Sightseeing. Lookouts, towns and the famous views"
quiz-right > quiz-body > button "Nature. Forest, lakes, wildlife and quiet"
quiz-right > quiz-body > button "Adventure. Jet boats, bungy and big days out"
quiz-right > quiz-body > quiz-foot > button "Skip""
`);
  });

  // The cards alone (owner, 2026-12-04): no band, so no book, and the cards in the phone's column on every width (the
  // website's iPad rule keeps them at a big phone's size). The question and the count are for a screen reader only.
  it("What are you into?", async () => {
    const o = await outlines(<IntoStep state={{ ...JANUARY, vibes: [] }} onAnswer={onAnswer} deck={null} onDeck={() => {}} today={TODAY} />);
    sameWithinKind(o, false);
    expect(o.duoSideways).toBe(o.phone);
    expect(o.phone).toMatchInlineSnapshot(`
"quiz-page > quiz-body > unseen > header "What are you into?"
quiz-page > quiz-body > unseen > line "1 of 11 · Swipe right for yes, left for no."
quiz-page > quiz-body > deck-card > image "Lake Wakatipu below a long range of snow-capped mountains, with scrub in the foreground"
quiz-page > quiz-body > deck-card > header "Scenic"
quiz-page > quiz-body > deck-card > line "Lookouts and big views"
quiz-page > quiz-body > deck-card > line "Devil's Staircase Lookout. Photo: public domain, via Wikimedia Commons"
quiz-page > quiz-body > button "No, skip scenic"
quiz-page > quiz-body > button "Yes, add scenic""
`);
  });

  it("Food tips?", async () => {
    const o = await outlines(<FoodStep state={{ ...JANUARY, food: true }} onAnswer={onAnswer} />);
    sameWithinKind(o);
    expect(o.phone).toMatchInlineSnapshot(`
"quiz-page > quiz-band > header "Food tips?"
quiz-page > quiz-band > line "Cafés and places to eat along each day."
quiz-page > quiz-body > button "Yes. Add the good places to eat" selected
quiz-page > quiz-body > button "No. Just the places to see"
quiz-page > quiz-body > so-far "Your trip so far. Christchurch loop, 7 days, January 2027""
`);
  });

  // The trip cards: how many fit over the question; no trip so far (the website has none from the account step on).
  it("Which one sounds like you?", async () => {
    const o = await outlines(<ChoiceStep state={LOOP} trips={TRIPS} onAnswer={onAnswer} onAgain={() => {}} />);
    sameWithinKind(o);
    expect(o.phone).toMatchInlineSnapshot(`
"quiz-page > quiz-band > line "2 trips fit a Christchurch loop · 7 days"
quiz-page > quiz-band > header "Which one sounds like you?"
quiz-page > quiz-body > button "Hand-checked trip. Two Days in Christchurch. Christchurch. 2 days, Loop, back in Christchurch"
quiz-page > quiz-body > button "Built for you. 2 Days: Christchurch. Christchurch. 2 days, Loop, back in Christchurch"
quiz-page > quiz-body > quiz-foot > button "Start Again""
`);
    expect(o.duoSideways).toMatchInlineSnapshot(`
"quiz-left > quiz-band > line "2 trips fit a Christchurch loop · 7 days"
quiz-left > quiz-band > header "Which one sounds like you?"
quiz-right > quiz-body > button "Hand-checked trip. Two Days in Christchurch. Christchurch. 2 days, Loop, back in Christchurch"
quiz-right > quiz-body > button "Built for you. 2 Days: Christchurch. Christchurch. 2 days, Loop, back in Christchurch"
quiz-right > quiz-body > quiz-foot > button "Start Again""
`);
  });
});

// The two pauses (Task 7): the head on the page as every question's, then the card on the page under it, its button at
// the foot. Sideways (a book) the photos are the left page, alone, and the head, the card's lines and the button the right.
// The photos are no stop for VoiceOver (the website's alt=""), so the left page is in the outline only by break 2's credit.
describe("the pauses", () => {
  const PACED = { ...JANUARY, pace: "some" as const, drive: 240 as const, who: "couple", age: "30-44", vibes: [] };
  const BREAK1 = <BreakStep state={LOOP} onAnswer={onAnswer} />;
  const BREAK2 = <Break2Step state={PACED} onAnswer={onAnswer} today={TODAY} />;
  const FACT = "Christchurch. A garden city with fresh energy, great food and a lively bar scene, and the beach and the Port Hills both close by.";
  const CREDIT = "Photo: Lake Pukaki, Francis Vallance (Heritage Warrior), CC BY 2.0, resized";

  it("Your trip so far", async () => {
    const o = await outlines(BREAK1);
    sameWithinKind(o, false);
    expect(o.phone).toBe(
      [
        'quiz-page > quiz-band > header "Your trip so far"',
        'quiz-page > quiz-body > band-card > line "Christchurch loop"',
        'quiz-page > quiz-body > band-card > line "7 days"',
        `quiz-page > quiz-body > band-card > line "${FACT}"`,
        'quiz-page > quiz-body > quiz-foot > button "Next: when you’re going"',
      ].join("\n"),
    );
    expect(o.duoSideways).toBe(o.phone.replaceAll("quiz-page", "quiz-right"));
  });

  it("Over 500 places on the island", async () => {
    const o = await outlines(BREAK2);
    sameWithinKind(o, false);
    expect(o.phone).toBe(
      [
        'quiz-page > quiz-band > header "Over 500 places on the island"',
        'quiz-page > quiz-band > line "Picking the ones that fit you."',
        `quiz-page > quiz-body > band-card > line "${CREDIT}"`,
        'quiz-page > quiz-body > quiz-foot > button "Next: what you’re into"',
      ].join("\n"),
    );
    expect(o.duoSideways).toBe(
      [
        `quiz-left > quiz-photos > band-card > line "${CREDIT}"`,
        'quiz-right > quiz-band > header "Over 500 places on the island"',
        'quiz-right > quiz-band > line "Picking the ones that fit you."',
        'quiz-right > quiz-body > quiz-foot > button "Next: what you’re into"',
      ].join("\n"),
    );
  });

  // The website holds both pauses to its phone width at every size (.q-main:has(> .q-brk), 520 at most): on an iPad
  // upright too, not the questions' 760, so the places' 400 px photos aren't stretched soft. Head and card alike.
  it.each([
    ["duoUpright", BREAK1],
    ["iPadUpright", BREAK1],
    ["iPadUpright", BREAK2],
  ] as [Size, React.ReactElement][])("on %s, keeps to the website's 520 column", async (size, step) => {
    at(size);
    const view = await render(step);

    expect(style(view.getByTestId("quiz-body"))).toMatchObject({ maxWidth: 520, alignSelf: "center" });
    expect(style(view.getByTestId("quiz-band").children[0])).toMatchObject({ maxWidth: 520, alignSelf: "center" });
  });

  // On one page the card takes the page's spare height, its photos what is left of it (200 at the least, then the page
  // scrolls), so the button sits right under it at the foot of the screen. In a book the photos take the left page and
  // the button keeps to the foot of the right one, as every question's.
  it.each([
    ["phone", BREAK1, 3],
    ["iPadUpright", BREAK1, 3],
    ["phone", BREAK2, 1],
  ] as [Size, React.ReactElement, number][])("on %s, fills the page with the card, the photos taking its spare height", async (size, step, count) => {
    at(size);
    const view = await render(step);
    const card = view.getByTestId("band-card");

    expect(within(card).getAllByTestId("band-photo")).toHaveLength(count);
    expect(style(card).flexGrow).toBe(1);
    expect(style(view.getByTestId("trip-photos"))).toMatchObject({ flexGrow: 1, minHeight: 200 });
    expect(style(view.getByTestId("quiz-foot")).flexGrow).toBe(0);
    expect(view.queryByTestId("quiz-left")).toBeNull();
  });

  it.each([
    ["duoSideways", BREAK1, 3],
    ["iPadSideways", BREAK1, 3],
    ["duoSideways", BREAK2, 1],
    ["iPadSideways", BREAK2, 1],
  ] as [Size, React.ReactElement, number][])("on %s, has the photos on the left page and the words and the button on the right", async (size, step, count) => {
    at(size);
    const view = await render(step);
    const left = view.getByTestId("quiz-left");
    const right = view.getByTestId("quiz-right");

    expect(within(left).getAllByTestId("band-photo")).toHaveLength(count);
    expect(within(right).queryAllByTestId("band-photo")).toHaveLength(0);
    expect(style(within(left).getByTestId("band-card")).flexGrow).toBe(1);
    expect(within(right).getByRole("header")).toBeTruthy();
    expect(within(right).getByTestId("quiz-foot")).toBeTruthy();
    expect(style(within(right).getByTestId("quiz-foot")).flexGrow).toBe(1);
  });
});

// The answers' column: the website's phone width (520) on a phone, Split View and the open Duo, and its iPad width
// (760) from 768 wide upright. The band runs across the window, its words in the same column as the answers.
describe("the column", () => {
  it.each([
    ["phone", 520],
    ["splitView", 520],
    ["duoUpright", 520],
    ["iPadUpright", 760],
  ] as [Size, number][])("on %s is %d at most, in the middle, the band across the window", async (size, column) => {
    at(size);
    const view = await render(<BandStep state={WEEK} onAnswer={onAnswer} />);

    // (its answers two to a row on the iPad: quiz-pairs)
    expect(style(view.getByTestId(column === 760 ? "quiz-pairs" : "quiz-body"))).toMatchObject({ maxWidth: column, alignSelf: "center" });
    const band = view.getByTestId("quiz-band");
    expect(style(band).maxWidth).toBeUndefined();
    expect(style(band.children[0])).toMatchObject({ maxWidth: column, alignSelf: "center" });
    expect(view.queryByTestId("quiz-left")).toBeNull();
  });

  // The website's iPad rule (styles.css, min-width 768px): a question's buttons, town cards and trip cards in a grid of
  // two, 14 apart, anything else across the row (the trip so far, and the step's own button at the foot). So each
  // answer is half the column less half the gap: (760 - 14) / 2.
  it.each([
    ["Where do you start?", <StartStep key="s" state={FROM} onAnswer={onAnswer} />, "town-card"],
    ["How long have you got?", <BandStep key="b" state={WEEK} onAnswer={onAnswer} />, "option"],
    ["Where does your trip finish?", <FinishStep key="f" state={{ ...LOOP, end: null }} onAnswer={onAnswer} />, "town-card"],
    ["When are you travelling?", <SeasonStep key="se" state={LOOP} onAnswer={onAnswer} />, "option"],
    ["Which month?", <MonthStep key="m" state={JANUARY} onAnswer={onAnswer} today={TODAY} />, "option"],
    ["How active?", <PaceStep key="p" state={JANUARY} onAnswer={onAnswer} />, "option"],
    ["How much driving?", <DriveStep key="d" state={JANUARY} onAnswer={onAnswer} />, "option"],
    ["Who’s travelling?", <WhoStep key="w" state={WHO} onAnswer={onAnswer} />, "option"],
    ["How old are you?", <AgeStep key="a" state={JANUARY} onAnswer={onAnswer} />, "option"],
    ["What’s the vibe?", <VibeStep key="v" state={JANUARY} onAnswer={onAnswer} />, "option"],
    ["Food tips?", <FoodStep key="fo" state={JANUARY} onAnswer={onAnswer} />, "option"],
    ["Which one sounds like you?", <ChoiceStep key="c" state={LOOP} trips={TRIPS} onAnswer={onAnswer} onAgain={() => {}} />, "trip-card"],
  ])("puts the answers two to a row on an iPad upright: %s", async (_title, step, kind) => {
    at("iPadUpright");
    const view = await render(step);
    const body = view.getByTestId("quiz-pairs");
    const foot = view.queryByTestId("quiz-foot");
    const answers = within(body)
      .getAllByRole("button")
      .filter((b: any) => !foot || !within(foot).queryAllByRole("button").includes(b));
    // a town card's width is on the view round its button (its shadow's), an option's and a trip card's on the button
    const box = (b: any) => (kind === "town-card" ? b.parent : b);

    expect(style(body)).toMatchObject({ flexDirection: "row", flexWrap: "wrap", gap: 14 });
    expect(answers.length).toBeGreaterThan(1);
    for (const a of answers) expect(style(box(a))).toMatchObject({ width: 373, flexGrow: 0 });
    // the trip so far and the button at the foot across the row, under them
    const soFar = view.queryByTestId("so-far");
    if (soFar) expect(style(soFar).width).toBe("100%");
    if (foot) expect(style(foot).width).toBe("100%");
    expect(view.queryByTestId("quiz-body")).toBeNull();
  });

  it.each(["phone", "duoUpright", "duoSideways", "iPadSideways"] as Size[])("keeps the answers one to a row on %s", async (size) => {
    at(size);
    const view = await render(<BandStep state={WEEK} onAnswer={onAnswer} />);

    expect(style(view.getByTestId("quiz-body")).flexDirection).toBeUndefined();
    for (const a of within(view.getByTestId("quiz-body")).getAllByRole("button")) expect(style(a).width).toBeUndefined();
  });

  // The calendar isn't a list of answers either: the website's, 26rem (416) at most in the middle of the column.
  it.each([
    ["phone", 520],
    ["iPadUpright", 760],
  ] as [Size, number][])("keeps the calendar 416 at most, in the middle of the column, on %s", async (size, column) => {
    at(size);
    const view = await render(<DatesStep state={JANUARY} onAnswer={onAnswer} today={TODAY} />);
    const body = view.getByTestId("quiz-body");

    expect(style(body)).toMatchObject({ maxWidth: column });
    expect(style(body).flexDirection).toBeUndefined();
    expect(style(view.getByTestId("calendar"))).toMatchObject({ width: "100%", maxWidth: 416, alignSelf: "center" });
  });

  // The days picker isn't a list of answers: it stays across the column.
  it("keeps the days picker across the column on an iPad upright", async () => {
    at("iPadUpright");
    const view = await render(<DaysStep state={WEEK} onAnswer={onAnswer} />);

    expect(style(view.getByTestId("quiz-body"))).toMatchObject({ maxWidth: 760 });
    expect(style(view.getByTestId("quiz-body")).flexDirection).toBeUndefined();
  });
});

// Sideways (the open Duo, an iPad): the band, its line and the trip so far on the left page, the answers and the
// button on the right, the fold between them. Each page scrolls by itself.
describe("the book", () => {
  it.each([
    ["duoSideways", 951 / 2],
    ["iPadSideways", 1366 / 2],
  ] as [Size, number][])("on %s: the left page ends at the fold, the right page has the rest", async (size, fold) => {
    at(size);
    const view = await render(<DaysStep state={WEEK} onAnswer={onAnswer} />);
    const left = view.getByTestId("quiz-left");
    const right = view.getByTestId("quiz-right");

    expect(style(left.parent)).toMatchObject({ flexDirection: "row" });
    expect(left.parent?.children).toEqual([left, right]);
    expect(style(left)).toMatchObject({ width: fold, flexGrow: 0, flexShrink: 0 });
    expect(style(right)).toMatchObject({ flex: 1 });
    for (const page of [left, right]) {
      expect(page.type).toBe("RCTScrollView");
      expect(page.props.scrollEnabled).not.toBe(false);
    }
    // the question, its line and the trip so far on the left; the picker and Next on the right
    expect(within(left).getByText("How many days?")).toBeTruthy();
    expect(within(left).getByTestId("so-far")).toBeTruthy();
    expect(within(right).getByLabelText("Number of days")).toBeTruthy();
    expect(within(right).getByText("Next")).toBeTruthy();
    expect(within(right).queryByTestId("so-far")).toBeNull();
    expect(view.queryByTestId("quiz-page")).toBeNull();
    // in the page's own column, at the phone's width
    expect(style(view.getByTestId("quiz-body"))).toMatchObject({ maxWidth: 520, alignSelf: "center" });
  });
});

// The Duo rule from 1.4: the same tree on every width, so folding or turning keeps the step, its picks and the page's
// scroll. The page (the right page in a book) is the same view throughout; the question takes a screen reader's focus
// once, as it opened.
describe("folding and turning", () => {
  const focus = AccessibilityInfo.sendAccessibilityEvent as jest.Mock;
  // Drawn again at the window's new size, as a fold or a turn redraws it (a new element each time, so it is redrawn).
  const step = () => <DaysStep state={WEEK} onAnswer={onAnswer} />;
  const count = (view: any) => view.getByTestId("days-count").props.accessibilityLabel;

  it("keeps the days picked, the page and the heading across 600 and back", async () => {
    // the Duo folded: a phone, 466 wide
    __setWide(false, { width: 466, height: 951 });
    const view = await render(step());
    await fireEvent.press(view.getByLabelText("One day more"));
    const page = view.getByTestId("quiz-page");
    const slider = view.getByLabelText("Number of days");
    expect(count(view)).toBe("8 days");

    for (const [size, column] of [["duoUpright", 520], ["phone", 520], ["iPadUpright", 760], ["splitView", 520]] as [Size, number][]) {
      at(size);
      await view.rerender(step());
      expect([size, count(view), style(view.getByTestId("quiz-body")).maxWidth]).toEqual([size, "8 days", column]);
      expect(view.getByTestId("quiz-page")).toBe(page);
      expect(view.getByLabelText("Number of days")).toBe(slider);
    }
    expect(focus).toHaveBeenCalledTimes(1);
  });

  // Turning moves the band (the question, its line and the trip so far) to the left page and back: drawn afresh there,
  // the question takes a screen reader's focus again, as a new screen's does. The answers and the page stay.
  it("keeps the days picked and the right page's scroll when the open Duo turns, and when it folds", async () => {
    at("duoUpright");
    const view = await render(step());
    await fireEvent.press(view.getByLabelText("One day more"));
    const page = view.getByTestId("quiz-page");
    const slider = view.getByLabelText("Number of days");

    for (const [size, book] of [["duoSideways", true], ["duoUpright", false], ["duoSideways", true], ["phone", false]] as [Size, boolean][]) {
      at(size);
      await view.rerender(step());
      expect([size, count(view), !!view.queryByTestId("quiz-left")]).toEqual([size, "8 days", book]);
      expect(view.getByTestId(book ? "quiz-right" : "quiz-page")).toBe(page);
      expect(view.getByLabelText("Number of days")).toBe(slider);
    }
    expect(focus).toHaveBeenCalledTimes(5);
    await fireEvent.press(view.getByText("Next"));
    expect(onAnswer).toHaveBeenCalledWith({ step: "days", value: 8 });
  });
});

// The calendar's month and the day picked are the step's, above the page: kept when the open Duo folds and turns.
describe("folding and turning the calendar", () => {
  const step = () => <DatesStep state={JANUARY} onAnswer={onAnswer} today={TODAY} />;

  it("keeps the month in view and the trip picked", async () => {
    at("duoUpright");
    const view = await render(step());
    await fireEvent.press(view.getByLabelText("Next month"));
    await fireEvent.press(view.getByLabelText("Sunday 14 February 2027"));

    for (const size of ["duoSideways", "phone", "duoUpright", "iPadSideways", "iPadUpright"] as Size[]) {
      at(size);
      await view.rerender(step());
      expect([size, view.getByRole("header", { name: "February 2027" }) && !!view.getByLabelText("Sunday 14 February 2027, first day of your trip")]).toEqual([size, true]);
    }
    await fireEvent.press(view.getByText("Continue"));
    expect(onAnswer).toHaveBeenCalledWith({ step: "dates", value: "2027-02-14" });
  });
});

// The steps not laid out yet (they get their band in later tasks) are their whole selves in the body: today's one
// column, 520 wide, on every width, with no book.
describe("a step not split yet", () => {
  it.each(Object.keys(SIZES) as Size[])("is one column on %s", async (size) => {
    at(size);
    const view = await render(<QuizLayout body={<Text>A question</Text>} />);

    expect(view.queryByTestId("quiz-left")).toBeNull();
    expect(view.queryByTestId("quiz-band")).toBeNull();
    expect(style(view.getByTestId("quiz-body"))).toMatchObject({ maxWidth: 520, alignSelf: "center", flexGrow: 1 });
    expect(outline(view.root as never)).toBe('quiz-page > quiz-body > line "A question"');
  });
});
