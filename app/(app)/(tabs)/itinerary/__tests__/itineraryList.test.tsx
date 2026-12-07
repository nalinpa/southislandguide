// The Trips tab. A guest sees a sign-in card; with one trip (the cap,
// PLANNER.MAX_ITINERARIES) the tab opens it inline; someone with more, from before the cap
// was 1, gets the list. The signed-in user here has premium, unless a test takes it away:
// without it, the CreateItineraryModal is locked.

jest.mock("@/lib/uiKit", () => require("@/test/uiKitMock"));

// New Trip's sheet. It counts its mounts and holds a name typed into it, to tell the same sheet from a fresh one.
const mockSheet = { mounts: 0 };
jest.mock("@/components/itinerary/CreateItineraryModal", () => {
  const React = require("react");
  const { Text, TouchableOpacity, View } = require("react-native");
  const button = (label: string, onPress: () => void) =>
    React.createElement(TouchableOpacity, { onPress, accessibilityRole: "button" }, React.createElement(Text, null, label));
  return {
    CreateItineraryModal: ({ visible, locked, onClose, onCreated }: any) => {
      React.useEffect(() => {
        mockSheet.mounts++;
      }, []);
      const [name, setName] = React.useState("");
      return visible
        ? React.createElement(
            View,
            null,
            button(locked ? "Create Modal (locked)" : "Create Modal", () => onCreated("trip-new")),
            button("Type a trip name", () => setName("Hot Pools Weekend")),
            React.createElement(Text, null, `Trip name: ${name}`),
            button("Shut the sheet", onClose),
          )
        : null;
    },
  };
});

// Trip editing has its own tests; here it only needs to prove which trip id it was handed, and what it was given
// to show above the trip (TripOverview's header). It counts its mounts and holds an edit not yet saved (a stop open
// in its editor, with a note typed), to tell the same view from a fresh one.
const mockDetail = { mounts: 0 };
jest.mock("@/components/itinerary/ItineraryDetailView", () => {
  const React = require("react");
  const { Text, TouchableOpacity, View } = require("react-native");
  return {
    ItineraryDetailView: ({ tripId, header }: any) => {
      React.useEffect(() => {
        mockDetail.mounts++;
      }, []);
      const [draft, setDraft] = React.useState("");
      return React.createElement(
        View,
        null,
        header,
        React.createElement(Text, null, "Detail view for " + tripId),
        React.createElement(
          TouchableOpacity,
          { onPress: () => setDraft("bring cash"), accessibilityRole: "button" },
          React.createElement(Text, null, "Open a stop and type a note"),
        ),
        React.createElement(Text, null, `Draft: ${draft}`),
      );
    },
  };
});

// The guest's day view draws drives with this; its own tests load the engine.
jest.mock("@/components/itinerary/DriveBlock", () => ({ DriveBlock: () => null }));

jest.mock("react-native-safe-area-context", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    SafeAreaView: ({ children, style }: any) => React.createElement(View, { style }, children),
    useSafeAreaInsets: () => ({ top: 44, bottom: 34, left: 0, right: 0 }),
  };
});

const mockSession = { status: "authed", uid: "uid-1" } as any;
jest.mock("@/lib/providers/SessionProvider", () => ({ useSession: () => ({ session: mockSession }) }));

const mockGate = { premium: true, paidTrips: 0, loading: false, unknown: false };
jest.mock("@/lib/hooks/useEntitlementGate", () => ({ useEntitlementGate: () => mockGate }));

const mockTrips = {
  itineraries: [] as any[],
  loading: false,
  error: null as string | null,
  sessionExpired: false,
  refetch: jest.fn(),
};
jest.mock("@/lib/hooks/useItineraries", () => ({ useItineraries: () => mockTrips }));

// A guest's suggested trip looks its places up here; none are known, so it shows no towns.
jest.mock("@/lib/hooks/usePlaceLookup", () => ({
  usePlaceLookup: () => ({ places: () => undefined, list: [], ready: true, count: 0, err: "", refresh: jest.fn() }),
}));

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock("expo-router", () => ({
  get router() {
    return mockRouter;
  },
  // The top bar uses it to own the status bar while its screen is in front. Here the
  // screen is always "focused".
  useFocusEffect: (effect: () => void) => require("react").useEffect(effect, []),
}));

import React from "react";
import { Alert } from "react-native";
import { fireEvent, render, within } from "@testing-library/react-native";

import ItineraryListPage from "@/app/(app)/(tabs)/itinerary/index";
import { PLANNER } from "@/lib/constants/gameplay";
import { tokens } from "@/lib/ui/tokens";

const makeTrip = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  title: "Christchurch Trip " + id,
  startDate: "2026-10-01",
  endDate: "2026-10-03",
  days: [
    { id: "day_1", date: "2026-10-01", items: [] },
    { id: "day_2", date: "2026-10-02", items: [] },
    { id: "day_3", date: "2026-10-03", items: [] },
  ],
  ...over,
});

// Whether the first words come before the second on the screen, top to bottom as drawn.
const textOrder = (view: any, first: string, second: string) => {
  const words = view.getAllByText(/./).map((n: any) => [n.props.children].flat().join(""));
  return words.indexOf(first) >= 0 && words.indexOf(first) < words.indexOf(second);
};

beforeEach(() => {
  jest.clearAllMocks();
  mockSession.status = "authed";
  mockSession.uid = "uid-1";
  mockGate.premium = true;
  mockGate.loading = false;
  mockGate.unknown = false;
  mockTrips.itineraries = [];
  mockTrips.loading = false;
  mockTrips.error = null;
  mockTrips.sessionExpired = false;
});

describe("guest", () => {
  beforeEach(() => {
    mockSession.status = "guest";
    mockSession.uid = undefined;
  });

  it("offers a sign-in card instead of a trip list", async () => {
    const view = await render(<ItineraryListPage />);

    expect(view.getByText("Sign In to Plan a Trip")).toBeTruthy();
    expect(view.queryByText("Create new trip")).toBeNull();
  });

  // Mockup B (owner, 2026-11-10): the real suggested trip, locked. Since the design sweep it
  // comes first, with no count of days (its name says it) and the way to sign in in a row
  // under it (docs/plans/design-sweep.md).
  it("shows a locked suggested trip, then the way to sign in", async () => {
    const view = await render(<ItineraryListPage />);

    expect(view.getByText("A suggested trip")).toBeTruthy();
    expect(view.getByText("South Island in 7 Days")).toBeTruthy();
    expect(view.queryByText("7 days")).toBeNull();
    expect(view.getByText("Sign In to Plan a Trip")).toBeTruthy();
    expect(view.getAllByLabelText(/, locked$/)).toHaveLength(7);
  });

  // The open Duo: the sample on the list side, the open day beside it (guestDay.test.tsx), no teal bar.
  it("shows the sample on the list side, beside the day side, on the Duo", async () => {
    require("@blacksands/ui").__setWide(true, { width: 669, height: 951 });
    const view = await render(<ItineraryListPage />);

    expect(within(view.getByTestId("trip-list-pane")).getByText("South Island in 7 Days")).toBeTruthy();
    expect(view.getByTestId("trip-day-pane")).toBeTruthy();
    expect(view.queryByText("Trips")).toBeNull();
    expect(view.getByText("Sign In to Plan a Trip")).toBeTruthy();
    expect(view.getByText("Build My Trip")).toBeTruthy();
    expect(view.getByText("Sign In")).toBeTruthy();
  });

  it("asks a guest to sign in when they tap a day", async () => {
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const view = await render(<ItineraryListPage />);

    await fireEvent.press(view.getByText("Day 3"));

    expect(alertSpy).toHaveBeenCalledWith("Sign In Required", "Sign in to plan your trip.", expect.any(Array));
    alertSpy.mockRestore();
  });

  it("points a guest at the login screen", async () => {
    const view = await render(<ItineraryListPage />);

    await fireEvent.press(view.getByText("Sign In"));

    expect(mockRouter.push).toHaveBeenCalledWith("/(auth)/login");
  });

  // The owner, 2026-11-27: a trip-building button on the Trips tab while it has no trips. The quiz is open to
  // guests (its account step comes at the end), so it is the row's main button and signing in the second.
  it("opens the trip quiz from Build My Trip, the sign-in still beside it", async () => {
    const view = await render(<ItineraryListPage />);

    await fireEvent.press(view.getByText("Build My Trip"));

    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: "/build-trip", params: { from: "trips" } });
    // The kit's button kinds (test/uiKitMock): the quiz the main one, signing in the second.
    expect(view.getByText("Build My Trip").props.variant).toBe("primary");
    expect(view.getByText("Sign In").props.variant).toBe("secondary");
  });

  it("titles the screen in white on the brand bar", async () => {
    const view = await render(<ItineraryListPage />);

    expect(view.getByText("Trips")).toHaveStyle({ color: "#FFFFFF" });
  });
});

describe("loading and failure", () => {
  it("waits on the session", async () => {
    mockSession.status = "loading";
    const view = await render(<ItineraryListPage />);
    expect(view.getByText("Loading your trips…")).toBeTruthy();
  });

  it("waits on the trips", async () => {
    mockTrips.loading = true;
    const view = await render(<ItineraryListPage />);
    expect(view.getByText("Loading your trips…")).toBeTruthy();
  });

  it.each([
    ["no trips", []],
    ["more than one trip", [makeTrip("t1"), makeTrip("t2")]],
  ])("waits on what the account owns, with %s", async (_n, itineraries) => {
    mockGate.loading = true;
    mockTrips.itineraries = itineraries;
    const view = await render(<ItineraryListPage />);
    expect(view.getByText("Loading your trips…")).toBeTruthy();
    expect(view.queryByText("Christchurch Trip t1")).toBeNull();
  });

  // Task 12 review: the stop editor's Retry asks again for what the account owns, and with no answer saved that is
  // loading. A free user's one trip is drawn inline here, so the tab keeps that same trip view through it (the view
  // waits on what the account owns itself, keeping its stop editor, the edits not yet saved and the paywall page up).
  it("keeps a single trip's view, and the edits in it, through a reload of what the account owns", async () => {
    mockGate.premium = false;
    mockTrips.itineraries = [makeTrip("t1")];
    const view = await render(<ItineraryListPage />);
    await fireEvent.press(view.getByText("Open a stop and type a note"));
    const mounts = mockDetail.mounts;

    mockGate.loading = true;
    await view.rerender(<ItineraryListPage />);
    expect(view.queryByText("Loading your trips…")).toBeNull();
    expect(view.getByText("Draft: bring cash")).toBeTruthy();

    mockGate.loading = false;
    await view.rerender(<ItineraryListPage />);
    expect(view.getByText("Detail view for t1")).toBeTruthy();
    expect(view.getByText("Draft: bring cash")).toBeTruthy();
    expect(mockDetail.mounts).toBe(mounts);
  });

  it("still waits on the session and the trips before drawing a single trip", async () => {
    mockTrips.itineraries = [makeTrip("t1")];
    mockTrips.loading = true;
    const view = await render(<ItineraryListPage />);
    expect(view.getByText("Loading your trips…")).toBeTruthy();
    expect(view.queryByText("Detail view for t1")).toBeNull();
    await view.unmount();

    mockTrips.loading = false;
    mockSession.status = "loading";
    const again = await render(<ItineraryListPage />);
    expect(again.getByText("Loading your trips…")).toBeTruthy();
    expect(again.queryByText("Detail view for t1")).toBeNull();
  });

  // After 1.7: Try again on the sheet's "can't check" card asks again for what the account owns, and with no answer
  // saved that is loading. New Trip's sheet stays up through it, with what was typed in it; shut, the tab waits as
  // before. The list of several has the same sheet: an account from before one trip each, whose Create new trip
  // shows under a higher cap.
  describe("with New Trip's sheet open", () => {
    afterEach(() => jest.restoreAllMocks());

    it.each([
      ["no trips", [], false, "Create a Trip"],
      ["more than one trip", [makeTrip("t1"), makeTrip("t2")], true, "Create new trip"],
    ])("keeps the sheet, and what was typed in it, through a reload of what the account owns, with %s", async (_n, itineraries, premium, opens) => {
      jest.replaceProperty(PLANNER, "MAX_ITINERARIES", 3 as never);
      mockGate.premium = premium;
      mockTrips.itineraries = itineraries;
      const view = await render(<ItineraryListPage />);
      await fireEvent.press(view.getByText(opens));
      await fireEvent.press(view.getByText("Type a trip name"));
      const mounts = mockSheet.mounts;

      // Try again, with no answer saved: loading, and no premium to go on meanwhile
      Object.assign(mockGate, { loading: true, premium: false });
      await view.rerender(<ItineraryListPage />);
      expect(view.queryByText("Loading your trips…")).toBeNull();
      expect(view.getByText("Create Modal (locked)")).toBeTruthy();
      expect(view.getByText("Trip name: Hot Pools Weekend")).toBeTruthy();

      // the answer back
      Object.assign(mockGate, { loading: false, premium: true });
      await view.rerender(<ItineraryListPage />);
      expect(view.getByText("Create Modal")).toBeTruthy();
      expect(view.getByText("Trip name: Hot Pools Weekend")).toBeTruthy();
      expect(mockSheet.mounts).toBe(mounts);

      // shut: the tab waits on what the account owns, as before
      await fireEvent.press(view.getByText("Shut the sheet"));
      mockGate.loading = true;
      await view.rerender(<ItineraryListPage />);
      expect(view.getByText("Loading your trips…")).toBeTruthy();
    });

    it.each([
      ["the session", () => (mockSession.status = "loading")],
      ["the trips", () => (mockTrips.loading = true)],
    ])("still waits on %s with the sheet open", async (_n, loads) => {
      const view = await render(<ItineraryListPage />);
      await fireEvent.press(view.getByText("Create a Trip"));
      expect(view.getByText("Create Modal")).toBeTruthy();

      loads();
      await view.rerender(<ItineraryListPage />);
      expect(view.getByText("Loading your trips…")).toBeTruthy();
      expect(view.queryByText("Create Modal")).toBeNull();
    });
  });

  it("offers a retry when the trips couldn't be loaded", async () => {
    mockTrips.error = "Couldn't load your trips.";
    const view = await render(<ItineraryListPage />);

    expect(view.getByText("Couldn't load your trips")).toBeTruthy();
    await fireEvent.press(view.getByText("Try Again"));
    expect(mockTrips.refetch).toHaveBeenCalled();
    expect(view.queryByText("Sign In")).toBeNull();
  });

  it("offers Sign In as well as Try Again when the session expired", async () => {
    mockTrips.error = "Your session expired. Please sign in again.";
    mockTrips.sessionExpired = true;
    const view = await render(<ItineraryListPage />);

    expect(view.getByText("Try Again")).toBeTruthy();
    await fireEvent.press(view.getByText("Sign In"));
    expect(mockRouter.push).toHaveBeenCalledWith("/(auth)/login");
  });

  it("still lists what it has when a refetch fails", async () => {
    mockTrips.error = "Couldn't load your trips.";
    mockTrips.itineraries = [makeTrip("t1"), makeTrip("t2")];
    const view = await render(<ItineraryListPage />);

    expect(view.getByText("Trips")).toBeTruthy();
    expect(view.queryByText("Try Again")).toBeNull();
  });
});

describe("no trips yet", () => {
  // The trip quiz is the main way in (owner, 2026-11-27), New Trip's sheet the second.
  it("offers the trip quiz first, then a trip of their own", async () => {
    const view = await render(<ItineraryListPage />);

    expect(view.getByText("Answer a few questions and we’ll plan your days. Or create your own trip.")).toBeTruthy();
    // The empty state's main button and its second (the kit's own kinds for each, test/uiKitMock).
    expect(view.getByText("Build My Trip").props.variant).toBe("primary");
    expect(view.getByText("Create a Trip").props.variant).toBe("secondary");
    await fireEvent.press(view.getByText("Build My Trip"));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: "/build-trip", params: { from: "trips" } });
    expect(view.queryByText("Create Modal")).toBeNull();
  });

  // Only someone known not to have Premium is told it takes Premium (owner, 2026-12-07).
  it.each([
    ["has Premium", true, "Answer a few questions and we’ll plan your days. Or create your own trip."],
    ["is known not to have Premium", false, "Answer a few questions and we’ll plan your days. Or create your own trip with Premium."],
    // Final review M1: no answer from the payment service reads as no Premium; they may have it.
    ["can't be checked", false, "Answer a few questions and we’ll plan your days. Or create your own trip.", true],
  ])("gives someone who %s their own line under the empty list", async (_n, premium, line, unknown = false) => {
    mockGate.premium = premium;
    mockGate.unknown = unknown;
    const view = await render(<ItineraryListPage />);
    expect(view.getByText(line)).toBeTruthy();
    if (premium || unknown) expect(view.queryByText(/with Premium/)).toBeNull();
  });

  it("opens an unlocked create modal, and goes to the new trip once it exists", async () => {
    const view = await render(<ItineraryListPage />);

    await fireEvent.press(view.getByText("Create a Trip"));
    expect(view.getByText("Create Modal")).toBeTruthy();

    await fireEvent.press(view.getByText("Create Modal"));
    expect(mockRouter.replace).toHaveBeenCalledWith("/(app)/(tabs)/itinerary/trip-new");
  });
});

it("locks the create modal without premium", async () => {
  mockGate.premium = false;
  const view = await render(<ItineraryListPage />);

  await fireEvent.press(view.getByText("Create a Trip"));
  expect(view.getByText("Create Modal (locked)")).toBeTruthy();
});

describe("with trips", () => {
  it("opens a single trip inline instead of a list of one", async () => {
    mockTrips.itineraries = [makeTrip("t1")];
    const view = await render(<ItineraryListPage />);

    expect(view.getByText("Detail view for t1")).toBeTruthy();
    expect(view.queryByText("Christchurch Trip t1")).toBeNull();
  });

  // Decision 8 and call 5 (docs/plans/1.7-design.md, the build plan): always there, so someone with a trip can build
  // another, which replaces it (the quiz asks first). The trip's menu keeps its Build a New Trip.
  it("Build My Trip shows at the top of the Trips tab, above the trip", async () => {
    mockTrips.itineraries = [makeTrip("t1")];
    const view = await render(<ItineraryListPage />);

    expect(textOrder(view, "Build My Trip", "Detail view for t1")).toBe(true);
    await fireEvent.press(view.getByText("Build My Trip"));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: "/build-trip", params: { from: "trips" } });
  });

  // An account from before one trip each: at the top of its list too.
  it("shows Build My Trip above the list of trips", async () => {
    mockTrips.itineraries = [makeTrip("t1"), makeTrip("t2")];
    const view = await render(<ItineraryListPage />);

    expect(textOrder(view, "Build My Trip", "Christchurch Trip t1")).toBe(true);
    await fireEvent.press(view.getByText("Build My Trip"));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: "/build-trip", params: { from: "trips" } });
  });

  it("lists trips when there's more than one", async () => {
    mockTrips.itineraries = [makeTrip("t1"), makeTrip("t2")];
    const view = await render(<ItineraryListPage />);

    expect(view.getByText("Trips")).toBeTruthy();
    expect(view.getByText("Christchurch Trip t1")).toBeTruthy();
    expect(view.getByText("Christchurch Trip t2")).toBeTruthy();
  });

  it("lets a long route-named trip title take two lines", async () => {
    const long = "21 Days: Queenstown, Milford Sound and Aoraki / Mount Cook";
    mockTrips.itineraries = [makeTrip("t1", { title: long }), makeTrip("t2")];
    const view = await render(<ItineraryListPage />);

    expect(view.getByText(long).props.numberOfLines).toBe(2);
  });

  it("shows each trip's dates and length", async () => {
    mockTrips.itineraries = [makeTrip("t1"), makeTrip("t2")];
    const view = await render(<ItineraryListPage />);

    expect(view.getAllByText(/1 Oct — 3 Oct · 3 days/)).toHaveLength(2);
  });

  it("shows one date and a singular day for a day trip", async () => {
    mockTrips.itineraries = [
      makeTrip("t1", { endDate: "2026-10-01", days: [{ id: "day_1", date: "2026-10-01", items: [] }] }),
      makeTrip("t2"),
    ];
    const view = await render(<ItineraryListPage />);

    expect(view.getByText(/^1 Oct · 1 day$/)).toBeTruthy();
  });

  it("opens the trip that was tapped", async () => {
    mockTrips.itineraries = [makeTrip("t1"), makeTrip("t2")];
    const view = await render(<ItineraryListPage />);

    await fireEvent.press(view.getByText("Christchurch Trip t2"));

    expect(mockRouter.push).toHaveBeenCalledWith("/(app)/(tabs)/itinerary/t2");
  });

  it("stops offering new trips at the cap", async () => {
    mockTrips.itineraries = Array.from({ length: PLANNER.MAX_ITINERARIES + 1 }, (_, i) => makeTrip("t" + i));
    const view = await render(<ItineraryListPage />);

    expect(view.queryByText("Create new trip")).toBeNull();
  });

  it("titles the list in white on the brand bar", async () => {
    mockTrips.itineraries = [makeTrip("t1"), makeTrip("t2")];
    const view = await render(<ItineraryListPage />);

    expect(view.getByText("Trips")).toHaveStyle({ color: "#FFFFFF" });
  });
});
