// The login screen's job is wiring: it owns no auth logic of its own. useAuthForm has its
// own unit tests (lib/hooks/__tests__/useAuthForm.test.ts), so this file keeps the real hook
// and mocks only firebase — that way a field wired to the wrong setter fails here, without
// re-asserting the hook's rules. Email is the only sign-in method in 1.0, so the form shows
// straight away (owner, 2026-10-25; docs/plans/login-redesign.md).
//
// The form is the engine's real AuthPanel, not a stand-in: the engine's own tests check its
// logic without drawing it, so this is where it is checked on screen.

// The engine bundle loads moti and FlashList for its other components; stubbed as other
// tests stub them.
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

// The kit's AppText and Stack are the stand-ins' (the real kit loads the animation library,
// which can't run here); AuthPanel itself is the engine's.
const mockAuthMounts = jest.fn();
jest.mock("@/lib/uiKit", () => {
  const kit = require("@/test/uiKitMock");
  const { createAuthPanel } = require("@blacksands/components");
  const { formTokens } = require("@/lib/ui/tokens");
  const Panel = createAuthPanel(formTokens, kit);
  // Counts mounts: a fold must not remount the form.
  const Counted = (props: any) => {
    require("react").useEffect(() => void mockAuthMounts(), []);
    return require("react").createElement(Panel, props);
  };
  return { ...kit, AuthPanel: Counted };
});

jest.mock("@/components/auth/SocialSignInButtons", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return { SocialSignInButtons: () => React.createElement(Text, null, "Social Sign In") };
});

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock("@sentry/react-native", () => ({ captureException: jest.fn() }));

jest.mock("@/lib/firebase", () => ({ auth: {} }));
// The save has its own tests (useEmailOptIn.test.tsx); here only what reaches it matters.
// Firestore is stubbed because the module's label is real, and it imports Firestore.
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

const mockSession = { status: "loggedOut" } as any;
const mockEnableGuest = jest.fn().mockResolvedValue(undefined);
jest.mock("@/lib/providers/SessionProvider", () => ({
  useSession: () => ({ session: mockSession, enableGuest: mockEnableGuest }),
}));

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => false) };
jest.mock("expo-router", () => ({
  get router() {
    return mockRouter;
  },
  Stack: { Screen: () => null },
}));

import React from "react";
import { fireEvent, render, waitFor, within } from "@testing-library/react-native";
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
} from "firebase/auth";

import * as Sentry from "@sentry/react-native";

import LoginScreen from "@/app/(auth)/login";
import { EMAIL_OPT_IN_LABEL } from "@/lib/hooks/useEmailOptIn";
import { tokens, cardEdge, photoDim } from "@/lib/ui/tokens";
import { AccessibilityInfo, StyleSheet } from "react-native";

const mockSignIn = signInWithEmailAndPassword as jest.Mock;
const mockSignUp = createUserWithEmailAndPassword as jest.Mock;
const mockResetEmail = sendPasswordResetEmail as jest.Mock;

const WEB_TRIP = "Made your trip on kiwiguide.app? Sign in with the same account and it's waiting in Trips.";
// The "or" line's look in its light/dark pair, centred as the form's links are (the engine's stacked links column), and
// 10 pt down, which with the guest link's own 10 of padding makes the 20 between the links' words.
const WEB_TRIP_LOOK = { fontSize: 14, color: tokens.colors.textMuted, textAlign: "center", marginTop: 10 } as const;
// The words in the form's panel, top to bottom.
const panelWords = (view: any) =>
  within(view.getByTestId("login-panel"))
    .getAllByText(/./)
    .map((t: any) => t.props.children);

const fill = async (view: any, fields: Record<string, string>) => {
  for (const [label, value] of Object.entries(fields)) await fireEvent.changeText(view.getByLabelText(label), value);
};

beforeEach(() => {
  jest.clearAllMocks();
  mockSession.status = "loggedOut";
  mockSignIn.mockResolvedValue({});
  mockSignUp.mockResolvedValue({ user: { uid: "new-user" } });
  mockSaveEmailOptIn.mockResolvedValue(undefined);
  mockResetEmail.mockResolvedValue(undefined);
});

describe("render", () => {
  it("names the app and shows the email form straight away, with guest entry", async () => {
    const view = await render(<LoginScreen />);
    expect(view.getByText("Kiwi Guide")).toBeTruthy();
    expect(view.getByText("New Zealand road trip planner")).toBeTruthy();
    expect(view.getByLabelText("Email")).toBeTruthy();
    expect(view.getByLabelText("Password")).toBeTruthy();
    expect(view.getByRole("button", { name: "Sign in" })).toBeTruthy();
    expect(view.getByText("Continue as guest")).toBeTruthy();
    // No step before the form, and no title over it.
    expect(view.queryByText("Sign in with email")).toBeNull();
    expect(view.queryByText("Welcome back")).toBeNull();
  });

  it("offers Apple and Google sign-in above the email form", async () => {
    const view = await render(<LoginScreen />);
    expect(view.getByText("Social Sign In")).toBeTruthy();
  });

  // The check that a build's crash reporting works: holding the title sends a test error.
  it("sends a test error to Sentry on a long press of the title, and only then", async () => {
    const view = await render(<LoginScreen />);
    expect(Sentry.captureException).not.toHaveBeenCalled();
    await fireEvent(view.getByText("Kiwi Guide"), "longPress");
    expect(Sentry.captureException).toHaveBeenCalledWith(
      expect.objectContaining({ message: "Sentry test from the login title" }),
    );
  });

  // White and larger, with a heavy shadow: in the on-dark orange it couldn't be read over
  // the cloud (owner, 2026-10-26). Smaller and lighter than the title, so it still reads as
  // its own line.
  it("sets the subtitle in white, large enough to read over the photo", async () => {
    const view = await render(<LoginScreen />);

    expect(view.getByText("New Zealand road trip planner")).toHaveStyle({
      color: "#FFFFFF",
      fontSize: 20,
    });
  });

  // Mockup C: square corners, and the full-strength highlight with a white label (white on
  // the lighter on-dark orange is only 1.7:1).
  it("makes signing in the highlighted action, with the sweep's 12pt corners and a white label", async () => {
    const view = await render(<LoginScreen />);

    expect(view.getByRole("button", { name: "Sign in" })).toHaveStyle({
      backgroundColor: tokens.colors.highlight,
      borderRadius: 12,
    });
    expect(view.getByText("Sign in")).toHaveStyle({ color: "#FFFFFF" });
  });

  // Since the design sweep the form sits on a white sheet (docs/plans/design-sweep.md): dark
  // labels, and every link in teal, so orange is left to the one main button.
  it("sets the form's words for the white sheet", async () => {
    const view = await render(<LoginScreen />);

    expect(view.getByText("Email")).toHaveStyle({ color: tokens.colors.text });
    expect(view.getByText("Create an account")).toHaveStyle({ color: tokens.colors.selected });
    expect(view.getByText("Continue as guest")).toHaveStyle({ color: tokens.colors.selected });
  });

  // Website buyers (owner, 2026-12-05): a trip made on kiwiguide.app is on their account, so they're told to sign in
  // rather than carry on as a guest. The guest link is the engine form's last row (AuthPanel, stacked), so the line
  // goes straight under it, the nearest the app can put it.
  it("tells website buyers to sign in, in a plain quiet line straight after the guest way in", async () => {
    const view = await render(<LoginScreen />);

    // One element, so VoiceOver reads it as one line; no part of it a link.
    const lines = view.getAllByText(WEB_TRIP);
    expect(lines).toHaveLength(1);
    expect(lines[0].props.children).toBe(WEB_TRIP);
    expect(view.queryByRole("button", { name: WEB_TRIP })).toBeNull();
    expect(view.queryByRole("link")).toBeNull();
    expect(lines[0]).toHaveStyle(WEB_TRIP_LOOK);
    expect(panelWords(view).slice(-2)).toEqual(["Continue as guest", WEB_TRIP]);
  });

  // It goes with the guest link, which every form has: on Create an account it also catches a buyer about to make a
  // second account.
  it.each([
    ["Create an account", "Create account"],
    ["Forgot password?", "Send reset link"],
  ])("keeps the website buyers' line under the guest way in after %s", async (link, submit) => {
    const view = await render(<LoginScreen />);
    await fireEvent.press(view.getByText(link));

    expect(view.getByRole("button", { name: submit })).toBeTruthy();
    expect(view.getByText(WEB_TRIP)).toHaveStyle(WEB_TRIP_LOOK);
    expect(panelWords(view).slice(-2)).toEqual(["Continue as guest", WEB_TRIP]);
  });

  it("puts the form on a white sheet with rounded top corners", async () => {
    const view = await render(<LoginScreen />);

    expect(view.getByTestId("login-panel")).toHaveStyle({
      backgroundColor: tokens.colors.page,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
    });
  });

  it("keeps submit unavailable until there is something to submit", async () => {
    const view = await render(<LoginScreen />);
    await fireEvent.press(view.getByRole("button", { name: "Sign in" }));
    expect(mockSignIn).not.toHaveBeenCalled();
  });

  it("holds the form while the session is still resolving", async () => {
    mockSession.status = "loading";
    const view = await render(<LoginScreen />);

    expect(view.getByLabelText("Email").props.editable).toBe(false);
  });
});

describe("email sign-in", () => {
  it("signs in with what was typed", async () => {
    const view = await render(<LoginScreen />);

    await fill(view, { Email: "kia@ora.nz", Password: "hunter2" });
    await fireEvent.press(view.getByRole("button", { name: "Sign in" }));

    await waitFor(() => expect(mockSignIn).toHaveBeenCalledWith({}, "kia@ora.nz", "hunter2"));
  });

  it("shows why a sign-in was rejected", async () => {
    mockSignIn.mockRejectedValue(new Error("Incorrect password"));
    const view = await render(<LoginScreen />);

    await fill(view, { Email: "kia@ora.nz", Password: "wrong" });
    await fireEvent.press(view.getByRole("button", { name: "Sign in" }));

    await waitFor(() => expect(view.getByText("Incorrect password")).toBeTruthy());
  });

  it("words a Firebase rejection like auth/wrong-password for a person", async () => {
    mockSignIn.mockRejectedValue(
      Object.assign(new Error("Firebase: Error (auth/wrong-password)."), { code: "auth/wrong-password" }),
    );
    const view = await render(<LoginScreen />);

    await fill(view, { Email: "kia@ora.nz", Password: "wrong" });
    await fireEvent.press(view.getByRole("button", { name: "Sign in" }));

    await waitFor(() => expect(view.getByText("Incorrect email or password.")).toBeTruthy());
    expect(view.queryByText(/Firebase/)).toBeNull();
  });

  // iOS has no live region, and the form's line only has Android's: the line is said aloud as it shows (SignInForm).
  it("says a wrong password's line aloud to VoiceOver", async () => {
    mockSignIn.mockRejectedValue(Object.assign(new Error("Firebase: Error (auth/wrong-password)."), { code: "auth/wrong-password" }));
    const view = await render(<LoginScreen />);

    await fill(view, { Email: "kia@ora.nz", Password: "wrong" });
    await fireEvent.press(view.getByRole("button", { name: "Sign in" }));

    await waitFor(() => expect(view.getByText("Incorrect email or password.")).toBeTruthy());
    expect(AccessibilityInfo.announceForAccessibilityWithOptions).toHaveBeenCalledWith("Incorrect email or password.", { queue: true });
  });
});

describe("email sign-up", () => {
  it("creates the account once the confirmation matches", async () => {
    const view = await render(<LoginScreen />);
    await fireEvent.press(view.getByText("Create an account"));

    await fill(view, { Email: "new@ora.nz", Password: "hunter22", "Confirm password": "hunter22" });
    await fireEvent.press(view.getByRole("button", { name: "Create account" }));

    await waitFor(() => expect(mockSignUp).toHaveBeenCalledWith({}, "new@ora.nz", "hunter22"));
  });

  it("won't submit a sign-up whose confirmation doesn't match, and says so", async () => {
    const view = await render(<LoginScreen />);
    await fireEvent.press(view.getByText("Create an account"));

    await fill(view, { Email: "new@ora.nz", Password: "hunter22", "Confirm password": "hunter33" });
    await fireEvent.press(view.getByRole("button", { name: "Create account" }));

    expect(mockSignUp).not.toHaveBeenCalled();
    expect(view.getByText("Passwords don't match")).toBeTruthy();
  });

  // Consent is given, not assumed: the box starts unticked, and a no is recorded too.
  it("asks about email with an unticked box, and records no when it's left", async () => {
    const view = await render(<LoginScreen />);
    await fireEvent.press(view.getByText("Create an account"));

    const box = view.getByRole("checkbox", { name: EMAIL_OPT_IN_LABEL });
    expect(box.props.accessibilityState.checked).toBe(false);
    await fill(view, { Email: "new@ora.nz", Password: "hunter22", "Confirm password": "hunter22" });
    await fireEvent.press(view.getByRole("button", { name: "Create account" }));

    await waitFor(() => expect(mockSaveEmailOptIn).toHaveBeenCalledWith("new-user", false));
  });

  it("records yes when the email box is ticked", async () => {
    const view = await render(<LoginScreen />);
    await fireEvent.press(view.getByText("Create an account"));

    await fireEvent.press(view.getByRole("checkbox", { name: EMAIL_OPT_IN_LABEL }));
    expect(view.getByRole("checkbox", { name: EMAIL_OPT_IN_LABEL }).props.accessibilityState.checked).toBe(true);
    await fill(view, { Email: "new@ora.nz", Password: "hunter22", "Confirm password": "hunter22" });
    await fireEvent.press(view.getByRole("button", { name: "Create account" }));

    await waitFor(() => expect(mockSaveEmailOptIn).toHaveBeenCalledWith("new-user", true));
  });

  it("shows no email box when signing in", async () => {
    const view = await render(<LoginScreen />);

    expect(view.queryByRole("checkbox")).toBeNull();
  });

  it("goes back to signing in", async () => {
    const view = await render(<LoginScreen />);
    await fireEvent.press(view.getByText("Create an account"));

    await fireEvent.press(view.getByText("I have an account"));

    expect(view.getByRole("button", { name: "Sign in" })).toBeTruthy();
    expect(view.queryByLabelText("Confirm password")).toBeNull();
  });
});

describe("password reset", () => {
  it("emails a reset link on email alone and says so", async () => {
    const view = await render(<LoginScreen />);
    await fireEvent.press(view.getByText("Forgot password?"));

    expect(view.queryByLabelText("Password")).toBeNull();
    await fill(view, { Email: "kia@ora.nz" });
    await fireEvent.press(view.getByRole("button", { name: "Send reset link" }));

    await waitFor(() => expect(mockResetEmail).toHaveBeenCalledWith({}, "kia@ora.nz"));
    expect(view.getByText("Check your email for a reset link.")).toBeTruthy();
  });
});

describe("guest entry", () => {
  it("makes a first-time visitor a guest and, once they are one, drops them onto the Explore tab", async () => {
    const view = await render(<LoginScreen />);

    await fireEvent.press(view.getByText("Continue as guest"));
    await waitFor(() => expect(mockEnableGuest).toHaveBeenCalled());

    mockSession.status = "guest";
    await view.rerender(<LoginScreen />);

    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith("/(app)/(tabs)/sites"));
  });

  it("ignores guest entry while the session is unresolved", async () => {
    mockSession.status = "loading";
    const view = await render(<LoginScreen />);

    await fireEvent.press(view.getByText("Continue as guest"));

    expect(mockEnableGuest).not.toHaveBeenCalled();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  // Bug found 2026-09-30, fixed 2026-10-01. "Sign In" on the Plans tab and "Sign In for More"
  // on the list push this route while the user is still a guest. login.tsx and
  // app/(auth)/_layout.tsx both used to redirect any guest to the map, so those buttons
  // silently did nothing. Neither redirects guests now (rotorua-guide's fix).
  it("lets a guest who came here to sign in stay on the screen", async () => {
    mockSession.status = "guest";
    const view = await render(<LoginScreen />);

    expect(view.getByRole("button", { name: "Sign in" })).toBeTruthy();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });
});

describe("already signed in", () => {
  it("leaves the login screen for the app instead of sitting on it", async () => {
    mockSession.status = "authed";
    mockSession.uid = "uid-1";
    await render(<LoginScreen />);

    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith("/(app)/(tabs)/sites"));
  });

  // A guest asked to sign in from a place goes back to that place, not to Explore.
  it("goes back to the screen that asked for sign-in", async () => {
    mockRouter.canGoBack.mockReturnValueOnce(true);
    mockSession.status = "authed";
    mockSession.uid = "uid-1";
    await render(<LoginScreen />);

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });
});

// The open Duo (docs/plans/design-sweep.md, "Login, picked"): the photo fills the window, the
// form floats on a card.
describe("wide", () => {
  const ui = () => require("@blacksands/ui");
  const flat = (node: any, prop = "style") => StyleSheet.flatten(node.props[prop]);

  it("upright: the photo fills the window at 1.6x, the peak 120 pt down, over a 480 card 56 pt from the foot", async () => {
    ui().__setWide(true, { width: 669, height: 951 });
    const view = await render(<LoginScreen />);

    expect(flat(view.getByTestId("login-photo-art"))).toMatchObject({
      left: 669 / 2 - 672 * 1.6,
      top: 120 - 354 * 1.6,
      width: 1280 * 1.6,
      height: 686 * 1.6,
    });
    expect(flat(view.getByTestId("login-panel"))).toMatchObject({ width: 480, borderRadius: 20, padding: 24, marginTop: 28 });
    expect(flat(view.getByTestId("login-scroll"), "contentContainerStyle")).toMatchObject({
      justifyContent: "flex-end",
      paddingBottom: 56,
    });
    expect(view.getByText("Kiwi Guide")).toBeTruthy();
    expect(view.getByTestId("login-title-shade")).toBeTruthy();
  });

  it("sideways: the photo is the left page, the 360 card centred on the right page", async () => {
    ui().__setWide(true, { width: 951, height: 669 });
    const view = await render(<LoginScreen />);

    expect(flat(view.getByTestId("login-photo"))).toMatchObject({ left: 0, top: 0, bottom: 0, width: 475.5 });
    expect(flat(view.getByTestId("login-page"))).toMatchObject({ marginLeft: 475.5 });
    expect(flat(view.getByTestId("login-panel"))).toMatchObject({ width: 360 });
    expect(flat(view.getByTestId("login-scroll"), "contentContainerStyle")).toMatchObject({
      justifyContent: "center",
      alignItems: "center",
      // never nearer than 32 to the top or foot (the status bar is in the rail)
      paddingVertical: 32,
    });
    expect(view.getByText("Kiwi Guide")).toBeTruthy();
    expect(view.queryByTestId("login-title-shade")).toBeNull();
  });

  it("sideways on an iPad, the card hugs the form and is 480 wide", async () => {
    ui().__setWide(true, { width: 1376, height: 1032 });
    const view = await render(<LoginScreen />);
    const card = flat(view.getByTestId("login-panel"));

    expect(card.width).toBe(480);
    expect(card.flexGrow ?? 0).toBe(0);
    expect(card.flex ?? 0).toBe(0);
    expect(card.minHeight).toBeUndefined();
    expect(card.height).toBeUndefined();
    expect(card.alignSelf).not.toBe("stretch");
  });

  it("sideways on the Duo, the card stays 360 wide", async () => {
    ui().__setWide(true, { width: 951, height: 669 });
    const view = await render(<LoginScreen />);

    expect(flat(view.getByTestId("login-panel")).width).toBe(360);
    expect(flat(view.getByTestId("login-panel")).flexGrow ?? 0).toBe(0);
  });

  it("dark: the card on bgCard with a 1 pt line edge, the photo dimmed", async () => {
    ui().__setWide(true, { width: 669, height: 951 });
    const view = await render(<LoginScreen />);

    expect(flat(view.getByTestId("login-panel"))).toMatchObject({
      backgroundColor: tokens.colors.bgCard,
      borderWidth: 1,
      borderColor: cardEdge,
    });
    expect(flat(view.getByTestId("login-photo-dim"))).toMatchObject({ backgroundColor: photoDim });
  });

  it("phone: no wide photo, the sheet and a link for Create an account", async () => {
    const view = await render(<LoginScreen />);

    expect(view.queryByTestId("login-photo-art")).toBeNull();
    expect(view.queryByTestId("login-title-shade")).toBeNull();
    expect(flat(view.getByTestId("login-panel"))).toMatchObject({ marginTop: -20 });
    expect(view.getByText("Create an account")).toHaveStyle({ color: tokens.colors.selected });
  });

  it("draws Create an account as an outline button when wide, a link on the phone", async () => {
    const phone = await render(<LoginScreen />);
    expect(phone.getByRole("button", { name: "Create an account" })).not.toHaveStyle({ borderWidth: 1.5 });
    await phone.unmount();
    ui().__setWide(true, { width: 669, height: 951 });
    const wide = await render(<LoginScreen />);
    expect(wide.getByRole("button", { name: "Create an account" })).toHaveStyle({ borderWidth: 1.5, height: 52 });
  });

  it.each([
    ["the open Duo upright", { width: 669, height: 951 }],
    ["the open Duo sideways", { width: 951, height: 669 }],
    ["an iPad", { width: 1376, height: 1032 }],
  ])("keeps the website buyers' line on the card, after the guest way in, on %s", async (_name, win) => {
    ui().__setWide(true, win);
    const view = await render(<LoginScreen />);

    expect(view.getByText(WEB_TRIP)).toHaveStyle(WEB_TRIP_LOOK);
    expect(panelWords(view).slice(-2)).toEqual(["Continue as guest", WEB_TRIP]);
  });

  it("keeps the typed form across a fold", async () => {
    ui().__setWide(true, { width: 669, height: 951 });
    const view = await render(<LoginScreen />);
    await fireEvent.changeText(view.getByLabelText("Email"), "a@b.co");
    mockAuthMounts.mockClear();
    ui().__setWide(true, { width: 951, height: 669 });
    await view.rerender(<LoginScreen />);
    ui().__setWide(false);
    await view.rerender(<LoginScreen />);
    expect(view.getByLabelText("Email").props.value).toBe("a@b.co");
    expect(mockAuthMounts).not.toHaveBeenCalled();
  });
});
