// What a trip from the builder costs to keep (docs/plans/1.7-design.md, call 3; the build plan's Task 9): a free
// suggested trip is free, a hand-checked one sells premium, a built one is the custom trip, and a paid trip on the
// account unlocks a built one at no charge.
import { tripOffer } from "@/lib/tripBuilder/tripOffer";
import { PREMIUM_PRODUCT_ID, TRIP_PREMIUM_PRODUCT_ID, TRIP_PRODUCT_ID } from "@/lib/constants/commerce";
import { ITINERARY_TEMPLATES } from "@/lib/itineraryTemplates";
import type { QuizTrip } from "@/lib/tripBuilder/quizTrips";

const trip = (kind: "suggested" | "built", key: string) => ({ kind, key, label: key, start: "christchurch", end: "christchurch", days: [], missing: [] }) as QuizTrip;
// A free suggested trip (decision 7), one that isn't, and one built for the answers.
const FREE = trip("suggested", "christchurch-in-a-day");
const CHECKED = trip("suggested", "queenstown-and-wanaka-in-four-days");
const BUILT = trip("built", "built-queenstown-4-loop");
const none = { premium: false, paidTrips: 0 };

it("reads the free flag off the suggested trips themselves", () => {
  expect(ITINERARY_TEMPLATES.find((t) => t.key === FREE.key)?.free).toBe(true);
  expect(ITINERARY_TEMPLATES.find((t) => t.key === CHECKED.key)?.free).toBeFalsy();
});

it("gives a free hand-checked trip away, with or without premium", () => {
  expect(tripOffer(FREE, none)).toEqual({ kind: "free" });
  expect(tripOffer(FREE, { premium: true, paidTrips: 1 })).toEqual({ kind: "free" });
});

it("saves a hand-checked trip for someone with premium", () => {
  expect(tripOffer(CHECKED, { premium: true, paidTrips: 0 })).toEqual({ kind: "owned" });
});

it("sells premium for a hand-checked trip, at premium's own product", () => {
  expect(tripOffer(CHECKED, none)).toEqual({ kind: "buy", productId: PREMIUM_PRODUCT_ID });
});

// A hand-checked trip never spends a paid trip (B3): premium is what it needs.
it("never spends a paid trip on a hand-checked trip", () => {
  expect(tripOffer(CHECKED, { premium: false, paidTrips: 2 })).toEqual({ kind: "buy", productId: PREMIUM_PRODUCT_ID });
});

it("unlocks a built trip at no charge with a paid trip left, with or without premium", () => {
  expect(tripOffer(BUILT, { premium: false, paidTrips: 1 })).toEqual({ kind: "credit" });
  expect(tripOffer(BUILT, { premium: true, paidTrips: 1 })).toEqual({ kind: "credit" });
});

it("sells the trip alone for a built trip to someone with premium", () => {
  expect(tripOffer(BUILT, { premium: true, paidTrips: 0 })).toEqual({ kind: "buy", productId: TRIP_PRODUCT_ID });
});

it("sells the bundle for a built trip to someone without premium", () => {
  expect(tripOffer(BUILT, none)).toEqual({ kind: "buy", productId: TRIP_PREMIUM_PRODUCT_ID });
});
