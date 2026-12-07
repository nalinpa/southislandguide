// The quiz's first seven questions as the app draws them. Each shows the website's own lists and words (the
// copied quizLogic.js; the wording is the page half of kiwiguide-site public/plan/quiz.js) and hands back the
// pick in quizFlow's shape. Where the answer leads is quizFlow's (lib/__tests__/quizFlow.test.ts).

jest.mock("@/lib/uiKit", () => require("@/test/uiKitMock"));
// A photo is a plain view here; fetching one ahead is a spy.
const mockPrefetch = jest.fn((_urls: string[]) => Promise.resolve(true));
jest.mock("expo-image", () => {
  const React = require("react");
  const { View } = require("react-native");
  const Image = (props: any) => React.createElement(View, props);
  Image.prefetch = (urls: string[]) => mockPrefetch(urls);
  return { Image };
});
jest.mock("expo-linear-gradient", () => {
  const React = require("react");
  const { View } = require("react-native");
  return { LinearGradient: (p: any) => React.createElement(View, p) };
});
// The page under a question (QuizLayout) keeps clear of the home bar.
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));

import React from "react";
import { AccessibilityInfo, StyleSheet } from "react-native";
import { act, fireEvent, render, within } from "@testing-library/react-native";

import { QuizHeader, SoFarCard, TripPhotos } from "@/components/tripBuilder/quizParts";
import { BandStep, BreakStep, DaysStep, FinishStep, MonthStep, SeasonStep, StartStep } from "@/components/tripBuilder/QuizSteps";
import { blankQuiz, type QuizState } from "@/lib/tripBuilder/quizFlow";
import { tokens } from "@/lib/ui/tokens";
import { outline, unnamed } from "@/test/a11y";

/* eslint-disable @typescript-eslint/no-require-imports */
const site = require("@/lib/tripBuilder/quizLogic");
const RN = require("react-native");
/* eslint-enable @typescript-eslint/no-require-imports */

const TODAY = new Date(2026, 10, 27);
const st = (over: Partial<QuizState> = {}): QuizState => ({ ...blankQuiz(), ...over });
const town = (id: string) => site.TOWNS.find((t: any) => t.id === id);
// The photo addresses on screen, in order.
const photos = (view: any): string[] => view.getAllByTestId("town-photo").map((p: any) => p.props.source.uri);
// The button a line of text sits in.
const buttonOf = (node: any) => {
  for (let n = node; n; n = n.parent) if (n.props?.accessibilityRole === "button") return n;
  throw new Error("not in a button");
};
const announce = AccessibilityInfo.announceForAccessibilityWithOptions as jest.Mock;

const onAnswer = jest.fn();
const onOpen = jest.fn();
beforeEach(() => jest.clearAllMocks());

describe("Where do you start?", () => {
  it("shows the three featured towns with their photos and lines, and the rest behind Somewhere else?", async () => {
    const view = await render(<StartStep state={st()} onAnswer={onAnswer} />);

    expect(view.getByText("Plan your South Island trip in a minute")).toBeTruthy();
    expect(view.getByText("Where do you start?")).toBeTruthy();
    for (const id of ["queenstown", "christchurch", "picton"]) {
      expect(view.getByText(town(id).name)).toBeTruthy();
      expect(view.getByText(town(id).sub)).toBeTruthy();
    }
    expect(view.queryByText("Dunedin")).toBeNull();
    expect(view.getByText("Somewhere else?")).toBeTruthy();
    expect(view.getByText("Dunedin, Nelson or Invercargill")).toBeTruthy();
    // the other towns' card wears the first of them's photo
    expect(photos(view)).toEqual([town("queenstown").img, town("christchurch").img, town("picton").img, town("dunedin").img]);
  });

  // The photos load from the api, as on the website. With no signal the card is its dark fill, and the
  // white name and line on it still read.
  it("keeps a dark fill behind each photo, for when it can't load", async () => {
    const view = await render(<StartStep state={st()} onAnswer={onAnswer} />);
    const cards = view.getAllByTestId("town-card");

    expect(cards).toHaveLength(4);
    for (const card of cards) expect(card).toHaveStyle({ backgroundColor: tokens.colors.scrim });
    expect(within(cards[0]).getByText("Queenstown")).toBeTruthy();
    expect(within(cards[0]).getByTestId("town-photo")).toBeTruthy();
  });

  it("reports the town tapped", async () => {
    const view = await render(<StartStep state={st()} onAnswer={onAnswer} />);

    await fireEvent.press(view.getByText("Christchurch"));

    expect(onAnswer).toHaveBeenCalledWith({ step: "start", value: "christchurch" });
  });

  // The screen holds whether they are showing, for the visit (as the website does), so it is asked, not kept here.
  it("asks for the other towns from Somewhere else?, which is not an answer", async () => {
    const view = await render(<StartStep state={st()} onAnswer={onAnswer} onOpen={onOpen} />);

    await fireEvent.press(view.getByText("Somewhere else?"));

    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it("shows every town once they are open", async () => {
    const view = await render(<StartStep state={st()} onAnswer={onAnswer} open />);

    expect(view.queryByText("Somewhere else?")).toBeNull();
    for (const t of site.TOWNS) expect(view.getByText(t.name)).toBeTruthy();

    await fireEvent.press(view.getByText("Nelson"));
    expect(onAnswer).toHaveBeenCalledWith({ step: "start", value: "nelson" });
  });

  it("is open already, with the pick ticked, when the start is one of the other towns", async () => {
    const view = await render(<StartStep state={st({ start: "dunedin" })} onAnswer={onAnswer} />);

    expect(view.queryByText("Somewhere else?")).toBeNull();
    const picked = buttonOf(view.getByText("Dunedin"));
    expect(picked.props.accessibilityState).toEqual({ selected: true });
    expect(within(picked).getByTestId("town-picked")).toBeTruthy();
    expect(buttonOf(view.getByText("Queenstown")).props.accessibilityState).toEqual({ selected: false });
    expect(view.getAllByTestId("town-picked")).toHaveLength(1);
  });

  // The website's small line (V2 fix 21) is a step quieter than the question: regular, not semibold.
  it("sets the small line over the question lighter than the question", async () => {
    const view = await render(<StartStep state={st()} onAnswer={onAnswer} />);
    expect(view.getByText("Plan your South Island trip in a minute")).toHaveStyle({ fontWeight: "400" });
    expect(view.getByText("Where do you start?")).toHaveStyle({ fontWeight: "600" });
  });

  // V2 fix 20: clear 40 above the name to the scrim's full strength at its top (62%), and no darker. White on
  // that stop must read over a black photo and over a white one (WCAG, sRGB as it is blended).
  it("fades from clear to one steady scrim, white words readable over the darkest and lightest photo", async () => {
    const view = await render(<StartStep state={st()} onAnswer={onAnswer} />);
    const fade = view.getAllByTestId("town-fade")[0].props;
    expect(fade.colors).toEqual([`${tokens.colors.scrim}00`, `${tokens.colors.scrim}9E`]);

    const lum = (rgb: number[]) => {
      const [r, g, b] = rgb.map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const scrim = [1, 3, 5].map((i) => parseInt(tokens.colors.scrim.slice(i, i + 2), 16));
    for (const photo of [0, 255]) {
      const under = scrim.map((c) => c * 0.62 + photo * 0.38);
      expect(1.05 / (lum(under) + 0.05)).toBeGreaterThanOrEqual(4.5);
    }
  });

  // The fade's full strength is at the words' top, 64 down their padding: a share of their height once measured.
  it("reaches the fade's full strength 64 down the words, as they are measured", async () => {
    const view = await render(<StartStep state={st()} onAnswer={onAnswer} />);

    await fireEvent(view.getAllByTestId("town-fade")[0], "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 128 } } });

    expect(view.getAllByTestId("town-fade")[0].props.locations).toEqual([0, 0.5]);
  });

  it("has no loop ring: that is the finish's", async () => {
    const view = await render(<StartStep state={st({ start: "queenstown" })} onAnswer={onAnswer} />);
    expect(view.queryByTestId("town-home-ring")).toBeNull();
  });
});

describe("How long have you got?", () => {
  it("shows the website's rough lengths, the question alone, and the trip so far under them", async () => {
    const view = await render(<BandStep state={st({ start: "picton" })} onAnswer={onAnswer} />);

    expect(view.getByText("How long have you got?")).toBeTruthy();
    for (const b of site.BANDS) {
      expect(view.getByText(b.label)).toBeTruthy();
      expect(view.getByText(b.hint)).toBeTruthy();
    }
    // No small line over the question (the website's has none): the start town is said once, in the trip so far.
    const card = view.getByTestId("so-far");
    expect(view.getAllByText("From Picton")).toHaveLength(1);
    expect(within(card).getByText("From Picton")).toBeTruthy();
    expect(within(card).getByText("Your trip so far")).toBeTruthy();
    expect(within(card).getByTestId("so-far-photo").props.source).toEqual({ uri: town("picton").img });
    // under the answers: the step's last part
    const parts = card.parent?.children ?? [];
    expect(parts[parts.length - 1]).toBe(card);
  });

  it("reports the length tapped, and marks the one picked before", async () => {
    const view = await render(<BandStep state={st({ start: "picton", band: "week" })} onAnswer={onAnswer} />);
    const picked = buttonOf(view.getByText("About a week"));
    const other = buttonOf(view.getByText("Three weeks"));

    expect(picked.props.accessibilityState).toEqual({ selected: true });
    expect(other.props.accessibilityState).toEqual({ selected: false });
    // a bordered button: the picked one's border and fill are teal, the others' the line colour on a card
    expect(picked).toHaveStyle({ borderWidth: 2, borderColor: tokens.colors.selected, backgroundColor: tokens.colors.selFill });
    expect(other).toHaveStyle({ borderWidth: 2, borderColor: tokens.colors.line, backgroundColor: tokens.colors.bgCard });

    await fireEvent.press(view.getByText("Ten days or so"));
    expect(onAnswer).toHaveBeenCalledWith({ step: "band", value: "ten" });
  });
});

// The website's trip so far (quiz.js soFar, styles.css .q-sofar); its words are flowWords' (lib/__tests__/flowWords.test.ts).
describe("the trip so far", () => {
  const card = (view: any) => view.getByTestId("so-far");

  it("is on a question only once there are answers before it", async () => {
    const first = await render(<StartStep state={st({ start: "picton" })} onAnswer={onAnswer} />);
    expect(first.queryByTestId("so-far")).toBeNull();
    await first.unmount();

    const band = await render(<BandStep state={st({ start: "picton" })} onAnswer={onAnswer} />);
    expect(card(band).props.accessibilityLabel).toBe("Your trip so far. From Picton");
  });

  // Back to it with every answer after it given: only what came before it, never its own answer nor a later one.
  it("never shows the question's own answer when it is come back to", async () => {
    const view = await render(<BandStep state={st({ start: "picton", band: "week", days: 7, end: "picton", season: "summer" })} onAnswer={onAnswer} />);

    expect(card(view).props.accessibilityLabel).toBe("Your trip so far. From Picton");
    expect(within(card(view)).queryByText("About a week")).toBeNull();
    expect(within(card(view)).queryByText(/7 days|loop|Summer/)).toBeNull();
  });

  // Not a button (no edge, no arrow, nothing to tap): one line to VoiceOver, its dots said as commas.
  it("is one line to a screen reader, not a button, and leaves every button on the step named", async () => {
    const view = await render(<BandStep state={st({ start: "picton" })} onAnswer={onAnswer} />);
    const c = card(view);

    expect(c.props.accessible).toBe(true);
    expect(c.props.accessibilityRole).toBeUndefined();
    // nor inside one: nothing round it, up to the step, is a button
    for (let n = c.parent; n; n = n.parent) expect(n.props.accessibilityRole).not.toBe("button");
    expect(unnamed(view.root as never)).toEqual([]);
  });

  it("is the start town's photo and its words on the pale surface", async () => {
    const view = await render(<SoFarCard img="https://x/christchurch.webp" parts={["Christchurch loop", "2 days"]} />);

    expect(card(view)).toHaveStyle({ backgroundColor: tokens.colors.bgSurface, borderRadius: 16 });
    expect(view.getByTestId("so-far-photo")).toHaveStyle({ width: 56, height: 56, borderRadius: 10 });
    expect(view.getByTestId("so-far-photo").props.source).toEqual({ uri: "https://x/christchurch.webp" });
    expect(view.getByText("Your trip so far")).toHaveStyle({ color: tokens.colors.text2, fontWeight: "600" });
    for (const words of ["Christchurch loop", "2 days"]) expect(view.getByText(words)).toHaveStyle({ color: tokens.colors.text, fontWeight: "800" });
    expect(card(view).props.accessibilityLabel).toBe("Your trip so far. Christchurch loop, 2 days");
  });

  // React Native has no CSS to hide a dot at a line's start, so the card is built as the website's is (.q-sofar-more):
  // where it goes on a line of its own; then each other part a row of its dot and its words, which never breaks
  // between the two (so a dot never ends a line); those rows wrapped in a row pulled one dot's room to the left,
  // inside a view that clips (so the dot of the first part on any line is in the clipped strip, and a dot shows only
  // between two parts). The room is the words' size times the phone's text size, so at the largest it still holds the dot.
  it.each([
    ["the usual text size", 1],
    ["the largest text size", 3.571], // iOS's largest accessibility size, as React Native scales words (RCTUtils.mm)
  ])("never starts or ends a line on a dot, at %s", async (_name, fontScale) => {
    const size = jest.spyOn(RN, "useWindowDimensions").mockReturnValue({ width: 320, height: 568, scale: 2, fontScale });
    const parts = ["Christchurch →\u00a0Queenstown", "4 days", "January 2027"];
    const view = await render(<SoFarCard img="x" parts={parts} />);
    size.mockRestore();
    const room = 15 * fontScale;
    const style = (n: any) => StyleSheet.flatten(n.props.style);

    // where it goes: a line of its own, outside the clipped rows, no dot in it
    expect(within(view.getByTestId("so-far-clip")).queryByText(parts[0])).toBeNull();
    expect(view.getByText(parts[0])).toHaveStyle({ fontSize: 15 });
    // the rows: pulled back one dot's room, wrapping, inside a view that clips
    const clip = view.getByTestId("so-far-clip");
    const more = view.getByTestId("so-far-more");
    expect(style(clip).overflow).toBe("hidden");
    expect(clip.children).toEqual([more]);
    expect(style(more)).toMatchObject({ flexDirection: "row", flexWrap: "wrap", marginLeft: -room });
    // each part after the first: its dot, then its words, in a row that never wraps; it shrinks to a line and its words wrap inside it
    const rows = view.getAllByTestId("so-far-part");
    expect(rows.map((r: any) => r.children.map((t: any) => t.props.children))).toEqual([
      ["∙", "4 days"],
      ["∙", "January 2027"],
    ]);
    for (const r of rows) {
      expect(style(r)).toMatchObject({ flexDirection: "row", flexShrink: 1 });
      expect(style(r).flexWrap).toBeUndefined();
      expect(style(r.children[0])).toMatchObject({ width: room, flexShrink: 0 });
      expect(style(r.children[1])).toMatchObject({ flexShrink: 1 });
    }
    // and no other dot anywhere: never one inside a line of words, where it could wrap to either end
    expect(view.getAllByText(/∙/).map((t: any) => t.parent)).toEqual(rows);
  });
});

describe("How many days?", () => {
  const week = st({ start: "queenstown", band: "week" });
  const least = site.leastFrom("queenstown");
  const count = (view: any) => view.getByTestId("days-count").props.accessibilityLabel;
  const chip = (view: any, n: number) => view.getByRole("button", { name: `${n} days` });
  const slider = (view: any) => view.getByLabelText("Number of days");

  it("opens on the rough length's number, between the fewest for the start town and 21", async () => {
    const view = await render(<DaysStep state={week} onAnswer={onAnswer} />);

    // no small line over the question (the website's days step has none): the rough length is the trip so far's
    expect(view.getAllByText("About a week")).toHaveLength(1);
    expect(within(view.getByTestId("so-far")).getByText("About a week")).toBeTruthy();
    expect(view.getByText("How many days?")).toBeTruthy();
    expect(view.getByText(`Pick anything from ${least} to 21.`)).toBeTruthy();
    expect(count(view)).toBe("7 days");
    expect(within(view.getByTestId("days-count")).getByText("7")).toBeTruthy();
    expect(within(view.getByTestId("days-count")).getByText("days")).toBeTruthy();
  });

  // pagewire.test.js:5099, the website's days case: where it starts and the rough length, never the days (its own
  // answer) when it is come back to. Under the picker, with Next under it at the foot.
  it("has the trip so far under the picker and over Next: the start and the rough length", async () => {
    const view = await render(<DaysStep state={st({ start: "christchurch", band: "weekend", days: 4, end: "queenstown" })} onAnswer={onAnswer} />);
    const card = view.getByTestId("so-far");

    expect(card.props.accessibilityLabel).toBe("Your trip so far. From Christchurch, A long weekend");
    expect(within(card).queryByText(/4 days|Queenstown/)).toBeNull();
    const parts = card.parent?.children ?? [];
    expect(parts[parts.length - 2]).toBe(card);
    expect(within(parts[parts.length - 1] as never).getByText("Next")).toBeTruthy();
    expect(unnamed(view.root as never)).toEqual([]);
  });

  it("opens on the days picked before", async () => {
    const view = await render(<DaysStep state={{ ...week, days: 6 }} onAnswer={onAnswer} />);
    expect(count(view)).toBe("6 days");
  });

  it("steps a day at a time and reports the number on Next", async () => {
    const view = await render(<DaysStep state={week} onAnswer={onAnswer} />);

    await fireEvent.press(view.getByLabelText("One day more"));
    await fireEvent.press(view.getByLabelText("One day more"));
    await fireEvent.press(view.getByLabelText("One day fewer"));
    expect(count(view)).toBe("8 days");
    expect(onAnswer).not.toHaveBeenCalled();

    await fireEvent.press(view.getByText("Next"));
    expect(onAnswer).toHaveBeenCalledWith({ step: "days", value: 8 });
  });

  it("stops at the fewest days for the start town and at 21", async () => {
    const view = await render(<DaysStep state={{ ...week, band: "weekend" }} onAnswer={onAnswer} />);

    for (let i = 0; i < 10; i++) await fireEvent.press(view.getByLabelText("One day fewer"));
    expect(count(view)).toBe(`${least} days`);
    expect(view.getByLabelText("One day fewer").props.accessibilityState).toEqual({ disabled: true });

    for (let i = 0; i < 30; i++) await fireEvent.press(view.getByLabelText("One day more"));
    expect(count(view)).toBe("21 days");
    expect(view.getByLabelText("One day more").props.accessibilityState).toEqual({ disabled: true });
  });

  it("jumps to one of the website's quick numbers", async () => {
    const view = await render(<DaysStep state={week} onAnswer={onAnswer} />);

    for (const n of [3, 5, 7, 10, 12, 14, 17, 21]) expect(chip(view, n)).toBeTruthy();
    expect(chip(view, 7).props.accessibilityState).toEqual({ selected: true });

    await fireEvent.press(chip(view, 12));
    expect(count(view)).toBe("12 days");
    expect(chip(view, 12).props.accessibilityState).toEqual({ selected: true });
    expect(chip(view, 7).props.accessibilityState).toEqual({ selected: false });

    await fireEvent.press(view.getByText("Next"));
    expect(onAnswer).toHaveBeenCalledWith({ step: "days", value: 12 });
  });

  // iOS has no live region, so the new count is read out: after whatever is being said, as the website's
  // aria-live="polite" number is.
  it("reads the new count out, politely, when a button changes it", async () => {
    const view = await render(<DaysStep state={week} onAnswer={onAnswer} />);
    expect(announce).not.toHaveBeenCalled();

    await fireEvent.press(view.getByLabelText("One day more"));
    expect(announce).toHaveBeenLastCalledWith("8 days", { queue: true });

    await fireEvent.press(chip(view, 14));
    expect(announce).toHaveBeenLastCalledWith("14 days", { queue: true });

    // the number it is already on: nothing new to say
    await fireEvent.press(chip(view, 14));
    expect(announce).toHaveBeenCalledTimes(2);
  });

  describe("the slider", () => {
    // The slider as laid out 300 wide: the knob (28 wide) runs from 14 in to 14 short of the end.
    const WIDTH = 300;
    const xOf = (n: number) => 14 + ((n - least) / (21 - least)) * (WIDTH - 28);
    let t = 0;
    // A touch as PanResponder reads it: one finger, where it is on the slider, and from where to where since
    // (across, and up or down).
    const touch = (locationX: number, fromX = 0, toX = 0, fromY = 0, toY = 0) => {
      t += 1;
      const finger = {
        touchActive: true,
        startPageX: 0,
        startPageY: 0,
        startTimeStamp: 0,
        currentPageX: toX,
        currentPageY: toY,
        currentTimeStamp: t,
        previousPageX: fromX,
        previousPageY: fromY,
        previousTimeStamp: t - 1,
      };
      return {
        touchHistory: { numberActiveTouches: 1, indexOfSingleActiveTouch: 0, mostRecentTimeStamp: t, touchBank: [finger] },
        nativeEvent: { locationX, touches: [finger], changedTouches: [finger] },
      };
    };
    // The slider's own handlers are called as the phone calls them. (fireEvent passes nothing on to a view that
    // doesn't want a touch that hasn't moved, which the slider doesn't: not its layout, nor a screen reader's
    // swipe, nor a drag it has already been given.)
    const drag = (view: any, ...steps: [name: "Grant" | "Move" | "Release", event: ReturnType<typeof touch>][]) =>
      act(async () => {
        for (const [name, event] of steps) slider(view).props[`onResponder${name}`](event);
      });
    const laidOut = async () => {
      const view = await render(<DaysStep state={week} onAnswer={onAnswer} />);
      await act(async () => slider(view).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: WIDTH, height: 44 } } }));
      return view;
    };

    it("is a slider to a screen reader, from the fewest days to 21, on the count", async () => {
      const view = await laidOut();

      expect(slider(view).props.accessibilityRole).toBe("adjustable");
      expect(slider(view).props.accessibilityValue).toEqual({ min: least, max: 21, now: 7, text: "7 days" });
    });

    it("goes to where its line is tapped", async () => {
      const view = await laidOut();

      await fireEvent.press(view.getByTestId("days-slider-tap"), { nativeEvent: { locationX: xOf(12) } });

      expect(count(view)).toBe("12 days");
      expect(chip(view, 12).props.accessibilityState).toEqual({ selected: true });
    });

    it("follows a finger dragged along it, from where the finger is", async () => {
      const view = await laidOut();

      await drag(view, ["Grant", touch(xOf(12))]);
      expect(count(view)).toBe("12 days");

      // three days' worth to the right
      await drag(view, ["Move", touch(xOf(12), 100, 100 + (xOf(15) - xOf(12)))]);
      expect(count(view)).toBe("15 days");
      expect(slider(view).props.accessibilityValue.now).toBe(15);

      await fireEvent.press(view.getByText("Next"));
      expect(onAnswer).toHaveBeenCalledWith({ step: "days", value: 15 });
    });

    it("stops at its ends however far the finger goes", async () => {
      const view = await laidOut();

      await drag(view, ["Grant", touch(xOf(7))], ["Move", touch(xOf(7), 0, 900)]);
      expect(count(view)).toBe("21 days");

      await drag(view, ["Move", touch(xOf(7), 900, -900)]);
      expect(count(view)).toBe(`${least} days`);
    });

    // The page under the slider scrolls on a small phone. A touch that starts on the slider and goes up or down
    // is the page's; the slider takes it only once it has gone sideways.
    it("takes a touch only once it goes sideways, so a scroll that starts on it still scrolls the page", async () => {
      const view = await laidOut();
      const moved = (dx: number, dy: number) => {
        slider(view).props.onStartShouldSetResponderCapture(touch(0));
        slider(view).props.onMoveShouldSetResponderCapture(touch(0, 0, dx, 0, dy));
        return slider(view).props.onMoveShouldSetResponder(touch(0, dx, dx, dy, dy));
      };

      expect(slider(view).props.onStartShouldSetResponder(touch(0))).toBe(false);
      expect(moved(12, 3)).toBe(true);
      expect(moved(-12, 3)).toBe(true);
      expect(moved(3, 12)).toBe(false);
      expect(moved(2, 0)).toBe(false);
      expect(count(view)).toBe("7 days");
    });

    // By share of the line, not by a measured width: in place on the first frame, before anything is laid out.
    it("draws its filled part and knob along the line by the count, without waiting to be measured", async () => {
      const view = await render(<DaysStep state={week} onAnswer={onAnswer} />);
      const along = (n: number) => (n - least) / (21 - least);

      expect(view.getByTestId("days-slider-fill")).toHaveStyle({ flex: along(7) });
      expect(view.getByTestId("days-slider-rest")).toHaveStyle({ flex: 1 - along(7) });

      await fireEvent.press(view.getByLabelText("One day more"));
      expect(view.getByTestId("days-slider-fill")).toHaveStyle({ flex: along(8) });
    });

    it("keeps the drag: the page under it doesn't take it back", async () => {
      const view = await laidOut();
      expect(slider(view).props.onResponderTerminationRequest(touch(0))).toBe(false);
    });

    // VoiceOver: swipe up or down on it, a day at a time. It reads its own new value, so nothing is announced twice.
    it("moves a day at a time with a screen reader, and no further than its ends", async () => {
      const view = await laidOut();
      const swipe = (actionName: string) => act(async () => slider(view).props.onAccessibilityAction({ nativeEvent: { actionName } }));

      await swipe("increment");
      expect(count(view)).toBe("8 days");
      await swipe("decrement");
      await swipe("decrement");
      expect(count(view)).toBe("6 days");
      expect(announce).not.toHaveBeenCalled();

      for (let i = 0; i < 30; i++) await swipe("increment");
      expect(count(view)).toBe("21 days");
      for (let i = 0; i < 30; i++) await swipe("decrement");
      expect(count(view)).toBe(`${least} days`);
    });

    // VoiceOver's double-tap goes to an element's own activate handler; with none, iOS taps the element's middle,
    // which on the slider would put the knob half way along. Its own does nothing: the days go up or down by a swipe.
    it("stays on its count when a screen reader double-taps it", async () => {
      const view = await laidOut();
      const own = slider(view).props.onAccessibilityTap;

      if (own) await act(async () => own());
      else await fireEvent.press(view.getByTestId("days-slider-tap"), { nativeEvent: { locationX: WIDTH / 2 } });

      expect(count(view)).toBe("7 days");
    });

    it("shows its ends under it, for the eye only: a screen reader has them from the slider", async () => {
      const view = await laidOut();
      const ends = view.getByTestId("days-ends", { includeHiddenElements: true });

      expect(within(ends).getByText(String(least), { includeHiddenElements: true })).toBeTruthy();
      expect(within(ends).getByText("21", { includeHiddenElements: true })).toBeTruthy();
      expect(view.queryByTestId("days-ends")).toBeNull();
    });
  });
});

describe("Where does your trip finish?", () => {
  it("offers the loop first, ringed, then the towns the days can reach with their way home", async () => {
    // Four days from Queenstown: back to Queenstown, or on to Christchurch, Dunedin or Invercargill.
    const state = st({ start: "queenstown", band: "weekend", days: 4 });
    const cards = site.finishCards("queenstown", 4, false);
    const view = await render(<FinishStep state={state} onAnswer={onAnswer} />);

    // the question alone, as the website's (no small line over it), and the trip so far under the towns
    expect(view.queryByText("4 days from Queenstown")).toBeNull();
    expect(view.getByText("Where does your trip finish?")).toBeTruthy();
    const soFar = view.getByTestId("so-far");
    expect(soFar.props.accessibilityLabel).toBe("Your trip so far. From Queenstown, 4 days");
    const parts = soFar.parent?.children ?? [];
    expect(parts[parts.length - 1]).toBe(soFar);
    expect(view.getByText("Finish back in Queenstown")).toBeTruthy();
    expect(view.getByText("A loop, back where you started")).toBeTruthy();
    expect(cards.towns.length).toBeGreaterThan(0);
    for (const id of cards.towns) {
      expect(view.getByText(town(id).name)).toBeTruthy();
      expect(view.getByText(town(id).out)).toBeTruthy();
    }
    expect(photos(view)).toEqual([town("queenstown").img, ...cards.towns.map((id: string) => town(id).img), ...cards.behind.slice(0, 1).map((id: string) => town(id).img)]);
    // the website's ring round the loop card, and only that card
    expect(view.getAllByTestId("town-home-ring")).toHaveLength(1);
    expect(within(buttonOf(view.getByText("Finish back in Queenstown")).parent).getByTestId("town-home-ring")).toBeTruthy();
  });

  it("reports the loop as the start town, and a town as itself", async () => {
    const view = await render(<FinishStep state={st({ start: "queenstown", band: "weekend", days: 4 })} onAnswer={onAnswer} />);

    await fireEvent.press(view.getByText("Finish back in Queenstown"));
    expect(onAnswer).toHaveBeenLastCalledWith({ step: "finish", value: "queenstown" });

    await fireEvent.press(view.getByText("Christchurch"));
    expect(onAnswer).toHaveBeenLastCalledWith({ step: "finish", value: "christchurch" });
  });

  it("keeps the further towns behind Somewhere else?, and asks for them when it is tapped", async () => {
    // Three weeks from Queenstown reaches every town: more than four cards.
    const state = st({ start: "queenstown", band: "long", days: 21 });
    const shut = site.finishCards("queenstown", 21, false);
    expect(shut.behind.length).toBeGreaterThan(1);
    const view = await render(<FinishStep state={state} onAnswer={onAnswer} onOpen={onOpen} />);

    for (const id of shut.behind) expect(view.queryByText(town(id).name)).toBeNull();
    expect(view.getByText(shut.behind.map((id: string) => town(id).name).join(", ").replace(/, ([^,]*)$/, " or $1"))).toBeTruthy();

    await fireEvent.press(view.getByText("Somewhere else?"));

    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it("shows every town the days can reach once they are open", async () => {
    const view = await render(<FinishStep state={st({ start: "queenstown", band: "long", days: 21 })} onAnswer={onAnswer} open />);

    expect(view.queryByText("Somewhere else?")).toBeNull();
    for (const t of site.TOWNS) if (t.id !== "queenstown") expect(view.getByText(t.name)).toBeTruthy();
  });

  it("is open already, with the pick ticked, when the finish is one of the further towns", async () => {
    const view = await render(<FinishStep state={st({ start: "queenstown", band: "long", days: 21, end: "nelson" })} onAnswer={onAnswer} />);

    expect(view.queryByText("Somewhere else?")).toBeNull();
    const picked = buttonOf(view.getByText("Nelson"));
    expect(picked.props.accessibilityState).toEqual({ selected: true });
    expect(within(picked).getByTestId("town-picked")).toBeTruthy();
    expect(buttonOf(view.getByText("Finish back in Queenstown")).props.accessibilityState).toEqual({ selected: false });
  });

  // Break 1 comes next, whichever town is picked: its photos are the start town's (flowWords' breakPhotos), so they are
  // fetched while the finish shows and the pause opens with them, as the vibe fetches break 2's.
  it.each([
    ["christchurch", ["awaroa-godley-head-loop", "bridle-path"]],
    ["queenstown", []],
  ])("has break 1's photos fetched ahead from %s: its card photo, then its two featured places' %j", async (start, places) => {
    const data = require("@/assets/data/builder-data.json");
    await render(<FinishStep state={st({ start, band: "long", days: 21 })} onAnswer={onAnswer} />);

    expect(mockPrefetch).toHaveBeenCalledTimes(1);
    expect(mockPrefetch).toHaveBeenCalledWith([town(start).img, ...places.map((id: string) => data.places[id].thumb)]);
  });

  it("ticks the loop when it was the pick, and keeps its ring", async () => {
    const view = await render(<FinishStep state={st({ start: "queenstown", band: "weekend", days: 4, end: "queenstown" })} onAnswer={onAnswer} />);
    const loop = buttonOf(view.getByText("Finish back in Queenstown"));

    expect(loop.props.accessibilityState).toEqual({ selected: true });
    expect(within(loop).getByTestId("town-picked")).toBeTruthy();
    expect(view.getAllByTestId("town-home-ring")).toHaveLength(1);
  });
});

// The website's break 1 (pagewire.test.js:5147, "the photo breaks"; quiz.js screens.break1): "Your trip so far" at the
// head, then a card on the page: the start town's card photo big across the top and two of its featured places under it
// (flowWords' breakPhotos), where it goes a step bigger, its days, and the town's line led by its name; its button names
// the step it opens.
describe("the first photo break", () => {
  const state = st({ start: "dunedin", band: "week", days: 7, end: "dunedin" });
  const data = require("@/assets/data/builder-data.json");
  const thumb = (id: string) => data.places[id].thumb;
  const bandPhotos = (view: any): string[] => view.getAllByTestId("band-photo").map((p: any) => p.props.source.uri);
  const style = (node: any) => StyleSheet.flatten(node.props.style);

  it("shows Your trip so far, then its card: the photos, where it goes, its days and the town's line led by its name", async () => {
    const view = await render(<BreakStep state={state} onAnswer={onAnswer} />);
    const card = view.getByTestId("band-card");

    expect(view.getByRole("header", { name: "Your trip so far" })).toBeTruthy();
    // Larnach Castle is featured, but it's what the card photo shows
    expect(bandPhotos(view)).toEqual([town("dunedin").img, thumb("royal-albatross-centre"), thumb("st-clair-hot-salt-water-pool")]);
    expect(within(card).getAllByTestId("band-photo")).toHaveLength(3);
    // the card's own lines, in its order, under the photos
    expect((card.children[0] as any).children[0]).toBe(view.getByTestId("trip-photos"));
    expect(outline(card as never)).toBe(
      ["Dunedin loop", "7 days", `Dunedin. ${town("dunedin").fact}`].map((line) => `band-card > line "${line}"`).join("\n"),
    );
    expect(view.queryByTestId("so-far")).toBeNull();
    // where it goes a step bigger than its days (the news), the town's name in bold
    expect(style(view.getByText("Dunedin loop"))).toMatchObject({ fontSize: 20, fontWeight: "800", color: tokens.colors.text });
    expect(style(view.getByText("7 days"))).toMatchObject({ fontSize: 18, color: tokens.colors.text2 });
    expect(style(view.getByText("Dunedin."))).toMatchObject({ fontWeight: "800" });
    // a plain card on the page, its photos' dark fill for when they can't load
    expect(card).toHaveStyle({ backgroundColor: tokens.colors.bgCard });
    for (const p of view.getAllByTestId("band-photo")) expect(p).toHaveStyle({ backgroundColor: tokens.colors.scrim });
  });

  it("names both ends of a one-way trip, the finish held to its arrow", async () => {
    const view = await render(<BreakStep state={st({ start: "christchurch", band: "weekend", days: 4, end: "queenstown" })} onAnswer={onAnswer} />);

    expect(view.getByText("Christchurch → Queenstown")).toBeTruthy();
    expect(view.getByText("4 days")).toBeTruthy();
    expect(view.getByText(`Christchurch. ${town("christchurch").fact}`)).toBeTruthy();
    // its first featured place is Riverside Markets, a place to eat: the next two
    expect(bandPhotos(view)).toEqual([town("christchurch").img, thumb("awaroa-godley-head-loop"), thumb("bridle-path")]);
  });

  it("has the card photo alone when the town hasn't two featured places of its own", async () => {
    const view = await render(<BreakStep state={st({ start: "queenstown", band: "weekend", days: 3, end: "queenstown" })} onAnswer={onAnswer} />);

    expect(bandPhotos(view)).toEqual([town("queenstown").img]);
    expect(view.getByText("Queenstown loop")).toBeTruthy();
  });

  // The big one first, across the top, and the others side by side under it; one that can't load goes and the others
  // fill its room. The last one left stays, failed or not: its dark fill keeps the photos' place (no signal).
  it("drops a photo that can't load, the others filling, and keeps the last one's dark fill", async () => {
    const view = await render(<BreakStep state={st({ start: "christchurch", band: "weekend", days: 4, end: "queenstown" })} onAnswer={onAnswer} />);
    const [big, first, second] = [town("christchurch").img, thumb("awaroa-godley-head-loop"), thumb("bridle-path")];
    const fail = (uri: string) => fireEvent(view.getAllByTestId("band-photo").find((p: any) => p.props.source.uri === uri)!, "error");

    await fail(first);
    expect(bandPhotos(view)).toEqual([big, second]);
    await fail(big);
    expect(bandPhotos(view)).toEqual([second]);
    await fail(second);
    expect(bandPhotos(view)).toEqual([second]);
    expect(view.getByTestId("band-photo")).toHaveStyle({ backgroundColor: tokens.colors.scrim });
  });

  it("goes on from Next: when you’re going", async () => {
    const view = await render(<BreakStep state={state} onAnswer={onAnswer} />);

    await fireEvent.press(view.getByText("Next: when you’re going"));

    expect(onAnswer).toHaveBeenCalledWith({ step: "break1" });
  });
});

// TripPhotos, which the account step, the trip page and the paywall take next (the website's .q-hero): the big one two
// thirds of the room and the others in the last third, at its right (the trip's card) or under it (break 1's, across).
describe("a trip's photos", () => {
  const uris = ["a.webp", "b.webp", "c.webp"];
  const style = (node: any) => StyleSheet.flatten(node.props.style);

  it.each([
    [false, "row", undefined],
    [true, undefined, "row"],
  ])("across %s: the big one, then the others beside it", async (across, box, others) => {
    const view = await render(<TripPhotos uris={uris} across={across} />);
    const [big, rest] = view.getByTestId("trip-photos").children as any[];

    expect(style(view.getByTestId("trip-photos")).flexDirection).toBe(box);
    expect(big.props.source).toEqual({ uri: "a.webp" });
    expect(style(big).flex).toBe(2);
    expect(style(rest)).toMatchObject({ flex: 1 });
    expect(style(rest).flexDirection).toBe(others);
    expect(rest.children.map((p: any) => [p.props.source.uri, style(p).flex])).toEqual([
      ["b.webp", 1],
      ["c.webp", 1],
    ]);
  });

  it("is one photo alone, filling its room, and nothing with none", async () => {
    const one = await render(<TripPhotos uris={["a.webp"]} />);
    expect(one.getAllByTestId("band-photo")).toHaveLength(1);
    expect(style(one.getByTestId("band-photo")).flex).toBe(2);
    await one.unmount();

    const none = await render(<TripPhotos uris={[]} />);
    expect(none.queryByTestId("trip-photos")).toBeNull();
  });
});

describe("When are you travelling?", () => {
  const loop = st({ start: "queenstown", band: "week", days: 7, end: "queenstown" });

  it("shows the four seasons with their months and feel, and Not sure yet", async () => {
    const view = await render(<SeasonStep state={loop} onAnswer={onAnswer} />);

    // the website's question and line; where it goes and how long is the trip so far's, a loop never "and back"
    expect(view.queryByText(/and back/)).toBeNull();
    expect(view.getByText("When are you travelling?")).toBeTruthy();
    expect(view.getByText("Summer here is December to February.")).toBeTruthy();
    expect(view.getByTestId("so-far").props.accessibilityLabel).toBe("Your trip so far. Queenstown loop, 7 days");
    for (const s of site.SEASONS) {
      expect(view.getByText(s.label)).toBeTruthy();
      expect(view.getByText(`${s.hint}. ${s.feel}`)).toBeTruthy();
    }
    expect(view.getByText("Not sure yet")).toBeTruthy();
    expect(view.getByText("Set your dates later in the app.")).toBeTruthy();
  });

  it("names both ends of a one-way trip", async () => {
    const view = await render(<SeasonStep state={{ ...loop, end: "christchurch" }} onAnswer={onAnswer} />);
    expect(view.getByTestId("so-far").props.accessibilityLabel).toBe("Your trip so far. Queenstown → Christchurch, 7 days");
  });

  // styles.css .q-ask-long: two lines on a phone, so a size down there (under 768 wide); from 768 the questions' size.
  it("sets the question a size down on a phone, and at the questions' size from 768 wide", async () => {
    const size = (view: any, title: string) => StyleSheet.flatten(view.getByText(title).props.style).fontSize;
    const phone = await render(<SeasonStep state={loop} onAnswer={onAnswer} />);
    expect(size(phone, "When are you travelling?")).toBe(24);
    await phone.unmount();
    // only this question
    const month = await render(<MonthStep state={{ ...loop, season: "summer" }} onAnswer={onAnswer} today={TODAY} />);
    expect(size(month, "Which month?")).toBe(28);
    await month.unmount();

    require("@blacksands/ui").__setWide(true, { width: 768, height: 1024 });
    const iPad = await render(<SeasonStep state={loop} onAnswer={onAnswer} />);
    expect(size(iPad, "When are you travelling?")).toBe(28);
  });

  it("reports the season tapped, or unsure, and marks the one picked before", async () => {
    const view = await render(<SeasonStep state={{ ...loop, season: "winter" }} onAnswer={onAnswer} />);

    expect(buttonOf(view.getByText("Winter")).props.accessibilityState).toEqual({ selected: true });
    expect(buttonOf(view.getByText("Not sure yet")).props.accessibilityState).toEqual({ selected: false });

    await fireEvent.press(view.getByText("Autumn"));
    expect(onAnswer).toHaveBeenLastCalledWith({ step: "season", value: "autumn" });

    await fireEvent.press(view.getByText("Not sure yet"));
    expect(onAnswer).toHaveBeenLastCalledWith({ step: "season", value: "unsure" });
  });
});

describe("Which month?", () => {
  const summer = st({ start: "queenstown", band: "week", days: 7, end: "queenstown", season: "summer" });

  it("shows the season's months still to come, soonest first, and Not sure which month", async () => {
    const view = await render(<MonthStep state={summer} onAnswer={onAnswer} today={TODAY} />);

    // the question alone; the season is in the trip so far
    expect(view.queryByText("NZ summer · December to February")).toBeNull();
    expect(view.getByText("Which month?")).toBeTruthy();
    expect(view.getByTestId("so-far").props.accessibilityLabel).toBe("Your trip so far. Queenstown loop, 7 days, Summer");
    const months = site.monthsOf("summer", TODAY).map((m: any) => `${site.MONTH_NAMES[m.month]} ${m.year}`);
    expect(months).toEqual(["December 2026", "January 2027", "February 2027"]);
    for (const m of months) expect(view.getByText(m)).toBeTruthy();
    expect(view.getByText("Not sure which month")).toBeTruthy();
  });

  it("reports the month tapped with its year, and marks the one picked before", async () => {
    const view = await render(<MonthStep state={{ ...summer, month: { month: 0, year: 2027 } }} onAnswer={onAnswer} today={TODAY} />);

    expect(buttonOf(view.getByText("January 2027")).props.accessibilityState).toEqual({ selected: true });
    expect(buttonOf(view.getByText("December 2026")).props.accessibilityState).toEqual({ selected: false });

    await fireEvent.press(view.getByText("February 2027"));
    expect(onAnswer).toHaveBeenCalledWith({ step: "month", value: { month: 1, year: 2027 } });
  });

  it("reports no month for Not sure which month", async () => {
    const view = await render(<MonthStep state={summer} onAnswer={onAnswer} today={TODAY} />);

    await fireEvent.press(view.getByText("Not sure which month"));

    expect(onAnswer).toHaveBeenCalledWith({ step: "month", value: null });
  });
});

// A screen reader starts at each new question, as the website moves focus to its heading.
describe("a question's heading", () => {
  const focus = AccessibilityInfo.sendAccessibilityEvent as jest.Mock;

  it.each([
    ["Where do you start?", <StartStep key="s" state={st()} onAnswer={onAnswer} />],
    ["How long have you got?", <BandStep key="b" state={st({ start: "picton" })} onAnswer={onAnswer} />],
    ["Your trip so far", <BreakStep key="k" state={st({ start: "dunedin", band: "week", days: 7, end: "dunedin" })} onAnswer={onAnswer} />],
  ])("takes the screen reader's focus when it shows: %s", async (title, step) => {
    const view = await render(step);

    expect(view.getByText(title).props.accessibilityRole).toBe("header");
    expect(focus).toHaveBeenCalledTimes(1);
    const [node, kind] = focus.mock.calls[0];
    expect(kind).toBe("focus");
    expect(node.props.children).toBe(title);
  });
});

// "Somewhere else?" goes when it is tapped, and a screen reader's focus would go with it. The website moves
// focus to the first of the towns it has just shown; so does the app.
describe("the towns Somewhere else? shows", () => {
  const focus = AccessibilityInfo.sendAccessibilityEvent as jest.Mock;
  // The label of what the screen reader was last sent to (a town card), or the words of a heading.
  const focused = () => {
    const [node, kind] = focus.mock.calls[focus.mock.calls.length - 1];
    expect(kind).toBe("focus");
    return node.props.accessibilityLabel ?? node.props.children;
  };
  // The step as the screen holds it: whether the towns are showing is kept above it.
  function Held({ Step, state }: { Step: typeof StartStep; state: QuizState }) {
    const [open, setOpen] = React.useState(false);
    return <Step state={state} onAnswer={onAnswer} open={open} onOpen={() => setOpen(true)} />;
  }

  it("on the start: the first of the other towns takes the screen reader's focus", async () => {
    const view = await render(<Held Step={StartStep} state={st()} />);
    expect(focused()).toBe("Where do you start?");

    await fireEvent.press(view.getByText("Somewhere else?"));

    expect(view.getByText("Dunedin")).toBeTruthy();
    expect(focused()).toBe(`Dunedin. ${town("dunedin").sub}`);
    expect(focus).toHaveBeenCalledTimes(2);
  });

  it("on the finish: the first of the further towns takes it", async () => {
    // Three weeks from Queenstown: Dunedin, Nelson and Invercargill are behind it.
    const state = st({ start: "queenstown", band: "long", days: 21 });
    const first = town(site.finishCards("queenstown", 21, false).behind[0]);
    const view = await render(<Held Step={FinishStep} state={state} />);

    await fireEvent.press(view.getByText("Somewhere else?"));

    expect(focused()).toBe(`${first.name}. ${first.out}`);
  });

  // Come back to with the towns already showing: the question is where a screen reader starts, as on any step.
  it("is left to the heading when the towns were showing already", async () => {
    await render(<StartStep state={st()} onAnswer={onAnswer} open />);
    expect(focus).toHaveBeenCalledTimes(1);
    expect(focused()).toBe("Where do you start?");

    focus.mockClear();
    await render(<FinishStep state={st({ start: "queenstown", band: "long", days: 21, end: "nelson" })} onAnswer={onAnswer} />);
    expect(focus).toHaveBeenCalledTimes(1);
    expect(focused()).toBe("Where does your trip finish?");
  });
});

// The app's words rules (Trip/Trips and "place", a loop never "and back", no em dash) over every word the quiz's
// screens can say: each string and line of JSX in components/tripBuilder, wherever it is drawn. Not comments, nor
// where a file is imported from.
describe("the quiz's words", () => {
  it("never say Itinerary, Plans, Location or “and back”, nor have an em dash", () => {
    /* eslint-disable @typescript-eslint/no-require-imports */
    // Babel's parser, the one jest reads the app with (TypeScript 7 has no parser to call from JavaScript).
    const { parse } = require("@babel/parser");
    const fs = require("fs");
    const path = require("path");
    /* eslint-enable @typescript-eslint/no-require-imports */
    const dir = path.join(__dirname, "..");
    const files = fs.readdirSync(dir).filter((f: string) => f.endsWith(".tsx"));
    const found: string[] = [];
    for (const file of files) {
      const words: string[] = [];
      const walk = (n: any): void => {
        if (Array.isArray(n)) return n.forEach(walk);
        if (!n || typeof n !== "object" || n.type === "ImportDeclaration") return;
        if (n.type === "StringLiteral" || n.type === "JSXText") words.push(n.value);
        if (n.type === "TemplateElement") words.push(n.value.cooked);
        for (const [key, value] of Object.entries(n)) if (!/Comments$|^loc$/.test(key)) walk(value);
      };
      walk(parse(fs.readFileSync(path.join(dir, file), "utf8"), { sourceType: "module", plugins: ["typescript", "jsx"] }).program);
      expect([file, words.length]).not.toEqual([file, 0]);
      for (const w of words) if (/Itinerary|Plans|Location|and back|—/.test(w)) found.push(`${file}: ${w.trim()}`);
    }
    expect(files).toEqual(expect.arrayContaining(["QuizSteps.tsx", "quizParts.tsx", "SwipeDeck.tsx", "QuizLayout.tsx"]));
    expect(found).toEqual([]);
  });
});

describe("QuizHeader hideBar", () => {
  it("leaves the bar out for the trip page, keeping Back and Close", async () => {
    const shown = await render(<QuizHeader progress={40} onBack={() => {}} onClose={() => {}} />);
    expect(shown.getByRole("progressbar")).toBeTruthy();
    const hidden = await render(<QuizHeader progress={40} hideBar onBack={() => {}} onClose={() => {}} />);
    expect(hidden.queryByRole("progressbar")).toBeNull();
    expect(hidden.getByLabelText("Back")).toBeTruthy();
    expect(hidden.getByLabelText("Close")).toBeTruthy();
  });
});
