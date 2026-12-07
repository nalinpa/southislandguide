// The trip editor, rendered both as the /itinerary/[itineraryId] route and inline by the
// Plans tab for a free user's single trip. Tier rules from the matrix in TASKS.md: "Add Day"
// exists only for an entitled user, dragging a stop upsells instead of moving it, deleting
// a day re-dates the rest with no gap, and "Add Day" refuses to grow into another trip.

// The draggable timeline block is a shared component with its own tests. Standing it in on
// top of the shared uiKit mock exposes the callbacks this view passes down, which is what
// these tests drive.
jest.mock("@/lib/uiKit", () => {
  const kit = jest.requireActual("@/test/uiKitMock");
  const React = require("react");
  const { Text, TouchableOpacity, View } = require("react-native");
  return {
    ...kit,
    components: {
      ...kit.components,
      TimelineBlock: ({ item, onDrop, onDragStart, onEdit, onNotePress, wide, plainTime }: any) => {
        // Counts mounts, to tell a remount from a redraw; and keeps the `wide` it was given.
        React.useEffect(() => {
          mockMounts.timeline++;
        }, []);
        mockMounts.wide = wide;
        mockMounts.plainTime = plainTime;
        return React.createElement(
          View,
          null,
          React.createElement(Text, null, item.siteName),
          React.createElement(
            TouchableOpacity,
            { onPress: onDragStart, accessibilityRole: "button" },
            React.createElement(Text, null, "Drag " + item.siteName),
          ),
          React.createElement(
            TouchableOpacity,
            // A drop three slots later than where it sits.
            { onPress: () => onDrop(item.id, (item.slotIndex ?? 0) + 3), accessibilityRole: "button" },
            React.createElement(Text, null, "Drop " + item.siteName),
          ),
          React.createElement(
            TouchableOpacity,
            // A drop at 6:00 PM, far enough down to pass the stops after it.
            { onPress: () => onDrop(item.id, 20), accessibilityRole: "button" },
            React.createElement(Text, null, "Drop late " + item.siteName),
          ),
          React.createElement(
            TouchableOpacity,
            // A drop at 8:00 AM, the top of the day.
            { onPress: () => onDrop(item.id, 0), accessibilityRole: "button" },
            React.createElement(Text, null, "Drop early " + item.siteName),
          ),
          React.createElement(
            TouchableOpacity,
            { onPress: () => onEdit(item), accessibilityRole: "button" },
            React.createElement(Text, null, "Edit " + item.siteName),
          ),
          React.createElement(
            TouchableOpacity,
            { onPress: () => onNotePress(item), accessibilityRole: "button" },
            React.createElement(Text, null, "Note " + item.siteName),
          ),
        );
      },
      TransitBlock: () => null,
    },
  };
});

// The trip list, wrapped to count its mounts (see "keeps the list across the breakpoint").
jest.mock("@/components/itinerary/TripOverview", () => {
  const React = require("react");
  const actual = jest.requireActual("@/components/itinerary/TripOverview");
  return {
    ...actual,
    TripOverview: (props: any) => {
      React.useEffect(() => {
        mockMounts.overview++;
      }, []);
      mockMounts.onDeleteDay = props.onDeleteDay;
      return React.createElement(actual.TripOverview, props);
    },
  };
});

jest.mock("@/components/itinerary/EditItemModal", () => {
  const React = require("react");
  const { Text, TouchableOpacity, View } = require("react-native");
  const press = (label: string, onPress: () => void) =>
    React.createElement(
      TouchableOpacity,
      { key: label, onPress, accessibilityRole: "button" },
      React.createElement(Text, null, label),
    );
  // Stands in for the stop editor's three ways out, and offers the same days the real
  // one does: every day but the open one that isn't marked full. It keeps what it was handed, counts its mounts, and
  // holds a note not yet saved, as the real one does (its own paywall page, A-5: editItemModal.test.tsx).
  return {
    EditItemModal: (props: any) => {
      const { item, moveLocked, moveUnverified, moveChecking, availableDays, currentDayId, onSave, onRemove, onMoveDay, onRecheck } = props;
      mockEditor.props = props;
      React.useEffect(() => {
        mockEditor.mounts++;
      }, []);
      const [draft, setDraft] = React.useState("");
      return item
        ? React.createElement(
            View,
            null,
            // Its "can't check" row retries, as the real one's Retry does; it never buys.
            moveUnverified
              ? press("Edit Modal (can't check)", onRecheck)
              : React.createElement(
                  Text,
                  null,
                  moveChecking ? "Edit Modal (checking)" : moveLocked ? "Edit Modal (move locked)" : "Edit Modal",
                ),
            press("Type a note", () => setDraft("bring cash")),
            React.createElement(Text, null, `Draft: ${draft}`),
            press("Remove stop", () => onRemove(item.id)),
            // Ten hours, with a note; and thirteen, more than a day after a long drive has.
            press("Longer visit", () => onSave(item.id, 20, "bring cash")),
            press("Much longer visit", () => onSave(item.id, 26, "bring cash")),
            ...availableDays
              .filter((d: any) => d.id !== currentDayId && !d.full)
              .map((d: any) => press("Move to " + d.label, () => onMoveDay(item.id, d.id))),
          )
        : null;
    },
  };
});
const mockEditor = { props: {} as any, mounts: 0 };

// Where a trip that starts in Christchurch sets off: the Gardens stand in for the town's hub. A trip records its
// start town only when it came from the trip quiz; no other trip here has one.
jest.mock("@/assets/data/area-hubs.json", () => ({ christchurch: "chc-a" }));
// The area each known place is visited from. "site-1" isn't in the list, so its legs are
// the flat half hour, as every leg was before drive times. Christchurch to Dunedin is
// 9 slots (4.5 hours).
const mockAreas: Record<string, string> = {
  "chc-a": "christchurch",
  "chc-b": "christchurch",
  "dun-a": "dunedin",
  "dun-b": "dunedin",
};
const mockMounts = { onDeleteDay: undefined as unknown, overview: 0, timeline: 0, wide: undefined as boolean | undefined, plainTime: undefined as boolean | undefined };
const mockInsets = { top: 44, bottom: 34, left: 0, right: 0 };
const mockLookup = {
  places: (id: string) => (id in mockAreas ? { area: mockAreas[id] } : undefined),
  // The list itself: what a town's picture on the trip view comes from.
  list: [] as any[],
  ready: true,
  count: 4,
  err: "",
  refresh: jest.fn(),
};
jest.mock("@/lib/hooks/usePlaceLookup", () => ({ usePlaceLookup: () => mockLookup }));
// The trip editor (Edit Trip in the menu) has its own tests; here only what it's handed. It counts its mounts and holds
// a name typed, as the real one keeps what was typed while it's up.
const mockSheet = { mounts: 0 };
jest.mock("@/components/itinerary/CreateItineraryModal", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return {
    CreateItineraryModal: ({ visible, trip, replaceId, showTemplateOption, locked }: any) => {
      const [typed, setTyped] = React.useState("");
      React.useEffect(() => {
        mockSheet.mounts++;
      }, []);
      if (!visible) return null;
      return [
        replaceId
          ? React.createElement(Text, { key: "what" }, `New trip over ${replaceId}${showTemplateOption ? ", with suggested trips" : ""}${locked ? ", locked" : ""}`)
          : React.createElement(Text, { key: "what" }, `Editing ${trip.title}, ${trip.days.length} days${locked ? ", locked" : ""}`),
        React.createElement(Text, { key: "type", onPress: () => setTyped("Coast Loop") }, "Type a trip name"),
        React.createElement(Text, { key: "typed" }, `Name: ${typed}`),
      ];
    },
  };
});
// The calendar export has its own tests (lib/__tests__/tripCalendar.test.ts).
const mockAddTripToCalendar = jest.fn();
jest.mock("@/lib/tripCalendar", () => ({ addTripToCalendar: (...args: any[]) => mockAddTripToCalendar(...args) }));
// How often the trip has mounted its paywall: it stays mounted while the trip's purchases reload (Task 11, open point 2).
// And how often it has been drawn as the page (selling), which counts a draw the screen's last one no longer shows.
// real: one test draws the real paywall, for its held button.
const mockPaywallMounts = { n: 0, selling: 0, real: false, props: {} as any };
jest.mock("@/components/itinerary/PremiumFeatureModal", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return {
    // Pressing it is its buy button.
    PremiumFeatureModal: (props: any) => {
      const { visible, onBuy, onRetry, unverified } = props;
      mockPaywallMounts.props = props;
      React.useEffect(() => {
        mockPaywallMounts.n++;
      }, []);
      if (mockPaywallMounts.real) return React.createElement(jest.requireActual("@/components/itinerary/PremiumFeatureModal").PremiumFeatureModal, props);
      if (visible && !unverified) mockPaywallMounts.selling++;
      return visible ? React.createElement(Text, { onPress: unverified ? onRetry : onBuy }, unverified ? "Premium Modal (can't check)" : "Premium Modal") : null;
    },
  };
});

jest.mock("react-native-safe-area-context", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    SafeAreaView: ({ children, style }: any) => React.createElement(View, { style }, children),
    useSafeAreaInsets: () => mockInsets,
  };
});

jest.mock("expo-crypto", () => ({ randomUUID: () => "fixed" }));
// DriveBlock takes the engine's gesture from @blacksands/components, whose bundle loads moti
// and FlashList (not transformed under Jest) and the map (native). Nothing here uses them.
jest.mock("moti", () => ({ MotiView: require("react-native").View }));
jest.mock("@shopify/flash-list", () => ({ FlashList: require("react-native").View }));
jest.mock("react-native-maps", () => ({}));
jest.mock("@sentry/react-native", () => ({ captureException: jest.fn() }));

const mockSession = { status: "authed", uid: "uid-1" } as any;
jest.mock("@/lib/providers/SessionProvider", () => ({ useSession: () => ({ session: mockSession }) }));

const mockGate = {
  premium: false,
  paidTrips: 0,
  loading: false,
  unknown: false,
  fetching: false,
  failed: false,
  recheck: jest.fn(),
};
jest.mock("@/lib/hooks/useEntitlementGate", () => ({ useEntitlementGate: () => mockGate }));

const mockIap = { requestBuy: jest.fn(), error: null };
jest.mock("@/lib/iap/PurchaseProvider", () => ({ usePurchaseContext: () => mockIap }));

const mockTrips = {
  itineraries: [] as any[],
  loading: false,
  error: null as string | null,
  refetch: jest.fn(),
  saveItinerary: jest.fn(),
  deleteItinerary: jest.fn(),
};
jest.mock("@/lib/hooks/useItineraries", () => ({ useItineraries: () => mockTrips }));

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock("expo-router", () => {
  const React = require("react");
  return {
    get router() {
      return mockRouter;
    },
    useFocusEffect: (cb: any) => React.useEffect(cb, [cb]),
  };
});

import React from "react";
import { Alert, Linking, ScrollView, StyleSheet } from "react-native";
import { act, fireEvent, render, waitFor, within } from "@testing-library/react-native";

import { ItineraryDetailView } from "@/components/itinerary/ItineraryDetailView";
import { PREMIUM_PRODUCT_ID } from "@/lib/constants/commerce";
import { tokens } from "@/lib/ui/tokens";

const makeItem = (over: Record<string, unknown> = {}) => ({
  id: "item-1",
  siteId: "site-1",
  siteName: "Wai-O-Tapu",
  slotIndex: 2,
  durationSlots: 2,
  timeLabel: "9:00 AM",
  durationLabel: "1 Hour",
  ...over,
});

const makeTrip = (over: Record<string, unknown> = {}) => ({
  id: "t1",
  title: "Hot Pools Weekend",
  startDate: "2026-10-01",
  endDate: "2026-10-03",
  days: [
    { id: "day_1", date: "2026-10-01", items: [makeItem()] },
    { id: "day_2", date: "2026-10-02", items: [] },
    { id: "day_3", date: "2026-10-03", items: [] },
  ],
  ...over,
});

let alertSpy: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  mockMounts.overview = 0;
  mockMounts.timeline = 0;
  mockMounts.wide = undefined;
  mockInsets.right = 0;
  mockSession.status = "authed";
  mockGate.premium = false;
  mockGate.loading = false;
  mockGate.unknown = false;
  mockGate.fetching = false;
  mockGate.failed = false;
  mockTrips.itineraries = [makeTrip()];
  mockTrips.loading = false;
  mockTrips.error = null;
  mockTrips.saveItinerary = jest.fn().mockResolvedValue("t1");
  mockTrips.deleteItinerary = jest.fn().mockResolvedValue(undefined);
  mockLookup.ready = true;
  mockLookup.err = "";
  mockLookup.list = [];
  alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});
});

const gardens = (over: Record<string, unknown> = {}) =>
  makeItem({ id: "gardens", siteId: "chc-a", siteName: "Gardens", ...over });
const gondola = (over: Record<string, unknown> = {}) =>
  makeItem({ id: "gondola", siteId: "chc-b", siteName: "Gondola", ...over });
const museum = (over: Record<string, unknown> = {}) =>
  makeItem({ id: "museum", siteId: "dun-a", siteName: "Museum", ...over });
const castle = (over: Record<string, unknown> = {}) =>
  makeItem({ id: "castle", siteId: "dun-b", siteName: "Castle", ...over });

const tripOf = (...days: ReturnType<typeof makeItem>[][]) =>
  makeTrip({ days: days.map((items, i) => ({ id: "day_" + (i + 1), date: "2026-10-0" + (i + 1), items })) });

const entitle = () => {
  mockGate.premium = true;
};

afterEach(() => alertSpy.mockRestore());

// A trip opens on its trip view (one row per day).
const openTripView = (props: Record<string, unknown> = {}) =>
  render(<ItineraryDetailView tripId="t1" {...(props as any)} />);

// Most of this file is about the day timeline, one tap away behind the switch. While the
// trip or its places are still loading there is no switch to press.
const openTrip = async (props: Record<string, unknown> = {}) => {
  const view = await openTripView(props);
  const days = view.queryByText("Days");
  if (days) await fireEvent.press(days);
  return view;
};

// A day tab's delete X is icon-only with no accessibilityLabel, so there is no accessible
// name to query it by. It sits as the last child of the row its text label is in, which is
// what this walks to. (The "..." menu button is labelled "Trip options".)
const iconButtonBesideText = (view: any, label: string, depth = 1) => {
  let node = view.getByText(label);
  for (let i = 0; i < depth; i++) node = node.parent;
  const kids = node.children.filter((c: any) => typeof c !== "string");
  return kids[kids.length - 1];
};

// Pulls the handler out of an Alert.alert confirm, so a test can take the destructive path.
const takeAlertButton = (text: string) => {
  const buttons = alertSpy.mock.calls[0][2] as { text: string; onPress?: () => void }[];
  buttons.find((b) => b.text === text)?.onPress?.();
};

describe("loading and failure", () => {
  it("waits on the trips", async () => {
    mockTrips.loading = true;
    const view = await openTrip();
    expect(view.getByText("Loading your trip…")).toBeTruthy();
  });

  it("waits on entitlements before drawing tier-dependent controls", async () => {
    mockGate.loading = true;
    const view = await openTrip();
    expect(view.getByText("Loading your trip…")).toBeTruthy();
    expect(view.queryByText("Add Day")).toBeNull();
  });

  it("offers a retry when the trip couldn't be loaded", async () => {
    mockTrips.itineraries = [];
    mockTrips.error = "Couldn't load your trips.";
    const view = await openTrip();

    expect(view.getByText("Couldn't load your trip")).toBeTruthy();
    await fireEvent.press(view.getByText("Try Again"));
    expect(mockTrips.refetch).toHaveBeenCalled();
  });

  it("holds a loading state rather than blanking when the trip is gone", async () => {
    mockTrips.itineraries = [];
    const view = await openTrip();
    expect(view.getByText("Loading your trip…")).toBeTruthy();
  });
});

describe("the trip", () => {
  it("shows its days", async () => {
    const view = await openTrip();

    expect(view.getByText("Day 1")).toBeTruthy();
    expect(view.getByText("Day 3")).toBeTruthy();
  });

  // The bar has no title row: on a phone the timeline needs the room. The trip's name,
  // dates and length head the trip view instead, and scroll away with it.
  it("names the trip, with its dates and length, at the top of the trip view", async () => {
    const view = await openTripView();

    expect(view.getByText("Hot Pools Weekend")).toHaveStyle({ color: tokens.colors.text });
    expect(view.getByText("1 Oct — 3 Oct · 3 days")).toBeTruthy();
  });

  // The Trips tab's Build My Trip (1.7, decision 8): above the trip's name, in the trip view.
  it("shows what it's given above the trip's name", async () => {
    const { Text } = require("react-native");
    const view = await openTripView({ header: <Text>Build My Trip</Text> });

    const words = view.getAllByText(/./).map((n: any) => [n.props.children].flat().join(""));
    expect(words.indexOf("Build My Trip")).toBeGreaterThanOrEqual(0);
    expect(words.indexOf("Build My Trip")).toBeLessThan(words.indexOf("Hot Pools Weekend"));
  });

  it("leaves the name off the day timeline", async () => {
    const view = await openTrip();
    expect(view.queryByText("Hot Pools Weekend")).toBeNull();
  });

  it("falls back to a generic name for an unnamed trip", async () => {
    mockTrips.itineraries = [makeTrip({ title: "" })];
    const view = await openTripView();
    expect(view.getByText("My Trip")).toBeTruthy();
  });

  it("puts the trip menu on the switch's row", async () => {
    const view = await openTripView();

    const row = view.getByLabelText("Trip options").parent!;
    expect(within(row).getByText("Trip")).toBeTruthy();
    expect(within(row).getByText("Days")).toBeTruthy();
  });

  // Since the design sweep the day tabs sit on the white page under the bar: the open day
  // is teal, like the selected category on Explore, and the rest one grey.
  it("marks the open day in the selected colour, and only that one", async () => {
    const view = await openTrip();

    expect(view.getByText("Day 1")).toHaveStyle({ color: tokens.colors.selected });
    expect(view.getByText("Day 2")).toHaveStyle({ color: tokens.colors.textMuted });
  });

  it("shows the stops on the day it opens on", async () => {
    const view = await openTrip();
    expect(view.getByText("Wai-O-Tapu")).toBeTruthy();
  });

  // The open day as one Google Maps drive (tester, 2026-11-09).
  it("opens the day's stops as a drive in Google Maps", async () => {
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const lookup = mockLookup.places;
    mockLookup.places = (id: string) => (id === "site-1" ? { area: "rotorua", lat: -38.36, lng: 176.37 } as any : lookup(id));
    const view = await openTrip();

    await fireEvent.press(view.getByText("Drive Day 1 in Google Maps"));

    // After the overseas check (lib/utils/directions.ts), which says no here: no position.
    await waitFor(() =>
      expect(openURL).toHaveBeenCalledWith(expect.stringContaining("https://www.google.com/maps/dir/?api=1&destination=-38.36%2C176.37")),
    );
    mockLookup.places = lookup;
    openURL.mockRestore();
  });

  it("has no Google Maps drive for a day with nowhere to drive to", async () => {
    const view = await openTrip();
    expect(view.queryByText(/in Google Maps/)).toBeNull();
  });

  it("invites the user to go browsing when a day is empty", async () => {
    const view = await openTrip({ jumpToDay: "day_2" });

    await waitFor(() => expect(view.queryAllByText("Nothing here yet").length).toBeGreaterThan(0));
    await fireEvent.press(view.getAllByText("Nothing here yet")[0]);
    expect(mockRouter.push).toHaveBeenCalledWith("/(app)/(tabs)/sites");
  });

  it("opens the day the caller jumped to", async () => {
    const view = await openTrip({ jumpToDay: "day_2", jumpToSlot: "6" });
    await waitFor(() => expect(view.queryByText("Wai-O-Tapu")).toBeNull());
  });
});

describe("tier gating", () => {
  it("withholds Add Day from a user without the guide", async () => {
    const view = await openTrip();
    expect(view.queryByText("Add Day")).toBeNull();
  });

  it("offers Add Day to an entitled user", async () => {
    mockGate.premium = true;
    const view = await openTrip();
    expect(view.getByText("Add Day")).toBeTruthy();
  });

  it("upsells instead of moving a stop when the user can't reorder", async () => {
    const view = await openTrip();

    await fireEvent.press(view.getByText("Drag Wai-O-Tapu"));
    await fireEvent.press(view.getByText("Drop Wai-O-Tapu"));

    await waitFor(() => expect(view.getByText("Premium Modal")).toBeTruthy());
    expect(mockTrips.saveItinerary).not.toHaveBeenCalled();

    await fireEvent.press(view.getByText("Premium Modal"));
    expect(mockIap.requestBuy).toHaveBeenCalledWith(PREMIUM_PRODUCT_ID);
  });

  // Task 11, open point 2: the trip's loading screen while what the account owns reloads (after a purchase, say) keeps the
  // paywall up, the same one: never shut and opened afresh.
  it("keeps the same paywall up while what the account owns reloads", async () => {
    const view = await openTrip();
    await fireEvent.press(view.getByText("Drag Wai-O-Tapu"));
    await fireEvent.press(view.getByText("Drop Wai-O-Tapu"));
    await waitFor(() => expect(view.getByText("Premium Modal")).toBeTruthy());
    const mounts = mockPaywallMounts.n;

    mockGate.loading = true;
    await view.rerender(<ItineraryDetailView tripId="t1" />);
    expect(view.getByText("Loading your trip…")).toBeTruthy();
    expect(view.getByText("Premium Modal")).toBeTruthy();

    mockGate.loading = false;
    await view.rerender(<ItineraryDetailView tripId="t1" />);
    expect(view.getByText("Premium Modal")).toBeTruthy();
    expect(mockPaywallMounts.n).toBe(mounts);
  });

  // Task S: the real paywall through a reload after a known answer (the provider's forgetOwned, after a trip's grant or
  // a restore): its button held, so a tap buys nothing; the answer in and not owned, it's live again.
  it("holds the real paywall's button while a known answer reloads", async () => {
    mockPaywallMounts.real = true;
    Object.assign(mockIap, { prices: {}, purchasingProductId: null, pendingProductId: null });
    try {
      const view = await openTrip();
      await fireEvent.press(view.getByText("Drag Wai-O-Tapu"));
      await fireEvent.press(view.getByText("Drop Wai-O-Tapu"));
      await waitFor(() => expect(view.getByText("Unlock Premium")).toBeTruthy());

      mockGate.loading = true;
      await view.rerender(<ItineraryDetailView tripId="t1" />);
      expect(view.getByText("Loading your trip…")).toBeTruthy();
      expect(view.queryByText("Unlock Premium")).toBeNull();
      const held = within(view.getByTestId("paywall-bar")).getByRole("button", { name: "Loading…" });
      expect(held.props.accessibilityState).toMatchObject({ disabled: true });
      await fireEvent.press(held);
      expect(mockIap.requestBuy).not.toHaveBeenCalled();

      mockGate.loading = false;
      await view.rerender(<ItineraryDetailView tripId="t1" />);
      await fireEvent.press(view.getByText("Unlock Premium"));
      expect(mockIap.requestBuy).toHaveBeenCalledWith(PREMIUM_PRODUCT_ID);
    } finally {
      mockPaywallMounts.real = false;
    }
  });

  it("moves the stop for an entitled user, with no upsell", async () => {
    mockGate.premium = true;
    const view = await openTrip();

    await fireEvent.press(view.getByText("Drag Wai-O-Tapu"));
    await fireEvent.press(view.getByText("Drop Wai-O-Tapu"));

    expect(view.queryByText("Premium Modal")).toBeNull();
  });

  it("asks to check again, not to buy, when purchases can't be checked (paywall and stop editor)", async () => {
    mockGate.unknown = true;
    const view = await openTrip();

    await fireEvent.press(view.getByText("Drag Wai-O-Tapu"));
    await fireEvent.press(view.getByText("Drop Wai-O-Tapu"));
    await waitFor(() => expect(view.getByText("Premium Modal (can't check)")).toBeTruthy());
    expect(view.queryByText("Premium Modal")).toBeNull();
    await fireEvent.press(view.getByText("Premium Modal (can't check)"));
    expect(mockGate.recheck).toHaveBeenCalledTimes(1);

    await fireEvent.press(view.getByText("Edit Wai-O-Tapu"));
    await fireEvent.press(view.getByText("Edit Modal (can't check)"));
    expect(mockGate.recheck).toHaveBeenCalledTimes(2);
    expect(mockIap.requestBuy).not.toHaveBeenCalled();
  });

  // Try Again asks again, and with no answer saved the gate says loading, not unknown, until the answer comes: the
  // paywall stays the can't check card through that reload, never the page with its Buy button.
  it("keeps the paywall can't check, never selling, while Try Again's answer reloads", async () => {
    mockGate.unknown = true;
    const view = await openTrip();
    await fireEvent.press(view.getByText("Drag Wai-O-Tapu"));
    await fireEvent.press(view.getByText("Drop Wai-O-Tapu"));
    await waitFor(() => expect(view.getByText("Premium Modal (can't check)")).toBeTruthy());
    await fireEvent.press(view.getByText("Premium Modal (can't check)"));
    expect(mockGate.recheck).toHaveBeenCalledTimes(1);

    Object.assign(mockGate, { unknown: false, loading: true });
    await view.rerender(<ItineraryDetailView tripId="t1" />);
    expect(view.getByText("Loading your trip…")).toBeTruthy();
    expect(view.getByText("Premium Modal (can't check)")).toBeTruthy();
    expect(view.queryByText("Premium Modal")).toBeNull();

    mockGate.loading = false;
    await view.rerender(<ItineraryDetailView tripId="t1" />);
    expect(view.getByText("Premium Modal")).toBeTruthy();
    expect(mockIap.requestBuy).not.toHaveBeenCalled();
  });

  // The answer is Premium: the paywall shuts as it comes, never drawn as the page first (a Buy button for one draw).
  it("never draws the paywall as the page when Try Again's answer is Premium", async () => {
    mockGate.unknown = true;
    const view = await openTrip();
    await fireEvent.press(view.getByText("Drag Wai-O-Tapu"));
    await fireEvent.press(view.getByText("Drop Wai-O-Tapu"));
    await waitFor(() => expect(view.getByText("Premium Modal (can't check)")).toBeTruthy());
    await fireEvent.press(view.getByText("Premium Modal (can't check)"));
    Object.assign(mockGate, { unknown: false, loading: true });
    await view.rerender(<ItineraryDetailView tripId="t1" />);
    const selling = mockPaywallMounts.selling;

    Object.assign(mockGate, { loading: false, premium: true });
    await view.rerender(<ItineraryDetailView tripId="t1" />);
    expect(mockPaywallMounts.selling).toBe(selling);
    expect(view.queryByText(/Premium Modal/)).toBeNull();
  });

  // A-5: the editor's rows open its own paywall page, whose button is the only one that buys (editItemModal.test.tsx);
  // the trip hands it no way to buy of its own.
  it("passes the move lock down to the stop editor, and no way to buy", async () => {
    const view = await openTrip();

    await fireEvent.press(view.getByText("Edit Wai-O-Tapu"));

    expect(view.getByText("Edit Modal (move locked)")).toBeTruthy();
    expect(mockEditor.props).toMatchObject({ moveLocked: true, moveUnverified: false, moveChecking: false });
    expect(Object.keys(mockEditor.props).filter((k) => /buy|unlock/i.test(k))).toEqual([]);
    expect(mockIap.requestBuy).not.toHaveBeenCalled();
  });

  // Final review I1: the answer held may miss Premium bought on the website since. A check on its way holds every Buy,
  // the trip's paywall's and the stop editor's; one that failed is "can't check" on both.
  it.each([
    ["a check is on its way", { fetching: true }, { checking: true, unverified: false }],
    ["the last check failed", { failed: true }, { checking: false, unverified: true }],
  ])("hands the paywall and the stop editor what the account owns when %s", async (_n, gate, page) => {
    Object.assign(mockGate, gate);
    const view = await openTrip();
    await fireEvent.press(view.getByText("Edit Wai-O-Tapu"));

    expect(mockPaywallMounts.props).toMatchObject(page);
    expect(mockEditor.props).toMatchObject({ moveChecking: page.checking, moveUnverified: page.unverified });
  });

  // Part A point 2: the editor's Retry asks for what the account owns again, and with no answer saved that is the
  // trip's loading screen. The editor stays up through it, the same one, with the edits not yet saved.
  it("keeps the stop editor up, with its edits, while what the account owns reloads", async () => {
    mockGate.unknown = true;
    const view = await openTrip();
    await fireEvent.press(view.getByText("Edit Wai-O-Tapu"));
    await fireEvent.press(view.getByText("Type a note"));
    await fireEvent.press(view.getByText("Edit Modal (can't check)"));
    expect(mockGate.recheck).toHaveBeenCalledTimes(1);
    const mounts = mockEditor.mounts;

    Object.assign(mockGate, { unknown: false, loading: true });
    await view.rerender(<ItineraryDetailView tripId="t1" />);
    expect(view.getByText("Loading your trip…")).toBeTruthy();
    // Still can't check through that reload, so its own paywall card can't turn to the page (useCantCheck); its rows wait.
    expect(mockEditor.props).toMatchObject({ moveUnverified: true, moveChecking: true });
    expect(view.getByText("Draft: bring cash")).toBeTruthy();

    mockGate.loading = false;
    await view.rerender(<ItineraryDetailView tripId="t1" />);
    expect(view.getByText("Edit Modal (move locked)")).toBeTruthy();
    expect(view.getByText("Draft: bring cash")).toBeTruthy();
    expect(mockEditor.mounts).toBe(mounts);
    expect(mockIap.requestBuy).not.toHaveBeenCalled();
  });

  it("unlocks the editor's move row for an entitled user", async () => {
    mockGate.premium = true;
    const view = await openTrip();

    await fireEvent.press(view.getByText("Edit Wai-O-Tapu"));

    expect(view.getByText("Edit Modal")).toBeTruthy();
  });
});

describe("adding a day", () => {
  beforeEach(() => {
    mockGate.premium = true;
  });

  it("appends a day the day after the last one and extends the trip", async () => {
    const view = await openTrip();

    await fireEvent.press(view.getByText("Add Day"));

    await waitFor(() => expect(mockTrips.saveItinerary).toHaveBeenCalled());
    const payload = mockTrips.saveItinerary.mock.calls[0][0];
    expect(payload.days).toHaveLength(4);
    expect(payload.days[3].date).toBe("2026-10-04");
    expect(payload.endDate).toBe("2026-10-04");
  });

  it("refuses to grow into another trip's dates", async () => {
    mockTrips.itineraries = [
      makeTrip(),
      { id: "t2", title: "Taupo Leg", startDate: "2026-10-04", endDate: "2026-10-06", days: [] },
    ];
    const view = await openTrip();

    await fireEvent.press(view.getByText("Add Day"));

    expect(alertSpy).toHaveBeenCalledWith("Dates overlap", expect.stringContaining("Taupo Leg"));
    expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
  });
});

describe("deleting a day", () => {
  beforeEach(() => {
    mockGate.premium = true;
  });

  // Changing a trip needs premium: the X is left out, as Add Day is, so nothing is deleted or saved.
  it.each([
    ["without premium", { premium: false, unknown: false }],
    ["while purchases can't be checked", { premium: false, unknown: true }],
  ])("has no Delete Day %s, on the day tab or in the trip view", async (_label, gate) => {
    Object.assign(mockGate, gate);
    const view = await openTrip({ jumpToDay: "day_2" });

    await waitFor(() => expect(view.getByText("Day 2")).toBeTruthy());
    expect(view.queryByLabelText(/^Delete Day/)).toBeNull();
    expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
    await view.unmount();

    require("@blacksands/ui").__setWide(true, { width: 669, height: 951 });
    await openTrip();
    expect(mockMounts.onDeleteDay).toBeUndefined();
    require("@blacksands/ui").__setWide(false);
  });

  it("has it with premium, in the trip view too", async () => {
    require("@blacksands/ui").__setWide(true, { width: 669, height: 951 });
    await openTrip();
    expect(typeof mockMounts.onDeleteDay).toBe("function");
    require("@blacksands/ui").__setWide(false);
  });

  it("confirms first", async () => {
    const view = await openTrip({ jumpToDay: "day_2" });

    await waitFor(() => expect(view.getByText("Day 2")).toBeTruthy());
    await fireEvent.press(iconButtonBesideText(view, "Day 2", 2));

    expect(alertSpy).toHaveBeenCalledWith("Delete Day", expect.stringContaining("items on it will be lost"), expect.any(Array));
    expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
  });

  it("re-dates the remaining days so the trip has no gap", async () => {
    const view = await openTrip({ jumpToDay: "day_2" });

    await waitFor(() => expect(view.getByText("Day 2")).toBeTruthy());
    await fireEvent.press(iconButtonBesideText(view, "Day 2", 2));
    takeAlertButton("Delete");

    await waitFor(() => expect(mockTrips.saveItinerary).toHaveBeenCalled());
    const payload = mockTrips.saveItinerary.mock.calls[0][0];
    expect(payload.days.map((d: any) => d.date)).toEqual(["2026-10-01", "2026-10-02"]);
    expect(payload.endDate).toBe("2026-10-02");
  });

  // It used to be the one day that couldn't go. Arriving a day later means the trip
  // starts a day later: the other days keep their dates.
  it("deletes the first day too, starting the trip a day later", async () => {
    const view = await openTrip();

    await waitFor(() => expect(view.getByText("Day 1")).toBeTruthy());
    await fireEvent.press(iconButtonBesideText(view, "Day 1", 2));
    takeAlertButton("Delete");

    await waitFor(() => expect(mockTrips.saveItinerary).toHaveBeenCalled());
    const payload = mockTrips.saveItinerary.mock.calls[0][0];
    expect(payload.days.map((d: any) => [d.id, d.date])).toEqual([
      ["day_2", "2026-10-02"],
      ["day_3", "2026-10-03"],
    ]);
    expect(payload.startDate).toBe("2026-10-02");
    expect(payload.endDate).toBe("2026-10-03");
  });
});

describe("the trip menu", () => {
  it("opens from the header", async () => {
    const view = await openTrip();

    await fireEvent.press(view.getByLabelText("Trip options"));

    expect(view.getByText("Delete Trip")).toBeTruthy();
  });

  const rowTexts = (view: any) =>
    within(view.getByTestId("trip-menu-card"))
      .getAllByRole("button")
      .map((b: any) => within(b).getByText(/./).props.children);

  it("lists Edit Trip, Start a New Trip, Build a New Trip, Add to Calendar, Delete Trip, in that order", async () => {
    const view = await openTrip();
    await fireEvent.press(view.getByLabelText("Trip options"));

    expect(rowTexts(view)).toEqual(["Edit Trip", "Start a New Trip", "Build a New Trip", "Add to Calendar", "Delete Trip"]);
  });

  it("puts Switch Trip after Build a New Trip when there are two trips", async () => {
    mockTrips.itineraries = [makeTrip(), { ...makeTrip(), id: "t2", title: "Taupo Leg" }];
    const view = await openTrip();
    await fireEvent.press(view.getByLabelText("Trip options"));

    expect(rowTexts(view)).toEqual(["Edit Trip", "Start a New Trip", "Build a New Trip", "Switch Trip", "Add to Calendar", "Delete Trip"]);
  });

  // The trip quiz for someone who has a trip (owner, 2026-11-28: "trip builder for people that already have a trip? in
  // the ... menu for a start"). Nothing is asked here: the quiz asks before the trip it builds replaces this one, and
  // it is told which trip that is. The open day's edit is saved first, before the quiz opens.
  it("opens the trip quiz from Build a New Trip, saying it came from this trip's menu, the open day saved first", async () => {
    const order: string[] = [];
    mockTrips.saveItinerary = jest.fn(() => {
      order.push("save");
      return Promise.resolve("t1");
    });
    mockRouter.push.mockImplementation(() => void order.push("open the quiz"));
    const view = await openTrip();
    await fireEvent.press(view.getByText("Edit Wai-O-Tapu"));
    await fireEvent.press(view.getByText("Longer visit"));
    await fireEvent.press(view.getByLabelText("Trip options"));

    await fireEvent.press(view.getByText("Build a New Trip"));

    expect(order).toEqual(["save", "open the quiz"]);
    expect(mockTrips.saveItinerary.mock.calls[0][0].days[0].items[0]).toMatchObject({ id: "item-1", durationSlots: 20 });
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: "/build-trip", params: { from: "menu", trip: "t1" } });
    expect(alertSpy).not.toHaveBeenCalled();
    expect(view.queryByTestId("trip-menu-card")).toBeNull();
    mockRouter.push.mockReset();
  });

  // In the same row as the rest of the menu.
  it("draws Build a New Trip as its neighbour Start a New Trip is drawn", async () => {
    const view = await openTrip();
    await fireEvent.press(view.getByLabelText("Trip options"));
    const rowOf = (label: string) => {
      for (let n: any = view.getByText(label); n; n = n.parent) if (n.props?.accessibilityRole === "button") return n;
      throw new Error(`${label} isn't in a row`);
    };

    expect(StyleSheet.flatten(rowOf("Build a New Trip").props.style)).toEqual(StyleSheet.flatten(rowOf("Start a New Trip").props.style));
    expect(StyleSheet.flatten(view.getByText("Build a New Trip").props.style)).toEqual(StyleSheet.flatten(view.getByText("Start a New Trip").props.style));
  });

  it("opens the trip editor on the trip as it stands", async () => {
    const view = await openTrip();
    await fireEvent.press(view.getByLabelText("Trip options"));

    await fireEvent.press(view.getByText("Edit Trip"));

    expect(view.getByText("Editing Hot Pools Weekend, 3 days, locked")).toBeTruthy();
  });

  it("hands the trip editor and Start a New Trip no lock for someone with premium", async () => {
    mockGate.premium = true;
    const view = await openTrip();
    await fireEvent.press(view.getByLabelText("Trip options"));
    await fireEvent.press(view.getByText("Edit Trip"));

    expect(view.getByText("Editing Hot Pools Weekend, 3 days")).toBeTruthy();
  });

  it("adds the trip to a calendar, as it stands on screen", async () => {
    const view = await openTrip();
    await fireEvent.press(view.getByLabelText("Trip options"));

    await fireEvent.press(view.getByText("Add to Calendar"));

    expect(mockAddTripToCalendar).toHaveBeenCalledWith(
      { id: "t1", title: "Hot Pools Weekend" },
      expect.arrayContaining([expect.objectContaining({ id: "day_1" })]),
      mockLookup.places,
    );
    expect(view.queryByText("Add to Calendar")).toBeNull();
  });

  // One trip each: a new one, suggested or blank, is saved over this one, after asking.
  it("starts a new trip over this one, after asking", async () => {
    const view = await openTrip();
    await fireEvent.press(view.getByLabelText("Trip options"));

    await fireEvent.press(view.getByText("Start a New Trip"));

    expect(alertSpy).toHaveBeenCalledWith(
      "Start a New Trip?",
      "This replaces Hot Pools Weekend and its places.",
      expect.any(Array),
    );
    expect(view.queryByText(/New trip over/)).toBeNull();
    await act(async () => takeAlertButton("Replace"));
    expect(view.getByText("New trip over t1, with suggested trips, locked")).toBeTruthy();
  });

  // Their "can't check" card's Try Again (or Edit Trip's Retry) asks again, and with no answer saved that is the trip's
  // loading screen. The sheet stays up through it, the same one, with what was typed in it.
  it.each([
    ["Start a New Trip", "New trip over t1, with suggested trips, locked"],
    ["Edit Trip", "Editing Hot Pools Weekend, 3 days, locked"],
  ])("keeps %s up, with what was typed, while what the account owns reloads", async (row, sheet) => {
    mockGate.unknown = true;
    const view = await openTrip();
    await fireEvent.press(view.getByLabelText("Trip options"));
    await fireEvent.press(view.getByText(row));
    if (row === "Start a New Trip") await act(async () => takeAlertButton("Replace"));
    await fireEvent.press(view.getByText("Type a trip name"));
    const mounts = mockSheet.mounts;

    Object.assign(mockGate, { unknown: false, loading: true });
    await view.rerender(<ItineraryDetailView tripId="t1" />);
    expect(view.getByText("Loading your trip…")).toBeTruthy();
    expect(view.getByText(sheet)).toBeTruthy();
    expect(view.getByText("Name: Coast Loop")).toBeTruthy();

    mockGate.loading = false;
    await view.rerender(<ItineraryDetailView tripId="t1" />);
    expect(view.getByText(sheet)).toBeTruthy();
    expect(view.getByText("Name: Coast Loop")).toBeTruthy();
    expect(mockSheet.mounts).toBe(mounts);
  });

  it("offers Switch Trip only when there is another trip to switch to", async () => {
    const view = await openTrip();
    await fireEvent.press(view.getByLabelText("Trip options"));
    expect(view.queryByText("Switch Trip")).toBeNull();
  });

  it("offers Switch Trip once there are two", async () => {
    mockTrips.itineraries = [makeTrip(), { ...makeTrip(), id: "t2", title: "Taupo Leg" }];
    const view = await openTrip();

    await fireEvent.press(view.getByLabelText("Trip options"));
    await fireEvent.press(view.getByText("Switch Trip"));

    expect(mockRouter.push).toHaveBeenCalledWith("/(app)/(tabs)/itinerary");
  });

  it("confirms a trip deletion before doing it", async () => {
    const view = await openTrip();
    await fireEvent.press(view.getByLabelText("Trip options"));

    await fireEvent.press(view.getByText("Delete Trip"));

    expect(view.getByText("Delete Hot Pools Weekend?")).toBeTruthy();
    expect(mockTrips.deleteItinerary).not.toHaveBeenCalled();
  });

  it("deletes the trip and leaves the screen once confirmed", async () => {
    const view = await openTrip();
    await fireEvent.press(view.getByLabelText("Trip options"));
    await fireEvent.press(view.getByText("Delete Trip"));

    await fireEvent.press(view.getByText("Delete Trip", { exact: true }));

    await waitFor(() => expect(mockTrips.deleteItinerary).toHaveBeenCalledWith("t1"));
    expect(mockRouter.replace).toHaveBeenCalledWith("/(app)/(tabs)/itinerary");
  });

  it("says so and stays put when the delete fails", async () => {
    mockTrips.deleteItinerary = jest.fn().mockRejectedValue(new Error("server error"));
    const view = await openTrip();
    await fireEvent.press(view.getByLabelText("Trip options"));
    await fireEvent.press(view.getByText("Delete Trip"));

    await fireEvent.press(view.getByText("Delete Trip", { exact: true }));

    await waitFor(() => expect(alertSpy).toHaveBeenCalledWith("Couldn't Delete Trip", "Please try again."));
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });
});

describe("notes", () => {
  it("opens a stop's note from the timeline", async () => {
    mockTrips.itineraries = [
      makeTrip({
        days: [{ id: "day_1", date: "2026-10-01", items: [makeItem({ note: "Tickets before 10:15" })] }],
      }),
    ];
    const view = await openTrip();

    await fireEvent.press(view.getByText("Note Wai-O-Tapu"));

    expect(view.getByText("Tickets before 10:15")).toBeTruthy();
  });
});

// Between two areas the planner reserves that pair's drive time (lib/areas.ts) and the
// timeline draws it as a block. Inside one area nothing changes.
describe("the drive between areas", () => {
  it("draws the drive as a block ending where the next place starts", async () => {
    mockTrips.itineraries = [tripOf([gardens({ slotIndex: 2 }), museum({ slotIndex: 13 })])];
    const view = await openTrip();

    expect(view.getByText("Drive to Dunedin")).toBeTruthy();
    expect(view.getByText("Christchurch to Dunedin")).toBeTruthy();
    expect(view.getByTestId("drive-block")).toHaveStyle({ height: 9 * 72, transform: [{ translateY: 4 * 72 }] });
  });

  it("draws no drive between two places in the same area", async () => {
    mockTrips.itineraries = [tripOf([gardens({ slotIndex: 2 }), gondola({ slotIndex: 5 })])];
    const view = await openTrip();

    expect(view.getByText("Gondola")).toBeTruthy();
    expect(view.queryByTestId("drive-block")).toBeNull();
  });

  it("opens a day with the drive from where the day before ended", async () => {
    mockTrips.itineraries = [tripOf([gardens({ slotIndex: 2 })], [museum({ slotIndex: 9 })])];
    const view = await openTrip({ jumpToDay: "day_2" });

    await waitFor(() => expect(view.getByText("Drive to Dunedin")).toBeTruthy());
    expect(view.getByTestId("drive-block")).toHaveStyle({ top: 0, height: 9 * 72 });
  });

  it("re-times and saves a stored day that left no room for its drive", async () => {
    mockTrips.itineraries = [tripOf([gardens({ slotIndex: 2 }), museum({ slotIndex: 5 })])];
    await openTrip();

    await waitFor(() => expect(mockTrips.saveItinerary).toHaveBeenCalled());
    const day1 = mockTrips.saveItinerary.mock.calls[0][0].days[0];
    expect(day1.items.map((i: any) => i.slotIndex)).toEqual([2, 13]);
  });

  // "Find more things to do" opens Explore on the town the traveller is in at that gap:
  // before the drive, Christchurch; after it, Dunedin. It used to open the user's own town.
  it("opens Explore on the town each free gap is in", async () => {
    mockTrips.itineraries = [tripOf([gardens({ slotIndex: 2 }), museum({ slotIndex: 20 })])];
    const view = await openTrip();

    const gaps = view.getAllByTestId("free-gap");
    await fireEvent.press(within(gaps[0]).getByText("Find more things to do"));
    // The gap is kept for Add to Trip to open on (lib/pendingSlot.ts).
    const { peekPendingSlot } = require("@/lib/pendingSlot");
    const trip = mockTrips.itineraries[0];
    expect(peekPendingSlot(trip.id)).toEqual(expect.objectContaining({ dayId: trip.days[0].id, slot: 4 }));
    await fireEvent.press(within(gaps[gaps.length - 1]).getByText("Find more things to do"));

    expect(mockRouter.push).toHaveBeenNthCalledWith(1, { pathname: "/(app)/(tabs)/sites", params: { area: "christchurch" } });
    expect(mockRouter.push).toHaveBeenNthCalledWith(2, { pathname: "/(app)/(tabs)/sites", params: { area: "dunedin" } });
  });

  // A trip's first day has no day before it: a gap before its first place is in the
  // town that place is in.
  it("opens Explore on the first place's town for a gap before it on the first day", async () => {
    mockTrips.itineraries = [tripOf([museum({ slotIndex: 20 })])];
    const view = await openTrip();

    await fireEvent.press(within(view.getAllByTestId("free-gap")[0]).getByText("Find more things to do"));

    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: "/(app)/(tabs)/sites", params: { area: "dunedin" } });
  });

  it("opens Explore on the town the day before ended in, for an empty day", async () => {
    mockTrips.itineraries = [tripOf([museum()], [])];
    const view = await openTrip({ jumpToDay: "day_2" });

    await waitFor(() => expect(view.queryAllByText("Nothing here yet").length).toBeGreaterThan(0));
    await fireEvent.press(view.getAllByText("Nothing here yet")[0]);

    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: "/(app)/(tabs)/sites", params: { area: "dunedin" } });
  });

  // Owner, 2026-11-14: more than one reminder on an empty day. Under the first hour's row,
  // two prompts, each opening Add to Trip on its own time.
  it("prompts twice more down an empty day, each on its own time", async () => {
    mockTrips.itineraries = [tripOf([museum()], [])];
    const view = await openTrip({ jumpToDay: "day_2" });

    await waitFor(() => expect(view.getAllByTestId("free-gap")).toHaveLength(2));
    const gaps = view.getAllByTestId("free-gap");
    expect(gaps[0]).toHaveStyle({ top: 2 * 72, height: 13 * 72 });
    expect(gaps[1]).toHaveStyle({ top: 15 * 72, height: 13 * 72 });
    await fireEvent.press(within(gaps[1]).getByText("Find more things to do"));

    const { peekPendingSlot } = require("@/lib/pendingSlot");
    const trip = mockTrips.itineraries[0];
    expect(peekPendingSlot(trip.id)).toEqual(expect.objectContaining({ dayId: trip.days[1].id, slot: 15 }));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: "/(app)/(tabs)/sites", params: { area: "dunedin" } });
  });

  // Gardens 9 to 10, then free until the drive leaves at 1:30 for a 6:00 PM arrival.
  it("keeps the free-time card out of the drive", async () => {
    mockTrips.itineraries = [tripOf([gardens({ slotIndex: 2 }), museum({ slotIndex: 20 })])];
    const view = await openTrip();

    const gaps = view.getAllByTestId("free-gap");
    expect(gaps).toHaveLength(2);
    expect(gaps[0]).toHaveStyle({ top: 4 * 72, height: 7 * 72 });
    expect(gaps[1]).toHaveStyle({ top: 22 * 72, height: 6 * 72 });
  });
});

// A trip from the trip quiz records the town it starts from (startArea). Day 1 sets off from that town's hub, as a
// later day sets off from the last stop before it, so day 1 opens with the drive out of it. Every other trip in this
// file has none, and its day 1 is as it always was.
describe("a trip that starts in a town", () => {
  const fromChristchurch = (...days: ReturnType<typeof makeItem>[][]) => ({ ...tripOf(...days), startArea: "christchurch" });

  it("opens day 1 with the drive out of that town, and counts it on the trip view", async () => {
    mockTrips.itineraries = [fromChristchurch([museum({ slotIndex: 9 })])];
    const view = await openTripView();

    await waitFor(() => expect(view.getByText("Starts with the drive from Christchurch")).toBeTruthy());
    expect(view.getByText("1 place · 4.5 hours driving")).toBeTruthy();
    await fireEvent.press(view.getByText("Days"));
    expect(view.getByText("Drive to Dunedin")).toBeTruthy();
    expect(view.getByTestId("drive-block")).toHaveStyle({ top: 0, height: 9 * 72 });
    // timed after it already, as the trip builder left it: nothing to save
    expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
  });

  it("draws no such drive for a trip that doesn't say where it starts", async () => {
    mockTrips.itineraries = [tripOf([museum({ slotIndex: 9 })])];
    const view = await openTrip();

    expect(view.getByText("Museum")).toBeTruthy();
    expect(view.queryByTestId("drive-block")).toBeNull();
  });

  it("re-times and saves a stored day 1 that left no room for that drive", async () => {
    mockTrips.itineraries = [fromChristchurch([museum({ slotIndex: 2 })])];
    await openTrip();

    await waitFor(() => expect(mockTrips.saveItinerary).toHaveBeenCalled());
    expect(mockTrips.saveItinerary.mock.calls[0][0].days[0].items.map((i: any) => i.slotIndex)).toEqual([9]);
  });

  // Every edit is packed through the gate: a stop dragged into the morning goes back to after the drive.
  it("keeps the drive when a stop on day 1 is moved into the morning", async () => {
    entitle();
    mockTrips.itineraries = [fromChristchurch([museum({ slotIndex: 9 }), castle({ slotIndex: 12 })])];
    const view = await openTrip();

    await fireEvent.press(view.getByText("Drop early Museum"));
    await fireEvent.press(view.getByText("Trip"));

    await waitFor(() => expect(mockTrips.saveItinerary).toHaveBeenCalled());
    expect(mockTrips.saveItinerary.mock.calls[0][0].days[0].items.map((i: any) => [i.id, i.slotIndex])).toEqual([
      ["museum", 9],
      ["castle", 12],
    ]);
    expect(view.getByText("Starts with the drive from Christchurch")).toBeTruthy();
  });

  // Day 1 is the drive to 12:30, then the Museum to 9 PM: the Castle would end past the day's end. With no drive out
  // of town the Museum could start earlier and make room.
  it("offers no move onto day 1 that would only fit without the drive out of that town", async () => {
    entitle();
    mockTrips.itineraries = [fromChristchurch([museum({ slotIndex: 9, durationSlots: 17 })], [castle({ slotIndex: 2 })])];
    const view = await openTrip();
    await fireEvent.press(view.getByText("Day 2"));

    await fireEvent.press(view.getByText("Edit Castle"));

    expect(view.getByText("Edit Modal")).toBeTruthy();
    expect(view.queryByText("Move to Day 1")).toBeNull();
  });

  // Stored running past the day's end after the drive (the packer can't move it before the drive): a longer visit is
  // refused, and the note kept with the Museum where it was, not pulled earlier as if there were no drive.
  it("keeps the drive when a longer visit on day 1 is refused", async () => {
    mockTrips.itineraries = [fromChristchurch([museum({ slotIndex: 9, durationSlots: 21 })])];
    const view = await openTrip();

    await fireEvent.press(view.getByText("Edit Museum"));
    await fireEvent.press(view.getByText("Much longer visit"));
    await fireEvent.press(view.getByText("Trip"));

    await waitFor(() => expect(mockTrips.saveItinerary).toHaveBeenCalled());
    expect(mockTrips.saveItinerary.mock.calls[0][0].days[0].items[0]).toMatchObject({
      id: "museum",
      slotIndex: 9,
      durationSlots: 21,
      note: "bring cash",
    });
  });

  // On the open Duo the open day is headed by its towns: an empty day 1 is still in the town it starts from.
  it("heads an empty day 1 with that town on the open Duo", async () => {
    require("@blacksands/ui").__setWide(true, { width: 669, height: 951 });
    mockTrips.itineraries = [fromChristchurch([], [museum()])];
    const view = await openTripView();

    expect(within(view.getByTestId("day-heading")).getByText("Christchurch")).toBeTruthy();
  });

  it("opens Explore on that town from an empty day 1", async () => {
    mockTrips.itineraries = [fromChristchurch([], [museum()])];
    const view = await openTrip();

    await fireEvent.press(view.getAllByText("Nothing here yet")[0]);

    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: "/(app)/(tabs)/sites", params: { area: "christchurch" } });
  });

  it("puts that drive in the calendar too", async () => {
    mockTrips.itineraries = [fromChristchurch([museum({ slotIndex: 9 })])];
    const view = await openTrip();
    await fireEvent.press(view.getByLabelText("Trip options"));

    await fireEvent.press(view.getByText("Add to Calendar"));

    expect(mockAddTripToCalendar).toHaveBeenCalledWith(
      { id: "t1", title: "Hot Pools Weekend", startArea: "christchurch" },
      expect.any(Array),
      mockLookup.places,
    );
  });
});

// An edit the screen couldn't save (no signal), held to send again ("Couldn't Save Changes"), while the trip changes
// under it. Saved over as a whole from inside the app (the trip quiz, or Start a New Trip: lib/tripReplaced), the edit
// was of the trip replaced: the screen takes the new trip and sends nothing of the old one. Anything else (a place
// added from outside, a save rolled back) leaves the edit held, to send as before.
describe("an edit held while the trip changes", () => {
  const { markReplaced } = require("@/lib/tripReplaced");
  const editThatWontSave = async (trip = tripOf([gardens({ slotIndex: 2 })])) => {
    mockTrips.itineraries = [trip];
    mockTrips.saveItinerary = jest.fn().mockRejectedValue(new Error("no signal"));
    const view = await openTrip();
    await fireEvent.press(view.getByText("Edit Gardens"));
    await fireEvent.press(view.getByText("Longer visit"));
    await fireEvent.press(view.getByText("Trip"));
    await waitFor(() => expect(mockTrips.saveItinerary).toHaveBeenCalledTimes(1));
    mockTrips.saveItinerary = jest.fn().mockResolvedValue("t1");
    return view;
  };
  const leave = async (view: any) => {
    await fireEvent.press(view.getByText("Days"));
    await fireEvent.press(view.getByText("Trip"));
    await view.unmount();
  };
  const sentGardens = () => mockTrips.saveItinerary.mock.calls[0][0].days[0].items.find((i: any) => i.id === "gardens");

  it("takes the trip the quiz saved over it, and never sends the old one back", async () => {
    const view = await editThatWontSave();

    mockTrips.itineraries = [
      { ...makeTrip(), title: "South Island in 7 Days", days: [{ id: "day_1", date: "2026-10-01", items: [castle({ id: "quiz-1" })] }] },
    ];
    await act(async () => markReplaced("t1"));
    await view.rerender(<ItineraryDetailView tripId="t1" />);

    expect(view.getByText("South Island in 7 Days")).toBeTruthy();
    await fireEvent.press(view.getByText("Days"));
    expect(view.getByText("Castle")).toBeTruthy();
    expect(view.queryByText("Gardens")).toBeNull();
    await leave(view);
    expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
  });

  // Start a New Trip's blank trip: no places, and the name and first day it may share with the trip it replaced.
  it("takes a blank Start a New Trip with the same name and first day, and never sends the old one back", async () => {
    const SAME = { title: "South Island Trip", startDate: "2026-10-01", endDate: "2026-10-02" };
    const view = await editThatWontSave({ ...tripOf([gardens({ slotIndex: 2 })], []), ...SAME });

    mockTrips.itineraries = [
      { ...makeTrip(), ...SAME, days: [{ id: "day_1", date: "2026-10-01", items: [] }, { id: "day_2", date: "2026-10-02", items: [] }] },
    ];
    await act(async () => markReplaced("t1"));
    await view.rerender(<ItineraryDetailView tripId="t1" />);

    await fireEvent.press(view.getByText("Days"));
    expect(view.queryByText("Gardens")).toBeNull();
    await leave(view);
    expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
  });

  // Add to Trip from Explore or the map, or another phone: a place the screen never had. Not a new trip: the edit
  // held is still sent.
  it("keeps its edit when a place is added from outside", async () => {
    const view = await editThatWontSave();

    mockTrips.itineraries = [tripOf([gardens({ slotIndex: 2 }), castle({ id: "item_added", slotIndex: 12 })])];
    await view.rerender(<ItineraryDetailView tripId="t1" />);
    await leave(view);

    expect(mockTrips.saveItinerary).toHaveBeenCalled();
    expect(sentGardens()).toMatchObject({ durationSlots: 20 });
  });

  // An Edit Trip that renamed and moved the trip, whose save failed: shown, then rolled back. The edit is still held.
  it("keeps its edit through an Edit Trip that was rolled back", async () => {
    const view = await editThatWontSave();

    mockTrips.itineraries = [{ ...tripOf([gardens({ slotIndex: 2 })]), title: "Renamed", startDate: "2026-11-01", endDate: "2026-11-01" }];
    await view.rerender(<ItineraryDetailView tripId="t1" />);
    mockTrips.itineraries = [tripOf([gardens({ slotIndex: 2 })])];
    await view.rerender(<ItineraryDetailView tripId="t1" />);
    await leave(view);

    expect(mockTrips.saveItinerary).toHaveBeenCalled();
    expect(sentGardens()).toMatchObject({ durationSlots: 20 });
  });

  // Its own save landing (the same places, the same trip): the edit made since is still the screen's to send.
  it("keeps an edit of its own when the server's copy is only its own last save", async () => {
    const view = await editThatWontSave();

    mockTrips.itineraries = [tripOf([gardens({ slotIndex: 2, durationSlots: 4 })])];
    await view.rerender(<ItineraryDetailView tripId="t1" />);
    await leave(view);

    expect(mockTrips.saveItinerary).toHaveBeenCalled();
    expect(sentGardens()).toMatchObject({ durationSlots: 20 });
  });
});

// Without the place list every drive would be the flat half hour, so nothing is packed,
// drawn or edited until it is in.
describe("waiting for the place list", () => {
  it("holds the loading state until the places are in", async () => {
    mockLookup.ready = false;
    const view = await openTrip();

    expect(view.getByText("Loading your trip…")).toBeTruthy();
    expect(view.queryByText("Wai-O-Tapu")).toBeNull();
    expect(mockTrips.saveItinerary).not.toHaveBeenCalled();
  });

  it("offers a retry when the places couldn't be loaded", async () => {
    mockLookup.ready = false;
    mockLookup.err = "Network request failed";
    const view = await openTrip();

    expect(view.getByText("Couldn't load your trip")).toBeTruthy();
    await fireEvent.press(view.getByText("Try Again"));
    expect(mockLookup.refresh).toHaveBeenCalled();
  });
});

// Every edit goes through the planner's gate (tryEdit): one that would leave any day of
// the trip ending past 10 PM is refused, with the reason.
describe("edits that don't fit", () => {
  beforeEach(entitle);

  // Museum then Castle are both Dunedin. Gardens dropped between them adds a second drive.
  it("refuses a reorder that adds a drive the day has no room for, and leaves the day as it was", async () => {
    mockTrips.itineraries = [
      tripOf([
        gardens({ slotIndex: 0, durationSlots: 6 }),
        museum({ slotIndex: 15, durationSlots: 6 }),
        castle({ slotIndex: 22, durationSlots: 6 }),
      ]),
    ];
    const view = await openTrip();

    await fireEvent.press(view.getByText("Drop late Gardens"));

    expect(alertSpy).toHaveBeenCalledWith(
      "Not Enough Time",
      "There isn't time for the drive to Christchurch on this day. Try a different day or a shorter visit.",
    );
    expect(view.getByText("Drive to Dunedin")).toBeTruthy();
    expect(view.queryByText("Drive to Christchurch")).toBeNull();
  });

  it("refuses a longer visit the day has no room for, but keeps the note that came with it", async () => {
    mockTrips.itineraries = [
      tripOf([gardens({ slotIndex: 0, durationSlots: 10 }), gondola({ slotIndex: 11, durationSlots: 10 })]),
    ];
    const view = await openTrip();

    await fireEvent.press(view.getByText("Edit Gardens"));
    await fireEvent.press(view.getByText("Longer visit"));

    expect(alertSpy).toHaveBeenCalledWith("Not Enough Time", "This day is full. Try a different day or shorten the visit.");
    await view.unmount();
    const saved = mockTrips.saveItinerary.mock.calls[0][0].days[0].items[0];
    expect(saved).toMatchObject({ id: "gardens", durationSlots: 10, note: "bring cash" });
  });

  // Day 1 ends in Dunedin, so day 2 starts there. Without the Museum, day 1 ends in
  // Christchurch and day 2 has to open with a 4.5 hour drive it has no room for.
  it("refuses removing a day's last place when the next day then can't fit its drive", async () => {
    mockTrips.itineraries = [
      tripOf([gardens({ slotIndex: 2 }), museum({ slotIndex: 13 })], [castle({ slotIndex: 0, durationSlots: 20 })]),
    ];
    const view = await openTrip();

    await fireEvent.press(view.getByText("Edit Museum"));
    await fireEvent.press(view.getByText("Remove stop"));

    expect(alertSpy).toHaveBeenCalledWith(
      "Not Enough Time",
      "Day 2 would no longer fit after the drive from Christchurch. Make room on Day 2 first.",
    );
    expect(view.getByText("Museum")).toBeTruthy();
  });

  it("re-times the next day in the saved trip when a removal that fits changes its drive", async () => {
    mockTrips.itineraries = [tripOf([gardens({ slotIndex: 2 }), museum({ slotIndex: 13 })], [castle({ slotIndex: 1 })])];
    const view = await openTrip();

    await fireEvent.press(view.getByText("Edit Museum"));
    await fireEvent.press(view.getByText("Remove stop"));
    await view.unmount();

    const days = mockTrips.saveItinerary.mock.calls[0][0].days;
    expect(days[0].items.map((i: any) => i.id)).toEqual(["gardens"]);
    expect(days[1].items[0]).toMatchObject({ id: "castle", slotIndex: 9 });
  });

  // Day 2 is 12:30 to 9:30 PM in Christchurch: no room to add a place in Dunedin. Day 3 is empty.
  it("offers only the days a place would fit on when moving it", async () => {
    mockTrips.itineraries = [
      tripOf([gardens({ slotIndex: 2 }), museum({ slotIndex: 13 })], [gondola({ slotIndex: 9, durationSlots: 18 })], []),
    ];
    const view = await openTrip();

    await fireEvent.press(view.getByText("Edit Museum"));

    expect(view.getByText("Move to Day 3")).toBeTruthy();
    expect(view.queryByText("Move to Day 2")).toBeNull();
  });

  it("moves a place to a later day, and saves both days", async () => {
    mockTrips.itineraries = [
      tripOf([gardens({ slotIndex: 2 }), museum({ slotIndex: 13 })], [gondola({ slotIndex: 9, durationSlots: 18 })], []),
    ];
    const view = await openTrip();

    await fireEvent.press(view.getByText("Edit Museum"));
    await fireEvent.press(view.getByText("Move to Day 3"));

    await waitFor(() => expect(mockTrips.saveItinerary).toHaveBeenCalled());
    const days = mockTrips.saveItinerary.mock.calls[0][0].days;
    expect(days[0].items.map((i: any) => i.id)).toEqual(["gardens"]);
    expect(days[2].items.map((i: any) => i.id)).toEqual(["museum"]);
    expect(view.getByText("Museum")).toBeTruthy();
  });
});

// The trip view and the day timeline are two views of one trip, swapped by the switch
// under the title. Which town a day is in comes from its places (tripOverview.test.tsx).
describe("the trip view", () => {
  const isSelected = (view: any, name: string) => view.getByRole("tab", { name }).props.accessibilityState?.selected;

  it("is what a trip opens on: a row for each day, and no timeline", async () => {
    const view = await openTripView();

    expect(view.getByText(/^Day 1 · /)).toBeTruthy();
    expect(view.getByText(/^Day 3 · /)).toBeTruthy();
    expect(view.queryByText("Wai-O-Tapu")).toBeNull();
  });

  it("marks Trip on the switch, and shows no day tabs", async () => {
    const view = await openTripView();

    expect(isSelected(view, "Trip")).toBe(true);
    expect(isSelected(view, "Days")).toBe(false);
    expect(view.getByText("Trip")).toHaveStyle({ color: tokens.colors.accentWarm });
    expect(view.queryByText("Day 1")).toBeNull();
  });

  it("swaps to the day timeline, with its day tabs, on Days", async () => {
    const view = await openTripView();

    await fireEvent.press(view.getByText("Days"));

    expect(isSelected(view, "Days")).toBe(true);
    expect(view.getByText("Wai-O-Tapu")).toBeTruthy();
    expect(view.getByText("Day 1")).toHaveStyle({ color: tokens.colors.selected });
    expect(view.queryByText(/^Day 1 · /)).toBeNull();
  });

  it("swaps back on Trip", async () => {
    const view = await openTrip();

    await fireEvent.press(view.getByText("Trip"));

    expect(view.getByText(/^Day 1 · /)).toBeTruthy();
    expect(view.queryByText("Wai-O-Tapu")).toBeNull();
  });

  it("opens a day's timeline when its row is tapped", async () => {
    mockTrips.itineraries = [tripOf([gardens()], [gondola()])];
    const view = await openTripView();

    await fireEvent.press(view.getByText(/^Day 2 · /));

    await waitFor(() => expect(view.getByText("Gondola")).toBeTruthy());
    expect(view.queryByText("Gardens")).toBeNull();
    expect(view.getByText("Day 2")).toHaveStyle({ color: tokens.colors.selected });
  });

  // Day 1 is the open day from the start, so tapping its row changes no day: it must
  // still leave the trip view.
  it("opens the first day's timeline from its row too", async () => {
    const view = await openTripView();

    await fireEvent.press(view.getByText(/^Day 1 · /));

    expect(view.getByText("Wai-O-Tapu")).toBeTruthy();
  });

  // Adding a place sends the user here with the day it went on.
  it("goes straight to the day when the caller jumped to one", async () => {
    mockTrips.itineraries = [tripOf([gardens()], [gondola()])];
    const view = await openTripView({ jumpToDay: "day_2" });

    await waitFor(() => expect(view.getByText("Gondola")).toBeTruthy());
    expect(isSelected(view, "Days")).toBe(true);
  });

  it("saves an edit, once, when the user swaps to the trip view", async () => {
    entitle();
    const view = await openTrip();
    await fireEvent.press(view.getByText("Drag Wai-O-Tapu"));
    await fireEvent.press(view.getByText("Drop Wai-O-Tapu"));
    expect(mockTrips.saveItinerary).not.toHaveBeenCalled();

    await fireEvent.press(view.getByText("Trip"));

    await waitFor(() => expect(mockTrips.saveItinerary).toHaveBeenCalledTimes(1));
    expect(mockTrips.saveItinerary.mock.calls[0][0].days[0].items[0].slotIndex).toBe(5);
  });

  it("shows the towns, and the drive a day opens with", async () => {
    mockTrips.itineraries = [tripOf([gardens()], [museum()])];
    const view = await openTripView();

    await waitFor(() => expect(view.getByText("Starts with the drive from Christchurch")).toBeTruthy());
    expect(view.getByText("Christchurch")).toBeTruthy();
    expect(view.getByText("Dunedin")).toBeTruthy();
  });

  // The screen for a trip stays mounted between visits, so the second place added to the
  // same trip arrives as new params on the same screen, not a fresh one.
  it("honours a later jump to another day, from the trip view too", async () => {
    mockTrips.itineraries = [tripOf([gardens()], [gondola()], [castle()])];
    const view = await openTripView({ jumpToDay: "day_2", jumpToSlot: "2" });
    await waitFor(() => expect(view.getByText("Gondola")).toBeTruthy());
    await fireEvent.press(view.getByText("Trip"));

    await view.rerender(<ItineraryDetailView tripId="t1" jumpToDay="day_3" jumpToSlot="4" />);

    await waitFor(() => expect(view.getByText("Castle")).toBeTruthy());
    expect(view.getByText("Day 3")).toHaveStyle({ color: tokens.colors.selected });
  });

  // No photo of the town itself yet: its top featured place's photo stands in.
  it("shows each day's town as a picture, from the town's places until it has its own", async () => {
    mockLookup.list = [
      { id: "chc-a", area: "christchurch", featured: 2, imageThumbnailUrl: "https://img/gardens-thumb.webp" },
      { id: "dun-a", area: "dunedin" },
    ];
    mockTrips.itineraries = [tripOf([gardens()], [museum()])];
    const view = await openTripView();

    await waitFor(() => expect(view.getAllByTestId("day-image")).toHaveLength(1));
    expect(view.getByTestId("day-image").props.source).toEqual({ uri: "https://img/gardens-thumb.webp" });
    expect(view.getAllByTestId("day-image-placeholder")).toHaveLength(1);
  });

  it("has no switch while the places are still loading", async () => {
    mockLookup.ready = false;
    const view = await openTripView();

    expect(view.getByText("Loading your trip…")).toBeTruthy();
    expect(view.queryByText("Trip")).toBeNull();
  });
});

// A drive can be moved between the place before it and the one it leads to. Gardens ends
// at 9:00 AM and the Museum starts at 3:00 PM; the 4.5 hour drive starts 10:30 AM unless
// moved. Moved through the block's screen-reader action, which is what a drag lands on.
describe("moving a drive", () => {
  const nudge = async (view: any, actionName: "increment" | "decrement") =>
    fireEvent(view.getByTestId("drive-block"), "accessibilityAction", { nativeEvent: { actionName } });

  beforeEach(() => {
    mockTrips.itineraries = [tripOf([gardens({ slotIndex: 0 }), museum({ slotIndex: 14 })])];
  });

  it("starts where it ends at the next place until it is moved", async () => {
    const view = await openTrip();

    expect(view.getByLabelText("Drive from Christchurch to Dunedin, about 4.5 hours, leaving 10:30 AM")).toBeTruthy();
  });

  it("moves for an entitled user, and is saved on the place it leads to", async () => {
    entitle();
    const view = await openTrip();

    await nudge(view, "decrement");

    expect(view.getByLabelText("Drive from Christchurch to Dunedin, about 4.5 hours, leaving 10:00 AM")).toBeTruthy();
    await fireEvent.press(view.getByText("Trip"));
    await waitFor(() => expect(mockTrips.saveItinerary).toHaveBeenCalledTimes(1));
    const saved = mockTrips.saveItinerary.mock.calls[0][0].days[0].items;
    expect(saved.find((i: any) => i.id === "museum").driveStartSlot).toBe(4);
    expect(saved.find((i: any) => i.id === "museum").slotIndex).toBe(14);
  });

  it("upsells instead of moving for a user who can't reorder", async () => {
    const view = await openTrip();

    await nudge(view, "decrement");

    expect(view.getByText("Premium Modal")).toBeTruthy();
    expect(view.getByLabelText("Drive from Christchurch to Dunedin, about 4.5 hours, leaving 10:30 AM")).toBeTruthy();
  });
});

// A South Island trip can run three weeks or more, far more days than the strip shows.
describe("a long trip", () => {
  const isoFrom = (offset: number) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  // 21 days; startOffset is the first day's distance from today.
  const longTrip = (startOffset: number) =>
    makeTrip({
      days: Array.from({ length: 21 }, (_, i) => ({ id: "day_" + (i + 1), date: isoFrom(startOffset + i), items: [] })),
    });
  const scrollTo = () => (ScrollView.prototype as any).scrollTo as jest.Mock;

  beforeEach(() => scrollTo().mockClear());

  it("opens Days on today when the trip is under way", async () => {
    mockTrips.itineraries = [longTrip(-14)];
    const view = await openTrip();

    expect(view.getByText("Day 15")).toHaveStyle({ color: tokens.colors.selected });
  });

  it("opens Days on the first day before the trip starts", async () => {
    mockTrips.itineraries = [longTrip(3)];
    const view = await openTrip();

    expect(view.getByText("Day 1")).toHaveStyle({ color: tokens.colors.selected });
  });

  // The open day's tab is put in the middle of the strip, wherever it is along it.
  it("keeps the open day's tab in view", async () => {
    mockTrips.itineraries = [longTrip(3)];
    const view = await openTrip();
    await fireEvent(view.getByTestId("day-strip"), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 375, height: 58 } } });
    await fireEvent(view.getByTestId("day-tab-day_17"), "layout", {
      nativeEvent: { layout: { x: 1200, y: 0, width: 80, height: 58 } },
    });
    scrollTo().mockClear();

    await fireEvent.press(view.getByText("Day 17"));

    expect(scrollTo()).toHaveBeenCalledWith({ x: 1200 + 40 - 375 / 2, animated: true });
  });

  // Past 60 the api turns the save away, which would only show as "Couldn't save".
  it("stops offering Add Day at 60 days", async () => {
    entitle();
    const sixty = makeTrip({ days: Array.from({ length: 60 }, (_, i) => ({ id: "day_" + (i + 1), date: isoFrom(100 + i), items: [] })) });
    mockTrips.itineraries = [sixty];
    const view = await openTrip();
    expect(view.queryByText("Add Day")).toBeNull();
  });

  it("still offers Add Day at 59", async () => {
    entitle();
    mockTrips.itineraries = [
      makeTrip({ days: Array.from({ length: 59 }, (_, i) => ({ id: "day_" + (i + 1), date: isoFrom(100 + i), items: [] })) }),
    ];
    const view = await openTrip();
    expect(view.getByText("Add Day")).toBeTruthy();
  });

  // Swiping the timeline sideways changes day (lifecycle in daySwipe.test.ts); it has to
  // be wired to the timeline itself.
  it("listens for a sideways swipe on the timeline", async () => {
    mockTrips.itineraries = [longTrip(3)];
    const view = await openTrip();
    expect(view.getByTestId("timeline").props.onMoveShouldSetResponder).toEqual(expect.any(Function));
  });
});


// The open iPhone Duo (docs/plans/design-sweep.md, "The trip, picked: round 7"): the trip
// list and the open day side by side, with no Trip | Days switch.
describe("the trip, wide", () => {
  const setWide = (size = { width: 669, height: 951 }) => require("@blacksands/ui").__setWide(true, size);
  const setPhone = () => require("@blacksands/ui").__setWide(false);
  const redraw = (view: any) => view.rerender(<ItineraryDetailView tripId="t1" />);
  const hasFill = (view: any, id: string) =>
    JSON.stringify(view.getByTestId(`day-row-${id}`).props.style).includes(JSON.stringify(tokens.colors.selFill));

  it("shows the list and the day together, with no Trip | Days switch", async () => {
    setWide();
    const view = await openTripView();

    expect(view.getByText("Hot Pools Weekend")).toBeTruthy();
    expect(view.getByText(/^Day 3 · /)).toBeTruthy();
    expect(view.getByText("Wai-O-Tapu")).toBeTruthy();
    expect(view.queryByText("Days")).toBeNull();
    expect(view.queryByRole("tab", { name: "Trip" })).toBeNull();
    expect(view.queryByTestId("day-strip")).toBeNull();
  });

  it("keeps the trip menu, in the list's heading", async () => {
    setWide();
    const view = await openTripView();

    await fireEvent.press(view.getByLabelText("Trip options"));
    expect(view.getByText("Delete Trip")).toBeTruthy();
  });

  it("shows a tapped day on the right, where the phone switches to Days", async () => {
    mockTrips.itineraries = [tripOf([gardens()], [gondola()])];
    setWide();
    const view = await openTripView();
    expect(view.getByText("Gardens")).toBeTruthy();

    await fireEvent.press(view.getByText(/^Day 2 · /));

    await waitFor(() => expect(view.getByText("Gondola")).toBeTruthy());
    expect(view.queryByText("Gardens")).toBeNull();
    // The list stays up beside it.
    expect(view.getByText(/^Day 1 · /)).toBeTruthy();
    expect(hasFill(view, "day_2")).toBe(true);
    expect(hasFill(view, "day_1")).toBe(false);
  });

  it("on a phone a tap on a day still switches to Days", async () => {
    mockTrips.itineraries = [tripOf([gardens()], [gondola()])];
    const view = await openTripView();

    await fireEvent.press(view.getByText(/^Day 2 · /));

    await waitFor(() => expect(view.getByText("Gondola")).toBeTruthy());
    expect(view.getByText("Days")).toBeTruthy();
    expect(view.queryByText(/^Day 1 · /)).toBeNull();
  });

  it("upright, the list and the day are half each", async () => {
    setWide({ width: 669, height: 951 });
    const view = await openTripView();

    expect(view.getByTestId("trip-list-pane")).toHaveStyle({ flex: 1 });
    expect(view.getByTestId("trip-day-pane")).toHaveStyle({ flex: 1 });
  });

  // 951 wide with the rail's 84 on the right: 867 of room, 40/60 is 347 and 520.
  it("sideways, the list is 40% and the day 60% of what the rail leaves", async () => {
    mockInsets.right = 84;
    setWide({ width: 951, height: 669 });
    const view = await openTripView();

    const left = (StyleSheet.flatten(view.getByTestId("trip-list-pane").props.style) as any).flex;
    const right = (StyleSheet.flatten(view.getByTestId("trip-day-pane").props.style) as any).flex;
    expect(Math.round((867 * left) / (left + right))).toBe(347);
    expect(Math.round((867 * right) / (left + right))).toBe(520);
  });

  it("opens on the first day", async () => {
    setWide();
    const view = await openTripView();

    expect(hasFill(view, "day_1")).toBe(true);
    expect(view.getByText("Wai-O-Tapu")).toBeTruthy();
    expect(within(view.getByTestId("day-heading")).getByText(/^Day 1 · /)).toBeTruthy();
  });

  it("passes wide to the stops, and not on a phone", async () => {
    setWide();
    await openTripView();
    expect(mockMounts.wide).toBe(true);

    mockMounts.wide = undefined;
    setPhone();
    await openTrip();
    expect(mockMounts.wide).toBe(false);
  });

  it("draws the stop times plain on a phone too", async () => {
    setPhone();
    await openTrip();
    expect(mockMounts.wide).toBe(false);
    expect(mockMounts.plainTime).toBe(true);
  });

  it("keeps the list across the breakpoint, and the day it was on", async () => {
    mockTrips.itineraries = [tripOf([gardens()], [gondola()])];
    setWide();
    const view = await openTripView();
    await fireEvent.press(view.getByText(/^Day 2 · /));
    await waitFor(() => expect(view.getByText("Gondola")).toBeTruthy());
    expect(mockMounts.overview).toBe(1);

    // Folded: the phone's Trip mode, and the list is the same list, not a new one.
    setPhone();
    await redraw(view);
    expect(mockMounts.overview).toBe(1);
    await fireEvent.press(view.getByText("Days"));
    expect(view.getByText("Gondola")).toBeTruthy();
    expect(view.getByText("Day 2")).toHaveStyle({ color: tokens.colors.selected });

    // Unfolded again, on Days: the timeline is the same one.
    const timelines = mockMounts.timeline;
    setWide();
    await redraw(view);
    expect(mockMounts.timeline).toBe(timelines);
    expect(view.getByText("Gondola")).toBeTruthy();
    expect(hasFill(view, "day_2")).toBe(true);
  });

  it("keeps the day timeline across the breakpoint when the phone was on Days", async () => {
    mockTrips.itineraries = [tripOf([gardens()], [gondola()])];
    const view = await openTrip({ jumpToDay: "day_2" });
    await waitFor(() => expect(view.getByText("Gondola")).toBeTruthy());
    const mounted = mockMounts.timeline;

    setWide();
    await redraw(view);
    expect(mockMounts.timeline).toBe(mounted);
    expect(view.getByText("Gondola")).toBeTruthy();
    expect(hasFill(view, "day_2")).toBe(true);

    setPhone();
    await redraw(view);
    expect(mockMounts.timeline).toBe(mounted);
    expect(view.getByText("Gondola")).toBeTruthy();
    expect(view.getByText("Days")).toBeTruthy();
  });

  describe("each day opens at its start", () => {
    const scrollTo = () => (ScrollView.prototype as any).scrollTo as jest.Mock;
    beforeEach(() => scrollTo().mockClear());

    it("scrolls to the first stop of the day picked, and to the top for an empty day", async () => {
      mockTrips.itineraries = [tripOf([gardens({ slotIndex: 2 })], [gondola({ slotIndex: 6 })], [])];
      setWide();
      const view = await openTripView();
      scrollTo().mockClear();

      await fireEvent.press(view.getByText(/^Day 2 · /));
      expect(scrollTo()).toHaveBeenLastCalledWith({ y: 6 * 72, animated: false });

      await fireEvent.press(view.getByText(/^Day 3 · /));
      expect(scrollTo()).toHaveBeenLastCalledWith({ y: 0, animated: false });
    });

    it("keeps the now scroll for today", async () => {
      const d = new Date();
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      jest.useFakeTimers().setSystemTime(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0));
      mockTrips.itineraries = [makeTrip({ days: [{ id: "day_1", date: iso, items: [gardens({ slotIndex: 2 })] }] })];
      setWide();
      await openTripView();
      jest.useRealTimers();

      // 12:00 is 4 hours past 8 AM: 8 slots of 72, less the 120 above it.
      expect(scrollTo()).toHaveBeenCalledWith({ y: expect.any(Number), animated: false });
      expect(scrollTo().mock.calls.every(([a]: any) => a.y !== 2 * 72)).toBe(true);
    });

    it("does not scroll on selecting a day on a phone", async () => {
      mockTrips.itineraries = [tripOf([gardens({ slotIndex: 2 })], [gondola({ slotIndex: 6 })])];
      const view = await openTripView();
      scrollTo().mockClear();

      await fireEvent.press(view.getByText(/^Day 2 · /));
      expect(scrollTo()).not.toHaveBeenCalledWith({ y: 6 * 72, animated: false });
    });
  });

  it("holds the day beside the list for a trip with no days", async () => {
    mockTrips.itineraries = [makeTrip({ days: [] })];
    setWide();
    const view = await openTripView();

    expect(view.getByText("Hot Pools Weekend")).toBeTruthy();
    expect(view.queryByText("Days")).toBeNull();
  });
});

describe("a drive, wide", () => {
  const { DriveBlock, carSize } = require("@/components/itinerary/DriveBlock");
  const draw = (wide?: boolean) =>
    render(<DriveBlock fromLabel="Christchurch" toLabel="Dunedin" startSlot={4} slots={9} wide={wide} />);
  const gap = (v: any) => StyleSheet.flatten(v.getByTestId("drive-block").children[0].props.style).gap;

  // The stop's icon is 22 and 14 in (centre 25) on a phone, 24 and 14 in (26) wide; the
  // words stay 46 in either way. (Icons draw nothing under Jest, so the size is read from
  // the function that sets it.)
  it("puts the car on the stops' icon line, 1 pt further in", async () => {
    const phone = await draw();
    expect(14 + carSize(false) / 2).toBe(25);
    expect(14 + carSize(false) + gap(phone)).toBe(46);

    const wide = await draw(true);
    expect(14 + carSize(true) / 2).toBe(26);
    expect(14 + carSize(true) + gap(wide)).toBe(46);
  });
});
