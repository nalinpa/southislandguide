// The quiz's account step (docs/plans/1.7-app-flow.md, Task 9): the website's (kiwiguide-site public/plan/quiz.js, its
// `account` screen, pinned in its test/pagewire.test.js) on the quiz's page. On the band: the title for the way it is
// open, and the line with the way to the other; then a card of the trip asked for. Then Apple and Google, and Continue
// with email, which opens the engine's real form in place. The form's rules are useAuthForm's (its own tests); here, what
// the step draws of them. Moving on once signed in is the screen's (app/__tests__/buildTrip.test.tsx).

// The engine bundle loads moti and FlashList for its other components; stubbed as the login screen's tests stub them.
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
  return { Image: (props: any) => React.createElement(View, props) };
});
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }) }));
jest.mock("@/lib/uiKit", () => {
  const kit = require("@/test/uiKitMock");
  const { createAuthPanel } = require("@blacksands/components");
  const { formTokens } = require("@/lib/ui/tokens");
  return { ...kit, AuthPanel: createAuthPanel(formTokens, kit) };
});
// Apple and Google, the app's native buttons (their own tests): a line here, and what the step hands them.
const mockSocial: { props: any } = { props: null };
jest.mock("@/components/auth/SocialSignInButtons", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return {
    SocialSignInButtons: (props: any) => {
      mockSocial.props = props;
      return React.createElement(Text, null, "Apple and Google");
    },
  };
});
jest.mock("@sentry/react-native", () => ({ captureException: jest.fn() }));
jest.mock("@/lib/firebase", () => ({ auth: {} }));
jest.mock("firebase/firestore", () => ({ doc: jest.fn(), getDoc: jest.fn(), setDoc: jest.fn(), serverTimestamp: jest.fn() }));
const mockSaveEmailOptIn = jest.fn();
jest.mock("@/lib/hooks/useEmailOptIn", () => ({
  ...jest.requireActual("@/lib/hooks/useEmailOptIn"),
  saveEmailOptIn: (...args: any[]) => mockSaveEmailOptIn(...args),
}));
jest.mock("firebase/auth", () => ({
  signInWithEmailAndPassword: jest.fn(),
  createUserWithEmailAndPassword: jest.fn(),
  sendPasswordResetEmail: jest.fn(),
}));

import React from "react";
import { AccessibilityInfo, Linking, StyleSheet, TextInput } from "react-native";
import { act, fireEvent, render, waitFor, within } from "@testing-library/react-native";
import { createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword } from "firebase/auth";

import { AccountStep } from "@/components/tripBuilder/AccountStep";
import { EMAIL_OPT_IN_LABEL } from "@/lib/hooks/useEmailOptIn";
import { PRIVACY_URL, TERMS_URL } from "@/lib/legal";
import { townPhoto } from "@/lib/tripBuilder/flowWords";
import { blankQuiz, type QuizState } from "@/lib/tripBuilder/quizFlow";
import { tokens } from "@/lib/ui/tokens";
import { outline, tappable, unnamed } from "@/test/a11y";

const { __setWide } = require("@blacksands/ui");

const TODAY = new Date(2026, 10, 27);
// A week from Christchurch to Queenstown in January, every question answered.
const STATE: QuizState = {
  ...blankQuiz(),
  start: "christchurch",
  band: "week",
  days: 7,
  end: "queenstown",
  season: "summer",
  month: { month: 0, year: 2027 },
  date: "unsure",
};
const CREATE = "Create your account and we’ll build your trip";
const SIGN_IN = "Sign in and we’ll build your trip";
const RESET = "Reset your password";
const TERMS = "By creating an account you agree to the Terms and Privacy Policy.";
const TAKEN = "That email already has an account. Sign in with your password, Google or Apple.";

const focus = AccessibilityInfo.sendAccessibilityEvent as jest.Mock;
// What each heading said when the screen reader was sent to it (a heading kept on screen changes its words later).
let sent: string[] = [];
const heading = (view: any) => view.getByRole("header").props.children;
const step = (more: Partial<React.ComponentProps<typeof AccountStep>> = {}) => (
  <AccountStep state={STATE} onAnswer={jest.fn()} today={TODAY} {...more} />
);
const mailButton = (view: any) => view.getByRole("button", { name: "Continue with email" });
const openMail = (view: any) => fireEvent.press(mailButton(view));
const style = (node: any) => StyleSheet.flatten(node.props.style);

beforeEach(() => {
  jest.clearAllMocks();
  sent = [];
  focus.mockImplementation((node: any) => void sent.push(node.props.children));
  (createUserWithEmailAndPassword as jest.Mock).mockResolvedValue({ user: { uid: "new-user" } });
  mockSaveEmailOptIn.mockResolvedValue(undefined);
  jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
});

// pagewire.test.js:3389 (F-2, F-3) and :4977: the title says their trip comes next, no kicker over it, the way to Sign in
// under it; a card of the trip asked for; Apple, Google, then Continue with email, the form closed behind it.
it("opens on Create: its title and the way to Sign in, the trip's card, then Apple, Google and Continue with email", async () => {
  const view = await render(step());

  expect(outline(view.root as never)).toBe(
    [
      'quiz-page > quiz-band > header "Create your account and we’ll build your trip"',
      'quiz-page > quiz-band > line "Already have one? Sign in"',
      'quiz-page > quiz-band > band-card > line "Christchurch → Queenstown"',
      'quiz-page > quiz-band > band-card > line "7 days · January 2027"',
      'quiz-page > quiz-body > line "Apple and Google"',
      'quiz-page > quiz-body > button "Continue with email"',
      `quiz-page > quiz-body > line "${TERMS}"`,
    ].join("\n"),
  );
  expect(sent).toEqual([CREATE]);
  expect(view.queryByText(/Last step|Your trip will be saved/)).toBeNull();
  expect(view.getByRole("link", { name: "Sign in" })).toBeTruthy();
  expect(mailButton(view).props.accessibilityState).toMatchObject({ expanded: false });
  // the form closed
  expect(view.queryByLabelText("Email")).toBeNull();
  expect(view.queryByRole("button", { name: "Build My Trip" })).toBeNull();
});

// quiz.js screens.account: the start town's photo at the card's left, where it goes, and when.
it("has a card of the trip asked for: the start town's photo at its left, where it goes and when", async () => {
  const view = await render(step({ state: { ...STATE, end: "christchurch", date: "2027-01-10" } }));
  const card = within(view.getByTestId("band-card"));

  expect(card.getByTestId("account-photo").props.source).toEqual({ uri: townPhoto("christchurch") });
  expect(card.getByTestId("account-photo").props.accessible).toBe(false);
  expect(card.getByText("Christchurch loop")).toBeTruthy();
  // the dates alone when there are some: they say how long
  expect(card.getByText("10–16 Jan 2027")).toBeTruthy();
});

// pagewire.test.js:4977: Continue with email opens the email form in place and keeps it open; it is then the form's
// heading, still the button that opened it. One password, the email box just above Build My Trip.
it("opens the email form in place on Continue with email, and keeps it open", async () => {
  const view = await render(step());

  await openMail(view);

  expect(mailButton(view).props.accessibilityState).toMatchObject({ expanded: true });
  expect(view.getByLabelText("Email")).toBeTruthy();
  expect(view.getByLabelText("Password")).toBeTruthy();
  expect(view.queryByLabelText("Confirm password")).toBeNull();
  expect(view.getByRole("checkbox", { name: EMAIL_OPT_IN_LABEL }).props.accessibilityState.checked).toBe(false);
  expect(view.getByRole("button", { name: "Build My Trip" })).toBeTruthy();
  expect(view.getByText(TERMS)).toBeTruthy();
  // the heading's look: no box, the words bold from the left
  expect(style(mailButton(view))).toMatchObject({ minHeight: 44 });
  expect(style(mailButton(view)).borderWidth).toBeUndefined();

  await openMail(view);
  expect(mailButton(view).props.accessibilityState).toMatchObject({ expanded: true });
  // drawn again with nothing typed: still open
  await fireEvent.press(view.getByRole("link", { name: "Sign in" }));
  expect(mailButton(view).props.accessibilityState).toMatchObject({ expanded: true });
  expect(view.getByLabelText("Email")).toBeTruthy();
});

// pagewire.test.js:4995: open from the start when there's email to go on: an email, an error to show, or the reset path.
describe("the email form, open from the start", () => {
  it("stays closed with nothing to go on, Create or Sign in", async () => {
    const view = await render(step());

    await fireEvent.press(view.getByRole("link", { name: "Sign in" }));

    expect(mailButton(view).props.accessibilityState).toMatchObject({ expanded: false });
    expect(view.queryByLabelText("Email")).toBeNull();
  });

  // The api turned their sign-in down as a trip was saved (the screen signs them out): back here on Sign in with their
  // email in and the website's line for it (quiz.js fail, account.js saveErrorMessage), in the form.
  it("opens on Sign in with their email and the website's line, after the sign-in ran out", async () => {
    const view = await render(step({ again: { email: "kia@ora.nz" } }));

    expect(heading(view)).toBe(SIGN_IN);
    expect(view.getByText("Use your Kiwi Guide account. New here? Create account")).toBeTruthy();
    expect(mailButton(view).props.accessibilityState).toMatchObject({ expanded: true });
    expect(view.getByLabelText("Email").props.value).toBe("kia@ora.nz");
    expect(view.getByText("Sign in again to save your trip.")).toBeTruthy();
    expect(view.getByRole("button", { name: "Sign in" })).toBeTruthy();
    expect(view.queryByLabelText("Confirm password")).toBeNull();
  });

  // An error shown later opens the form it's in (quiz.js setErr), and it stays open once the error goes.
  it("opens when Apple or Google says something went wrong, and stays open", async () => {
    const view = await render(step());

    await act(async () => mockSocial.props.onError("Apple sign-in failed."));
    expect(view.getByText("Apple sign-in failed.")).toBeTruthy();
    expect(mailButton(view).props.accessibilityState).toMatchObject({ expanded: true });

    await act(async () => mockSocial.props.onError(null));
    expect(view.getByLabelText("Email")).toBeTruthy();
  });

  // the reset path: the form alone (no other way in), open
  it("is the whole of the reset, with no Apple, Google or Continue with email", async () => {
    const view = await render(step());
    await openMail(view);
    await fireEvent.press(view.getByRole("link", { name: "Sign in" }));

    await fireEvent.press(view.getByText("Forgot password?"));

    expect(view.queryByText("Apple and Google")).toBeNull();
    expect(view.queryByRole("button", { name: "Continue with email" })).toBeNull();
    expect(view.getByLabelText("Email")).toBeTruthy();
    expect(view.getByRole("button", { name: "Send Reset Email" })).toBeTruthy();
  });
});

// pagewire.test.js:3389 and :5185: each way's title, its line, and the form's button; a screen reader sent to each
// title; nothing about the trip while resetting a password, and the Terms line on Create alone.
it("takes the website's words for signing in and for a forgotten password, a screen reader sent to each", async () => {
  const view = await render(step());

  await openMail(view);
  expect(view.getByRole("button", { name: "Build My Trip" })).toBeTruthy();

  await fireEvent.press(view.getByRole("link", { name: "Sign in" }));
  expect(heading(view)).toBe(SIGN_IN);
  expect(view.getByText("Use your Kiwi Guide account. New here? Create account")).toBeTruthy();
  expect(view.getByRole("button", { name: "Sign in" })).toBeTruthy();
  expect(view.queryByText(TERMS)).toBeNull();

  await fireEvent.press(view.getByText("Forgot password?"));
  expect(heading(view)).toBe(RESET);
  expect(view.getByText("We’ll email you a link to choose a new password.")).toBeTruthy();
  expect(view.getByRole("button", { name: "Send Reset Email" })).toBeTruthy();
  expect(view.queryByText(/build your trip/)).toBeNull();
  expect(view.queryByText(TERMS)).toBeNull();

  // the reset's way out, Create account under the form
  await fireEvent.press(view.getByRole("link", { name: "Create account" }));
  expect(heading(view)).toBe(CREATE);
  expect(view.getByText(TERMS)).toBeTruthy();

  expect(sent).toEqual([CREATE, SIGN_IN, RESET, CREATE]);
});

// quiz.js screens.account: the way to the other mode is the line under the title's alone; the form draws none of its
// own (the engine's noModeLink), but Forgot password?. The reset's line has no link, so its way out is Create account
// under the form (.q-alt), as the website's: centred, in the words' colour, bolder and underlined, a finger tall.
it("has the way to the other mode in the line under the title alone, and the reset's Create account under the form", async () => {
  const view = await render(step());
  await openMail(view);
  expect(view.queryByRole("button", { name: "Sign in" })).toBeNull();

  await fireEvent.press(view.getByRole("link", { name: "Sign in" }));
  expect(view.queryByRole("button", { name: "Create account" })).toBeNull();
  expect(view.getByRole("button", { name: "Forgot password?" })).toBeTruthy();

  await fireEvent.press(view.getByText("Forgot password?"));
  expect(view.queryByText("Back to sign in")).toBeNull();
  expect(
    outline(view.root as never)
      .split("\n")
      .filter((line) => line.includes("quiz-body")),
  ).toEqual([
    'quiz-page > quiz-body > line "Email"',
    'quiz-page > quiz-body > button "Send Reset Email" disabled',
    'quiz-page > quiz-body > link "Create account"',
  ]);
  expect(style(view.getByRole("link", { name: "Create account" }))).toMatchObject({
    alignSelf: "center",
    paddingVertical: 11,
    lineHeight: 22,
    fontSize: 17,
    fontWeight: "600",
    textDecorationLine: "underline",
    color: tokens.colors.text,
  });
});

// Trips require an account: the login screen's "Continue as guest" isn't offered, on any way.
it("has no way on as a guest", async () => {
  const view = await render(step());
  await openMail(view);
  expect(view.queryByText(/guest/i)).toBeNull();

  await fireEvent.press(view.getByRole("link", { name: "Sign in" }));
  expect(view.queryByText(/guest/i)).toBeNull();
  await fireEvent.press(view.getByText("Forgot password?"));
  expect(view.queryByText(/guest/i)).toBeNull();
});

// pagewire.test.js:5025: the password's eye shows and hides it, its state and name in step with what the box shows;
// the same eye signing in, hidden again there.
it("has an eye on the password that shows and hides it, named for what a tap does", async () => {
  const view = await render(step());
  await openMail(view);
  const eye = () => view.getByRole("button", { name: /password$/ });
  const secure = () => view.getByLabelText("Password").props.secureTextEntry;

  expect([eye().props.accessibilityLabel, eye().props.accessibilityState.selected, secure()]).toEqual(["Show password", false, true]);
  await fireEvent.press(eye());
  expect([eye().props.accessibilityLabel, eye().props.accessibilityState.selected, secure()]).toEqual(["Hide password", true, false]);
  await fireEvent.press(eye());
  expect([eye().props.accessibilityLabel, eye().props.accessibilityState.selected, secure()]).toEqual(["Show password", false, true]);

  await fireEvent.press(eye());
  await fireEvent.press(view.getByRole("link", { name: "Sign in" }));
  await waitFor(() => expect(eye().props.accessibilityLabel).toBe("Show password"));
  expect(secure()).toBe(true);
});

// quiz.js's mode click draws the form afresh: the email kept, the password box empty, from the line's link, Forgot
// password? and the reset's Create account alike.
it("empties the password on a switch of way, the email kept", async () => {
  const view = await render(step());
  await openMail(view);
  const fields = () => [view.getByLabelText("Email").props.value, view.getByLabelText("Password").props.value];
  await fireEvent.changeText(view.getByLabelText("Email"), "kia@ora.nz");
  await fireEvent.changeText(view.getByLabelText("Password"), "hunter22");

  await fireEvent.press(view.getByRole("link", { name: "Sign in" }));
  expect(fields()).toEqual(["kia@ora.nz", ""]);

  await fireEvent.changeText(view.getByLabelText("Password"), "hunter22");
  await fireEvent.press(view.getByText("Forgot password?"));
  await fireEvent.press(view.getByRole("link", { name: "Create account" }));
  expect(fields()).toEqual(["kia@ora.nz", ""]);
});

// The app's own sign-up, as the login screen makes it but with one password: the account, then the email box's answer.
it("creates the account with what was typed, and records the email box", async () => {
  const view = await render(step());
  await openMail(view);

  await fireEvent.press(view.getByRole("checkbox", { name: EMAIL_OPT_IN_LABEL }));
  await fireEvent.changeText(view.getByLabelText("Email"), "new@ora.nz");
  await fireEvent.changeText(view.getByLabelText("Password"), "hunter22");
  await fireEvent.press(view.getByRole("button", { name: "Build My Trip" }));

  await waitFor(() => expect(createUserWithEmailAndPassword).toHaveBeenCalledWith({}, "new@ora.nz", "hunter22"));
  await waitFor(() => expect(mockSaveEmailOptIn).toHaveBeenCalledWith("new-user", true));
});

// pagewire.test.js:5222: an email that has an account, and a password not its own: Sign in, the email kept, the password
// empty, and why, a screen reader sent to the new title.
it("goes to Sign in with the email kept and the password empty when the email has an account with another password", async () => {
  (createUserWithEmailAndPassword as jest.Mock).mockRejectedValue({ code: "auth/email-already-in-use" });
  (signInWithEmailAndPassword as jest.Mock).mockRejectedValue({ code: "auth/invalid-credential" });
  const view = await render(step());
  await openMail(view);
  await fireEvent.changeText(view.getByLabelText("Email"), "has@ora.nz");
  await fireEvent.changeText(view.getByLabelText("Password"), "hunter22");

  await fireEvent.press(view.getByRole("button", { name: "Build My Trip" }));

  await waitFor(() => expect(heading(view)).toBe(SIGN_IN));
  expect(signInWithEmailAndPassword).toHaveBeenCalledWith({}, "has@ora.nz", "hunter22");
  expect(view.getByLabelText("Email").props.value).toBe("has@ora.nz");
  expect(view.getByLabelText("Password").props.value).toBe("");
  expect(view.getByText(TAKEN)).toBeTruthy();
  expect(view.getByRole("button", { name: "Sign in" })).toBeTruthy();
  expect(mockSaveEmailOptIn).not.toHaveBeenCalled();
  expect(sent).toEqual([CREATE, SIGN_IN]);
});

// quiz.js: the cursor goes in the email box on a tap of Continue with email (its act "email"), and in the password box
// when a taken email goes to Sign in (its fail). Nowhere else: not as the step first shows, nor when an error opens the
// form.
describe("the cursor", () => {
  let cursor: jest.SpyInstance;
  beforeEach(() => {
    cursor = jest.spyOn(TextInput.prototype as any, "focus").mockImplementation(() => {});
  });
  afterEach(() => cursor.mockRestore());
  // the box each focus() was called on, by its name
  const boxes = () => cursor.mock.contexts.map((box: any) => box.props.accessibilityLabel);

  it("goes in the email box as Continue with email opens the form", async () => {
    const view = await render(step());
    expect(boxes()).toEqual([]);

    await openMail(view);

    expect(boxes()).toEqual(["Email"]);
  });

  it("goes in the password box when the taken email goes to Sign in", async () => {
    (createUserWithEmailAndPassword as jest.Mock).mockRejectedValue({ code: "auth/email-already-in-use" });
    (signInWithEmailAndPassword as jest.Mock).mockRejectedValue({ code: "auth/invalid-credential" });
    const view = await render(step());
    await openMail(view);
    await fireEvent.changeText(view.getByLabelText("Email"), "has@ora.nz");
    await fireEvent.changeText(view.getByLabelText("Password"), "hunter22");

    await fireEvent.press(view.getByRole("button", { name: "Build My Trip" }));

    await waitFor(() => expect(heading(view)).toBe(SIGN_IN));
    expect(boxes()).toEqual(["Email", "Password"]);
    // the Sign in's own password box, the one drawn afresh with Forgot password? under it, not the Create's gone one
    expect((cursor.mock.contexts[1] as any).props.autoComplete).toBe("current-password");
  });

  it("goes nowhere as the step first shows, after the sign-in ran out, or when an error opens the form", async () => {
    const view = await render(step());
    await act(async () => mockSocial.props.onError("Apple sign-in failed."));
    await fireEvent.press(view.getByRole("link", { name: "Sign in" }));
    await render(step({ again: { email: "kia@ora.nz" } }));

    expect(boxes()).toEqual([]);
  });
});

// quiz.js screens.account: the error line, then the email box, then Build my trip, so the box sits on the button.
it("has the error line above the email box, and the box on Build My Trip", async () => {
  const view = await render(step());

  await act(async () => mockSocial.props.onError("Apple sign-in failed."));

  expect(
    outline(view.root as never)
      .split("\n")
      .filter((line) => /Apple sign-in failed|checkbox|Build My Trip/.test(line)),
  ).toEqual([
    'quiz-page > quiz-body > line "Apple sign-in failed."',
    `quiz-page > quiz-body > checkbox "${EMAIL_OPT_IN_LABEL}"`,
    'quiz-page > quiz-body > button "Build My Trip" disabled',
  ]);
});

// quiz.js screens.account's Terms line, on Create alone: the app's own terms and privacy pages, the Account tab's.
it("links the Terms line to the app's own terms and privacy pages", async () => {
  const view = await render(step());

  await fireEvent.press(view.getByRole("link", { name: "Terms" }));
  expect(Linking.openURL).toHaveBeenLastCalledWith(TERMS_URL);
  await fireEvent.press(view.getByRole("link", { name: "Privacy Policy" }));
  expect(Linking.openURL).toHaveBeenLastCalledWith(PRIVACY_URL);
  expect([TERMS_URL, PRIVACY_URL]).toEqual(["https://blacksands.app/kiwi-guide#terms", "https://blacksands.app/kiwi-guide#privacy"]);
});

// Every button is off while one way in is under way (quiz.js setDisabled): Apple or Google's sheet up, or the form's.
it("holds the other ways in while Apple or Google is signing in", async () => {
  const view = await render(step());

  await act(async () => mockSocial.props.onBusyChange(true));

  expect(mailButton(view).props.accessibilityState).toMatchObject({ disabled: true });
  // (RN's Text takes no tap while disabled, and says so to VoiceOver; jest's stand-in Text only carries the prop)
  expect(view.getByRole("link", { name: "Sign in" }).props.disabled).toBe(true);
  await act(async () => mockSocial.props.onBusyChange(false));
  expect(mailButton(view).props.accessibilityState).toMatchObject({ disabled: false });
  expect(view.getByRole("link", { name: "Sign in" }).props.disabled).toBe(false);
});

// ...and while the email form's own sign-up is under way, with Apple and Google held too.
it("holds the other ways in while the email form is signing up", async () => {
  let done: (v: unknown) => void = () => {};
  (createUserWithEmailAndPassword as jest.Mock).mockReturnValue(new Promise((resolve) => (done = resolve)));
  const view = await render(step());
  await openMail(view);
  await fireEvent.changeText(view.getByLabelText("Email"), "new@ora.nz");
  await fireEvent.changeText(view.getByLabelText("Password"), "hunter22");

  await fireEvent.press(view.getByRole("button", { name: "Build My Trip" }));

  expect(mailButton(view).props.accessibilityState).toMatchObject({ disabled: true });
  expect(view.getByRole("link", { name: "Sign in" }).props.disabled).toBe(true);
  expect(mockSocial.props.disabled).toBe(true);
  await act(async () => done({ user: { uid: "new-user" } }));
  expect(mailButton(view).props.accessibilityState).toMatchObject({ disabled: false });
  expect(view.getByRole("link", { name: "Sign in" }).props.disabled).toBe(false);
  expect(mockSocial.props.disabled).toBe(false);
});

// The website's error line is an alert (role="alert", the reset's line in it too); iOS has no live region, and the
// engine's line only has Android's, so each new line is said aloud once as it shows, queued behind the title a switch
// of way sends the screen reader to. (As the paywall's message: paywallPage.test.tsx.)
describe("what went wrong, to VoiceOver", () => {
  const say = AccessibilityInfo.announceForAccessibilityWithOptions as jest.Mock;
  const signInWith = async (view: any, password: string) => {
    await fireEvent.changeText(view.getByLabelText("Password"), password);
    await fireEvent.press(view.getByRole("button", { name: "Sign in" }));
  };
  const signingIn = async () => {
    const view = await render(step());
    await openMail(view);
    await fireEvent.press(view.getByRole("link", { name: "Sign in" }));
    await fireEvent.changeText(view.getByLabelText("Email"), "kia@ora.nz");
    return view;
  };

  it("says a wrong password once as it shows, and again for another try", async () => {
    (signInWithEmailAndPassword as jest.Mock).mockRejectedValue({ code: "auth/invalid-credential" });
    const view = await signingIn();

    await signInWith(view, "hunter22");
    await waitFor(() => expect(view.getByText("The email or password is wrong.")).toBeTruthy());
    expect(say.mock.calls).toEqual([["The email or password is wrong.", { queue: true }]]);

    // the same line drawn again: not said again
    await view.rerender(step());
    expect(say).toHaveBeenCalledTimes(1);

    // another try that fails the same way: its line went while it tried, and is said as it comes back
    await signInWith(view, "hunter23");
    await waitFor(() => expect(say).toHaveBeenCalledTimes(2));
    expect(say.mock.calls[1]).toEqual(["The email or password is wrong.", { queue: true }]);
  });

  it("says the taken email's line, queued behind the new title it goes to", async () => {
    (createUserWithEmailAndPassword as jest.Mock).mockRejectedValue({ code: "auth/email-already-in-use" });
    (signInWithEmailAndPassword as jest.Mock).mockRejectedValue({ code: "auth/invalid-credential" });
    const view = await render(step());
    await openMail(view);
    await fireEvent.changeText(view.getByLabelText("Email"), "has@ora.nz");
    await fireEvent.changeText(view.getByLabelText("Password"), "hunter22");

    await fireEvent.press(view.getByRole("button", { name: "Build My Trip" }));

    await waitFor(() => expect(heading(view)).toBe(SIGN_IN));
    expect(sent).toEqual([CREATE, SIGN_IN]);
    expect(say.mock.calls).toEqual([[TAKEN, { queue: true }]]);
  });

  it("says the reset's line as it shows", async () => {
    (sendPasswordResetEmail as jest.Mock).mockResolvedValue(undefined);
    const view = await signingIn();
    await fireEvent.press(view.getByText("Forgot password?"));

    await fireEvent.press(view.getByRole("button", { name: "Send Reset Email" }));

    await waitFor(() => expect(say).toHaveBeenCalledTimes(1));
    expect(say.mock.calls).toEqual([["If that email has an account, a reset link is on its way.", { queue: true }]]);
  });

  it("says the line why when it opens after the sign-in ran out", async () => {
    await render(step({ again: { email: "kia@ora.nz" } }));

    expect(say.mock.calls).toEqual([["Sign in again to save your trip.", { queue: true }]]);
  });

  it("says nothing with nothing gone wrong", async () => {
    const view = await signingIn();
    await fireEvent.changeText(view.getByLabelText("Password"), "hunter22");
    await fireEvent.press(view.getByText("Forgot password?"));
    await fireEvent.press(view.getByRole("link", { name: "Create account" }));

    expect(say).not.toHaveBeenCalled();
    expect(AccessibilityInfo.announceForAccessibility).not.toHaveBeenCalled();
  });
});

// VoiceOver: every part a finger can tap, on each way, has a role and a name (test/a11y.ts; the kit's own buttons are
// stand-ins here whose role is fixed, pinned in the kit's own tests).
it("names everything that can be tapped, on Create, Sign in and Reset", async () => {
  const view = await render(step());
  const sweep = () => {
    expect(tappable(view.root as never).length).toBeGreaterThan(0);
    expect(unnamed(view.root as never)).toEqual([]);
  };

  sweep();
  await openMail(view);
  sweep();
  await fireEvent.press(view.getByRole("link", { name: "Sign in" }));
  sweep();
  await fireEvent.press(view.getByText("Forgot password?"));
  sweep();
});

// Sideways (the open Duo, an iPad): a book, the band and the trip's card on the left page; Apple, Google, Continue with
// email and the form on the right. Upright the website keeps the step to its phone width (.q-main:has(.q-form), 520).
describe("on a wide screen", () => {
  it.each([
    ["the open Duo", { width: 951, height: 669 }],
    ["an iPad", { width: 1366, height: 1024 }],
  ])("is a book sideways on %s: the band and the card on the left, the ways in and the form on the right", async (_on, size) => {
    __setWide(true, size);
    const view = await render(step());
    await openMail(view);

    const left = within(view.getByTestId("quiz-left"));
    const right = within(view.getByTestId("quiz-right"));
    expect(left.getByRole("header").props.children).toBe(CREATE);
    expect(left.getByTestId("band-card")).toBeTruthy();
    expect(right.queryByRole("header")).toBeNull();
    expect(right.getByText("Apple and Google")).toBeTruthy();
    expect(right.getByRole("button", { name: "Continue with email" })).toBeTruthy();
    expect(right.getByLabelText("Email")).toBeTruthy();
    expect(right.getByRole("button", { name: "Build My Trip" })).toBeTruthy();
    expect(right.getByText(TERMS)).toBeTruthy();
  });

  it("keeps to the website's 520 column on an iPad upright", async () => {
    __setWide(true, { width: 1024, height: 1366 });
    const view = await render(step());

    expect(style(view.getByTestId("quiz-body"))).toMatchObject({ maxWidth: 520, alignSelf: "center" });
    expect(style(view.getByTestId("quiz-band").children[0])).toMatchObject({ maxWidth: 520, alignSelf: "center" });
  });
});
