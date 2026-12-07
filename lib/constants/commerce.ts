// What's sold. Each id is the same everywhere: the App Store's product, the server's products/{id}, Stripe's.
export const PREMIUM_PRODUCT_ID = "kiwiguide_premium";
// The bundle: premium and one paid trip.
export const TRIP_PREMIUM_PRODUCT_ID = "kiwiguide_trip_premium";
// A paid trip on its own. A consumable: the account gets a paid trip to spend, never a product key.
export const TRIP_PRODUCT_ID = "kiwiguide_trip";

// The bundle is sold with premium in it, so either one is premium.
export const PREMIUM_PRODUCT_IDS = [PREMIUM_PRODUCT_ID, TRIP_PREMIUM_PRODUCT_ID];
// The early adopters' gift: premium under its own key (commerce-api gift script), so a refund of a
// bought Premium never takes the gift too. Never sold, so it stays out of PREMIUM_PRODUCT_IDS.
export const GIFT_PREMIUM_KEY = "kiwiguide_early_adopter";
export const hasPremium = (ids: Set<string>): boolean =>
  ids.has(GIFT_PREMIUM_KEY) || PREMIUM_PRODUCT_IDS.some((id) => ids.has(id));

// Shown wherever a Buy call-to-action would otherwise sit while entitlements are `unknown`
// (commerce unreachable, see useEntitlementGate). Offering a purchase there asks someone who
// may already own it to buy it again. Ask them to retry the check instead.
export const PURCHASE_CHECK_TITLE = "Can’t check your purchases";
export const PURCHASE_CHECK_MESSAGE =
  "We couldn’t check your purchases. If you already have Premium it will unlock as soon as we can check again.";
export const PURCHASE_CHECK_MESSAGE_SHORT = "Can’t check your purchases right now";

// Where the app asks what an account owns and registers its purchases.
export const COMMERCE_BASE_URL = "https://commerce.blacksands.app";
