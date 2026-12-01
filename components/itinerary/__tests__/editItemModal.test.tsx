// Editing one stop: duration, note, move-to-another-day, remove. The premium-unlock path
// out of this same modal is covered in premiumUnlockFromModal.test.tsx and is not repeated
// here.

jest.mock("@/lib/uiKit", () => require("@/test/uiKitMock"));

jest.mock("expo-image", () => {
  const React = require("react");
  const { View } = require("react-native");
  return { Image: (props: any) => React.createElement(View, props) };
});

const mockIap = { error: null as { productId: string; message: string } | null };
jest.mock("@/lib/iap/PurchaseProvider", () => ({ usePurchaseContext: () => mockIap }));

jest.mock("@/lib/hooksBag", () => ({
  hooksBag: { useLocation: () => ({ location: null }) },
}));

const mockRouter = { push: jest.fn() };
jest.mock("expo-router", () => ({
  get router() {
    return mockRouter;
  },
}));

import React from "react";
import { Alert, StyleSheet } from "react-native";
import { fireEvent, render } from "@testing-library/react-native";

import { EditItemModal } from "@/components/itinerary/EditItemModal";
import { PREMIUM_PRODUCT_ID, TRIP_PRODUCT_ID } from "@/lib/constants/commerce";
import { PLANNER } from "@/lib/constants/gameplay";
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

const open = (over: Record<string, unknown> = {}) =>
  render(<EditItemModal item={item} currentDayId="day-1" availableDays={days} {...handlers} {...(over as any)} />);

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockIap.error = null;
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
    const view = await open({ moveLocked: true, onUnlock: jest.fn() });

    expect(!!view.queryByText("linked to another account")).toBe(shows);
  });
});

// The editor shows the stop to everyone, but changing the trip is premium's (spec call 16).
describe("without premium", () => {
  const locked = { moveLocked: true, onUnlock: jest.fn(), onRecheck: jest.fn() };
  const changes = async (view: any) => {
    await fireEvent.press(view.getByText("Save Changes"));
    await fireEvent.press(view.getByText("Remove from Trip"));
  };

  it("Save Changes and Remove from Trip change nothing, and the unlock row buys premium", async () => {
    const view = await open({ ...locked, availableDays: [] });
    await changes(view);

    expect(handlers.onSave).not.toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
    expect(handlers.onRemove).not.toHaveBeenCalled();
    expect(view.getByText("Changing a trip is a Premium feature")).toBeTruthy();
    await fireEvent.press(view.getByText("Changing a trip is a Premium feature"));
    expect(locked.onUnlock).toHaveBeenCalledTimes(1);
  });

  it("while purchases can't be checked: no purchase, nothing saved or removed, a retry instead", async () => {
    const view = await open({ ...locked, moveUnverified: true, availableDays: [] });
    await changes(view);

    expect(handlers.onSave).not.toHaveBeenCalled();
    expect(handlers.onRemove).not.toHaveBeenCalled();
    expect(view.queryByText("Changing a trip is a Premium feature")).toBeNull();
    await fireEvent.press(view.getByText("Can't check your purchases right now"));
    expect(locked.onRecheck).toHaveBeenCalledTimes(1);
    expect(locked.onUnlock).not.toHaveBeenCalled();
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

it("wide: a centred 520 card, every corner round", async () => {
  wide();
  const view = await open();
  const title = view.getByText("Wai-O-Tapu");
  expect(styleUp(title, "width")).toBe(520);
  expect(styleUp(title, "borderBottomLeftRadius")).toBe(20);
});
