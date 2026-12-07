// A place's detail screen: the add-to-itinerary flow (signed-in only, never for Stay, and
// which modal opens depends on how many trips the user has), and Share opening
// /share-frame with the place's id and name. Routed through expo-router's renderRouter
// rather than a hand-mocked expo-router, so the Share assertion is on the real pathname and
// params the share screen will read.
//
// A premium place without premium shows its teaser and the unlock card; Add to Trip asks for premium.

// The engine's two sheets on this page record the props the page hands them, so a test can
// see whether it asked for the wide card. Everything else is the shared stand-in.
const mockSheets: { trip?: any; review?: any } = {};
jest.mock("@/lib/uiKit", () => {
  const kit = require("@/test/uiKitMock");
  const ReviewModal = (p: any) => {
    mockSheets.review = p;
    return kit.ReviewModal(p);
  };
  return {
    ...kit,
    ReviewModal,
    components: {
      ...kit.components,
      ReviewModal,
      TripChoiceSheet: (p: any) => {
        mockSheets.trip = p;
        return kit.components.TripChoiceSheet(p);
      },
    },
  };
});

// Counts how often the page's stateful pieces mount: a layout switch that swaps subtrees
// remounts them (the scroll offset and an open sheet go with it).
const mockMounts = { actions: 0 };
jest.mock("@/components/sites/detail/ActionsBar", () => {
  const React = require("react");
  const actual = jest.requireActual("@/components/sites/detail/ActionsBar");
  return {
    ...actual,
    QuickActions: (p: any) => {
      React.useEffect(() => {
        mockMounts.actions++;
      }, []);
      return actual.QuickActions(p);
    },
  };
});

jest.mock("@/components/itinerary/CreateItineraryModal", () => {
  const React = require("react");
  const { Text, TouchableOpacity } = require("react-native");
  return {
    CreateItineraryModal: ({ visible, onCreated }: any) =>
      visible
        ? React.createElement(
            TouchableOpacity,
            { onPress: () => onCreated("trip-new"), accessibilityRole: "button" },
            React.createElement(Text, null, "Create Trip Modal"),
          )
        : null,
  };
});
jest.mock("@/components/itinerary/AddToTripModal", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return {
    AddToTripModal: ({ site, initialItineraryId }: any) =>
      site
        ? React.createElement(Text, null, `Add ${site.name} to ${initialItineraryId ?? "a trip"}`)
        : null,
  };
});

jest.mock("@/lib/analytics", () => ({ logEvent: jest.fn() }));

const mockGate = {
  premium: true,
  loading: false,
  unknown: false,
  fetching: false,
  failed: false,
  recheck: jest.fn(),
  entitledProductIds: new Set<string>(),
  isSiteLocked: (s: any) => !!s.isPremium && !mockGate.premium,
};
// A test can change what the account owns while the place is up (setGate, below), as a fresh answer would: the screen is
// drawn again.
const mockGateStore = { version: 0, listeners: new Set<() => void>() };
jest.mock("@/lib/hooks/useEntitlementGate", () => ({
  useEntitlementGate: () => {
    require("react").useSyncExternalStore(
      (l: () => void) => {
        mockGateStore.listeners.add(l);
        return () => mockGateStore.listeners.delete(l);
      },
      () => mockGateStore.version,
    );
    return mockGate;
  },
}));
const mockBuy = jest.fn();
const mockPurchase = { prices: {} as Record<string, string>, requestBuy: mockBuy, purchasingProductId: null as string | null, pendingProductId: null as string | null, error: null as any };
jest.mock("@/lib/iap/PurchaseProvider", () => ({ usePurchaseContext: () => mockPurchase }));

const mockSession = { status: "authed", uid: "uid-1" } as any;
jest.mock("@/lib/providers/SessionProvider", () => ({ useSession: () => ({ session: mockSession }) }));

const mockSavedSites = { savedSiteIds: new Set<string>(), toggleSavedSite: jest.fn() };
jest.mock("@/lib/hooks/useSavedSites", () => ({ useSavedSites: () => mockSavedSites }));
const mockTrips = { itineraries: [] as unknown[], addFlow: "create" as "create" | "choose" | "pick" | null };
jest.mock("@/lib/hooks/useItineraries", () => ({ useItineraries: () => mockTrips }));

const mockBag = {
  site: null as any,
  siteLoading: false,
  siteErr: null as string | null,
  myRating: null as number | null,
  avgRating: 4.5,
  ratingCount: 12,
  saveReview: jest.fn(),
};
jest.mock("@/lib/hooksBag", () => ({
  hooksBag: {
    useLocation: () => ({ location: mockBag.site, loading: mockBag.siteLoading, err: mockBag.siteErr }),
    useLocationReviewsSummary: () => ({
      avgRating: mockBag.avgRating,
      ratingCount: mockBag.ratingCount,
      myRating: mockBag.myRating,
      myText: "",
      saving: false,
      saveReview: mockBag.saveReview,
    }),
    useDraftsStore: () => ({ drafts: {}, setDraft: jest.fn(), clearDraft: jest.fn() }),
    // The latest review's box reads these two; no reviews and nobody blocked here.
    usePublicReviews: () => ({ reviews: [], loading: false, err: null, refresh: jest.fn() }),
    useBlockedUsers: () => ({ data: [] }),
  },
}));

// The opening tour's hook (lib/tour). A target carries a testID naming its step, so a test
// can see what the tour would point at.
jest.mock("@/lib/tour/useTourTarget", () => ({
  useTourTarget: (id: string) => ({ ref: { current: null }, onLayout: () => {}, testID: "tour-target-" + id }),
}));

// The bottom inset is the only one a test varies (the footer's padding); the rest stay as the
// library's test provider gives them.
const mockBottomInset = { value: undefined as number | undefined };
jest.mock("react-native-safe-area-context", () => {
  const actual = jest.requireActual("react-native-safe-area-context");
  return {
    ...actual,
    useSafeAreaInsets: () => {
      const insets = actual.useSafeAreaInsets();
      return mockBottomInset.value === undefined ? insets : { ...insets, bottom: mockBottomInset.value };
    },
  };
});

const mockNet = { isConnected: true as boolean | null };
jest.mock("@react-native-community/netinfo", () => ({ useNetInfo: () => mockNet }));

jest.mock("expo-haptics", () => ({
  notificationAsync: jest.fn(),
  NotificationFeedbackType: { Success: 1, Error: 2 },
}));

import React from "react";
import { act } from "@testing-library/react-native";
import { Alert, StyleSheet, Text } from "react-native";
import { router } from "expo-router";
import { fireEvent, renderRouter, screen, within } from "expo-router/testing-library";

import SiteDetailRoute from "@/app/(app)/(tabs)/sites/[siteId]/index";
import { logEvent } from "@/lib/analytics";
import { includedIn } from "@/lib/constants/paywall";
import type { Site } from "@/lib/models";
import { darkEdge, tokens } from "@/lib/ui/tokens";
import { outline, unnamed } from "@/test/a11y";

const makeSite = (over: Partial<Site> = {}): Site => ({
  id: "site-1",
  name: "Riccarton Bush",
  slug: "riccarton-bush",
  lat: -43.53,
  lng: 172.6,
  category: ["Walks"],
  description: "Old-growth kahikatea forest in the middle of the city.\nLocal tip: go early for the birds.",
  active: true,
  imageUrl: "https://example.test/bush.jpg",
  ...over,
});

// Router 58's renderRouter is async and its result carries getPathname() and friends.
// (Its toHavePathname matchers work at runtime but aren't typed for @types/jest, so plain
// toBe/toEqual keep `npm run typecheck` clean.)
let route: Awaited<ReturnType<typeof renderRouter>>;
const openDetail = async (id = "site-1") => {
  route = await renderRouter(
    {
      "(app)/(tabs)/sites/[siteId]/index": SiteDetailRoute,
      "(app)/(tabs)/sites/[siteId]/reviews": () => <Text>Reviews Route</Text>,
      "share-frame": () => <Text>Share Route</Text>,
    },
    { initialUrl: `/sites/${id}` },
  );
};

const setGate = (changes: Partial<typeof mockGate>) =>
  act(async () => {
    Object.assign(mockGate, changes);
    mockGateStore.version++;
    mockGateStore.listeners.forEach((l) => l());
  });
const shownCount = () => (logEvent as jest.Mock).mock.calls.filter((c) => c[0] === "paywall_shown").length;

// renderRouter switches jest to fake timers and leaves them on.
afterEach(() => {
  jest.useRealTimers();
  mockBottomInset.value = undefined;
});

beforeEach(() => {
  jest.clearAllMocks();
  mockSession.status = "authed";
  mockSession.uid = "uid-1";
  mockSavedSites.savedSiteIds = new Set();
  mockTrips.itineraries = [];
  mockTrips.addFlow = "create";
  mockBag.site = makeSite();
  mockBag.siteLoading = false;
  mockBag.siteErr = null;
  mockBag.myRating = null;
  mockBag.avgRating = 4.5;
  mockBag.ratingCount = 12;
  mockBag.saveReview = jest.fn().mockResolvedValue({ ok: true });
  mockNet.isConnected = true;
  mockSheets.trip = undefined;
  mockSheets.review = undefined;
  mockMounts.actions = 0;
  Object.assign(mockGate, { premium: true, loading: false, unknown: false, fetching: false, failed: false, entitledProductIds: new Set() });
  Object.assign(mockPurchase, { prices: {}, purchasingProductId: null, pendingProductId: null, error: null });
});

describe("analytics", () => {
  it("opening a place logs place_opened once", async () => {
    await openDetail();
    expect(logEvent).toHaveBeenCalledTimes(1);
    expect(logEvent).toHaveBeenCalledWith("place_opened");
  });
});

describe("what it shows", () => {
  it("waits on the session before deciding what to show", async () => {
    mockSession.status = "loading";
    await openDetail();
    expect(screen.getByText("Loading...")).toBeTruthy();
  });

  it("says the place wasn't found rather than rendering an empty page", async () => {
    mockBag.site = null;
    await openDetail();
    expect(screen.getByText("Place Not Found")).toBeTruthy();
  });

  it("shows the name, the category and the description, with the local tip pulled out", async () => {
    await openDetail();

    // Twice: the page title, and the bar that fades in at the top once the page scrolls,
    // so the back button never sits on top of the text and the place stays named.
    expect(screen.getAllByText("Riccarton Bush")).toHaveLength(2);
    expect(screen.getByText("Walks")).toBeTruthy();
    expect(screen.getByText("Old-growth kahikatea forest in the middle of the city.")).toBeTruthy();
    expect(screen.getByText("Local tip")).toBeTruthy();
    expect(screen.getByText("go early for the birds.")).toBeTruthy();
  });

  it("credits the photographer over the photo", async () => {
    mockBag.site = makeSite({ imageCredit: "Miles Holden" });
    await openDetail();

    expect(screen.getByText("Photo: Miles Holden")).toBeTruthy();
  });

  it("puts each clause of the hours note on its own line", async () => {
    mockBag.site = makeSite({ hoursNote: "open daily 7am-dusk; dogs on lead" });
    await openDetail();

    expect(screen.getByText("Good to know")).toBeTruthy();
    expect(screen.getByText("Open daily 7am-dusk")).toBeTruthy();
    expect(screen.getByText("Dogs on lead")).toBeTruthy();
  });

  it("offers a website link only for an http(s) url", async () => {
    mockBag.site = makeSite({ website: "riccartonhouse.co.nz" });
    await openDetail();
    expect(screen.queryByLabelText("Open website")).toBeNull();
  });

  it("links a proper website", async () => {
    mockBag.site = makeSite({ website: "https://riccartonhouse.co.nz" });
    await openDetail();
    expect(screen.getByLabelText("Open website")).toBeTruthy();
  });
});

// Under the title: rating, category, price and website as one quiet line of text,
// where there used to be three differently coloured pills.
describe("the facts line", () => {
  it("leads with the rating when the place has reviews", async () => {
    await openDetail();

    expect(screen.getByText("4.5")).toBeTruthy();
    expect(screen.getByText("(12)")).toBeTruthy();
  });

  it("leaves the rating out when nobody has reviewed the place", async () => {
    mockBag.ratingCount = 0;
    mockBag.avgRating = 0;
    await openDetail();

    expect(screen.queryByText("0.0")).toBeNull();
    expect(screen.queryByText("(0)")).toBeNull();
  });

  it("gives the price in words", async () => {
    mockBag.site = makeSite({ price: "Moderate" });
    await openDetail();
    expect(screen.getByText("Moderate")).toBeTruthy();
  });
});

// The highlight colour marks the page's best line (the local tip), its main action, and
// what the user has already done here.
describe("highlight", () => {
  it("sets the local tip in the highlight colour", async () => {
    await openDetail();
    expect(screen.getByText("Local tip")).toHaveStyle({ color: tokens.colors.highlight });
  });

  it("draws the add-to-itinerary button in the highlight colour", async () => {
    await openDetail();
    // The kit's button since the design sweep: its fill is the tokens' primary button.
    expect(screen.getByRole("button", { name: "+ Add to Trip" })).toBeTruthy();
    expect(tokens.button.primary.bg).toBe(tokens.colors.highlight);
  });

  // The four actions share one white card that is raised off the sheet: it stands out by
  // being the only raised surface on the page, not by being a block of colour.
  it("puts the actions in one raised white bar", async () => {
    await openDetail();

    // getByRole only matches accessibility elements, and the bar deliberately isn't one:
    // that would merge its four buttons into a single VoiceOver stop. So walk up to it.
    let bar: any = screen.getByText("Directions");
    while (bar && bar.props.accessibilityRole !== "toolbar") bar = bar.parent;

    expect(bar).toHaveStyle({ backgroundColor: tokens.colors.bgCard });
    expect(StyleSheet.flatten(bar.props.style).shadowOpacity).toBeGreaterThan(0);
    expect(bar).not.toHaveStyle({ overflow: "hidden" });
  });

  it("leaves Save neutral until the place is saved", async () => {
    await openDetail();
    expect(screen.getByText("Save")).not.toHaveStyle({ color: tokens.colors.highlight });
  });

  it("marks a saved place in the highlight colour", async () => {
    mockSavedSites.savedSiteIds = new Set(["site-1"]);
    await openDetail();
    expect(screen.getByText("Saved")).toHaveStyle({ color: tokens.colors.highlight });
  });
});

describe("adding to an itinerary", () => {
  it("asks a guest to sign in, opening nothing", async () => {
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    mockSession.status = "guest";
    mockSession.uid = undefined;
    mockTrips.addFlow = null;
    await openDetail();

    await fireEvent.press(screen.getByText("+ Add to Trip"));

    expect(alertSpy).toHaveBeenCalledWith("Sign In Required", "Sign in to plan your trip.", [
      { text: "Cancel", style: "cancel" },
      { text: "Sign In", onPress: expect.any(Function) },
    ]);
    expect(screen.queryByText("Create Trip Modal")).toBeNull();
    alertSpy.mockRestore();
  });

  it("is not offered for a Stay", async () => {
    mockBag.site = makeSite({ category: ["Stay"] });
    await openDetail();
    expect(screen.queryByText("+ Add to Trip")).toBeNull();
  });

  it("is not offered for a place with Stay among its categories", async () => {
    mockBag.site = makeSite({ category: ["Food", "Stay"] });
    await openDetail();
    expect(screen.queryByText("+ Add to Trip")).toBeNull();
  });

  it("goes straight to creating a trip when the user has none, then adds the place to it", async () => {
    await openDetail();

    await fireEvent.press(screen.getByText("+ Add to Trip"));
    expect(screen.getByText("Create Trip Modal")).toBeTruthy();

    await fireEvent.press(screen.getByText("Create Trip Modal"));
    expect(screen.getByText("Add Riccarton Bush to trip-new")).toBeTruthy();
  });

  it("asks whether to use an existing trip or a new one when under the trip limit", async () => {
    mockTrips.addFlow = "choose";
    await openDetail();

    await fireEvent.press(screen.getByText("+ Add to Trip"));
    await fireEvent.press(screen.getByText("Add to Existing"));

    expect(screen.getByText("Add Riccarton Bush to a trip")).toBeTruthy();
  });

  it("can start a new trip from that choice instead", async () => {
    mockTrips.addFlow = "choose";
    await openDetail();

    await fireEvent.press(screen.getByText("+ Add to Trip"));
    await fireEvent.press(screen.getByText("Create New"));

    expect(screen.getByText("Create Trip Modal")).toBeTruthy();
  });

  it("goes straight to picking a trip at the trip limit", async () => {
    mockTrips.addFlow = "pick";
    await openDetail();

    await fireEvent.press(screen.getByText("+ Add to Trip"));

    expect(screen.queryByText("Add to Existing")).toBeNull();
    expect(screen.getByText("Add Riccarton Bush to a trip")).toBeTruthy();
  });

  it("says to reconnect, and does nothing, while offline", async () => {
    mockNet.isConnected = false;
    await openDetail();

    await fireEvent.press(screen.getByText("Reconnect to Add to Trip"));

    expect(screen.queryByText("Create Trip Modal")).toBeNull();
  });

  // Before the trips arrive: an empty list used to send someone with three trips off to make a fourth.
  it("does nothing until the trips are known", async () => {
    mockTrips.addFlow = null;
    await openDetail();

    await fireEvent.press(screen.getByText("+ Add to Trip"));

    expect(screen.queryByText("Create Trip Modal")).toBeNull();
    expect(screen.queryByText("Add to Existing")).toBeNull();
    expect(screen.queryByText("Add Riccarton Bush to a trip")).toBeNull();
  });
});

describe("without premium", () => {
  const teaser = () => makeSite({ id: "site-1", isPremium: true, description: "" , hoursNote: undefined });
  beforeEach(() => {
    mockGate.premium = false;
  });

  it("a locked place shows the unlock card; unknown shows Can’t check your purchases with Try Again", async () => {
    mockBag.site = teaser();
    await openDetail();
    expect(screen.getAllByText("Riccarton Bush").length).toBeGreaterThan(0);
    expect(screen.getByText("Unlock This Place")).toBeTruthy();
    expect(screen.queryByText("+ Add to Trip")).toBeNull();
    // A-5: the card's Unlock opens the page; only the page's own button buys, and the page stays up to report it.
    await fireEvent.press(screen.getByText("Unlock Premium"));
    expect(mockBuy).not.toHaveBeenCalled();
    // The page asks again as it opens (final review I1).
    expect(mockGate.recheck).toHaveBeenCalledTimes(1);
    await fireEvent.press(within(screen.getByTestId("paywall-bar")).getByText("Unlock Premium"));
    expect(mockBuy).toHaveBeenCalledWith("kiwiguide_premium");
    expect(screen.getByTestId("paywall-page")).toBeTruthy();

    // Can't tell what they own: never offer a purchase; ask to look again.
    mockGate.unknown = true;
    await openDetail();
    expect(screen.getByText("Can’t check your purchases")).toBeTruthy();
    expect(screen.queryByText("Unlock Premium")).toBeNull();
    expect(screen.queryByText("Unlock This Place")).toBeNull();
    await fireEvent.press(screen.getByText("Try Again"));
    expect(mockGate.recheck).toHaveBeenCalledTimes(2);
  });

  // Final review I1: the answer held may miss Premium bought on the website since. While the page's own check is on its
  // way its button is held; if that check fails, the page is "can't check" and sells nothing.
  it("holds the page's button while a check is on its way, and can't check when it failed", async () => {
    mockBag.site = teaser();
    await openDetail();
    await fireEvent.press(screen.getByText("Unlock Premium"));
    await setGate({ fetching: true });
    await fireEvent.press(within(screen.getByTestId("paywall-bar")).getByText("Loading…"));
    expect(mockBuy).not.toHaveBeenCalled();

    await setGate({ fetching: false, failed: true });
    expect(within(screen.getByTestId("paywall")).getByText("Can’t check your purchases")).toBeTruthy();
    expect(screen.queryByTestId("paywall-bar")).toBeNull();
    expect(mockBuy).not.toHaveBeenCalled();
  });

  it("the unlock card carries the store's price when known", async () => {
    mockBag.site = teaser();
    mockPurchase.prices = { kiwiguide_premium: "NZ$24.99" };
    await openDetail();
    expect(screen.getByText("Unlock Premium · NZ$24.99")).toBeTruthy();
  });

  it("shows the purchase's progress in place of the card", async () => {
    mockBag.site = teaser();
    mockPurchase.purchasingProductId = "kiwiguide_premium";
    mockPurchase.error = { productId: "kiwiguide_premium", message: "Went wrong" };
    await openDetail();
    expect(screen.queryByText("Unlock This Place")).toBeNull();
    expect(screen.getByText("Finishing your purchase. This can take a moment.")).toBeTruthy();
  });

  it("waits while purchases load: neither the card nor the page", async () => {
    mockBag.site = teaser();
    mockGate.loading = true;
    await openDetail();
    expect(screen.getByText("Loading...")).toBeTruthy();
    expect(screen.queryByText("Unlock This Place")).toBeNull();
  });

  it("a free place is open, and Add to Trip asks for premium", async () => {
    await openDetail();
    expect(screen.getByText("Old-growth kahikatea forest in the middle of the city.")).toBeTruthy();
    expect(screen.queryByText("Unlock This Place")).toBeNull();

    await fireEvent.press(screen.getByText("+ Add to Trip"));

    expect(screen.queryByText("Create Trip Modal")).toBeNull();
    expect(screen.getByText("Unlock Premium")).toBeTruthy();
    expect(logEvent).toHaveBeenCalledWith("paywall_shown", { from: "place", product: "kiwiguide_premium" });
    await fireEvent.press(screen.getByText("Unlock Premium"));
    expect(mockBuy).toHaveBeenCalledWith("kiwiguide_premium");
  });

  it("Add to Trip checks again, never sells, while purchases can't be checked", async () => {
    mockGate.unknown = true;
    await openDetail();

    await fireEvent.press(screen.getByText("+ Add to Trip"));

    expect(screen.getByText("Can’t check your purchases")).toBeTruthy();
    expect(screen.queryByText("Unlock Premium")).toBeNull();
    expect(logEvent).not.toHaveBeenCalledWith("paywall_shown", expect.anything());
  });

  it("a guest is asked to sign in before the paywall", async () => {
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    mockSession.status = "guest";
    mockSession.uid = undefined;
    await openDetail();

    await fireEvent.press(screen.getByText("+ Add to Trip"));

    expect(alertSpy).toHaveBeenCalledWith("Sign In Required", "Sign in to plan your trip.", expect.any(Array));
    expect(screen.queryByText("Unlock Premium")).toBeNull();
    alertSpy.mockRestore();
  });

  // Task 11, open point 2: the place's loading screen while what the account owns reloads keeps the paywall up, the same
  // one: never shut and opened afresh, so it is logged once for the one opening. Its button is held while it checks
  // (Task S: a reload after a known answer, as the provider's forgetOwned makes, sells nothing), then live again.
  it("keeps the same paywall up while what the account owns reloads, its button held, logged once", async () => {
    await openDetail();
    await fireEvent.press(screen.getByText("+ Add to Trip"));
    expect(screen.getByText("Unlock Premium")).toBeTruthy();
    expect(shownCount()).toBe(1);

    await setGate({ loading: true });
    expect(screen.getByText("Loading...")).toBeTruthy();
    expect(screen.queryByText("Unlock Premium")).toBeNull();
    const held = within(screen.getByTestId("paywall-bar")).getByRole("button", { name: "Loading…" });
    expect(held.props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(held);
    expect(mockBuy).not.toHaveBeenCalled();

    await setGate({ loading: false });
    await fireEvent.press(screen.getByText("Unlock Premium"));
    expect(mockBuy).toHaveBeenCalledWith("kiwiguide_premium");
    expect(shownCount()).toBe(1);
  });

  it("goes from Can't check to the page through the reload, never shut", async () => {
    mockGate.unknown = true;
    await openDetail();
    await fireEvent.press(screen.getByText("+ Add to Trip"));
    await fireEvent.press(screen.getByText("Try Again"));

    await setGate({ loading: true });
    expect(screen.getByText("Loading...")).toBeTruthy();
    expect(screen.getByText("Can’t check your purchases")).toBeTruthy();

    await setGate({ loading: false, unknown: false });
    expect(screen.getByText("Unlock Premium")).toBeTruthy();
    expect(shownCount()).toBe(1);
  });

  // Try Again asks again, and with no answer saved the gate says loading, not unknown, until the answer comes: the
  // paywall stays the can't check card through that reload, never the page with its Buy button.
  it("stays Can't check, never selling, while Try Again's answer reloads", async () => {
    mockGate.unknown = true;
    await openDetail();
    await fireEvent.press(screen.getByText("+ Add to Trip"));
    await fireEvent.press(screen.getByText("Try Again"));
    expect(mockGate.recheck).toHaveBeenCalledTimes(1);

    await setGate({ loading: true, unknown: false });
    expect(screen.getByText("Loading...")).toBeTruthy();
    expect(screen.getByText("Can’t check your purchases")).toBeTruthy();
    expect(screen.queryByText("Unlock Premium")).toBeNull();
    expect(shownCount()).toBe(0);

    await setGate({ loading: false });
    expect(screen.getByText("Unlock Premium")).toBeTruthy();
    expect(mockBuy).not.toHaveBeenCalled();
  });

  // The answer is Premium: the paywall shuts as it comes, never drawn (and logged) as the page first.
  it("never draws or logs the page when Try Again's answer is Premium", async () => {
    mockGate.unknown = true;
    await openDetail();
    await fireEvent.press(screen.getByText("+ Add to Trip"));
    await fireEvent.press(screen.getByText("Try Again"));
    await setGate({ loading: true, unknown: false });

    await setGate({ loading: false, premium: true });
    expect(shownCount()).toBe(0);
    expect(screen.queryByTestId("paywall")).toBeNull();
  });

  // A-6: the paywall's Close is its own, in its top row.
  it("closes the paywall with its own Close, in its top row", async () => {
    await openDetail();
    await fireEvent.press(screen.getByText("+ Add to Trip"));

    await fireEvent.press(within(screen.getByTestId("paywall-top")).getByRole("button", { name: "Close" }));

    expect(screen.queryByTestId("paywall-top")).toBeNull();
    expect(mockBuy).not.toHaveBeenCalled();
  });
});

// A-5 (Task 12): the locked place's own Unlock opens the paywall page with the card's title, line and price label,
// over the locked place; the page's button is the only one that buys.
describe("the locked place's paywall page", () => {
  const TITLE = "Unlock This Place";
  const LINE = "This is a Premium place. Unlock Premium to see its details and leave a review.";
  const scroll = () => within(screen.getByTestId("paywall-scroll"));
  const bar = () => within(screen.getByTestId("paywall-bar"));
  const openPage = async () => {
    await openDetail();
    await fireEvent.press(screen.getByText(mockPurchase.prices.kiwiguide_premium ? "Unlock Premium · NZ$24.99" : "Unlock Premium"));
  };
  beforeEach(() => {
    mockGate.premium = false;
    mockBag.site = makeSite({ isPremium: true, description: "", hoursNote: undefined });
  });

  it("has the card's own title, line and price label, Premium's list, and buys only from its button", async () => {
    mockPurchase.prices = { kiwiguide_premium: "NZ$24.99" };
    await openPage();

    expect(scroll().getByRole("header", { name: TITLE })).toBeTruthy();
    expect(scroll().getByText(LINE)).toBeTruthy();
    expect(scroll().getByText("What’s included")).toBeTruthy();
    expect(scroll().getByText("Every place in the guide")).toBeTruthy();
    for (const words of ["You also get:", "Your trip, day by day", "Questions"]) expect(screen.queryByText(words)).toBeNull();
    expect(logEvent).toHaveBeenCalledWith("paywall_shown", { from: "place", product: "kiwiguide_premium" });
    expect(mockBuy).not.toHaveBeenCalled();

    await fireEvent.press(bar().getByText("Unlock Premium · NZ$24.99"));
    expect(mockBuy).toHaveBeenCalledTimes(1);
    expect(mockBuy).toHaveBeenCalledWith("kiwiguide_premium");
  });

  it("reads, top to bottom: the card's title and line, Premium's list, the card's button", async () => {
    mockPurchase.prices = { kiwiguide_premium: "NZ$24.99" };
    await openPage();
    const items = includedIn("kiwiguide_premium").map(({ name, line }) => `paywall > paywall-scroll > paywall-included > line "${name}. ${line}"`);

    expect(outline(screen.getByTestId("paywall") as never).split("\n")).toEqual([
      'paywall > paywall-top > button "Close"',
      `paywall > paywall-scroll > header "${TITLE}"`,
      `paywall > paywall-scroll > line "${LINE}"`,
      `paywall > paywall-scroll > header "What’s included"`,
      ...items,
      'paywall > paywall-bar > paywall-column > button "Unlock Premium · NZ$24.99"',
      'paywall > paywall-bar > paywall-column > line "One payment. No subscription."',
      'paywall > paywall-bar > paywall-column > button "Not Now"',
    ]);
    expect(unnamed(screen.getByTestId("paywall") as never)).toEqual([]);
  });

  it("shuts itself once Premium shows", async () => {
    await openPage();
    expect(screen.getByTestId("paywall-page")).toBeTruthy();

    await setGate({ premium: true });

    expect(screen.queryByTestId("paywall-page")).toBeNull();
    expect(screen.queryByText(TITLE)).toBeNull();
  });

  // Part A point 1: the provider (mocked here) asks a guest to sign in and opens the login screen, which would be under
  // the page; so the page shuts as the buy is handed over.
  it("a guest's Unlock shuts the page and hands the buy to the provider", async () => {
    mockSession.status = "guest";
    mockSession.uid = undefined;
    await openPage();
    expect(scroll().getByText(LINE)).toBeTruthy();

    await fireEvent.press(bar().getByText("Unlock Premium"));

    expect(screen.queryByTestId("paywall-page")).toBeNull();
    expect(mockBuy).toHaveBeenCalledTimes(1);
    expect(mockBuy).toHaveBeenCalledWith("kiwiguide_premium");
  });

  it("says a failed purchase in its bar, and on the place once it's shut", async () => {
    await openPage();
    mockPurchase.error = { productId: "kiwiguide_premium", message: "linked to another account" };
    await setGate({});
    expect(bar().getByText("linked to another account")).toBeTruthy();

    await fireEvent.press(within(screen.getByTestId("paywall-top")).getByRole("button", { name: "Close" }));

    expect(screen.queryByTestId("paywall-page")).toBeNull();
    expect(screen.getByText("linked to another account")).toBeTruthy();
  });

  it("shows the purchase under way in its bar, and in place of the card once it's shut", async () => {
    await openPage();
    mockPurchase.pendingProductId = "kiwiguide_premium";
    await setGate({});
    expect(bar().getByText("Finishing your purchase. This can take a moment.")).toBeTruthy();

    await fireEvent.press(bar().getByText("Not Now"));

    expect(screen.queryByTestId("paywall-page")).toBeNull();
    expect(screen.getByText("Finishing your purchase. This can take a moment.")).toBeTruthy();
    expect(screen.queryByText(TITLE)).toBeNull();
    expect(mockBuy).not.toHaveBeenCalled();
  });
});

describe("sharing", () => {
  it("opens the share screen with the place's id and name", async () => {
    await openDetail();

    await fireEvent.press(screen.getByText("Share"));

    expect(route.getPathname()).toBe("/share-frame");
    expect(route.getSearchParams()).toEqual({ entityId: "site-1", entityName: "Riccarton Bush" });
    expect(screen.getByText("Share Route")).toBeTruthy();
  });

  // It used to lock to a highlighted "Shared" after the first share.
  it("opens the share screen again for a place already shared", async () => {
    await openDetail();

    await fireEvent.press(screen.getByText("Share"));

    expect(route.getPathname()).toBe("/share-frame");
    expect(screen.queryByText("Shared")).toBeNull();
  });
});

describe("saving and reviews", () => {
  it("saves an unsaved place", async () => {
    await openDetail();

    await fireEvent.press(screen.getByText("Save"));

    expect(mockSavedSites.toggleSavedSite).toHaveBeenCalledWith({ siteId: "site-1", isSaving: true });
  });

  it("unsaves a saved one", async () => {
    mockSavedSites.savedSiteIds = new Set(["site-1"]);
    await openDetail();

    await fireEvent.press(screen.getByText("Saved"));

    expect(mockSavedSites.toggleSavedSite).toHaveBeenCalledWith({ siteId: "site-1", isSaving: false });
  });

  // A guest has no account to save to. Saving used to look like it worked: the heart
  // flipped to "Saved" on the device and nothing was stored anywhere.
  it("asks a guest to sign in instead of saving", async () => {
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    mockSession.status = "guest";
    mockSession.uid = undefined;
    await openDetail();

    await fireEvent.press(screen.getByText("Save"));

    expect(mockSavedSites.toggleSavedSite).not.toHaveBeenCalled();
    expect(alertSpy).toHaveBeenCalledWith("Sign In Required", "Sign in to save places.", [
      { text: "Cancel", style: "cancel" },
      { text: "Sign In", onPress: expect.any(Function) },
    ]);
    alertSpy.mockRestore();
  });

  it("opens the place's reviews", async () => {
    await openDetail();

    await fireEvent.press(screen.getByText("View All"));

    expect(route.getPathname()).toBe("/sites/site-1/reviews");
  });

  // A guest could write a whole review, tap Save, and get only an error buzz: the hook
  // refuses a guest's review, and the screen said nothing.
  it("asks a guest to sign in before reviewing", async () => {
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    mockSession.status = "guest";
    mockSession.uid = undefined;
    await openDetail();

    await fireEvent.press(screen.getByText("Review"));

    expect(alertSpy).toHaveBeenCalledWith("Sign In Required", "Sign in to leave a review.", expect.any(Array));
    expect(screen.queryByText("Review Modal")).toBeNull();
    alertSpy.mockRestore();
  });

  it("says why a review didn't save", async () => {
    mockBag.saveReview = jest.fn().mockResolvedValue({ ok: false, err: "Failed to save review." });
    await openDetail();

    await fireEvent.press(screen.getByText("Review"));
    await fireEvent.press(screen.getByText("Save Review"));

    // In plain words, not the hook's own message.
    expect(await screen.findByText("Couldn't save your review. Check your connection and try again.")).toBeTruthy();
    expect(screen.getByText("Review Modal")).toBeTruthy();
  });
});

// The opening tour's step on a place (lib/tour/tourSteps.ts): the add button for someone
// with the unlock, the heart for someone without.
describe("the tour", () => {
  const target = (id: string) => screen.queryByTestId("tour-target-" + id);

  it("points at + Add to Trip", async () => {
    await openDetail();

    expect(target("placeAdd")).toHaveTextContent("+ Add to Trip");
  });

  it("measures the button inside a plain View whose bottom padding is the inset (a native SafeAreaView's lands after the measurement)", async () => {
    mockBottomInset.value = 21;
    await openDetail();

    const footer = screen.getByTestId("place-add");
    expect(footer.type).toBe("View");
    expect(StyleSheet.flatten(footer.props.style).paddingBottom).toBe(21);
    expect(within(footer).getByTestId("tour-target-placeAdd")).toBeTruthy();
  });

  it("points at the heart", async () => {
    await openDetail();

    expect(target("placeSave")).toHaveTextContent("Save");
  });

  it("points at + Add to Trip for a guest too", async () => {
    mockSession.status = "guest";
    mockSession.uid = undefined;
    await openDetail();

    expect(target("placeAdd")).toHaveTextContent("+ Add to Trip");
  });
});

describe("latestReview", () => {
  const { latestReview } = require("../index");
  const r = (id: string, userId: string, reviewCreatedAt: string | null) => ({ id, userId, reviewCreatedAt });

  it("picks the newest, whatever order they come in", () => {
    const got = latestReview([r("a", "u1", "2026-10-02T00:00:00Z"), r("b", "u2", "2026-11-03T00:00:00Z"), r("c", "u3", null)], []);
    expect(got.id).toBe("b");
  });

  it("never picks one by a blocked author", () => {
    const got = latestReview([r("a", "u1", "2026-10-02T00:00:00Z"), r("b", "u2", "2026-11-03T00:00:00Z")], ["u2"]);
    expect(got.id).toBe("a");
    expect(latestReview([r("b", "u2", "2026-11-03T00:00:00Z")], ["u2"])).toBeUndefined();
  });
});

// The open iPhone Duo (docs/plans/design-sweep.md, "The place, picked: round 3 A").
describe("wide", () => {
  const ui = () => require("@blacksands/ui");
  const style = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style) ?? {};

  it("upright: photo a third of the height, sheet from 300, left column 361 (name, facts, buttons, description) and right column 244 (Good to know, tip, reviews)", async () => {
    ui().__setWide(true, { width: 669, height: 951 });
    mockBag.site = makeSite({ hoursNote: "open daily" });
    await openDetail();

    expect(style("place-photo").height).toBeCloseTo(951 / 3, 0);
    expect(style("place-spacer").height).toBe(300);
    expect(style("place-left").width).toBe(361);
    expect(style("place-columns").flexDirection).toBe("row");
    expect(style("place-columns").columnGap).toBe(24);
    // 669 - 20 - 361 - 24 - 20: the right column takes what is left, so it is 244.
    expect(style("place-right").flex).toBe(1);

    const inside = (id: string, text: string) => within(screen.getByTestId(id)).queryByText(text);
    expect(inside("place-left", "Directions")).toBeTruthy();
    expect(inside("place-left", "Old-growth kahikatea forest in the middle of the city.")).toBeTruthy();
    expect(inside("place-right", "Good to know")).toBeTruthy();
    expect(inside("place-right", "Local tip")).toBeTruthy();
    expect(inside("place-right", "Reviews (12)")).toBeTruthy();
    expect(inside("place-left", "Good to know")).toBeNull();
  });

  // The Duo is 951 tall: 317 of photo and a sheet from 300 (17 over it). A taller iPad keeps the 17.
  it.each([[951, 300], [1180, 376], [1366, 438], [1376, 442]])(
    "the sheet laps the photo by 17 at any height: %i tall, spacer %i",
    async (height, spacer) => {
      ui().__setWide(true, { width: 700, height });
      await openDetail();
      expect(style("place-photo").height).toBeCloseTo(height / 3, 0);
      expect(style("place-spacer").height).toBe(spacer);
    },
  );

  it("reading text is at most 640 wide", async () => {
    ui().__setWide(true, { width: 1376, height: 1032 });
    await openDetail();
    expect(StyleSheet.flatten(screen.getByText("Old-growth kahikatea forest in the middle of the city.").props.style).maxWidth).toBe(640);
  });

  it("a phone is unchanged: spacer 328, photo 360", async () => {
    await openDetail();
    expect(style("place-spacer").height).toBe(328);
    expect(style("place-photo").height).toBe(360);
  });

  it("upright: Add to Trip full width with a 36 pt fade", async () => {
    ui().__setWide(true, { width: 669, height: 951 });
    await openDetail();

    expect(style("place-add").left).toBe(0);
    expect(style("place-add").right).toBe(0);
    expect(style("place-add-fade").height).toBe(36);
  });

  it("phone: no fade, the phone's one column", async () => {
    await openDetail();

    expect(screen.queryByTestId("place-add-fade")).toBeNull();
    expect(style("place-columns").flexDirection).not.toBe("row");
    expect(style("place-spacer").height).toBe(328);
    expect(style("place-photo").height).toBe(360);
  });

  it("wide: no tab bar, as on the phone", async () => {
    ui().__setWide(true, { width: 669, height: 951 });
    await openDetail();
    expect(screen.queryByRole("tablist")).toBeNull();
  });

  it("sideways: photo is the left page to the fold, words one column on the right page", async () => {
    ui().__setWide(true, { width: 951, height: 669 });
    await openDetail();

    expect(style("place-photo").height).toBe(669);
    expect(style("place-hero").width).toBe(475.5);
    expect(style("place-scroll").left).toBe(475.5);
    expect(style("place-spacer").height).toBe(0);
    // The status bar is in the rail (top inset 0): the back button is 32 from the top, not 8.
    expect(StyleSheet.flatten(screen.getByLabelText("Back").props.style).marginTop).toBe(32);
    expect(style("place-columns").flexDirection).not.toBe("row");
    // Add to Trip sits under the words only.
    expect(style("place-add").left).toBe(475.5);
    expect(screen.queryByTestId("place-add-fade")).toBeNull();
  });

  it("keeps state across the breakpoint", async () => {
    await openDetail();
    const scroll = screen.getByTestId("place-scroll");
    await fireEvent.press(screen.getByText("Review"));
    expect(screen.getByText("Review Modal")).toBeTruthy();
    expect(mockMounts.actions).toBe(1);

    ui().__setWide(true, { width: 669, height: 951 });
    await act(async () => {
      router.setParams({ again: "1" });
    });

    expect(style("place-columns").flexDirection).toBe("row");
    expect(screen.getByText("Review Modal")).toBeTruthy();
    // Same instances, not a copy: nothing under the scroll view mounted again.
    expect(mockMounts.actions).toBe(1);
    expect(screen.getByTestId("place-scroll")).toBe(scroll);
  });

  it("hands both engine sheets the wide card, and edges for the dark page", async () => {
    mockTrips.addFlow = "choose";
    await openDetail();
    await fireEvent.press(screen.getByText("Review"));
    expect(mockSheets.trip.wide).toBeFalsy();
    expect(mockSheets.review.wide).toBeFalsy();

    ui().__setWide(true, { width: 669, height: 951 });
    await act(async () => {
      router.setParams({ again: "1" });
    });

    expect(mockSheets.trip.wide).toBe(true);
    expect(mockSheets.review.wide).toBe(true);
    expect(mockSheets.trip.colors.edge).toBe(darkEdge.borderColor);
    expect(mockSheets.review.colors.edge).toBe(darkEdge.borderColor);
  });
});
