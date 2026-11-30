// The signed-in area's layout runs the early-adopter notice, for every signed-in launch.
const mockNotice = jest.fn();
jest.mock("@/lib/hooks/useEarlyAdopterNotice", () => ({ useEarlyAdopterNotice: () => mockNotice() }));
jest.mock("@/lib/providers/SessionProvider", () => ({ useSession: () => ({ session: { status: "guest" } }) }));
jest.mock("expo-splash-screen", () => ({ hideAsync: jest.fn() }));
jest.mock("expo-router", () => ({
  Slot: () => require("react").createElement(require("react-native").Text, null, "Slot"),
  Redirect: () => null,
}));

import React from "react";
import { render } from "@testing-library/react-native";

import AppLayout from "@/app/(app)/_layout";

it("mounts the early-adopter notice", async () => {
  const view = await render(<AppLayout />);
  expect(view.getByText("Slot")).toBeTruthy();
  expect(mockNotice).toHaveBeenCalled();
});
