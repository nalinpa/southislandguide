// Creating a trip. The matrix rows this pins down: a locked user defaults to a free
// template and cannot submit Blank, the day stepper is theirs only when unlocked, and a
// date range overlapping an existing trip is refused — both before the request (local
// check) and after it (the api's 409).

jest.mock("@/lib/uiKit", () => require("@/test/uiKitMock"));
jest.mock("expo-linear-gradient", () => {
  const React = require("react");
  const { View } = require("react-native");
  return { LinearGradient: (p: any) => React.createElement(View, p) };
});

// The date picker is a third-party calendar with its own timezone quirks; the screen's
// own Day override is what reads a tap, so the stand-in draws that override for one day,
// 10 March 2027, as the library would.
jest.mock("react-native-ui-datepicker", () => {
  const React = require("react");
  const { View } = require("react-native");
  const date = { year: () => 2027, month: () => 2, date: () => 10 };
  return {
    __esModule: true,
    default: ({ components }: any) =>
      React.createElement(
        View,
        null,
        React.createElement(components.Day, { date, text: "Pick 10 March", isDisabled: false, isCurrentMonth: true }),
      ),
  };
});

jest.mock("@/lib/analytics", () => ({ logEvent: jest.fn() }));
jest.mock("expo-crypto", () => ({ randomUUID: () => "uuid-fixed" }));

const mockNet = { isConnected: true as boolean | null, isInternetReachable: true as boolean | null };
jest.mock("@react-native-community/netinfo", () => ({ useNetInfo: () => mockNet }));

const mockTrips = {
  itineraries: [] as any[],
  saveItinerary: jest.fn(),
  isSaving: false,
};
jest.mock("@/lib/hooks/useItineraries", () => ({ useItineraries: () => mockTrips }));

// The paywall this sheet opens for a locked trip reads the gate and the purchase state itself. `real`: the real gate,
// on the package's own hooks and a stand-in api, as useEntitlementGate.test.tsx has them.
const mockGate = { real: false, premium: false, loading: false, unknown: false, recheck: jest.fn() };
jest.mock("@/lib/hooks/useEntitlementGate", () => ({
  useEntitlementGate: (uid: string | null) =>
    mockGate.real ? jest.requireActual("@/lib/hooks/useEntitlementGate").useEntitlementGate(uid) : mockGate,
}));
const mockApi = { entitlements: { list: jest.fn() }, locations: { list: jest.fn(async () => []) } };
jest.mock("@/lib/hooksBag", () => {
  const hooks = require("@blacksands/hooks");
  const config = { queryKeyPrefix: ["southislandguide"], normalizeLocation: (raw: unknown) => raw };
  return {
    QUERY_KEY_PREFIX: ["southislandguide"],
    hooksBag: {
      useEntitlements: (uid: string | null) => hooks.useEntitlements(mockApi, config, uid),
      useLocations: () => hooks.useLocations(mockApi, config),
    },
  };
});
jest.mock("@/lib/providers/SessionProvider", () => ({
  useSession: () => ({ session: { status: "authed", uid: "uid-1" } }),
}));
const mockBuy = jest.fn();
const mockPurchase = { prices: {} as Record<string, string>, requestBuy: mockBuy, purchasingProductId: null, pendingProductId: null, error: null };
jest.mock("@/lib/iap/PurchaseProvider", () => ({ usePurchaseContext: () => mockPurchase }));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: (props: any) => require("react").createElement(require("react-native").View, props),
}));

import React from "react";
import { Alert, AppState, StyleSheet } from "react-native";
import { act, fireEvent, render, waitFor, within } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider, notifyManager, onlineManager } from "@tanstack/react-query";
import { ApiError } from "@blacksands/client";

import { CreateItineraryModal } from "@/components/itinerary/CreateItineraryModal";
import { ITINERARY_TEMPLATES, defaultTemplateKey } from "@/lib/itineraryTemplates";
import { areaName } from "@/lib/areas";
import { logEvent } from "@/lib/analytics";

// The first ancestor of a node whose flattened style sets `key`.
const styleUp = (node: any, key: string) => {
  for (let n = node; n; n = n.parent) {
    const v = (StyleSheet.flatten(n.props?.style) as any)?.[key];
    if (v !== undefined) return v;
  }
  return undefined;
};
const wide = (size = { width: 669, height: 951 }) => require("@blacksands/ui").__setWide(true, size);

// Every template is free at launch, so the rotorua-guide cases that need a
// PREMIUM template stay parked until paid templates exist (release 1.4).
const freeTemplate = ITINERARY_TEMPLATES.find((t) => t.free)!;
const PREMIUM_1_4 = "(release 1.4: needs a premium template)";

const props = { onClose: jest.fn(), onCreated: jest.fn() };

const openModal = (over: Record<string, unknown> = {}) =>
  render(<CreateItineraryModal visible {...props} {...(over as any)} />);

beforeEach(() => {
  jest.clearAllMocks();
  mockNet.isConnected = true;
  mockNet.isInternetReachable = true;
  mockTrips.itineraries = [];
  mockTrips.isSaving = false;
  mockTrips.saveItinerary = jest.fn().mockResolvedValue("trip-new");
  Object.assign(mockGate, { premium: false, loading: false, unknown: false });
  mockPurchase.prices = {};
});

describe("what a locked user is offered", () => {
  it("says up front that customizing is premium", async () => {
    const view = await openModal({ locked: true, showTemplateOption: true });
    expect(view.getByText("Unlock Premium to customise your trip")).toBeTruthy();
  });

  it("preselects a free template rather than Blank", async () => {
    const view = await openModal({ locked: true, showTemplateOption: true });
    expect(view.getByText(freeTemplate.label)).toBeTruthy();
    expect(defaultTemplateKey(true)).toBe(freeTemplate.key);
  });

  it("leaves an unlocked user on Blank", async () => {
    const view = await openModal({ showTemplateOption: true });
    expect(view.getByText("Blank")).toBeTruthy();
    expect(defaultTemplateKey(false)).toBeNull();
  });

  it.todo("marks the premium templates and Blank as premium in the picker " + PREMIUM_1_4);
  it.todo("refuses to select a premium template " + PREMIUM_1_4);

  it("blocks a blank trip with an explanation instead of creating one", async () => {
    const view = await openModal({ locked: true, showTemplateOption: false });

    await fireEvent.press(view.getByText("Create Trip"));

    await waitFor(() => expect(view.getByText("Unlock Premium to start a blank trip")).toBeTruthy());
    expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
  });

  it("hides the day stepper while a template is selected", async () => {
    const view = await openModal({ locked: true, showTemplateOption: true });
    expect(view.queryByText("1 day")).toBeNull();
    expect(view.queryByText("3 days")).toBeNull();
  });
});

describe("New Trip without premium", () => {
  const christchurchTrips = ITINERARY_TEMPLATES.filter((t) => t.start === "christchurch");
  const locked = christchurchTrips.find((t) => !t.free)!;

  it("New Trip without premium: Christchurch in a Day opens; a locked trip shows its lock and opens the premium paywall", async () => {
    const view = await openModal({ locked: true, showTemplateOption: true });
    await fireEvent.press(view.getByText("Christchurch in a Day"));

    // Free: Two Days in Christchurch picks. Locked: shows its Premium mark.
    expect(view.getAllByText("Premium").length).toBeGreaterThan(0);
    await fireEvent.press(view.getByText("Two Days in Christchurch"));
    expect(view.queryByText("Unlock Premium")).toBeNull();
    await fireEvent.press(view.getByText("Two Days in Christchurch"));
    await fireEvent.press(view.getByText(locked.label));

    expect(view.getByText("Unlock Premium")).toBeTruthy();
    await fireEvent.press(view.getByText("Unlock Premium"));
    expect(mockBuy).toHaveBeenCalledWith("kiwiguide_premium");
  });

  it("asks to check again, never to buy, when purchases can't be checked", async () => {
    mockGate.unknown = true;
    const view = await openModal({ locked: true, showTemplateOption: true });
    await fireEvent.press(view.getByText("Christchurch in a Day"));
    await fireEvent.press(view.getByText(locked.label));

    expect(view.getByText("Can’t check your purchases")).toBeTruthy();
    expect(view.queryByText("Unlock Premium")).toBeNull();
    await fireEvent.press(view.getByText("Try Again"));
    expect(mockGate.recheck).toHaveBeenCalledTimes(1);
  });

  it("never shows the paywall, or logs it, while purchases are rechecked; then shows it once settled", async () => {
    mockGate.unknown = true;
    const view = await openModal({ locked: true, showTemplateOption: true });
    await fireEvent.press(view.getByText("Christchurch in a Day"));
    await fireEvent.press(view.getByText(locked.label));
    expect(view.getByText("Can’t check your purchases")).toBeTruthy();

    // Try Again puts the gate back to loading, with no answer held.
    Object.assign(mockGate, { unknown: false, loading: true });
    await view.rerender(<CreateItineraryModal visible {...props} locked showTemplateOption />);
    expect(view.queryByText("Unlock Premium")).toBeNull();
    expect(view.getByText("Can’t check your purchases")).toBeTruthy();
    expect(logEvent).not.toHaveBeenCalledWith("paywall_shown", expect.anything());

    mockGate.loading = false;
    await view.rerender(<CreateItineraryModal visible {...props} locked showTemplateOption />);
    expect(view.getByText("Unlock Premium")).toBeTruthy();
    expect(logEvent).toHaveBeenCalledWith("paywall_shown", { from: "new_trip", product: "kiwiguide_premium" });
  });

  it("when a recheck settles to premium, no paywall shows and none is logged", async () => {
    mockGate.unknown = true;
    const view = await openModal({ locked: true, showTemplateOption: true });
    await fireEvent.press(view.getByText("Christchurch in a Day"));
    await fireEvent.press(view.getByText(locked.label));
    expect(view.getByText("Can’t check your purchases")).toBeTruthy();

    // The answer arrives: premium. The caller's `locked` still holds for this render.
    Object.assign(mockGate, { unknown: false, loading: false, premium: true });
    await view.rerender(<CreateItineraryModal visible {...props} locked showTemplateOption />);

    expect(view.queryByText("Unlock Premium")).toBeNull();
    expect(logEvent).not.toHaveBeenCalledWith("paywall_shown", expect.anything());
  });

  // Try Again asks again, and with no answer saved the gate says loading, not unknown, until the answer comes or fails
  // again (react-query's own retries: seconds). The card stays up through that as the can't check card: never shut and
  // drawn again, never the page with its Buy button.
  describe("through Try Again's reload", () => {
    const PAGE_BUY = "Unlock Premium · NZ$24.99";
    const again = () => <CreateItineraryModal visible {...props} locked showTemplateOption />;
    const reloading = async () => {
      mockGate.unknown = true;
      mockPurchase.prices = { kiwiguide_premium: "NZ$24.99" };
      const view = await openModal({ locked: true, showTemplateOption: true });
      await fireEvent.press(view.getByText("Christchurch in a Day"));
      await fireEvent.press(view.getByText(locked.label));
      await fireEvent.press(view.getByText("Try Again"));
      expect(mockGate.recheck).toHaveBeenCalledTimes(1);

      Object.assign(mockGate, { unknown: false, loading: true });
      await view.rerender(again());
      expect(view.getByText("Can’t check your purchases")).toBeTruthy();
      expect(view.getByText("Try Again")).toBeTruthy();
      expect(view.queryByText(PAGE_BUY)).toBeNull();
      expect(logEvent).not.toHaveBeenCalledWith("paywall_shown", expect.anything());
      return view;
    };

    it("stays the can't check card when it can't check again", async () => {
      const view = await reloading();

      Object.assign(mockGate, { unknown: true, loading: false });
      await view.rerender(again());
      expect(view.getByText("Can’t check your purchases")).toBeTruthy();
      expect(view.queryByText(PAGE_BUY)).toBeNull();
      await fireEvent.press(view.getByText("Try Again"));
      expect(mockGate.recheck).toHaveBeenCalledTimes(2);
      expect(mockBuy).not.toHaveBeenCalled();
    });

    it("shuts when the answer is Premium", async () => {
      const view = await reloading();

      Object.assign(mockGate, { loading: false, premium: true });
      await view.rerender(again());
      expect(view.queryByTestId("paywall")).toBeNull();
      expect(logEvent).not.toHaveBeenCalledWith("paywall_shown", expect.anything());
    });

    it("becomes the page when the answer is no Premium", async () => {
      const view = await reloading();

      mockGate.loading = false;
      await view.rerender(again());
      expect(view.queryByText("Can’t check your purchases")).toBeNull();
      await fireEvent.press(view.getByText(PAGE_BUY));
      expect(mockBuy).toHaveBeenCalledWith("kiwiguide_premium");
      expect(logEvent).toHaveBeenCalledWith("paywall_shown", { from: "new_trip", product: "kiwiguide_premium" });
    });

    // Not after a can't check: a reload with the page open draws no page while it loads, as before.
    it("draws no page while an answer that was known reloads", async () => {
      mockPurchase.prices = { kiwiguide_premium: "NZ$24.99" };
      const view = await openModal({ locked: true, showTemplateOption: true });
      await fireEvent.press(view.getByText("Christchurch in a Day"));
      await fireEvent.press(view.getByText(locked.label));
      expect(view.getByText(PAGE_BUY)).toBeTruthy();

      mockGate.loading = true;
      await view.rerender(again());
      expect(view.queryByText(PAGE_BUY)).toBeNull();
      expect(view.queryByText("Can’t check your purchases")).toBeNull();
    });
  });

  // After 1.7: the sheet stays up while what the account owns is asked again (Try again, or Premium bought in it), so
  // its lock can change while it is open. What was typed and picked stays; it starts fresh only as it opens.
  const sheet = (over: Record<string, unknown>) => <CreateItineraryModal visible {...props} showTemplateOption {...(over as any)} />;
  const NAME = "Optional. Defaults to South Island Trip";

  it("keeps what was typed and picked when it unlocks while open", async () => {
    const view = await openModal({ locked: true, showTemplateOption: true });
    await fireEvent.press(view.getByText("Christchurch in a Day"));
    await fireEvent.press(view.getByText("Two Days in Christchurch"));
    await fireEvent.changeText(view.getByPlaceholderText(NAME), "Hot Pools Weekend");

    await view.rerender(sheet({ locked: false }));

    expect(view.getByPlaceholderText(NAME).props.value).toBe("Hot Pools Weekend");
    expect(view.getByText("Two Days in Christchurch")).toBeTruthy();
    expect(view.queryByText("Blank")).toBeNull();
    await fireEvent.press(view.getByText("Create Trip"));
    await waitFor(() => expect(mockTrips.saveItinerary).toHaveBeenCalled());
    expect(mockTrips.saveItinerary.mock.calls[0][0]).toMatchObject({ title: "Hot Pools Weekend" });
    expect(mockTrips.saveItinerary.mock.calls[0][0].days).toHaveLength(2);
  });

  it("keeps what was typed when it locks while open, and still won't start a blank trip", async () => {
    const view = await openModal({ showTemplateOption: true });
    await fireEvent.changeText(view.getByPlaceholderText(NAME), "Hot Pools Weekend");
    await fireEvent.press(view.getByLabelText("More days"));
    await fireEvent.press(view.getByLabelText("More days"));

    await view.rerender(sheet({ locked: true }));

    expect(view.getByPlaceholderText(NAME).props.value).toBe("Hot Pools Weekend");
    expect(view.getByText("Blank")).toBeTruthy();
    expect(view.getByText("5 days")).toBeTruthy();
    await fireEvent.press(view.getByText("Create Trip"));
    await waitFor(() => expect(view.getByText("Unlock Premium to start a blank trip")).toBeTruthy());
    expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
  });

  // The lock comes on with a Premium trip picked (briefly, after Premium is bought in the sheet while the answer
  // reloads): the trip is kept on screen but not saved.
  it("keeps a Premium trip picked when it locks while open, and won't save it", async () => {
    const view = await openModal({ showTemplateOption: true });
    await fireEvent.press(view.getByText("Blank"));
    await fireEvent.press(view.getByText(locked.label));

    await view.rerender(sheet({ locked: true }));

    expect(view.getByText(locked.label)).toBeTruthy();
    await fireEvent.press(view.getByText("Create Trip"));
    await waitFor(() => expect(view.getByText("Unlock Premium to start a blank trip")).toBeTruthy());
    expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
  });

  it("starts fresh each time it opens, by the lock it opens with", async () => {
    const view = await openModal({ showTemplateOption: true });
    await fireEvent.changeText(view.getByPlaceholderText(NAME), "Hot Pools Weekend");
    await fireEvent.press(view.getByLabelText("More days"));
    expect(view.getByText("4 days")).toBeTruthy();

    await view.rerender(sheet({ visible: false }));
    await view.rerender(sheet({}));
    expect(view.getByPlaceholderText(NAME).props.value).toBe("");
    expect(view.getByText("3 days")).toBeTruthy();

    // locked while it was shut: it opens on the first free trip
    await view.rerender(sheet({ visible: false }));
    await view.rerender(sheet({ visible: false, locked: true }));
    await view.rerender(sheet({ locked: true }));
    expect(view.getByText(freeTemplate.label)).toBeTruthy();
    expect(view.queryByText("Blank")).toBeNull();
  });

  it("opens nothing while purchases are still loading", async () => {
    mockGate.loading = true;
    const view = await openModal({ locked: true, showTemplateOption: true });
    await fireEvent.press(view.getByText("Christchurch in a Day"));
    await fireEvent.press(view.getByText(locked.label));

    expect(view.queryByText("Unlock Premium")).toBeNull();
    expect(view.queryByText("Can’t check your purchases")).toBeNull();
  });

  // Final review I1, through the real gate. The phone holds an answer from a minute ago (nothing bought), fresh enough
  // that nothing asks again on its own; since then Premium may have been bought on the website. The page asks again as
  // it opens, and sells only on what that says.
  describe("an answer held from before", () => {
    const KEY = ["southislandguide", "entitlements", "uid-1"];
    const NOTHING = { entitlements: [], paidTrips: 0 };
    let client: QueryClient;
    beforeEach(() => {
      notifyManager.setScheduler((cb) => cb());
      mockGate.real = true;
      client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
      client.setQueryData(KEY, NOTHING);
    });
    afterEach(() => {
      mockGate.real = false;
      onlineManager.setOnline(true);
      client.clear();
    });

    const sheet = () => (
      <QueryClientProvider client={client}>
        <CreateItineraryModal visible {...props} locked showTemplateOption />
      </QueryClientProvider>
    );
    const openPaywall = async () => {
      const view = await render(sheet());
      await fireEvent.press(view.getByText("Christchurch in a Day"));
      await fireEvent.press(view.getByText(locked.label));
      return view;
    };
    const bar = (view: any) => within(view.getByTestId("paywall-bar"));

    it("can't check, and buys nothing, when that ask fails", async () => {
      mockApi.entitlements.list.mockRejectedValue(new Error("the payment service is down"));
      const view = await openPaywall();

      await waitFor(() => expect(view.getByText("Can’t check your purchases")).toBeTruthy());
      expect(view.queryByText("Unlock Premium")).toBeNull();
      expect(mockBuy).not.toHaveBeenCalled();
    });

    it("holds Buy till the answer asked for lands, then sells on it", async () => {
      let land!: (value: object) => void;
      mockApi.entitlements.list.mockReturnValue(new Promise((resolve) => (land = resolve)));
      const view = await openPaywall();

      expect(bar(view).getByText("Loading…")).toBeTruthy();
      await fireEvent.press(bar(view).getByText("Loading…"));
      expect(mockBuy).not.toHaveBeenCalled();

      await act(async () => land(NOTHING));
      await fireEvent.press(bar(view).getByText("Unlock Premium"));
      expect(mockBuy).toHaveBeenCalledWith("kiwiguide_premium");
    });

    it("sells nothing when the answer says Premium was bought since", async () => {
      let land!: (value: object) => void;
      mockApi.entitlements.list.mockReturnValue(new Promise((resolve) => (land = resolve)));
      const view = await openPaywall();
      expect(view.getByTestId("paywall")).toBeTruthy();

      await act(async () => land({ entitlements: [{ productId: "kiwiguide_premium", purchaseId: "web", grantedAt: "2026-12-07" }], paidTrips: 0 }));

      expect(view.queryByTestId("paywall")).toBeNull();
      expect(mockBuy).not.toHaveBeenCalled();
    });

    // R67: with no signal the ask waits for it. Not "Loading…" till then: can't check, with Try Again, and nothing
    // bought; once signal is back the ask goes out and the page sells on its answer.
    it("can't check with no signal, and sells once the ask goes out and lands", async () => {
      mockApi.entitlements.list.mockResolvedValue(NOTHING);
      onlineManager.setOnline(false);
      const view = await openPaywall();

      expect(view.getByText("Can’t check your purchases")).toBeTruthy();
      expect(view.queryByText("Loading…")).toBeNull();
      expect(view.getByText("Try Again")).toBeTruthy();
      expect(mockApi.entitlements.list).not.toHaveBeenCalled();

      await act(async () => void onlineManager.setOnline(true));
      await waitFor(() => expect(bar(view).getByText("Unlock Premium")).toBeTruthy());
      expect(mockApi.entitlements.list).toHaveBeenCalledTimes(1);
      await fireEvent.press(bar(view).getByText("Unlock Premium"));
      expect(mockBuy).toHaveBeenCalledWith("kiwiguide_premium");
    });

    // R68: a page left open while Premium is bought on the website. Asked again when the app comes back from the
    // background; not after a sheet over it (the App Store's, Face ID), which only makes the app inactive; never once
    // the page is shut. The listeners here go when they're removed, as the app's own do.
    describe("back from the background", () => {
      const PREMIUM = { entitlements: [{ productId: "kiwiguide_premium", purchaseId: "web", grantedAt: "2026-12-07" }], paidTrips: 0 };
      const listeners = new Set<(state: string) => void>();
      // Swapped, and the preset's own put back after: a spy's restore would reset the preset's mock with it.
      const presets = AppState.addEventListener;
      beforeEach(() => {
        listeners.clear();
        AppState.addEventListener = ((_type: string, listener: (state: string) => void) => {
          listeners.add(listener);
          return { remove: () => listeners.delete(listener) };
        }) as never;
      });
      afterEach(() => {
        AppState.addEventListener = presets;
      });
      const goes = (...states: string[]) => act(async () => states.forEach((state) => [...listeners].forEach((l) => l(state))));

      it("asks again, holds Buy till the answer lands, and sells nothing once it says Premium", async () => {
        mockApi.entitlements.list.mockResolvedValue(NOTHING);
        const view = await openPaywall();
        expect(bar(view).getByText("Unlock Premium")).toBeTruthy();
        expect(mockApi.entitlements.list).toHaveBeenCalledTimes(1);

        let land!: (value: object) => void;
        mockApi.entitlements.list.mockReturnValue(new Promise((resolve) => (land = resolve)));
        await goes("inactive", "background", "active");

        expect(mockApi.entitlements.list).toHaveBeenCalledTimes(2);
        await fireEvent.press(bar(view).getByText("Loading…"));
        expect(mockBuy).not.toHaveBeenCalled();

        await act(async () => land(PREMIUM));
        expect(view.queryByTestId("paywall")).toBeNull();
        expect(mockBuy).not.toHaveBeenCalled();
      });

      it("doesn't ask after a sheet over the app: inactive, then active", async () => {
        mockApi.entitlements.list.mockResolvedValue(NOTHING);
        const view = await openPaywall();

        await goes("inactive", "active");

        expect(mockApi.entitlements.list).toHaveBeenCalledTimes(1);
        expect(bar(view).getByText("Unlock Premium")).toBeTruthy();
      });

      it("doesn't ask once the page is shut", async () => {
        mockApi.entitlements.list.mockResolvedValue(NOTHING);
        const view = await openPaywall();
        await fireEvent.press(view.getByText("Not Now"));
        expect(view.queryByTestId("paywall")).toBeNull();

        await goes("inactive", "background", "active");

        expect(mockApi.entitlements.list).toHaveBeenCalledTimes(1);
      });
    });

    it("asks once each time it opens, not at every draw", async () => {
      mockApi.entitlements.list.mockResolvedValue(NOTHING);
      const view = await openPaywall();
      expect(mockApi.entitlements.list).toHaveBeenCalledTimes(1);

      await view.rerender(sheet());
      await view.rerender(sheet());
      expect(mockApi.entitlements.list).toHaveBeenCalledTimes(1);

      await fireEvent.press(view.getByText("Not Now"));
      await fireEvent.press(view.getByText(locked.label));
      expect(view.getByTestId("paywall")).toBeTruthy();
      expect(mockApi.entitlements.list).toHaveBeenCalledTimes(2);
    });
  });
});

describe("creating a blank trip", () => {
  it("defaults to three days and a fallback title", async () => {
    const view = await openModal();
    expect(view.getByText("3 days")).toBeTruthy();

    await fireEvent.press(view.getByText("Create Trip"));

    await waitFor(() => expect(mockTrips.saveItinerary).toHaveBeenCalled());
    const payload = mockTrips.saveItinerary.mock.calls[0][0];
    expect(payload.title).toBe("South Island Trip");
    expect(payload.days).toHaveLength(3);
  });

  // A South Island trip can run weeks. 60 days is what the api takes.
  it("lets a trip run up to 60 days, and no further", async () => {
    const view = await openModal();

    for (let i = 0; i < 60; i++) await fireEvent.press(view.getByLabelText("More days"));

    expect(view.getByText("60 days")).toBeTruthy();
  });

  it("goes down to one day, and no further", async () => {
    const view = await openModal();

    for (let i = 0; i < 3; i++) await fireEvent.press(view.getByLabelText("Fewer days"));

    expect(view.getByText("1 day")).toBeTruthy();
  });

  it("uses the name that was typed", async () => {
    const view = await openModal();

    await fireEvent.changeText(view.getByPlaceholderText("Optional. Defaults to South Island Trip"), "  Hot Pools Weekend  ");
    await fireEvent.press(view.getByText("Create Trip"));

    await waitFor(() => expect(mockTrips.saveItinerary.mock.calls[0][0].title).toBe("Hot Pools Weekend"));
  });

  it("spans the trip's end date across the chosen number of days", async () => {
    const view = await openModal();

    await fireEvent.press(view.getByText("Create Trip"));

    await waitFor(() => expect(mockTrips.saveItinerary).toHaveBeenCalled());
    const { startDate, endDate, days } = mockTrips.saveItinerary.mock.calls[0][0];
    expect(days[0].date).toBe(startDate);
    expect(days[days.length - 1].date).toBe(endDate);
  });

  it("hands the new trip's id back and closes", async () => {
    const view = await openModal();

    await fireEvent.press(view.getByText("Create Trip"));

    await waitFor(() => expect(props.onCreated).toHaveBeenCalledWith("trip-new"));
    expect(props.onClose).toHaveBeenCalled();
  });
});

describe("analytics", () => {
  it("a trip by hand logs trip_created once", async () => {
    const view = await openModal();
    await fireEvent.press(view.getByText("Create Trip"));
    await waitFor(() => expect(props.onCreated).toHaveBeenCalled());
    expect(logEvent).toHaveBeenCalledTimes(1);
    expect(logEvent).toHaveBeenCalledWith("trip_created");
  });

  it("a suggested trip logs suggested_trip_picked with its town and days, not trip_created", async () => {
    const template = ITINERARY_TEMPLATES[0];
    const view = await openModal({ showTemplateOption: true });
    await fireEvent.press(view.getByText(areaName(template.start)));
    await fireEvent.press(view.getByText("Blank"));
    await fireEvent.press(view.getByText(template.label));
    await fireEvent.press(view.getByText("Create Trip"));
    await waitFor(() => expect(props.onCreated).toHaveBeenCalled());
    expect(logEvent).toHaveBeenCalledTimes(1);
    expect(logEvent).toHaveBeenCalledWith("suggested_trip_picked", { start_town: template.start, days: template.days.length });
  });

  it("a failed save logs nothing", async () => {
    mockTrips.saveItinerary = jest.fn().mockRejectedValue(new Error("x"));
    const view = await openModal();
    await fireEvent.press(view.getByText("Create Trip"));
    await waitFor(() => expect(view.getByText("Failed to create trip. Try again.")).toBeTruthy());
    expect(logEvent).not.toHaveBeenCalled();
  });
});

describe("creating from a template", () => {
  it.each(ITINERARY_TEMPLATES.map((t) => [t.key, t] as const))(
    "%s: takes its length and its stops from the template, not the stepper",
    async (_key, template) => {
      const view = await openModal({ showTemplateOption: true });

      await fireEvent.press(view.getByText(areaName(template.start)));
      await fireEvent.press(view.getByText("Blank"));
      await fireEvent.press(view.getByText(template.label));
      await fireEvent.press(view.getByText("Create Trip"));

      await waitFor(() => expect(mockTrips.saveItinerary).toHaveBeenCalled());
      const payload = mockTrips.saveItinerary.mock.calls[0][0];
      expect(payload.days).toHaveLength(template.days.length);
      payload.days.forEach((day: any, i: number) => {
        expect(day.items.map((item: any) => item.siteName)).toEqual(template.days[i].items.map((item) => item.siteName));
      });
    },
  );

  // The first step picks the town; the list then holds only that town's trips.
  it("lists only the trips from the chosen town", async () => {
    const view = await openModal({ showTemplateOption: true });

    await fireEvent.press(view.getByText("Picton"));
    await fireEvent.press(view.getByText("Blank"));

    // Names repeat across towns ("South Island in 10 Days"), so count each name's rows.
    const picton = ITINERARY_TEMPLATES.filter((t) => t.start === "picton");
    for (const t of ITINERARY_TEMPLATES) {
      expect(view.queryAllByText(t.label)).toHaveLength(picton.filter((p) => p.label === t.label).length);
    }
  });

  it("goes back to Blank when the town changes", async () => {
    const view = await openModal({ showTemplateOption: true });

    await fireEvent.press(view.getByText("Blank"));
    await fireEvent.press(view.getByText(freeTemplate.label));
    await fireEvent.press(view.getByText("Queenstown"));

    expect(view.getByText("Blank")).toBeTruthy();
    expect(view.queryByText(freeTemplate.label)).toBeNull();
  });

  it("shows the chosen trip's description under the picker", async () => {
    const view = await openModal({ showTemplateOption: true });

    await fireEvent.press(view.getByText("Blank"));
    await fireEvent.press(view.getByText(freeTemplate.label));

    expect(view.getByText(freeTemplate.description)).toBeTruthy();
  });

  it("gives every copied stop a time and duration label", async () => {
    const view = await openModal({ showTemplateOption: true });

    await fireEvent.press(view.getByText("Blank"));
    await fireEvent.press(view.getByText(freeTemplate.label));
    await fireEvent.press(view.getByText("Create Trip"));

    await waitFor(() => expect(mockTrips.saveItinerary).toHaveBeenCalled());
    const item = mockTrips.saveItinerary.mock.calls[0][0].days[0].items[0];
    expect(item.timeLabel).toBe("9:00 AM");
    expect(item.durationLabel).toBe("2 Hours");
    expect(item.id).toContain("item_");
  });
});

describe("overlapping dates", () => {
  it("names the trip it would clash with, before asking the server", async () => {
    const today = new Date();
    const iso = (d: Date) => d.toISOString().slice(0, 10);
    const wide = new Date(today);
    wide.setDate(wide.getDate() + 30);
    mockTrips.itineraries = [{ id: "t1", title: "Existing Trip", startDate: iso(today), endDate: iso(wide), days: [] }];
    const view = await openModal();

    await fireEvent.press(view.getByText("Create Trip"));

    await waitFor(() =>
      expect(view.getByText('Dates overlap with "Existing Trip". Choose different dates.')).toBeTruthy(),
    );
    expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
  });

  // Start a New Trip saves over the open trip, so its own dates are no clash.
  it("saves over the trip it replaces, whose dates don't count", async () => {
    const today = new Date();
    const iso = (d: Date) => d.toISOString().slice(0, 10);
    const wide = new Date(today);
    wide.setDate(wide.getDate() + 30);
    mockTrips.itineraries = [{ id: "t1", title: "Existing Trip", startDate: iso(today), endDate: iso(wide), days: [] }];
    mockTrips.saveItinerary = jest.fn().mockResolvedValue(undefined);
    const view = await openModal({ replaceId: "t1" });

    await fireEvent.press(view.getByText("Create Trip"));

    await waitFor(() => expect(props.onCreated).toHaveBeenCalledWith("t1"));
    expect(mockTrips.saveItinerary).toHaveBeenCalledWith(expect.objectContaining({ id: "t1" }));
  });

  // A trip from the trip quiz records the town it starts from. A trip saved over it here has none, so its own
  // day 1 isn't timed from that town: the start goes with the trip it belonged to.
  it("clears the start town of the trip it replaces, and a new trip has none to send", async () => {
    mockTrips.itineraries = [{ id: "t1", title: "Quiz Trip", startDate: "2020-01-01", endDate: "2020-01-02", days: [], startArea: "christchurch" }];
    const replace = await openModal({ replaceId: "t1" });
    await fireEvent.press(replace.getByText("Create Trip"));
    await waitFor(() => expect(mockTrips.saveItinerary).toHaveBeenCalledTimes(1));
    expect(mockTrips.saveItinerary.mock.calls[0][0]).toMatchObject({ id: "t1", startArea: null });
    await replace.unmount();

    const fresh = await openModal();
    await fireEvent.press(fresh.getByText("Create Trip"));
    await waitFor(() => expect(mockTrips.saveItinerary).toHaveBeenCalledTimes(2));
    expect(mockTrips.saveItinerary.mock.calls[1][0]).not.toHaveProperty("startArea");
  });

  // The trip's screen, if it holds an edit of the trip replaced, drops it only on this mark (lib/tripReplaced).
  it("marks the trip it replaces as saved over, once the save has landed, and not when it failed", async () => {
    const { useReplaced } = require("@/lib/tripReplaced");
    const { renderHook } = require("@testing-library/react-native");
    const mark = await renderHook(() => useReplaced("t1"));
    mockTrips.itineraries = [{ id: "t1", title: "Quiz Trip", startDate: "2020-01-01", endDate: "2020-01-02", days: [] }];
    mockTrips.saveItinerary = jest.fn().mockRejectedValueOnce(new Error("no signal")).mockResolvedValueOnce("t1");
    const view = await openModal({ replaceId: "t1" });
    const before = mark.result.current;

    await fireEvent.press(view.getByText("Create Trip"));
    await waitFor(() => expect(mockTrips.saveItinerary).toHaveBeenCalledTimes(1));
    expect(mark.result.current).toBe(before);

    await fireEvent.press(view.getByText("Create Trip"));
    await waitFor(() => expect(mark.result.current).toBe(before + 1));
  });

  it("explains the server's own overlap rejection", async () => {
    mockTrips.saveItinerary = jest.fn().mockRejectedValue(new ApiError(409, "overlap"));
    const view = await openModal();

    await fireEvent.press(view.getByText("Create Trip"));

    await waitFor(() =>
      expect(view.getByText("Those dates overlap another trip. Pick different dates.")).toBeTruthy(),
    );
    expect(props.onCreated).not.toHaveBeenCalled();
  });

  it("falls back to a plain failure for any other error", async () => {
    mockTrips.saveItinerary = jest.fn().mockRejectedValue(new ApiError(500, "boom"));
    const view = await openModal();

    await fireEvent.press(view.getByText("Create Trip"));

    await waitFor(() => expect(view.getByText("Failed to create trip. Try again.")).toBeTruthy());
  });
});

describe("offline", () => {
  it("says why the button can't be used rather than spinning until reconnect", async () => {
    mockNet.isConnected = false;
    const view = await openModal();

    expect(view.getByText("Reconnect to Create Trip")).toBeTruthy();
    await fireEvent.press(view.getByText("Reconnect to Create Trip"));
    expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
  });
});

// Editing a trip (the trip menu's Edit Trip): the same sheet, opened on the trip as it is.
describe("editing a trip", () => {
  const stop = (id: string) => ({ id, siteId: "s", siteName: "S", slotIndex: 2, durationSlots: 2, timeLabel: "", durationLabel: "" });
  const trip = {
    id: "trip-1",
    title: "Coast Trip",
    startDate: "2027-03-01",
    endDate: "2027-03-03",
    days: [
      { id: "d1", date: "2027-03-01", items: [stop("a")] },
      { id: "d2", date: "2027-03-02", items: [stop("b"), stop("c")] },
      { id: "d3", date: "2027-03-03", items: [stop("d")] },
    ],
  };
  const openEdit = () => openModal({ trip, showTemplateOption: true });

  beforeEach(() => {
    mockTrips.itineraries = [trip];
  });

  it("Edit Trip without premium: the day stepper is disabled; name and start date change", async () => {
    const view = await openModal({ trip, locked: true });

    await fireEvent.press(view.getByLabelText("More days"));
    expect(view.getByText("3 days")).toBeTruthy();
    await fireEvent.press(view.getByLabelText("Fewer days"));
    expect(view.getByText("3 days")).toBeTruthy();

    await fireEvent.changeText(view.getByDisplayValue("Coast Trip"), "Renamed");
    // The start date: open the calendar and tap a day (through the Day cell the sheet gives the picker).
    await fireEvent.press(view.getByText(/1 Mar 2027/));
    await fireEvent.press(view.getByText("Pick 10 March"));
    await fireEvent.press(view.getByText("Save Changes"));

    await waitFor(() => expect(mockTrips.saveItinerary).toHaveBeenCalled());
    expect(mockTrips.saveItinerary.mock.calls[0][0]).toMatchObject({ id: "trip-1", title: "Renamed", startDate: "2027-03-10", endDate: "2027-03-12" });
    expect(view.queryByText("Unlock Premium to start a blank trip")).toBeNull();
  });

  // After 1.7: the form is kept when the lock changes while it's open, so a count of days changed before a lock came
  // on (a refund landing on a refetch) is still there, greyed. It isn't saved: the save says why, in the banner's words.
  it("Edit Trip that locks while open won't save the days changed before it locked", async () => {
    const view = await openModal({ trip });
    await fireEvent.press(view.getByLabelText("More days"));
    expect(view.getByText("4 days")).toBeTruthy();

    await view.rerender(<CreateItineraryModal visible {...props} {...({ trip, locked: true } as any)} />);
    expect(view.getByText("4 days")).toBeTruthy();
    await fireEvent.press(view.getByText("Save Changes"));

    // the line by the button, the banner's words over the form
    expect(view.getAllByText("Unlock Premium to change the number of days")).toHaveLength(2);
    expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
  });

  // Locked because purchases can't be checked: they may own it, so the save says that, as the banner does, and never
  // offers to unlock.
  it("Edit Trip whose purchases can't be checked while open won't save the days changed, and says why", async () => {
    const view = await openModal({ trip });
    await fireEvent.press(view.getByLabelText("More days"));

    mockGate.unknown = true;
    await view.rerender(<CreateItineraryModal visible {...props} {...({ trip, locked: true } as any)} />);
    await fireEvent.press(view.getByText("Save Changes"));

    // the line by the button, the banner's words over the form
    expect(view.getAllByText("Can’t check your purchases right now")).toHaveLength(2);
    expect(view.queryByText("Unlock Premium to change the number of days")).toBeNull();
    expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
  });

  it("Edit Trip can't check purchases: says so with a retry, never offers to unlock", async () => {
    mockGate.unknown = true;
    const view = await openModal({ trip, locked: true });

    expect(view.queryByText("Unlock Premium to change the number of days")).toBeNull();
    await fireEvent.press(view.getByText("Can’t check your purchases right now"));
    expect(mockGate.recheck).toHaveBeenCalledTimes(1);
    expect(view.getByText("Try Again")).toBeTruthy();
  });

  // Retry asks again, and with no answer saved the gate says loading, not unknown, until the answer comes (the trip view
  // keeps the sheet up through that). The banner and a refused save keep saying can't check, never the Premium words.
  it("Edit Trip keeps saying can't check through Retry's reload, in the banner and at a refused save", async () => {
    const view = await openModal({ trip });
    await fireEvent.press(view.getByLabelText("More days"));
    mockGate.unknown = true;
    await view.rerender(<CreateItineraryModal visible {...props} {...({ trip, locked: true } as any)} />);
    await fireEvent.press(view.getByText("Try Again"));
    expect(mockGate.recheck).toHaveBeenCalledTimes(1);

    Object.assign(mockGate, { unknown: false, loading: true });
    await view.rerender(<CreateItineraryModal visible {...props} {...({ trip, locked: true } as any)} />);
    expect(view.getByText("Try Again")).toBeTruthy();
    await fireEvent.press(view.getByText("Save Changes"));

    // the line by the button, the banner's words over the form
    expect(view.getAllByText("Can’t check your purchases right now")).toHaveLength(2);
    expect(view.queryByText("Unlock Premium to change the number of days")).toBeNull();
    expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
  });

  it("opens on the trip as it is, with no template picker", async () => {
    const view = await openEdit();

    expect(view.getByText("Edit Trip")).toBeTruthy();
    expect(view.getByDisplayValue("Coast Trip")).toBeTruthy();
    expect(view.getByText("3 days")).toBeTruthy();
    expect(view.queryByText("Suggested Trip")).toBeNull();
    expect(view.getByText("Save Changes")).toBeTruthy();
  });

  it("saves the same trip, its days keeping their ids and places", async () => {
    const view = await openEdit();

    await fireEvent.press(view.getByLabelText("More days"));
    await fireEvent.press(view.getByText("Save Changes"));

    await waitFor(() => expect(mockTrips.saveItinerary).toHaveBeenCalled());
    const payload = mockTrips.saveItinerary.mock.calls[0][0];
    expect(payload).toMatchObject({ id: "trip-1", title: "Coast Trip", startDate: "2027-03-01", endDate: "2027-03-04" });
    expect(payload.days.map((d: any) => d.id)).toEqual(["d1", "d2", "d3", "day_uuid-fixed"]);
    expect(payload.days[1].items).toHaveLength(2);
    expect(props.onCreated).toHaveBeenCalledWith("trip-1");
    expect(logEvent).not.toHaveBeenCalled(); // an edit is not a new trip
    // and says it starts from no town: a save with a name and days that left it out would clear it (the api)
    expect(payload).toHaveProperty("startArea", null);
  });

  // A trip from the trip quiz records the town it starts from. Editing it keeps that, said again with the edit.
  it("keeps the town a trip starts from", async () => {
    const fromQuiz = { ...trip, startArea: "christchurch" };
    mockTrips.itineraries = [fromQuiz];
    const view = await openModal({ trip: fromQuiz, showTemplateOption: true });

    await fireEvent.press(view.getByText("Save Changes"));

    await waitFor(() => expect(mockTrips.saveItinerary).toHaveBeenCalled());
    expect(mockTrips.saveItinerary.mock.calls[0][0]).toMatchObject({ id: "trip-1", startArea: "christchurch" });
  });

  it("asks before shortening it past days that hold places, and saves only on yes", async () => {
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const view = await openEdit();

    await fireEvent.press(view.getByLabelText("Fewer days"));
    await fireEvent.press(view.getByLabelText("Fewer days"));
    await fireEvent.press(view.getByText("Save Changes"));

    expect(alertSpy).toHaveBeenCalledWith(
      "Shorten the Trip?",
      "Day 2 and Day 3 have 3 places. Shorten the trip and remove them?",
      expect.any(Array),
    );
    expect(mockTrips.saveItinerary).not.toHaveBeenCalled();

    const buttons = alertSpy.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    await buttons.find((b) => b.text === "Remove Places")!.onPress!();

    await waitFor(() => expect(mockTrips.saveItinerary).toHaveBeenCalled());
    expect(mockTrips.saveItinerary.mock.calls[0][0].days.map((d: any) => d.id)).toEqual(["d1"]);
    alertSpy.mockRestore();
  });

  it("names only the dropped days that hold places", async () => {
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const quiet = { ...trip, days: [trip.days[0], { ...trip.days[1], items: [] }, trip.days[2]] };
    mockTrips.itineraries = [quiet];
    const view = await openModal({ trip: quiet });

    await fireEvent.press(view.getByLabelText("Fewer days"));
    await fireEvent.press(view.getByLabelText("Fewer days"));
    await fireEvent.press(view.getByText("Save Changes"));

    expect(alertSpy).toHaveBeenCalledWith(
      "Shorten the Trip?",
      "Day 3 has 1 place. Shorten the trip and remove it?",
      expect.any(Array),
    );
    alertSpy.mockRestore();
  });

  it("refuses dates that run into another trip, but not into itself", async () => {
    mockTrips.itineraries = [trip, { id: "trip-2", title: "Wine Weekend", startDate: "2027-03-04", endDate: "2027-03-05" }];
    const view = await openEdit();

    await fireEvent.press(view.getByLabelText("More days"));
    await fireEvent.press(view.getByText("Save Changes"));

    await waitFor(() => expect(view.getByText('Dates overlap with "Wine Weekend". Choose different dates.')).toBeTruthy());
    expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
  });
});

it("wide: a centred 520 list card", async () => {
  wide();
  const view = await openModal();
  const title = view.getByText("New Trip");
  expect(styleUp(title, "width")).toBe(520);
  expect(styleUp(title, "maxHeight")).toBe(760);
});

it("wide upright: centred in the window, not 96 from the top", async () => {
  wide();
  const view = await openModal();
  const overlay = StyleSheet.flatten(view.getByTestId("create-sheet").parent!.props.style) as any;
  expect(overlay.justifyContent).toBe("center");
  expect(overlay.paddingTop).toBeUndefined();
});

it("wide, dark: the foot fade ends in the card's colour, not the page's", async () => {
  wide();
  const spy = jest.spyOn(require("react-native"), "useColorScheme").mockReturnValue("dark");
  const view = await openModal();
  const scroll = view.getByTestId("create-scroll");
  await fireEvent(scroll, "layout", { nativeEvent: { layout: { height: 500 } } });
  await fireEvent(scroll, "contentSizeChange", 300, 900);
  const fade = view.getByTestId("create-sheet-fade");
  expect(fade.props.colors).toEqual(["#0E2A2E00", "#0E2A2E"]);
  spy.mockRestore();
});

it("wide: the fade shows only while the list runs on, above the button's end", async () => {
  wide();
  const view = await openModal();
  const scroll = view.getByTestId("create-scroll");
  // Fits: no fade, so nothing lies over the button.
  await fireEvent(scroll, "layout", { nativeEvent: { layout: { height: 500 } } });
  await fireEvent(scroll, "contentSizeChange", 300, 400);
  expect(view.queryByTestId("create-sheet-fade")).toBeNull();
  // Overflows: the fade shows, at the foot of the scroll area (it hangs up from the slot
  // just above the pinned button; changed in round 3, it used to sit 34 up on the card).
  await fireEvent(scroll, "contentSizeChange", 300, 900);
  const fade = view.getByTestId("create-sheet-fade");
  expect(StyleSheet.flatten(fade.props.style).bottom).toBe(0);
  // Scrolled to the end: gone again.
  await fireEvent.scroll(scroll, { nativeEvent: { contentOffset: { y: 400 } } });
  expect(view.queryByTestId("create-sheet-fade")).toBeNull();
});

const inScroll = (node: any) => {
  for (let n = node.parent; n; n = n.parent) if (n.props?.testID === "create-scroll") return true;
  return false;
};

it("wide, overflowing form: Create is pinned outside the scroll, the fade sits above it", async () => {
  wide();
  const view = await openModal();
  const scroll = view.getByTestId("create-scroll");
  await fireEvent(scroll, "layout", { nativeEvent: { layout: { height: 500 } } });
  await fireEvent(scroll, "contentSizeChange", 300, 900);
  const button = view.getByText("Create Trip");
  expect(inScroll(button)).toBe(false);
  // The fade is in the card before the button, not after it.
  const fade = view.getByTestId("create-sheet-fade");
  const order = JSON.stringify(view.toJSON());
  expect(order.indexOf("create-sheet-fade")).toBeLessThan(order.indexOf("Create Trip"));
  expect(inScroll(fade)).toBe(false);
});

it("phone: Create stays the last thing in the scroll", async () => {
  const view = await openModal();
  expect(inScroll(view.getByText("Create Trip"))).toBe(true);
});
