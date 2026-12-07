// The opening tour's steps and words (docs/plans/opening-tour.md, "The steps").
// Copied in shape from Rotorua's lib/tour/tourSteps.ts.

// `free` is signed in without the unlock, `paid` with it, `guest` chose "Continue as Guest".
export type TourAudience = "guest" | "free" | "paid";

export type TourTabKey = "sites" | "itinerary" | "map" | "account";

export type TourStep = {
  id: string;
  // Moves to this tab when the step comes up.
  tabKey?: TourTabKey;
  // Opens the route a screen registered under this key (useTourStepRoute), for a step on
  // a screen that depends on what is loaded: here, the first place in Explore's list.
  routeKey?: string;
  // Who sees it. Everyone when left out.
  who?: TourAudience[];
  // Only for someone with no trip: a guest, or someone signed in whose trips are known and none. Decided when the
  // tour reaches it (TourContext), so for a last step the one before it ends the tour otherwise.
  noTrip?: boolean;
  // Points at nothing: the card is centred with no cut-out (the trip preview, the map).
  // Every other step's id has a screen registering it with useTourTarget(id).
  noTarget?: boolean;
  // The dim's opacity, when the screen should show through more than usual.
  dim?: number;
  // The card's button, when it isn't Next (or Done on the last step).
  nextLabel?: string;
  // The last step's button opens this screen as it ends the tour.
  opens?: string;
  // A quiet second button that ends the tour too, where Skip Tour is on the other steps.
  closeLabel?: string;
  // For a guest only (TourContext): a quiet link under the buttons that ends the tour, opens this screen, and is
  // logged as `button`.
  guestLink?: { label: string; opens: string; button: string };
  title: string;
  body: string;
};

// Steps without a tabKey or routeKey stay on the screen the step before landed on.
export const TOUR_STEPS: TourStep[] = [
  // Says it's a tour before the first cut-out appears (owner, 2026-10-30).
  {
    id: "welcome",
    tabKey: "sites",
    noTarget: true,
    nextLabel: "Start Tour",
    title: "Welcome to Kiwi Guide",
    body: "Here's a quick tour of how it works. It takes a minute, and you can skip it any time.",
  },
  {
    id: "town",
    title: "Pick a Town",
    body: "You start in the nearest town. Tap here to see another.",
  },
  {
    id: "guide",
    title: "Before You Go",
    body: "Driving, weather and safety, from people who live here.",
  },
  { id: "browse", title: "Browse by Type", body: "Walks, food, beaches and more. Search is up top." },
  { id: "place", title: "Tap a Place", body: "Photos, hours, directions and reviews, all in one place." },
  {
    id: "placeAdd",
    routeKey: "place",
    who: ["paid"],
    title: "Add It to a Trip",
    body: "Drop it into any day. We work out the drive.",
  },
  {
    id: "placeSave",
    routeKey: "place",
    who: ["free"],
    title: "Save It for Later",
    body: "Tap the heart to keep it on your list.",
  },
  {
    id: "trip",
    tabKey: "itinerary",
    noTarget: true,
    title: "Your Trip, Day by Day",
    body: "Each day's towns and the drives between, worked out for you.",
  },
  {
    id: "map",
    tabKey: "map",
    noTarget: true,
    dim: 0.4,
    title: "See It on the Map",
    body: "Places around you. Tap a pin for details.",
  },
  // The trip quiz (owner, 2026-11-26: "add it to the tour as a final thing after the map"). On the Trips tab, so
  // closing the quiz lands where the trip will be (docs/plans/app-trip-builder.md). Not for someone with a trip:
  // the one they pick would replace it, so for them the map ends the tour, as before.
  {
    id: "buildTrip",
    tabKey: "itinerary",
    noTarget: true,
    noTrip: true,
    nextLabel: "Build My Trip",
    // The way in, for the quiz's analytics (quiz_start).
    opens: "/build-trip?from=tour",
    closeLabel: "Not Now",
    // A trip made on kiwiguide.app is on their account, not the guest's phone (owner, 2026-12-05). Opened as the app's
    // other Sign In buttons open it.
    guestLink: { label: "Have an account? Sign in", opens: "/(auth)/login", button: "signin" },
    title: "Build Your Trip",
    body: "Answer a few questions and we’ll plan your days. You’ll see a preview before you pay.",
  },
];

export function stepsFor(audience: TourAudience): TourStep[] {
  return TOUR_STEPS.filter((s) => !s.who || s.who.includes(audience));
}

export const TOUR_TAB_ROUTES: Record<TourTabKey, string> = {
  sites: "/(app)/(tabs)/sites",
  itinerary: "/(app)/(tabs)/itinerary",
  map: "/(app)/(tabs)/map",
  account: "/(app)/(tabs)/account",
};
