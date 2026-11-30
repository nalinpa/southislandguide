// The one-time "Premium Is Yours" message for accounts given premium as early adopters: once per install,
// never for someone who bought it, never while purchases can't be checked, and not over the opening tour.
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("@/lib/hooksBag", () => ({ QUERY_KEY_PREFIX: ["southislandguide"] }));
const mockSession = { status: "authed", uid: "uid-1" } as any;
jest.mock("@/lib/providers/SessionProvider", () => ({ useSession: () => ({ session: mockSession }) }));
const mockGate = { loading: false, unknown: false };
jest.mock("@/lib/hooks/useEntitlementGate", () => ({ useEntitlementGate: () => mockGate }));
const mockTour = { active: false };
jest.mock("@/lib/tour/TourContext", () => ({ useTourIfAny: () => mockTour }));
jest.mock("@/lib/tour/TourAutoStart", () => ({ TOUR_SEEN_KEY: "tourSeen" }));

import React from "react";
import { Alert } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react-native";

import { useEarlyAdopterNotice } from "@/lib/hooks/useEarlyAdopterNotice";

const KEY = "earlyAdopterNotice.shown";
const entitlement = (purchaseId: string) => ({ productId: "kiwiguide_premium", purchaseId, grantedAt: "2026-12-01" });

let client: QueryClient;
let alertSpy: jest.SpyInstance;
const give = (...purchaseIds: string[]) =>
  client.setQueryData(["southislandguide", "entitlements", "uid-1"], { entitlements: purchaseIds.map(entitlement), paidTrips: 0 });
const mount = () =>
  renderHook(() => useEarlyAdopterNotice(), {
    wrapper: ({ children }: any) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
// Lets the storage reads settle.
const settle = () => new Promise((r) => setTimeout(r, 20));

beforeEach(async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem("tourSeen", "1");
  client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  Object.assign(mockSession, { status: "authed", uid: "uid-1" });
  Object.assign(mockGate, { loading: false, unknown: false });
  mockTour.active = false;
  alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});
});
afterEach(() => {
  alertSpy.mockRestore();
  client.clear();
});

describe("the early-adopter notice", () => {
  it("the early-adopter notice shows once for gift_early_adopter, never for a bought premium", async () => {
    give("gift_early_adopter");
    const first = await mount();
    await waitFor(() => expect(alertSpy).toHaveBeenCalledTimes(1));
    expect(alertSpy).toHaveBeenCalledWith(
      "Premium Is Yours",
      "Thanks for using Kiwi Guide early. Every place and every trip feature is unlocked on your account, free.",
      [{ text: "OK" }],
    );
    expect(await AsyncStorage.getItem(KEY)).toBe("1");
    await first.unmount();

    // A later start, or another mount: not again.
    await mount();
    await settle();
    expect(alertSpy).toHaveBeenCalledTimes(1);

    // A bought premium (a store transaction, not the gift) never sees it.
    await AsyncStorage.clear();
    await AsyncStorage.setItem("tourSeen", "1");
    give("2000001234567");
    await mount();
    await settle();
    expect(alertSpy).toHaveBeenCalledTimes(1);
  });

  it("says nothing while purchases load or can't be checked, and a guest never sees it", async () => {
    give("gift_early_adopter");
    mockGate.loading = true;
    await mount();
    await settle();
    mockGate.loading = false;
    mockGate.unknown = true;
    await mount();
    await settle();
    mockGate.unknown = false;
    Object.assign(mockSession, { status: "guest", uid: undefined });
    await mount();
    await settle();

    expect(alertSpy).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem(KEY)).toBeNull();
  });

  it("waits for the opening tour: not over it, not before it has started, and then once it ends", async () => {
    give("gift_early_adopter");
    mockTour.active = true;
    const view = await mount();
    await settle();
    expect(alertSpy).not.toHaveBeenCalled();

    mockTour.active = false;
    await view.rerender({});
    await waitFor(() => expect(alertSpy).toHaveBeenCalledTimes(1));
  });

  it("holds off while the tour has not been seen yet, which starts it", async () => {
    await AsyncStorage.removeItem("tourSeen");
    give("gift_early_adopter");
    await mount();
    await settle();
    expect(alertSpy).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem(KEY)).toBeNull();
  });
});
