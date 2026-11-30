// Category ids are storage ids — they must match Firestore data exactly, and
// they are what CATEGORY_CONFIG (components/map/SiteMarker.tsx) and the admin
// panel's category multiselect are keyed by. Labels below are display-only and
// safe to reword. Order here is the filter-tab order, ranked by how important
// each category is to a tourist visiting the South Island: scenery and outdoor
// experiences first, food and culture later, and Stay always last because it is
// accommodation, not somewhere to visit, and is excluded from itineraries.
export const SITE_CATEGORIES = [
  "Scenic",
  "Adventure",
  "Walks",
  "Nature",
  "Attractions",
  "Water",
  "Food",
  "Culture",
  "Stay",
] as const;
export type SiteCategory = (typeof SITE_CATEGORIES)[number];

export const SITE_CATEGORY_LABELS: Record<SiteCategory, string> = {
  Scenic: "Scenic",
  Adventure: "Adventure",
  Walks: "Walks",
  Nature: "Nature",
  Attractions: "Attractions",
  Water: "Water",
  Food: "Food & Drink",
  Culture: "Culture",
  Stay: "Stay",
};

// Accommodation is never added to a trip — the map overlay and the detail
// screen both hide "Add to itinerary" for it, and the transit matrix skips it.
export const NON_ITINERARY_CATEGORIES: readonly SiteCategory[] = ["Stay"];

export function canAddToItinerary(site: Pick<Site, "category">): boolean {
  return !site.category.some((c) => NON_ITINERARY_CATEGORIES.includes(c));
}

// Whether a place answers a search: its name, its description, or one of its categories'
// labels as shown on the tabs ("food" finds "Food & Drink"). Explore and the map both
// search with this. A blank query matches everything.
export function matchesSearch(site: Pick<Site, "name" | "description" | "category">, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    site.name.toLowerCase().includes(q) ||
    !!site.description?.toLowerCase().includes(q) ||
    site.category.some((cat) => SITE_CATEGORY_LABELS[cat]?.toLowerCase().includes(q))
  );
}

export type Site = {
  id: string;
  name: string;
  slug: string;
  lat: number;
  lng: number;
  // Optional because no admin field sets it yet. @blacksands/hooks'
  // CheckpointEntity declares it required, so the shared location hooks
  // (Phase 4 map) will need either a default here or the field added.
  radiusMeters?: number;
  description: string;
  active: boolean;
  category: SiteCategory[];
  region?: string;
  // One level below region: the base town a place is visited from ("christchurch",
  // "timaru", "dunedin"), so Canterbury's towns can be told apart.
  area?: string;
  price?: string;
  // Opening times plus anything else a visitor plans around — access, safety,
  // amenities ("rockfall zone, do not linger", "dogs on lead"). Semicolon-
  // separated clauses; the detail screen puts each on its own line.
  hoursNote?: string;
  website?: string;
  imageUrl?: string | null;
  imageThumbnailUrl?: string | null;
  // The photographer, as the photo's licence asks to be credited ("Miles Holden").
  // Typed in the admin panel next to the photo; shown over it on the place's page and on
  // the Photo credits page (app/(app)/photo-credits.tsx).
  imageCredit?: string | null;
  featured?: number;
  // Only opens with premium. The api sends anyone else a teaser: no description.
  isPremium?: boolean;
  // Only ever on a saved copy, never from the api: saved before the account on this phone last
  // changed (useEntitlementGate).
  otherAccount?: boolean;
  // 30-minute slots, used by the itinerary planner.
  recommendedDurationSlots?: number;
};

// A place from the live list with the three fields every screen reads unguarded
// (category[0], name, description) filled in. Returns the same object when nothing
// is missing, so useLocations' memo stays stable; a copy only when a field is missing.
export function normalizeSite(raw: Site): Site {
  if (Array.isArray(raw.category) && typeof raw.name === "string" && typeof raw.description === "string") return raw;
  return {
    ...raw,
    category: Array.isArray(raw.category) ? raw.category : [],
    name: typeof raw.name === "string" ? raw.name : "",
    description: typeof raw.description === "string" ? raw.description : "",
  };
}

export type ItineraryItem = {
  id: string;
  siteId: string;
  siteName: string;
  slotIndex: number;
  timeLabel: string;
  durationLabel: string;
  durationSlots: number;
  imageUrl?: string;
  note?: string;
  // When the drive into this place leaves, for a place reached by a drive from another
  // area, if the user has moved it. Absent: it ends where this place starts.
  driveStartSlot?: number;
};

export type ItineraryDay = {
  id: string;
  date: string;
  items: ItineraryItem[];
};

export type Itinerary = {
  id: string;
  userId: string;
  title: string;
  startDate: string;
  endDate: string;
  days: ItineraryDay[];
  // The town the trip sets off from, an area id ("christchurch"): day 1 starts at its hub,
  // as a later day starts from the stop before it. Set on a trip from the trip quiz; none on
  // one made in the app, and null to clear it. The api drops a value it doesn't know.
  startArea?: string | null;
  createdAt: string;
  updatedAt: string;
};
