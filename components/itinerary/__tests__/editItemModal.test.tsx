// Editing one stop: duration, note, move-to-another-day, remove. Without Premium its two locked rows open the paywall
// page inside the editor (A-5, Task 12, below); the page itself is covered in paywallPage.test.tsx and
// premiumUnlockFromModal.test.tsx.

jest.mock("@/lib/uiKit", () => require("@/test/uiKitMock"));
jest.mock("@/lib/analytics", () => ({ logEvent: jest.fn() }));

jest.mock("expo-image", () => {
  const React = require("react");
  const { View } = require("react-native");
  return { Image: (props: any) => React.createElement(View, props) };
});

const mockIap = {
  error: null as { productId: string; message: string } | null,
  requestBuy: jest.fn(),
  prices: {} as Record<string, string>,
  purchasingProductId: null as string | null,
  pendingProductId: null as string | null,
};
jest.mock("@/lib/iap/PurchaseProvider", () => ({ usePurchaseContext: () => mockIap }));

// For the one test with a real gate (what the account owns, as the editor opens): the package's own hooks on a
// stand-in api, as useEntitlementGate.test.tsx has them, and a signed-in account.
const mockApi = { entitlements: { list: jest.fn() }, locations: { list: jest.fn(async () => []) } };
jest.mock("@/lib/hooksBag", () => {
  const hooks = require("@blacksands/hooks");
  const config = { queryKeyPrefix: ["southislandguide"], normalizeLocation: (raw: unknown) => raw };
  return {
    QUERY_KEY_PREFIX: ["southislandguide"],
    hooksBag: {
      useLocation: () => ({ location: null }),
      useEntitlements: (uid: string | null) => hooks.useEntitlements(mockApi, config, uid),
      useLocations: () => hooks.useLocations(mockApi, config),
    },
  };
});
jest.mock("@/lib/providers/SessionProvider", () => ({ useSession: () => ({ session: { status: "authed", uid: "uid-1" } }) }));

// How often the paywall's page has been drawn (its title is drawn only on the page), which counts a draw the editor's
// last one no longer shows. The title itself is the real one.
const mockPageDraws = { n: 0 };
jest.mock("@/components/tripBuilder/quizParts", () => {
  const React = require("react");
  const actual = jest.requireActual("@/components/tripBuilder/quizParts");
  return {
    ...actual,
    QuizHead: (props: any) => {
      mockPageDraws.n++;
      return React.createElement(actual.QuizHead, props);
    },
  };
});

const mockRouter = { push: jest.fn() };
jest.mock("expo-router", () => ({
  get router() {
    return mockRouter;
  },
}));

import React from "react";
import { Alert, Keyboard, StyleSheet } from "react-native";
import { act, fireEvent, render, waitFor, within } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider, notifyManager } from "@tanstack/react-query";

import { EditItemModal } from "@/components/itinerary/EditItemModal";
import { useEntitlementGate } from "@/lib/hooks/useEntitlementGate";
import { logEvent } from "@/lib/analytics";
import { PREMIUM_PRODUCT_ID, TRIP_PRODUCT_ID } from "@/lib/constants/commerce";
import { PLANNER } from "@/lib/constants/gameplay";
import { includedIn } from "@/lib/constants/paywall";
import { outline, unnamed } from "@/test/a11y";
import type { ItineraryItem } from "@/lib/models";

// The first ancestor of a node whose flattened style sets `key`.
const styleUp = (node: any, key: string) => {
  for (let n = node; n; n = n.parent) {
    const v = (StyleSheet.flatten(n.props?.style) as any)?.[key];
    if (v !== undefined) return v;
  }
  return undefined;
};
const wide = (size = { width: 669, height: 951 }) => require("@blacksands/ui").__setWide(true, size);

const item = {
  id: "item-1",
  siteId: "site-1",
  siteName: "Wai-O-Tapu",
  slotIndex: 4,
  durationSlots: 2,
} as ItineraryItem;

const handlers = { onClose: jest.fn(), onSave: jest.fn(), onRemove: jest.fn(), onMoveDay: jest.fn() };

const days = [
  { id: "day-1", label: "Day 1" },
  { id: "day-2", label: "Day 2" },
  { id: "day-3", label: "Day 3", full: true },
];

const editor = (over: Record<string, unknown> = {}) => (
  <EditItemModal item={item} currentDayId="day-1" availableDays={days} {...handlers} {...(over as any)} />
);
const open = (over: Record<string, unknown> = {}) => render(editor(over));

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  Object.assign(mockIap, { error: null, prices: {}, purchasingProductId: null, pendingProductId: null });
  alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  // Runs the queued navigation straight away instead of waiting for an idle frame.
  global.requestIdleCallback = ((cb: any) => {
    cb({ didTimeout: false, timeRemaining: () => 0 });
    return 0;
  }) as never;
});

afterEach(() => {
  alertSpy.mockRestore();
});

describe("what it shows", () => {
  it("renders nothing without an item", async () => {
    const view = await render(<EditItemModal item={null} currentDayId="day-1" availableDays={days} {...handlers} />);
    expect(view.queryByText("Save Changes")).toBeNull();
  });

  it("opens on the stop's own name and current duration", async () => {
    const view = await open();
    expect(view.getByText("Wai-O-Tapu")).toBeTruthy();
    expect(view.getByText("1 Hour")).toBeTruthy();
  });

  it("starts from the note already on the stop", async () => {
    const view = await open({ item: { ...item, note: "Tickets before 10:15" } });
    expect(view.getByDisplayValue("Tickets before 10:15")).toBeTruthy();
  });
});

// Moving a stop sells premium, so that's the purchase whose failure it shows.
describe("a failed purchase", () => {
  it.each([
    [PREMIUM_PRODUCT_ID, true],
    [TRIP_PRODUCT_ID, false],
  ])("of %s shows: %s", async (productId, shows) => {
    mockIap.error = { productId, message: "linked to another account" };
    const view = await open({ moveLocked: true });

    expect(!!view.queryByText("linked to another account")).toBe(shows);
  });
});

// The editor shows the stop to everyone, but changing the trip is premium's (spec call 16).
const CHANGE = "Changing a trip is a Premium feature";
const MOVE = "Moving stops between days is a Premium feature";
// The page's line under either row's title (ruling R38).
const LINE = "Unlock Premium to change anything in your trip.";
const page = (view: any) => view.queryByTestId("paywall-page");
const pageScroll = (view: any) => within(view.getByTestId("paywall-scroll"));
const pageBar = (view: any) => within(view.getByTestId("paywall-bar"));
// The page's own Close, in its top row: the editor has a Close of its own, over the photo.
const pageClose = (view: any) => within(view.getByTestId("paywall-top")).getByRole("button", { name: "Close" });

describe("without premium", () => {
  const locked = { moveLocked: true, onRecheck: jest.fn() };
  const changes = async (view: any) => {
    await fireEvent.press(view.getByText("Save Changes"));
    await fireEvent.press(view.getByText("Remove from Trip"));
  };

  it("Save Changes and Remove from Trip change nothing, and the unlock row opens the page, whose button buys premium", async () => {
    const view = await open({ ...locked, availableDays: [] });
    await changes(view);

    expect(handlers.onSave).not.toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
    expect(handlers.onRemove).not.toHaveBeenCalled();
    expect(view.getByText(CHANGE)).toBeTruthy();
    expect(page(view)).toBeNull();
    await fireEvent.press(view.getByText(CHANGE));
    expect(page(view)).toBeTruthy();
    expect(mockIap.requestBuy).not.toHaveBeenCalled();

    await fireEvent.press(pageBar(view).getByText("Unlock Premium"));
    expect(mockIap.requestBuy).toHaveBeenCalledTimes(1);
    expect(mockIap.requestBuy).toHaveBeenCalledWith(PREMIUM_PRODUCT_ID);
  });

  it("while purchases can't be checked: no page, no purchase, nothing saved or removed, a retry instead", async () => {
    const view = await open({ ...locked, moveUnverified: true });
    await changes(view);

    expect(handlers.onSave).not.toHaveBeenCalled();
    expect(handlers.onRemove).not.toHaveBeenCalled();
    expect(view.queryByText(CHANGE)).toBeNull();
    expect(view.queryByText(MOVE)).toBeNull();
    // Both rows say so, and each looks again.
    for (const row of view.getAllByText("Can’t check your purchases right now")) await fireEvent.press(row);
    expect(locked.onRecheck).toHaveBeenCalledTimes(2);
    expect(page(view)).toBeNull();
    expect(mockIap.requestBuy).not.toHaveBeenCalled();
  });

  it("while what the account owns loads: neither row opens the page, looks again or buys", async () => {
    const view = await open({ ...locked, moveChecking: true });

    for (const title of [MOVE, CHANGE]) {
      expect(view.getByRole("button", { name: `${title} Unlock` })).toBeDisabled();
      await fireEvent.press(view.getByText(title));
    }

    expect(page(view)).toBeNull();
    expect(locked.onRecheck).not.toHaveBeenCalled();
    expect(mockIap.requestBuy).not.toHaveBeenCalled();
  });

  it("with premium both work as before, with no unlock row", async () => {
    const view = await open({ availableDays: [] });
    expect(view.queryByText("Changing a trip is a Premium feature")).toBeNull();
    await fireEvent.press(view.getByText("Save Changes"));
    expect(handlers.onSave).toHaveBeenCalledTimes(1);
    await fireEvent.press(view.getByText("Remove from Trip"));
    expect(alertSpy).toHaveBeenCalledTimes(1);
  });
});

// A-5 (Task 12): each locked row opens the paywall page inside the editor's own Modal, as New Trip does, so the edits
// not yet saved are still there when it shuts.
describe("the paywall page", () => {
  const locked = { moveLocked: true, onRecheck: jest.fn() };

  it.each([
    [MOVE, days],
    [CHANGE, []],
  ])("the row %s opens it with the row's words as its title, Premium's list and the editor's button", async (title, availableDays) => {
    mockIap.prices = { [PREMIUM_PRODUCT_ID]: "NZ$24.99" };
    const view = await open({ ...locked, availableDays });

    await fireEvent.press(view.getByText(title));

    expect(pageScroll(view).getByRole("header", { name: title })).toBeTruthy();
    expect(pageScroll(view).getByText(LINE)).toBeTruthy();
    expect(pageScroll(view).getByText("What’s included")).toBeTruthy();
    expect(pageScroll(view).getByText("Change anything")).toBeTruthy();
    // Another caller's page: no trip, no lead-in, no days or questions, and the button's words as they were.
    for (const words of ["You also get:", "Your trip, day by day", "Questions"]) expect(view.queryByText(words)).toBeNull();
    expect(pageBar(view).getByText("Unlock Premium · NZ$24.99")).toBeTruthy();
    expect(logEvent).toHaveBeenCalledWith("paywall_shown", { from: "trip", product: PREMIUM_PRODUCT_ID });
    expect(mockIap.requestBuy).not.toHaveBeenCalled();
  });

  it("reads, top to bottom, as another caller's page: the row's title, the line, Premium's list, the bar", async () => {
    mockIap.prices = { [PREMIUM_PRODUCT_ID]: "NZ$24.99" };
    const view = await open(locked);
    await fireEvent.press(view.getByText(MOVE));
    const items = includedIn(PREMIUM_PRODUCT_ID).map(({ name, line }) => `paywall > paywall-scroll > paywall-included > line "${name}. ${line}"`);

    expect(outline(view.getByTestId("paywall") as never).split("\n")).toEqual([
      'paywall > paywall-top > button "Close"',
      `paywall > paywall-scroll > header "${MOVE}"`,
      `paywall > paywall-scroll > line "${LINE}"`,
      `paywall > paywall-scroll > header "What’s included"`,
      ...items,
      'paywall > paywall-bar > paywall-column > button "Unlock Premium · NZ$24.99"',
      'paywall > paywall-bar > paywall-column > line "One payment. No subscription."',
      'paywall > paywall-bar > paywall-column > button "Not Now"',
    ]);
    expect(unnamed(view.getByTestId("paywall") as never)).toEqual([]);
  });

  it.each([
    ["its own Close, in its top row", pageClose],
    ["Not Now", (view: any) => pageBar(view).getByText("Not Now")],
  ])("%s shuts only the page: the editor stays up with its edits", async (_way, way) => {
    const view = await open(locked);
    await fireEvent.changeText(view.getByPlaceholderText("Add a note for this stop (optional)"), "Park early");
    await fireEvent.press(stepper(view, "1 Hour").plus);

    await fireEvent.press(view.getByText(CHANGE));
    await fireEvent.press(way(view));

    expect(page(view)).toBeNull();
    expect(handlers.onClose).not.toHaveBeenCalled();
    expect(view.getByDisplayValue("Park early")).toBeTruthy();
    expect(view.getByText("1.5 Hours")).toBeTruthy();
    expect(mockIap.requestBuy).not.toHaveBeenCalled();
  });

  // The note's keyboard would otherwise stay up over the page's bar, its button and Not Now.
  it("puts the keyboard away as it opens", async () => {
    const dismiss = jest.spyOn(Keyboard, "dismiss");
    try {
      const view = await open(locked);

      await fireEvent.press(view.getByText(CHANGE));

      expect(dismiss).toHaveBeenCalled();
    } finally {
      dismiss.mockRestore();
    }
  });

  it("shuts itself once Premium shows, and the edits not yet saved are kept and saved", async () => {
    const view = await open(locked);
    await fireEvent.changeText(view.getByPlaceholderText("Add a note for this stop (optional)"), "Park early");
    await fireEvent.press(view.getByText(MOVE));
    await fireEvent.press(pageBar(view).getByText("Unlock Premium"));
    expect(page(view)).toBeTruthy();

    await view.rerender(editor({ ...locked, moveLocked: false }));

    expect(page(view)).toBeNull();
    expect(view.getByDisplayValue("Park early")).toBeTruthy();
    await fireEvent.press(view.getByText("Save Changes"));
    expect(handlers.onSave).toHaveBeenCalledWith("item-1", 2, "Park early");
    expect(mockIap.requestBuy).toHaveBeenCalledTimes(1);
  });

  // Part A point 2: a reload of what the account owns keeps the page (and the editor) up, its button held while it checks
  // (Task S: nothing is bought then); if it lands on can't check, the page is that short card, which looks again and
  // never sells.
  it("stays up through a reload of what the account owns, its button held, shown once, and turns to Can't check if that's the answer", async () => {
    const view = await open(locked);
    await fireEvent.press(view.getByText(CHANGE));
    // The page asks once as it opens (final review I1).
    expect(locked.onRecheck).toHaveBeenCalledTimes(1);

    await view.rerender(editor({ ...locked, moveChecking: true }));
    expect(pageBar(view).queryByText("Unlock Premium")).toBeNull();
    const held = pageBar(view).getByRole("button", { name: "Loading…" });
    expect(held.props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(held);
    expect(mockIap.requestBuy).not.toHaveBeenCalled();

    await view.rerender(editor({ ...locked, moveUnverified: true }));
    expect(page(view)).toBeNull();
    expect(within(view.getByTestId("paywall")).getByText("Can’t check your purchases")).toBeTruthy();
    await fireEvent.press(within(view.getByTestId("paywall")).getByText("Try Again"));
    expect(locked.onRecheck).toHaveBeenCalledTimes(2);

    await view.rerender(editor(locked));
    expect(page(view)).toBeTruthy();
    expect((logEvent as jest.Mock).mock.calls.filter((c) => c[0] === "paywall_shown")).toHaveLength(1);
    // Back to the page while still open: not asked again.
    expect(locked.onRecheck).toHaveBeenCalledTimes(2);
    expect(mockIap.requestBuy).not.toHaveBeenCalled();
  });

  // Can't check, Try Again, and the answer (after the reload, as the trip hands it: still can't check while it loads) is
  // Premium: the page shuts as it comes, never drawn first (a Buy button for one draw).
  it("never draws the page when Try Again's answer is Premium", async () => {
    const view = await open(locked);
    await fireEvent.press(view.getByText(CHANGE));
    await view.rerender(editor({ ...locked, moveUnverified: true }));
    await fireEvent.press(within(view.getByTestId("paywall")).getByText("Try Again"));
    await view.rerender(editor({ ...locked, moveUnverified: true, moveChecking: true }));
    expect(within(view.getByTestId("paywall")).getByText("Can’t check your purchases")).toBeTruthy();
    const draws = mockPageDraws.n;

    await view.rerender(editor({ ...locked, moveLocked: false }));
    expect(mockPageDraws.n).toBe(draws);
    expect(view.queryByTestId("paywall")).toBeNull();
  });

  it("says a failed purchase in its bar, and under the row once it's shut", async () => {
    const view = await open(locked);
    await fireEvent.press(view.getByText(CHANGE));

    mockIap.error = { productId: PREMIUM_PRODUCT_ID, message: "linked to another account" };
    await view.rerender(editor(locked));
    expect(pageBar(view).getByText("linked to another account")).toBeTruthy();

    await fireEvent.press(pageClose(view));
    expect(view.getByText("linked to another account")).toBeTruthy();
  });

  it("starts shut for the next stop", async () => {
    const view = await open(locked);
    await fireEvent.press(view.getByText(CHANGE));

    await view.rerender(editor({ ...locked, item: null }));
    await view.rerender(editor({ ...locked, item: { ...item, id: "item-2" } }));

    expect(page(view)).toBeNull();
  });
});

// The +/- steppers are icon-only with no accessibilityLabel, so there is no accessible
// name to query them by. They are the two taps either side of the duration readout, so
// that readout is what anchors the query.
const stepper = (view: any, label: string) => {
  const row = view.getByText(label).parent;
  const kids = row.children.filter((c: any) => typeof c !== "string");
  return { minus: kids[0], plus: kids[kids.length - 1] };
};

describe("duration", () => {
  it("saves a lengthened visit", async () => {
    const view = await open();

    await fireEvent.press(stepper(view, "1 Hour").plus);
    await fireEvent.press(view.getByText("Save Changes"));

    expect(handlers.onSave).toHaveBeenCalledWith("item-1", 3, "");
  });

  it("won't go below half an hour", async () => {
    const view = await open({ item: { ...item, durationSlots: 1 } });

    // The minus button, pressed twice, must not take it under one slot.
    await fireEvent.press(stepper(view, "30 min").minus);
    await fireEvent.press(stepper(view, "30 min").minus);
    await fireEvent.press(view.getByText("Save Changes"));

    expect(handlers.onSave).toHaveBeenCalledWith("item-1", 1, "");
  });

  it("won't exceed the day's grid", async () => {
    const view = await open({ item: { ...item, durationSlots: PLANNER.MAX_GRID_SLOTS } });

    await fireEvent.press(stepper(view, PLANNER.MAX_GRID_SLOTS / 2 + " Hours").plus);
    await fireEvent.press(view.getByText("Save Changes"));

    expect(handlers.onSave).toHaveBeenCalledWith("item-1", PLANNER.MAX_GRID_SLOTS, "");
  });
});

describe("note", () => {
  it("saves a trimmed note alongside the duration", async () => {
    const view = await open();

    await fireEvent.changeText(view.getByPlaceholderText("Add a note for this stop (optional)"), "  Park early  ");
    await fireEvent.press(view.getByText("Save Changes"));

    expect(handlers.onSave).toHaveBeenCalledWith("item-1", 2, "Park early");
  });

  it("caps the note rather than letting it grow unbounded", async () => {
    const view = await open();
    const input = view.getByPlaceholderText("Add a note for this stop (optional)");

    await fireEvent.changeText(input, "x".repeat(400));
    await fireEvent.press(view.getByText("Save Changes"));

    expect(handlers.onSave.mock.calls[0][2]).toHaveLength(280);
  });
});

describe("moving to another day", () => {
  it("offers the other days, but not the current one", async () => {
    const view = await open();
    expect(view.getByText("Day 2")).toBeTruthy();
    expect(view.queryByText("Day 1")).toBeNull();
  });

  it("leaves out a day with no room in it", async () => {
    const view = await open();
    expect(view.queryByText("Day 3")).toBeNull();
  });

  it("hides the whole section when there is nowhere else to go", async () => {
    const view = await open({ availableDays: [{ id: "day-1", label: "Day 1" }] });
    expect(view.queryByText("Move to another day?")).toBeNull();
  });

  it("saves the pending edits before moving, so they aren't lost with the move", async () => {
    const view = await open();

    await fireEvent.changeText(view.getByPlaceholderText("Add a note for this stop (optional)"), "Moved note");
    await fireEvent.press(view.getByText("Day 2"));

    expect(handlers.onSave).toHaveBeenCalledWith("item-1", 2, "Moved note");
    expect(handlers.onMoveDay).toHaveBeenCalledWith("item-1", "day-2");
  });

  it("ignores a second tap, so one stop can't be moved twice", async () => {
    const view = await open();

    await fireEvent.press(view.getByText("Day 2"));
    await fireEvent.press(view.getByText("Day 2"));

    expect(handlers.onMoveDay).toHaveBeenCalledTimes(1);
  });
});

describe("removing", () => {
  it("confirms before removing anything", async () => {
    const view = await open();

    await fireEvent.press(view.getByText("Remove from Trip"));

    expect(alertSpy).toHaveBeenCalledWith(
      "Remove from Trip",
      "Remove Wai-O-Tapu from your trip?",
      expect.any(Array),
    );
    expect(handlers.onRemove).not.toHaveBeenCalled();
  });

  it("removes once the confirm is taken", async () => {
    const view = await open();
    await fireEvent.press(view.getByText("Remove from Trip"));

    const buttons = alertSpy.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    buttons.find((b) => b.text === "Remove")?.onPress?.();

    expect(handlers.onRemove).toHaveBeenCalledWith("item-1");
  });
});

describe("details link", () => {
  it("closes first, then opens the site — a push during dismissal is dropped on iOS", async () => {
    const view = await open();

    await fireEvent.press(view.getByText("Details"));

    expect(handlers.onClose).toHaveBeenCalled();
    expect(mockRouter.push).toHaveBeenCalledWith("/(app)/(tabs)/sites/site-1");
  });

  it("trims a padded site id rather than routing to a 404", async () => {
    const view = await open({ item: { ...item, siteId: " site-1 " } });

    await fireEvent.press(view.getByText("Details"));

    expect(mockRouter.push).toHaveBeenCalledWith("/(app)/(tabs)/sites/site-1");
  });
});

// Task S, fix round 1: the page reads nothing of what the account owns itself; the trip hands it `checking` from its own
// gate. A gate of its own mounted later than the trip's (the editor draws nothing without a stop), and react-query asks
// again for an answer that isn't there (can't check, or emptied by forgetOwned) when a new reader mounts: a re-check,
// the trip behind on its loading screen and the rows on Retry, at every stop tapped.
describe("what the account owns, as the editor opens", () => {
  const KEY = ["southislandguide", "entitlements", "uid-1"];

  it("asks for it no more when there's no answer", async () => {
    notifyManager.setScheduler((cb) => cb());
    mockApi.entitlements.list.mockRejectedValue(new Error("offline"));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    // The trip: its own gate, and the editor with a stop tapped or none.
    function Trip({ stop }: { stop: ItineraryItem | null }) {
      const gate = useEntitlementGate("uid-1");
      return (
        <EditItemModal
          item={stop}
          currentDayId="day-1"
          availableDays={days}
          {...handlers}
          moveLocked
          moveUnverified={gate.unknown}
          moveChecking={gate.loading}
          onRecheck={gate.recheck}
        />
      );
    }
    const trip = (stop: ItineraryItem | null) => (
      <QueryClientProvider client={client}>
        <Trip stop={stop} />
      </QueryClientProvider>
    );
    const view = await render(trip(null));
    await waitFor(() => expect(client.getQueryState(KEY)?.status).toBe("error"));
    expect(mockApi.entitlements.list).toHaveBeenCalledTimes(1);

    await view.rerender(trip(item));
    await act(async () => {});

    expect(view.getAllByText("Can’t check your purchases right now")).toHaveLength(2);
    expect(mockApi.entitlements.list).toHaveBeenCalledTimes(1);
    expect(client.getQueryState(KEY)?.fetchStatus).toBe("idle");
    await view.unmount();
    client.clear();
  });
});

it("wide: a centred 520 card, every corner round", async () => {
  wide();
  const view = await open();
  const title = view.getByText("Wai-O-Tapu");
  expect(styleUp(title, "width")).toBe(520);
  expect(styleUp(title, "borderBottomLeftRadius")).toBe(20);
});
