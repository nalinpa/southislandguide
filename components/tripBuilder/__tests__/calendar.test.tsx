// "When does your trip start?" (Task 8): the website's calendar (kiwiguide-site public/plan/quiz.js screens.dates and
// calParts, styles.css .q-cal; its pinned behaviour test/pagewire.test.js C-4), drawn from the copied rules. A Monday-first
// month, previous and next; one tap picks the trip's first day and the whole trip shows as one band; the next month below
// while the trip runs into it; the dates and the towns under it; Continue, off until a day is picked; and I don't know
// my dates yet. Today is fixed, on the visitor's own clock: the rules' time zones are lib/__tests__/quizFlow.test.ts's.

jest.mock("@/lib/uiKit", () => require("@/test/uiKitMock"));
jest.mock("expo-image", () => {
  const React = require("react");
  const { View } = require("react-native");
  const Image = (props: any) => React.createElement(View, props);
  Image.prefetch = () => Promise.resolve(true);
  return { Image };
});
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));

import React from "react";
import { AccessibilityInfo, StyleSheet } from "react-native";
import { fireEvent, render, within } from "@testing-library/react-native";

import { DatesStep } from "@/components/tripBuilder/QuizSteps";
import { blankQuiz, type QuizState } from "@/lib/tripBuilder/quizFlow";
import { tokens } from "@/lib/ui/tokens";

/* eslint-disable @typescript-eslint/no-require-imports */
const site = require("@/lib/tripBuilder/quizLogic");
/* eslint-enable @typescript-eslint/no-require-imports */

// 27 November 2026, mid-morning where they are: tomorrow, the 28th, is the first day that can be picked.
const TODAY = new Date(2026, 10, 27, 10);
const st = (over: Partial<QuizState> = {}): QuizState => ({ ...blankQuiz(), ...over });
// Four days, Christchurch to Queenstown, in February 2027's summer: the calendar opens on February.
const FEB = st({ start: "christchurch", band: "weekend", days: 4, end: "queenstown", season: "summer", month: { month: 1, year: 2027 } });
const onAnswer = jest.fn();
const announce = AccessibilityInfo.announceForAccessibilityWithOptions as jest.Mock;
beforeEach(() => jest.clearAllMocks());

const open = (state: QuizState = FEB) => render(<DatesStep state={state} onAnswer={onAnswer} today={TODAY} />);
// A day's button, by what VoiceOver says of it (its name, then where it is in the trip).
const day = (view: any, d: string, says = "") => view.getByLabelText(site.dayName(d) + says);
const style = (n: any) => StyleSheet.flatten(n.props.style) ?? {};
// Where each of these days is in the trip, as its label says it after its name ("" outside it).
const SAYS: Record<string, string> = { "": "", ", first day of your trip": "first", ", in your trip": "in", ", last day of your trip": "last" };
const marks = (view: any, days: string[]) =>
  days.map((d) => SAYS[view.getByLabelText(new RegExp(`^${site.dayName(d)}`)).props.accessibilityLabel.slice(site.dayName(d).length)]);
// The months on screen, as their headings name them.
const months = (view: any) => view.getAllByRole("header").map((h: any) => h.props.children).filter((t: string) => t !== "When does your trip start?");
const sum = (view: any) => view.getByTestId("cal-sum").props.accessibilityLabel;
const continueOff = (view: any) => !!view.getByText("Continue").parent.props.accessibilityState?.disabled;
const plus = (d: string, n: number): string => site.plusDays(d, n);

describe("the calendar", () => {
  it("holds the finish to its arrow, so the arrow never ends a line", async () => {
    const view = await open(st({ ...FEB, start: "picton", end: "invercargill", days: 10, band: "ten" }));

    // (the default matcher folds the no-break space into a space: the words as drawn)
    expect(view.getByText(/^Picton → Invercargill$/).props.children).toBe("Picton → Invercargill");
  });

  it("asks when the trip starts, with no trip so far: its own line says the route and the days", async () => {
    const view = await open();

    expect(view.getByRole("header", { name: "When does your trip start?" })).toBeTruthy();
    expect(view.queryByTestId("so-far")).toBeNull();
    expect(sum(view)).toBe("4 days, Christchurch → Queenstown");
    expect(view.getByText("4 days")).toBeTruthy();
    expect(view.getByText("Christchurch → Queenstown")).toBeTruthy();
  });

  // pagewire C-4: the month they chose; Monday first; every day a button named for VoiceOver.
  it("opens on the month chosen, Monday first, each day a button with its whole name", async () => {
    const view = await open();

    expect(months(view)).toEqual(["February 2027"]);
    expect(within(view.getByTestId("cal-weekdays", { includeHiddenElements: true })).getAllByText(/^[MTWFS]$/, { includeHiddenElements: true }).map((t: any) => t.props.children)).toEqual(["M", "T", "W", "T", "F", "S", "S"]);
    // the letters are for the eye: VoiceOver says each day's whole name
    expect(view.getByTestId("cal-weekdays", { includeHiddenElements: true }).props.accessibilityElementsHidden).toBe(true);
    // 1 February 2027 is a Monday: four rows of seven, no blanks
    const weeks = view.getAllByTestId("cal-week");
    expect(weeks).toHaveLength(4);
    expect(within(weeks[0]).getAllByRole("button").map((b: any) => b.props.accessibilityLabel)).toEqual(
      ["Monday 1", "Tuesday 2", "Wednesday 3", "Thursday 4", "Friday 5", "Saturday 6", "Sunday 7"].map((d) => `${d} February 2027`),
    );
    expect(within(weeks[3]).getAllByRole("button").map((b: any) => within(b).getByText(/\d+/).props.children)).toEqual([22, 23, 24, 25, 26, 27, 28]);
  });

  it("leaves blank days before the 1st and after the last, each day under its own weekday", async () => {
    // 1 September 2027 is a Wednesday, the 30th a Thursday
    const view = await open(st({ ...FEB, season: "spring", month: { month: 8, year: 2027 } }));
    const weeks = view.getAllByTestId("cal-week");

    expect(months(view)).toEqual(["September 2027"]);
    expect(weeks[0].children).toHaveLength(7);
    expect(within(weeks[0]).getAllByRole("button")).toHaveLength(5);
    expect(within(weeks[0]).getAllByRole("button")[0].props.accessibilityLabel).toBe("Wednesday 1 September 2027");
    expect(within(weeks[4]).getAllByRole("button").map((b: any) => b.props.accessibilityLabel).slice(-1)).toEqual(["Thursday 30 September 2027"]);
    expect(weeks[4].children).toHaveLength(7);
  });

  it("has Continue off and nothing answered until a day is picked", async () => {
    const view = await open();

    expect(continueOff(view)).toBe(true);
    await fireEvent.press(view.getByText("Continue"));
    expect(onAnswer).not.toHaveBeenCalled();
  });

  // pagewire C-4: one tap picks the whole trip, its ends marked, and says its dates; another tap moves it; nothing is
  // kept until Continue.
  it("picks the whole trip with one tap, says it, and moves it with another; Continue answers the day picked", async () => {
    const view = await open();

    await fireEvent.press(day(view, "2027-02-14"));
    expect(marks(view, ["2027-02-13", "2027-02-14", "2027-02-15", "2027-02-16", "2027-02-17", "2027-02-18"])).toEqual(["", "first", "in", "in", "last", ""]);
    expect(day(view, "2027-02-14", ", first day of your trip")).toBeTruthy();
    expect(day(view, "2027-02-15", ", in your trip")).toBeTruthy();
    expect(day(view, "2027-02-17", ", last day of your trip")).toBeTruthy();
    expect(view.getByText("14–17 Feb 2027 · 4 days")).toBeTruthy();
    expect(sum(view)).toBe("14–17 Feb 2027, 4 days, Christchurch → Queenstown");
    // said as it changes (the website's role="status"; iOS has no live region)
    expect(announce).toHaveBeenLastCalledWith("14–17 Feb 2027, 4 days, Christchurch → Queenstown", { queue: true });
    expect(continueOff(view)).toBe(false);
    expect(onAnswer).not.toHaveBeenCalled();

    await fireEvent.press(day(view, "2027-02-20"));
    expect(marks(view, ["2027-02-14", "2027-02-17", "2027-02-20", "2027-02-23", "2027-02-24"])).toEqual(["", "", "first", "last", ""]);
    expect(view.getByText("20–23 Feb 2027 · 4 days")).toBeTruthy();

    await fireEvent.press(view.getByText("Continue"));
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer).toHaveBeenCalledWith({ step: "dates", value: "2027-02-20" });
  });

  it("answers I don’t know my dates yet, with its line, a picked day or not", async () => {
    const view = await open();
    await fireEvent.press(day(view, "2027-02-14"));

    const unsure = view.getByLabelText("I don’t know my dates yet. Set your dates later in the app.");
    expect(within(unsure).getByText("I don’t know my dates yet")).toHaveStyle({ textDecorationLine: "underline" });
    expect(within(unsure).getByText("Set your dates later in the app.")).not.toHaveStyle({ textDecorationLine: "underline" });
    await fireEvent.press(unsure);
    expect(onAnswer).toHaveBeenCalledWith({ step: "dates", value: "unsure" });
  });

  // pagewire C-4: one smooth band, its ends filled, the days between pale with an edge above and below; a shape as well
  // as a colour. The app's teal (owner: "stick w current colours"): the ends its fill for white words, the middle and
// the edges the picked answer's pale teal and teal (OptionButton's), one edge round the whole band.
  it("draws the trip as one band: the ends filled teal and rounded outside, the days between pale with an edge above and below", async () => {
    const view = await open();
    await fireEvent.press(day(view, "2027-02-14"));
    const [first, inside, last, out] = ["2027-02-14", "2027-02-15", "2027-02-17", "2027-02-18"].map((d) => view.getByLabelText(new RegExp(`^${site.dayName(d)}`)));

    expect(style(first)).toMatchObject({ backgroundColor: tokens.colors.accent, borderColor: tokens.colors.selected, borderWidth: 2, borderTopRightRadius: 0, borderBottomRightRadius: 0 });
    expect(style(first).borderTopLeftRadius).toBeUndefined();
    expect(within(first).getByText("14")).toHaveStyle({ color: "#FFFFFF", fontWeight: "800" });
    expect(style(inside)).toMatchObject({ backgroundColor: tokens.colors.selFill, borderColor: tokens.colors.selected, borderTopWidth: 2, borderBottomWidth: 2, borderRadius: 0 });
    expect([style(inside).borderWidth, style(inside).borderLeftWidth, style(inside).borderRightWidth]).toEqual([undefined, undefined, undefined]);
    expect(within(inside).getByText("15")).toHaveStyle({ color: tokens.colors.text });
    expect(style(last)).toMatchObject({ backgroundColor: tokens.colors.accent, borderTopLeftRadius: 0, borderBottomLeftRadius: 0 });
    expect(style(last).borderTopRightRadius).toBeUndefined();
    // no line between an end and the middle: the end's side towards it is its own fill (fill = frame, as the website's),
    // the frame still all round so its number sits where every day's does
    expect(style(first)).toMatchObject({ borderRightColor: tokens.colors.accent });
    expect(style(last)).toMatchObject({ borderLeftColor: tokens.colors.accent });
    expect([style(first).borderLeftColor, style(last).borderRightColor]).toEqual([undefined, undefined]);
    // a day outside it: no fill and no frame, the same size (a full finger tall, a seventh of the row; a frame is drawn
    // inside a box), so a pick moves nothing
    expect(style(out)).toMatchObject({ minHeight: 44, borderRadius: 12 });
    expect([style(out).backgroundColor, style(out).borderWidth, style(out).borderColor]).toEqual([undefined, undefined, undefined]);
  });

  it("frames a 1-day trip's day all round, rounded all round", async () => {
    const view = await open(st({ ...FEB, days: 1, end: "christchurch" }));
    await fireEvent.press(day(view, "2027-02-14"));
    const one = day(view, "2027-02-14", ", first day of your trip");

    expect(style(one)).toMatchObject({ backgroundColor: tokens.colors.accent, borderColor: tokens.colors.selected, borderWidth: 2, borderRadius: 12 });
    expect([style(one).borderLeftColor, style(one).borderRightColor, style(one).borderTopRightRadius, style(one).borderTopLeftRadius]).toEqual([undefined, undefined, undefined, undefined]);
    expect(sum(view)).toBe("14 Feb 2027, 1 day, Christchurch");
  });

  // pagewire C-4: 2 and 21 days.
  it("marks a 2-day trip's two days, back where it started: the town alone", async () => {
    const view = await open(st({ ...FEB, band: "weekend", days: 2, end: "christchurch" }));
    await fireEvent.press(day(view, "2027-02-14"));

    expect(marks(view, ["2027-02-13", "2027-02-14", "2027-02-15", "2027-02-16"])).toEqual(["", "first", "last", ""]);
    expect(months(view)).toEqual(["February 2027"]);
    expect(sum(view)).toBe("14–15 Feb 2027, 2 days, Christchurch");
  });

  it("marks every day of a 21-day trip, across two months, the next one shown below", async () => {
    const view = await open(st({ ...FEB, band: "long", days: 21, end: "christchurch" }));
    await fireEvent.press(day(view, "2027-02-20"));
    const all = Array.from({ length: 23 }, (_, i) => plus("2027-02-19", i));
    const m = marks(view, all);

    expect([m[0], m[1], m.slice(2, 21).every((x) => x === "in"), m[21], m[22]]).toEqual(["", "first", true, "last", ""]);
    expect(months(view)).toEqual(["February 2027", "March 2027"]);
    expect(sum(view)).toBe("20 Feb – 12 Mar 2027, 21 days, Christchurch");
    // the month in view shares the row with Previous and Next; the month below is a line of its own, as tall as its
    // words: no share of a column that grows (QuizLayout's), which would squash it to nothing or stretch it into a gap
    expect(style(view.getByRole("header", { name: "February 2027" })).flex).toBe(1);
    const below = style(view.getByRole("header", { name: "March 2027" }));
    expect([below.flex, below.flexGrow, below.flexShrink, below.flexBasis]).toEqual([undefined, undefined, undefined, undefined]);
    expect(below).toMatchObject({ marginTop: 16, fontWeight: "800", textAlign: "center" });
  });

  // pagewire C-4: a trip that runs into the next month shows that month below; a pick there stays put; one that runs
  // on past it brings its first month up, so the whole trip shows.
  it("shows the next month below while the trip runs into it, stays put for a pick there, and brings a trip past it up", async () => {
    const view = await open();

    await fireEvent.press(day(view, "2027-02-27"));
    expect(months(view)).toEqual(["February 2027", "March 2027"]);
    expect(marks(view, ["2027-03-01", "2027-03-02", "2027-03-03"])).toEqual(["in", "last", ""]);
    expect(sum(view)).toBe("27 Feb – 2 Mar 2027, 4 days, Christchurch → Queenstown");

    await fireEvent.press(day(view, "2027-03-10"));
    expect(months(view)).toEqual(["February 2027", "March 2027"]);

    announce.mockClear();
    await fireEvent.press(day(view, "2027-03-30"));
    expect(months(view)).toEqual(["March 2027", "April 2027"]);
    // the month in view changed: its name is said, then the dates
    expect(announce.mock.calls.map((c) => c[0])).toEqual(["March 2027", "30 Mar – 2 Apr 2027, 4 days, Christchurch → Queenstown"]);
  });

  it("counts 29 February in a leap year", async () => {
    const view = await open(st({ ...FEB, month: { month: 1, year: 2028 } }));

    expect(day(view, "2028-02-29")).toBeTruthy();
    await fireEvent.press(day(view, "2028-02-27"));
    expect(marks(view, ["2028-02-27", "2028-02-28", "2028-02-29", "2028-03-01", "2028-03-02"])).toEqual(["first", "in", "in", "last", ""]);
    expect(sum(view)).toBe("27 Feb – 1 Mar 2028, 4 days, Christchurch → Queenstown");
  });

  it("names both years across New Year", async () => {
    const view = await open(st({ ...FEB, month: { month: 11, year: 2027 } }));
    await fireEvent.press(day(view, "2027-12-30"));

    expect(months(view)).toEqual(["December 2027", "January 2028"]);
    expect(view.getByText("30 Dec 2027 – 2 Jan 2028 · 4 days")).toBeTruthy();
  });

  // pagewire C-4: Next has no end, Previous stops at tomorrow's month, and neither picks anything; there the days before
  // tomorrow can't be picked, and say so (dimmed, as VoiceOver says a button that is off).
  it("moves a month at a time, saying each, never before tomorrow's month, whose days before tomorrow can't be picked", async () => {
    const view = await open(st({ ...FEB, month: { month: 11, year: 2026 } }));
    const prev = () => view.getByLabelText("Previous month");
    expect(months(view)).toEqual(["December 2026"]);
    expect(prev().props.accessibilityState).toEqual({ disabled: false });

    await fireEvent.press(prev());
    expect(months(view)).toEqual(["November 2026"]);
    expect(announce).toHaveBeenLastCalledWith("November 2026", { queue: true });
    expect(prev().props.accessibilityState).toEqual({ disabled: true });
    await fireEvent.press(prev());
    expect(months(view)).toEqual(["November 2026"]);

    for (const d of ["2026-11-02", "2026-11-26", "2026-11-27"]) expect(day(view, d).props.accessibilityState).toEqual({ disabled: true });
    expect(within(day(view, "2026-11-27")).getByText("27")).toHaveStyle({ color: tokens.colors.text2 });
    await fireEvent.press(day(view, "2026-11-27"));
    expect(continueOff(view)).toBe(true);
    // tomorrow can be
    expect(day(view, "2026-11-28").props.accessibilityState).toEqual({ disabled: false });
    await fireEvent.press(day(view, "2026-11-28"));
    expect(marks(view, ["2026-11-28"])).toEqual(["first"]);

    for (let i = 0; i < 30; i++) await fireEvent.press(view.getByLabelText("Next month"));
    expect(months(view)).toEqual(["May 2029"]);
    expect(continueOff(view)).toBe(false);
    expect(onAnswer).not.toHaveBeenCalled();
  });

  // Back on the calendar: the day saved shows picked, on its month. One that can no longer be picked (today) doesn't.
  it("shows the day picked before, on its month; not one that can't be picked now", async () => {
    const view = await open({ ...FEB, date: "2027-03-10" });
    expect(months(view)).toEqual(["March 2027"]);
    expect(marks(view, ["2027-03-10", "2027-03-13"])).toEqual(["first", "last"]);
    expect(continueOff(view)).toBe(false);
    await view.unmount();

    const today = await open({ ...FEB, month: { month: 10, year: 2026 }, season: "spring", date: "2026-11-27" });
    expect(months(today)).toEqual(["November 2026"]);
    expect(marks(today, ["2026-11-27"])).toEqual([""]);
    // tomorrow's month: Previous is off, and faded (the website's .q-cal-go[aria-disabled])
    expect(today.getByLabelText("Previous month")).toHaveStyle({ opacity: 0.4 });
    expect(continueOff(today)).toBe(true);
  });

  // The risk in the plan: a day's number at the largest text in a 320 wide column. It stops growing at 1.6 times (27 pt),
  // as the website's stops at 8.5vw, so two digits fit a seventh of the column; on one line.
  it("caps a day's number's growth so seven fit a narrow column at the largest text", async () => {
    const view = await open();
    const n = within(day(view, "2027-02-14")).getByText("14");

    expect(n.props.maxFontSizeMultiplier).toBe(1.6);
    expect(n.props.numberOfLines).toBe(1);
    expect(style(n).fontSize * 1.6 * 2 * 0.62).toBeLessThan(320 / 7 - 4);
    for (const letter of within(view.getByTestId("cal-weekdays", { includeHiddenElements: true })).getAllByText(/^[MTWFS]$/, { includeHiddenElements: true })) expect(letter.props.maxFontSizeMultiplier).toBe(1.6);
  });
});
