// What each product's paywall lists under "What’s included" (Task P, the long paywall): the owner's words and the
// rule for which show. No count of the suggested trips on screen (the owner's copy pass, 2026-12-07, decision 7).
// And the page's other words (Task 11, the website's paywall round 4 in the app's words: docs/plans/1.7-app-flow.md,
// section 2): the line under the trip, each offer's note into the list, the questions.
import * as paywall from "@/lib/constants/paywall";
import { PAY_ONCE, QUESTIONS, includedIn, includedNote } from "@/lib/constants/paywall";
import { PREMIUM_PRODUCT_ID, TRIP_PREMIUM_PRODUCT_ID, TRIP_PRODUCT_ID } from "@/lib/constants/commerce";

const ITEMS = [
  ["Your custom trip", "Built from your answers, saved to Trips and yours to change."],
  ["Every place in the guide", "The full write-up, opening hours and reviews for every place, not just Christchurch."],
  ["Every suggested trip", "All our hand-checked trips, from a day in one town to three weeks around the island."],
  ["Plan your own trips", "Start from scratch or from a suggested trip and add any place."],
  ["Change anything", "Reorder a day, move stops between days or change how many days."],
  ["Every place on the map", "See what’s near you wherever you are."],
].map(([name, line]) => ({ name, line }));

it("Premium alone gives items 2 to 6", () => {
  expect(includedIn(PREMIUM_PRODUCT_ID)).toEqual(ITEMS.slice(1));
});

it("the bundle, a custom trip with Premium, gives items 1 to 6", () => {
  expect(includedIn(TRIP_PREMIUM_PRODUCT_ID)).toEqual(ITEMS);
});

it("a custom trip alone gives item 1 only", () => {
  expect(includedIn(TRIP_PRODUCT_ID)).toEqual(ITEMS.slice(0, 1));
});

it("puts no count of the suggested trips on screen", () => {
  expect(includedIn(PREMIUM_PRODUCT_ID).find((i) => i.name === "Every suggested trip")?.line).not.toMatch(/\d/);
});

it("says under the trip what paying does, in the app's words", () => {
  expect(PAY_ONCE).toBe("Pay once. Your trip is saved to Trips and yours to change.");
});

// The website's notes (quiz.js WORDS): "in the app" left out, as the app is where they are.
it.each([
  ["Premium", PREMIUM_PRODUCT_ID, "You also get:"],
  ["the bundle", TRIP_PREMIUM_PRODUCT_ID, "You also get:"],
  ["a custom trip alone (the account has Premium)", TRIP_PRODUCT_ID, "You already have Premium so you only pay for this trip."],
])("leads into %s's list with its own note", (_n, productId, note) => {
  expect(includedNote(productId)).toBe(note);
});

it("asks the website's questions in its order, with the app's answers, and not whether the app is needed", () => {
  expect(QUESTIONS).toEqual([
    { q: "Is it a subscription?", a: "No. You pay once." },
    { q: "Can I change my dates?", a: "Yes. Open Trips and change them there." },
    { q: "Who takes the payment?", a: "Apple, through your App Store account." },
  ]);
});

// Apple 3.1.3(b): what the app sells never points to the website, its payment or its prices.
it("never mentions the website, Stripe, a web price or an em dash", () => {
  const words = JSON.stringify([
    paywall,
    ...[PREMIUM_PRODUCT_ID, TRIP_PREMIUM_PRODUCT_ID, TRIP_PRODUCT_ID].flatMap((p) => [includedIn(p), includedNote(p)]),
  ]);
  expect(words).not.toMatch(/website|web site|kiwiguide\.app|Stripe|US dollars|\$|—/i);
});
