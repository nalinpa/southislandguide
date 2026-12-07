// The planner's words that the page half of the website's quiz.js says (kiwiguide-site public/plan/quiz.js, and
// account.js's tripDates), which the copy (quizLogic.js) leaves out, as quizFlow.ts has its clicks. Plain functions
// over the copied lists and rules; their cases are the website's (lib/__tests__/flowWords.test.ts).
import builderData from "@/assets/data/builder-data.json";
import { TRIP_PREMIUM_PRODUCT_ID } from "@/lib/constants/commerce";
import type { QuizState, QuizStep } from "./quizFlow";
import type { QuizTrip } from "./quizTrips";
import type { TripOffer } from "./tripOffer";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const site = require("./quizLogic") as {
  STEPS: string[];
  // img: the town's card photo. site: the featured place that photo shows.
  TOWNS: { id: string; name: string; img: string; site?: string }[];
  BANDS: { id: string; label: string }[];
  SEASONS: { id: string; label: string }[];
  MONTH_NAMES: string[];
  ACTIVITIES: { id: string; label: string }[];
  seasonLine: (season: string | undefined) => string | null;
  whenOf: (st: QuizState, today: Date) => { month: number | null; year: number | null; season: string; date: string | null } | null;
  tripRange: (first: string, days: number) => { first: string; last: string };
};

/** A town's name by its id ("Christchurch"); "" for none. */
export const townName = (id: string | null) => site.TOWNS.find((t) => t.id === id)?.name ?? "";
const seasonName = (id: string | null) => site.SEASONS.find((s) => s.id === id)?.label ?? "";
/** "1 day", "7 days". */
export const days = (n: number | null) => `${n} ${n === 1 ? "day" : "days"}`;

/** Where the trip goes: "Christchurch loop", or "Christchurch → Queenstown" with the finish held to its arrow. */
export function routeName(start: string | null, end: string | null): string {
  return end === start ? `${townName(start)} loop` : `${townName(start)} →\u00a0${townName(end)}`;
}

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** A trip's days, first to last ("YYYY-MM-DD"): "1–10 Mar 2027", or "28 Feb – 3 Mar 2027" across months; "" for what isn't a date. */
export function tripDates(start: string, end: string): string {
  const a = String(start).split("-");
  const b = String(end).split("-");
  if (a.length !== 3 || b.length !== 3) return "";
  const am = MON[+a[1] - 1];
  const bm = MON[+b[1] - 1];
  if (!am || !bm) return "";
  if (start === end) return `${+b[2]} ${bm} ${b[0]}`;
  if (a[0] === b[0] && a[1] === b[1]) return `${+a[2]}–${+b[2]} ${bm} ${b[0]}`;
  return `${+a[2]} ${am}${a[0] === b[0] ? "" : ` ${a[0]}`} – ${+b[2]} ${bm} ${b[0]}`;
}

/**
 * When they're going, in the trip page's words: a trip of this many days' dates when a day was picked, else the
 * month chosen, else the season; "" when not sure. today: whether the day picked is still to come.
 */
export function whenLabel(state: QuizState, n: number, today: Date): string {
  const w = site.whenOf(state, today);
  if (!w) return "";
  if (w.date) return tripDates(w.date, site.tripRange(w.date, n).last);
  return w.month !== null ? `${site.MONTH_NAMES[w.month]} ${w.year}` : seasonName(w.season);
}

/**
 * How long and when, as a trip's card says it (quiz.js `span`: the account step's card, the trip page's): the dates
 * alone when a day was picked, as they say how long; else its days, then the month or the season if they said.
 */
export function tripSpan(state: QuizState, n: number, today: Date): string {
  const w = whenLabel(state, n, today);
  return site.whenOf(state, today)?.date ? w : days(n) + (w ? ` · ${w}` : "");
}

/** A town's card photo (the start question's); "" for none. */
export const townPhoto = (id: string | null) => site.TOWNS.find((t) => t.id === id)?.img ?? "";

/**
 * The trip so far, under a question's answers: only the answers to the steps before this one, so Back to a
 * question never shows its own. Where it goes ("From X" until the finish is in), how long (the rough length until
 * the days are in), then when (the season, then the month, then the dates; none for Not sure yet). The dates alone
 * once there are some: they say how long. None on the start, a photo break, the calendar (its own line says it all),
 * the swipe cards, or from the account step on.
 */
export function soFarParts(step: QuizStep, state: QuizState, today: Date): string[] {
  const at = site.STEPS.indexOf(step);
  const past = (name: string) => at > site.STEPS.indexOf(name);
  if (at <= site.STEPS.indexOf("start") || at >= site.STEPS.indexOf("account") || step.startsWith("break") || step === "dates" || step === "into") return [];
  const out = [past("finish") ? routeName(state.start, state.end) : `From ${townName(state.start)}`];
  const dated = past("dates") && !!site.whenOf(state, today)?.date;
  const band = site.BANDS.find((b) => b.id === state.band);
  if (past("days") && !dated) out.push(days(state.days));
  else if (past("band") && !past("days") && band) out.push(band.label);
  const when = past("dates")
    ? whenLabel(state, state.days ?? 0, today)
    : past("month") && state.month
      ? `${site.MONTH_NAMES[state.month.month]} ${state.month.year}`
      : past("season") && state.season !== "unsure"
        ? seasonName(state.season)
        : "";
  if (when) out.push(when);
  return out;
}

type Place = { thumb: string | null; category: string[]; featured: boolean };
const places = builderData.places as Record<string, Place>;
const towns = builderData.towns as Record<string, { placeIds: string[] } | undefined>;
// quizLogic's plainStop: a place with a photo of its own that isn't somewhere to eat or stay.
const plainStop = (p: Place) => !!p.thumb && !p.category.includes("Food") && !p.category.includes("Stay");

/**
 * Break 1's photos (quiz.js screens.break1): the start town's card photo, the only big one (places' own photos are
 * 400 px), then two of its featured places in their own photos, never Food or Stay, nor the place the card photo shows
 * (TOWNS site). The card photo alone when the town hasn't two; none without a start town.
 */
export function breakPhotos(start: string | null): string[] {
  const t = site.TOWNS.find((x) => x.id === start);
  if (!t) return [];
  const more = (towns[t.id]?.placeIds ?? [])
    .filter((id) => id !== t.site)
    .map((id) => places[id])
    .filter((p) => p?.featured && plainStop(p))
    .slice(0, 2)
    .map((p) => p.thumb as string);
  return [t.img, ...(more.length === 2 ? more : [])];
}

/**
 * The line under the trip page's button (quiz.js UNLOCK_LINE, unlockLine): what unlocking the trip adds. Premium comes
 * with a hand-checked trip and with the bundle; the trip alone (Premium already), or a built trip while the account
 * isn't known, adds the trip. A free trip, or one theirs already, has no trip page: it saves on pick.
 */
export function unlockLine(kind: QuizTrip["kind"], offer: TripOffer | null): string {
  if (offer?.kind === "credit") return "Save it at no charge. You’ve already paid for a trip.";
  const bundle = offer?.kind === "buy" && offer.productId === TRIP_PREMIUM_PRODUCT_ID;
  return kind === "suggested" || bundle ? "Save it, change anything and get every place in the guide." : "Save it to Trips and change anything.";
}

const activityName = (id: string) => site.ACTIVITIES.find((a) => a.id === id)?.label ?? id;
const or = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}`);

/** What the route has nothing for of the activities asked for ("Nothing for wine on this route."); "" for none. */
export function missingLine(trip: Pick<QuizTrip, "missing">): string {
  return trip.missing.length ? `Nothing for ${or(trip.missing.map((a) => activityName(a).toLowerCase()))} on this route.` : "";
}

/** Where each activity asked for is: "Stargazing: Mt John (Day 2), …", one line each, none for one the trip hasn't. */
export function activityLines(trip: Pick<QuizTrip, "days">, activities: string[]): string[] {
  return activities.flatMap((a) => {
    const at = trip.days.flatMap((d, k) => d.items.filter((i) => i.activities.includes(a)).map((i) => `${i.siteName} (Day ${k + 1})`));
    return at.length ? [`${activityName(a)}: ${at.join(", ")}`] : [];
  });
}

/** The season's tip, for the date picked, else the season chosen; "" when they're not sure when. */
export const seasonTip = (state: QuizState, today: Date) => site.seasonLine(site.whenOf(state, today)?.season) ?? "";
