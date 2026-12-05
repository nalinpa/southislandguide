// The paywall's words: what a purchase includes (Task P, the long paywall; the owner's words, 2026-12-02), and the
// page's other lines (Task 11: the website's paywall round 4 in the app's words, docs/plans/1.7-app-flow.md section 2).
// Never the website, its payment or its prices (Apple 3.1.3(b)).
import { PREMIUM_PRODUCT_IDS, TRIP_PREMIUM_PRODUCT_ID, TRIP_PRODUCT_ID } from "@/lib/constants/commerce";
import { ITINERARY_TEMPLATES } from "@/lib/itineraryTemplates";

export const INCLUDED_HEADING = "What's included";
// Under the button, whenever something is sold.
export const ONE_PAYMENT = "One payment. No subscription.";
// Under the trip on the builder's page: what paying does.
export const PAY_ONCE = "Pay once and your trip is saved to Trips, ready to change.";

export type IncludedItem = { name: string; line: string };

const CUSTOM_TRIP: IncludedItem = { name: "Your custom trip", line: "Built from your answers, saved to Trips, yours to change." };

const PREMIUM: IncludedItem[] = [
  { name: "Every place in the guide", line: "The full write-up, opening hours and reviews for every place, not just Christchurch." },
  {
    name: "Every suggested trip",
    // Counted from the list, never typed in.
    line: `All ${ITINERARY_TEMPLATES.length} hand-checked trips, from a day in one town to three weeks around the island.`,
  },
  { name: "Plan your own trips", line: "Start from scratch or from a suggested trip, and add any place." },
  { name: "Change anything", line: "Reorder a day, move stops between days, change how many days." },
  { name: "Every place on the map", line: "See what's near you, wherever you are." },
];

// By what is sold: a custom trip (alone or in the bundle) lists the trip first; anything with Premium in it lists Premium's.
export const includedIn = (productId: string): IncludedItem[] => [
  ...(productId === TRIP_PRODUCT_ID || productId === TRIP_PREMIUM_PRODUCT_ID ? [CUSTOM_TRIP] : []),
  ...(PREMIUM_PRODUCT_IDS.includes(productId) ? PREMIUM : []),
];

// Under "What's included", into its list: the trip alone is sold only to an account with Premium already (tripOffer).
export const includedNote = (productId: string) =>
  productId === TRIP_PRODUCT_ID ? "Your account has Premium already, so you pay for this trip only." : "You also get all of this:";

// The website's questions, in its order; "Do I need the app?" left out, as they are in it.
export const QUESTIONS = [
  { q: "Is it a subscription?", a: "No. It's one payment, not a subscription." },
  { q: "Can I change my dates?", a: "Yes. Open Trips and change them there." },
  { q: "Who takes the payment?", a: "Apple, through your App Store account." },
];
