// What a trip from the builder costs to keep (docs/plans/1.7-design.md, decisions 7 and 12, call 3). No screens.
import { PREMIUM_PRODUCT_ID, TRIP_PREMIUM_PRODUCT_ID, TRIP_PRODUCT_ID } from "@/lib/constants/commerce";
import { ITINERARY_TEMPLATES } from "@/lib/itineraryTemplates";
import type { QuizTrip } from "./quizTrips";

/**
 * free: saved on pick, nothing to pay. owned: theirs already (premium covers every suggested trip). credit: a paid trip
 * not yet used unlocks it at no charge. buy: the product to buy first.
 */
export type TripOffer = { kind: "free" } | { kind: "owned" } | { kind: "credit" } | { kind: "buy"; productId: string };

const FREE = new Set(ITINERARY_TEMPLATES.filter((t) => t.free).map((t) => t.key));

/**
 * A hand-checked trip (a suggested trip, kind "suggested") stays a suggested trip: free if it's one of the free ones,
 * else premium's (decision 12), and never a paid trip spent on it. A built trip is the custom trip: a paid trip left on
 * the account unlocks it; else the trip alone for someone with premium, the bundle (premium included) for anyone else.
 */
export function tripOffer(trip: QuizTrip, ent: { premium: boolean; paidTrips: number }): TripOffer {
  if (trip.kind === "suggested") {
    if (FREE.has(trip.key)) return { kind: "free" };
    return ent.premium ? { kind: "owned" } : { kind: "buy", productId: PREMIUM_PRODUCT_ID };
  }
  if (ent.paidTrips > 0) return { kind: "credit" };
  return { kind: "buy", productId: ent.premium ? TRIP_PRODUCT_ID : TRIP_PREMIUM_PRODUCT_ID };
}
