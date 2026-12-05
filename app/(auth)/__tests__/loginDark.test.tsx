// The sign-in screen in dark. Tests read a paired colour as its light side (test/lightColors.js); here the dark side is
// read instead, before the colours are first loaded. The form is the engine's, drawn in login.test.tsx: stubbed here,
// so only the screen's own words are read.
jest.mock("react-native-svg", () => {
  const { View } = require("react-native");
  return { __esModule: true, default: View, Defs: View, RadialGradient: View, Stop: View, Rect: View };
});
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock("@sentry/react-native", () => ({ captureException: jest.fn() }));
jest.mock("expo-router", () => ({
  router: { back: jest.fn(), replace: jest.fn(), canGoBack: () => false },
  Stack: { Screen: () => null },
}));
jest.mock("@/lib/uiKit", () => require("@/test/uiKitMock"));
jest.mock("@/components/auth/SignInForm", () => ({ SignInForm: () => null }));
jest.mock("@/lib/hooks/useAuthForm", () => ({ useAuthForm: () => ({ mode: "login" }) }));
jest.mock("@/lib/providers/SessionProvider", () => ({
  useSession: () => ({ session: { status: "loggedOut" }, enableGuest: jest.fn() }),
}));

import React from "react";
import { render } from "@testing-library/react-native";

describe("LoginScreen in dark", () => {
  it("draws the website buyers' line in the dark side of the quiet line's colour", async () => {
    Object.defineProperty(require("react-native"), "DynamicColorIOS", {
      configurable: true,
      value: ({ dark }: { dark: string }) => dark,
    });
    const LoginScreen = require("@/app/(auth)/login").default;

    const view = await render(<LoginScreen />);

    // textMuted's dark side (lib/ui/tokens.ts), as the "or" line over the form has it.
    expect(
      view.getByText("Made your trip on kiwiguide.app? Sign in with the same account and it's waiting in Trips."),
    ).toHaveStyle({ fontSize: 14, color: "#9DB5AF", textAlign: "center", marginTop: 10 });
  });
});
