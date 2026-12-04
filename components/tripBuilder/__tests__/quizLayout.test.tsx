// The quiz's page at every size the builder meets (docs/plans/1.7-app-flow.md, Task 4): a phone (the folded Duo, Split
// View), wide and upright (the open Duo, an iPad), and wide and sideways, a book split at the fold. Each screen's
// structure is an outline (test/a11y.ts) kept here for a reviewer to read; the widths, which an outline doesn't show,
// are checked by their styles.

jest.mock("@/lib/uiKit", () => require("@/test/uiKitMock"));
jest.mock("expo-image", () => {
  const React = require("react");
  const { View } = require("react-native");
  return { Image: (props: any) => React.createElement(View, props) };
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
import { AccessibilityInfo, StyleSheet, Text } from "react-native";
import { fireEvent, render, within } from "@testing-library/react-native";

import { QuizLayout } from "@/components/tripBuilder/QuizLayout";
import { BandStep, DaysStep, StartStep, WhoStep } from "@/components/tripBuilder/QuizSteps";
import { QuizHeader } from "@/components/tripBuilder/quizParts";
import { WIDE_TOP_MIN } from "@/lib/ui/wideTop";
import { blankQuiz, type QuizState } from "@/lib/tripBuilder/quizFlow";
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
// One page on a phone, Split View and wide upright; a book sideways. Neither changes with the size within its kind.
const ONE_PAGE: Size[] = ["phone", "splitView", "duoUpright", "iPadUpright"];
function sameWithinKind(o: Record<Size, string>) {
  for (const size of ONE_PAGE) expect([size, o[size]]).toEqual([size, o.phone]);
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
});

describe("the four screens' outlines", () => {
  it("Where do you start?", async () => {
    const o = await outlines(<StartStep state={FROM} onAnswer={onAnswer} />);
    sameWithinKind(o);
    expect(o.phone).toMatchInlineSnapshot(`
"quiz-page > quiz-band > line "Plan your South Island trip in a minute"
quiz-page > quiz-band > header "Where do you start?"
quiz-page > quiz-body > button "Queenstown. Lakes, mountains and Milford Sound"
quiz-page > quiz-body > button "Christchurch. The Garden City, Tekapo and Kaikōura" selected
quiz-page > quiz-body > button "Picton. Off the ferry from Wellington"
quiz-page > quiz-body > button "Somewhere else?. Dunedin, Nelson or Invercargill""
`);
    expect(o.duoSideways).toMatchInlineSnapshot(`
"quiz-left > quiz-band > line "Plan your South Island trip in a minute"
quiz-left > quiz-band > header "Where do you start?"
quiz-page > quiz-body > button "Queenstown. Lakes, mountains and Milford Sound"
quiz-page > quiz-body > button "Christchurch. The Garden City, Tekapo and Kaikōura" selected
quiz-page > quiz-body > button "Picton. Off the ferry from Wellington"
quiz-page > quiz-body > button "Somewhere else?. Dunedin, Nelson or Invercargill""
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
quiz-page > quiz-body > button "A long weekend. Three or four days"
quiz-page > quiz-body > button "About a week. Five to seven days" selected
quiz-page > quiz-body > button "Ten days or so. A good chunk of the island"
quiz-page > quiz-body > button "A couple of weeks. Time to slow down"
quiz-page > quiz-body > button "Three weeks. The whole island""
`);
  });

  it("How many days?", async () => {
    const o = await outlines(<DaysStep state={WEEK} onAnswer={onAnswer} />);
    sameWithinKind(o);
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
quiz-page > quiz-body > button "Next""
`);
    expect(o.duoSideways).toMatchInlineSnapshot(`
"quiz-left > quiz-band > header "How many days?"
quiz-left > quiz-band > line "Pick anything from 2 to 21."
quiz-left > quiz-band > so-far "Your trip so far. From Christchurch, About a week"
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
quiz-page > quiz-body > button "Next""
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
quiz-page > quiz-body > button "Solo. Just me" selected
quiz-page > quiz-body > button "Couple. The two of us"
quiz-page > quiz-body > button "Family. With kids"
quiz-page > quiz-body > button "Group. Friends travelling together""
`);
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

    expect(style(view.getByTestId("quiz-body"))).toMatchObject({ maxWidth: column, alignSelf: "center" });
    const band = view.getByTestId("quiz-band");
    expect(style(band).maxWidth).toBeUndefined();
    expect(style(band.children[0])).toMatchObject({ maxWidth: column, alignSelf: "center" });
    expect(view.queryByTestId("quiz-left")).toBeNull();
  });

  // The website's iPad rule (styles.css, min-width 768px): a question's buttons and town cards in a grid of two, 14
  // apart, anything else across the row. So each answer is half the column less half the gap: (760 - 14) / 2.
  it.each([
    ["Where do you start?", <StartStep key="s" state={FROM} onAnswer={onAnswer} />, "town-card"],
    ["How long have you got?", <BandStep key="b" state={WEEK} onAnswer={onAnswer} />, "option"],
    ["Who’s travelling?", <WhoStep key="w" state={WHO} onAnswer={onAnswer} />, "option"],
  ])("puts the answers two to a row on an iPad upright: %s", async (_title, step, kind) => {
    at("iPadUpright");
    const view = await render(step);
    const body = view.getByTestId("quiz-body");
    const answers = within(body).getAllByRole("button");
    // a town card's width is on the view round its button (its shadow's), an option's on the button itself
    const box = (b: any) => (kind === "town-card" ? b.parent : b);

    expect(style(body)).toMatchObject({ flexDirection: "row", flexWrap: "wrap", gap: 14 });
    expect(answers.length).toBeGreaterThan(2);
    for (const a of answers) expect(style(box(a))).toMatchObject({ width: 373, flexGrow: 0 });
    // the trip so far across the row, under them
    const soFar = view.queryByTestId("so-far");
    if (soFar) expect(style(soFar).width).toBe("100%");
  });

  it.each(["phone", "duoUpright", "duoSideways", "iPadSideways"] as Size[])("keeps the answers one to a row on %s", async (size) => {
    at(size);
    const view = await render(<BandStep state={WEEK} onAnswer={onAnswer} />);

    expect(style(view.getByTestId("quiz-body")).flexDirection).toBeUndefined();
    for (const a of within(view.getByTestId("quiz-body")).getAllByRole("button")) expect(style(a).width).toBeUndefined();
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
    const right = view.getByTestId("quiz-page");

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
      expect(view.getByTestId("quiz-page")).toBe(page);
      expect(view.getByLabelText("Number of days")).toBe(slider);
    }
    expect(focus).toHaveBeenCalledTimes(5);
    await fireEvent.press(view.getByText("Next"));
    expect(onAnswer).toHaveBeenCalledWith({ step: "days", value: 8 });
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
