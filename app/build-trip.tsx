// The trip quiz (docs/plans/app-trip-builder.md). Stages 3 to 6: every question, the account step for someone
// not signed in, then the trips built for the answers as cards. A trip picked is saved as their trip and opens in
// the Trips tab (owner, 2026-11-27: "save on pick"). In 1.7 that's a trip that is free or theirs already; one that is
// paid for shows a taste of itself first, and paying saves it (useUnlock; docs/plans/1.7-design.md).
// A screen of the root stack, as share-frame is: it opens over the tabs, which stay as they were underneath, and
// a guest can take it ((app) is a Slot, one screen at a time, and sends a signed-out visitor to the login).
// The answers are kept on the phone after every tap (useQuiz), so Close loses nothing. Back is the question
// before; the swipe from the left edge, which would leave the whole quiz, is off for this screen (app/_layout).
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Alert, KeyboardAvoidingView, Platform, StyleSheet } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { randomUUID } from "expo-crypto";
import { useNetInfo } from "@react-native-community/netinfo";
import * as SplashScreen from "expo-splash-screen";
import * as Sentry from "@sentry/react-native";
import { ApiError } from "@blacksands/client";
import { useQueryClient } from "@tanstack/react-query";

import { LoadingState, Screen } from "@/lib/uiKit";
import { tokens } from "@/lib/ui/tokens";
import { logEvent } from "@/lib/analytics";
import { client } from "@/lib/api";
import { auth } from "@/lib/firebase";
import { PREMIUM_PRODUCT_ID, PURCHASE_CHECK_MESSAGE_SHORT, TRIP_PRODUCT_ID } from "@/lib/constants/commerce";
import { PAY_ONCE } from "@/lib/constants/paywall";
import { useEntitlementGate } from "@/lib/hooks/useEntitlementGate";
import { useCantCheck } from "@/lib/hooks/useCantCheck";
import { UNCHECKED_MESSAGE, usePurchaseContext } from "@/lib/iap/PurchaseProvider";
import { QUERY_KEY_PREFIX } from "@/lib/hooksBag";
import { useItineraries } from "@/lib/hooks/useItineraries";
import { usePlaceLookup } from "@/lib/hooks/usePlaceLookup";
import { useSession } from "@/lib/providers/SessionProvider";
import { itineraryService } from "@/lib/services/itineraryService";
import { clearLocalUserData } from "@/lib/services/userService";
import type { Itinerary } from "@/lib/models";
import { AccountStep } from "@/components/tripBuilder/AccountStep";
import { TripTaste } from "@/components/tripBuilder/TripTaste";
import { PaywallMore, PaywallTrip } from "@/components/tripBuilder/PaywallTrip";
import { PremiumFeatureModal } from "@/components/itinerary/PremiumFeatureModal";
import {
  AgeStep,
  BandStep,
  Break2Step,
  BreakStep,
  ChoiceStep,
  DatesStep,
  DaysStep,
  DriveStep,
  FinishStep,
  FoodStep,
  IntoStep,
  MonthStep,
  PaceStep,
  SeasonStep,
  StartStep,
  VibeStep,
  WaitStep,
  WhoStep,
  tripCardPhotos,
  type Deck,
  type StepProps,
} from "@/components/tripBuilder/QuizSteps";
import { QuizHeader, fetchAhead, useReduceMotion } from "@/components/tripBuilder/quizParts";
import { QuizLayout } from "@/components/tripBuilder/QuizLayout";
import { accountStep, type Quiz, type QuizAnswer, type QuizState, type QuizStep } from "@/lib/tripBuilder/quizFlow";
import { builtTrips, quizTrips, tripBody, tripMeasure, tripSave, tripStart, type QuizTrip } from "@/lib/tripBuilder/quizTrips";
import { tripOffer, type TripOffer } from "@/lib/tripBuilder/tripOffer";
import { unlockLine } from "@/lib/tripBuilder/flowWords";
import { holdsQuiz, oweSpend, owedSpends, settledSpend } from "@/lib/tripBuilder/quizStorage";
import { markReplaced } from "@/lib/tripReplaced";
import { useQuiz } from "@/lib/tripBuilder/useQuiz";

// How far along each step is, out of 100: the website's own numbers (PROGRESS in its quiz.js) for the app's steps.
const QUIZ_PROGRESS: Record<QuizStep, number> = {
  start: 5, band: 10, days: 15, finish: 20, break1: 25, season: 30, month: 36, dates: 39, pace: 42, drive: 48,
  who: 53, age: 58, vibe: 63, break2: 67, into: 74, food: 86, account: 93, choice: 95,
};

// The questions, the two photo breaks and the account step, drawn in the page under the top row. Not the trip cards,
// which wait for the trips to be built.
const STEPS: Partial<Record<QuizStep, (props: StepProps) => ReactNode>> = {
  start: StartStep,
  band: BandStep,
  days: DaysStep,
  finish: FinishStep,
  break1: BreakStep,
  season: SeasonStep,
  month: MonthStep,
  dates: DatesStep,
  pace: PaceStep,
  drive: DriveStep,
  who: WhoStep,
  age: AgeStep,
  vibe: VibeStep,
  break2: Break2Step,
  into: IntoStep,
  food: FoodStep,
  account: AccountStep,
};

// Nothing behind it (a development build reloading onto it): the start screen, where a cold start goes.
const close = () => (router.canGoBack() ? router.back() : router.replace("/"));

// The waiting screen is up for a second in all: long enough to be read, where the website's shows while its data
// loads. The trips are built a third of a second in, once the bar has slid to its place: a build holds the phone
// for up to 0.3 s, and the bar would stop half way.
const WAIT_MS = 1000;
const DRAW_MS = 300;

// The app's own words, New Trip's: for a trip that wasn't saved, and for dates another trip has.
const SAVE_FAILED = "Couldn’t save the trip. Try again.";
const DATES_TAKEN = "Those dates overlap another trip. Pick different dates.";

/**
 * The trips for the answers, on the trip cards. null on every other step, and while the waiting screen is up.
 * failed: building them threw, and they aren't tried again until the cards are left.
 */
function useTrips(quiz: Quiz | null, today: Date) {
  const reduce = useReduceMotion();
  const wanted = quiz?.step === "choice";
  const [trips, setTrips] = useState<QuizTrip[] | null>(null);
  const [failed, setFailed] = useState(false);
  // Onto the cards, or off them (the answers they are built from only change off them): set as the screen is
  // drawn, so no step shows the last one's trips. Trips built before for these answers (back to the last
  // question and on again) are there at once, with no wait.
  const [was, setWas] = useState(false);
  if (wanted !== was) {
    setWas(wanted);
    setTrips(wanted && quiz ? builtTrips(quiz.state, today) : null);
    setFailed(false);
  }
  // The answers to build for, while there is a wait.
  const state = wanted && !trips && !failed ? quiz?.state : null;
  useEffect(() => {
    if (!state) return;
    const from = Date.now();
    let show: ReturnType<typeof setTimeout> | undefined;
    // Under reduce motion the bar jumps and nothing is held: built as soon as the waiting screen is drawn, and
    // shown as soon as built.
    const build = setTimeout(
      () => {
        let built: QuizTrip[];
        try {
          built = quizTrips(state, today);
          // The cards' photos, fetched while the waiting screen is still up.
          if (built.length > 1) fetchAhead(tripCardPhotos(built).filter(Boolean));
        } catch (e) {
          // Thrown in a timer, nothing above would catch it, and a release build would close. Sent on, so the
          // fault in the rules for these answers can be found.
          Sentry.captureException(e);
          setFailed(true);
          return;
        }
        show = setTimeout(() => setTrips(built), reduce.current ? 0 : Math.max(0, WAIT_MS - (Date.now() - from)));
      },
      reduce.current ? 0 : DRAW_MS,
    );
    return () => {
      clearTimeout(build);
      clearTimeout(show);
    };
  }, [state, today, reduce]);
  return { trips, failed };
}

/**
 * Picking a trip saves it as their trip, with the app's own save, and opens it on the Trips tab. One trip each
 * (PLANNER.MAX_ITINERARIES): a trip they have already is saved over, after asking in Start a New Trip's words. With
 * more than one (an account from before the cap), the one the Trips tab lists first, as the api lists them: the
 * newest first, or the one whose menu the quiz was opened from (replace). In 1.7 that's a trip that is free or theirs
 * already; one that is paid for is saved by useUnlock, with ask and save. saving: the trip being saved, or waited on.
 * done: these answers are done with (saved, or the one trip's Replace cancelled): the screen clears the quiz.
 * signedOut: the api turned their sign-in down, and they were signed out to sign in again, with this email; keep:
 * then saves the quiz on screen back to the phone, once the sign-out's clean-up has cleared it, if the copy there was
 * this quiz's. saveError: the one trip that fits, saved by itself, couldn't be (the app's words): it has no card to
 * tap again, so the waiting screen says so (forget: says nothing of it again, as the quiz starts again).
 */
function usePickToSave({
  today,
  done,
  signedOut,
  keep,
  replace,
}: {
  today: Date;
  done: (state: QuizState) => void;
  signedOut: (email: string) => void;
  keep: () => void;
  replace?: string;
}) {
  const { itineraries, addFlow, saveItinerary } = useItineraries();
  const { places, ready, refresh: refreshPlaces } = usePlaceLookup();
  const { session, enableGuest } = useSession();
  const uid = session.status === "authed" ? session.uid : null;
  const [saving, setSaving] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  // A save under way. Not the state: two taps that land before the cards are held each bring an alert of their own
  // on iPhone, and each alert's Continue holds the saving of the draw it came from.
  const inFlight = useRef(false);
  // Closed while a save was out: the trip is still saved, but there is no quiz to move on from.
  const open = useRef(true);
  useEffect(
    () => () => {
      open.current = false;
    },
    [],
  );

  // auto: the one trip that fits, saved by itself, whose waiting screen says what went wrong (a card's tap is told
  // in an alert, over the cards). state: the answers the save was for.
  const failed = async (e: unknown, state: QuizState, auto = false) => {
    if (open.current) setSaving(null);
    if (!(e instanceof ApiError && e.status === 401)) {
      const words = e instanceof ApiError && e.status === 409 ? DATES_TAKEN : SAVE_FAILED;
      if (!auto) Alert.alert(words);
      else if (open.current) setSaveError(words);
      return;
    }
    // The api no longer takes their sign-in: signed out here as the Account tab signs out, but as a guest, so the
    // tabs under the quiz stay where they are, and the quiz goes back to its account step to sign in again with the
    // email they had (the website's way, quiz.js 961–964). Read before signing out, and handed over first: the step
    // takes it as it opens.
    // The clean-up clears the quiz on the phone, as any sign-out does: once it has, the answers on screen are saved
    // back, whatever else has saved since. Only if the copy there was this quiz's: a quiz closed while its save was
    // out puts nothing back over one begun since.
    const ours = await holdsQuiz(state);
    const { uid: signedOutUid, email } = auth.currentUser ?? {};
    signedOut(email ?? "");
    await enableGuest();
    await auth.signOut();
    await clearLocalUserData(signedOutUid);
    if (ours) keep();
  };

  // Which of the trip's places the app has. The phone's copy of the place list can be a day old, so when it lacks
  // any of them (or isn't in yet) it is fetched afresh first: only a place still missing then is left off, as one
  // switched off since the builder's data was made. With no list to go on at all, every stop is kept.
  const placesKept = async (trip: QuizTrip) => {
    const has = (id: string) => !!places(id);
    if (ready && trip.days.every((d) => d.items.every((i) => has(i.siteId)))) return has;
    let list: { id: string }[] = [];
    try {
      list = (await refreshPlaces()) ?? [];
    } catch {
      // not fetched: decided below as if no list were in
    }
    const fresh = new Set(list.map((p) => p.id));
    return list.length ? (id: string) => fresh.has(id) : () => true;
  };

  // spend: once the trip is saved, and before it opens, the paid trip it took is spent (useUnlock's). Says whether the
  // trip was saved.
  const save = async (trip: QuizTrip, state: QuizState, over?: Itinerary, auto = false, spend?: () => Promise<void>) => {
    if (inFlight.current) return false;
    inFlight.current = true;
    setSaving(trip.key);
    let id: string;
    const landed = tripSave.send(uid ?? "", state);
    try {
      const body = tripBody(trip, tripStart(state, today), randomUUID, await placesKept(trip));
      id = await saveItinerary(over ? { id: over.id, ...body } : body);
    } catch (e) {
      inFlight.current = false;
      landed(null);
      await failed(e, state, auto);
      return false;
    }
    landed(id);
    // Saved over as a whole: the trip's screen drops an edit it still held of the trip replaced (lib/tripReplaced).
    if (over) markReplaced(over.id);
    done(state);
    // The website's event, its params with it (measureParams); replaced as words, as the website's true or false.
    // And who's travelling and how old, which the quiz asks for analytics only: in the app they count here, at the
    // finish (owner, 2026-11-28: "steps dont matter in the app only start and finish").
    logEvent("trip_saved", {
      trip: trip.key,
      replaced: String(!!over),
      ...tripMeasure(trip, state),
      who: state.who ?? "none",
      age: state.age ?? "none",
    });
    await spend?.();
    // The quiz is closed under the trip, so Back from it is the Trips tab's own and never comes back into the quiz.
    if (open.current) router.dismissTo({ pathname: "/(app)/(tabs)/itinerary/[itineraryId]", params: { itineraryId: id } });
    return true;
  };

  // The trip a pick saves over: the one whose menu the quiz came from, or the newest.
  const theirs = (list: Itinerary[]) => list.find((i) => i.id === replace) ?? list[0];

  // Before a trip is saved, or paid for: a save of these answers still out is waited for and its trip opened; their
  // trips are fetched if they aren't in; a trip of theirs is asked about first. go: on, with the trip it replaces.
  // auto: the one trip that fits, taken as picked with no tap (the screen's), behind its waiting screen.
  const ask = async (trip: QuizTrip, state: QuizState, auto: boolean, go: (over?: Itinerary) => void) => {
    if (saving || inFlight.current) return;
    setSaveError(null);
    // A save of this quiz's own still out (it was closed while that save went, and opened again): waited for, the
    // card busy, rather than saving a second time; the trip it saved is opened, or if it wasn't, this goes on as ever.
    const out = tripSave.waiting(uid, state);
    if (out) {
      setSaving(trip.key);
      const saved = await out;
      if (!open.current) return;
      if (saved) {
        done(state);
        router.dismissTo({ pathname: "/(app)/(tabs)/itinerary/[itineraryId]", params: { itineraryId: saved } });
        return;
      }
      setSaving(null);
    }
    let mine = theirs(itineraries);
    // Their trips aren't in yet (just signed in, say): the card waits for them, then goes on as ever. For the one
    // trip, taken with no tap, they are fetched afresh anyway: a trip made since on the website or another phone is
    // asked about, not saved beside.
    if (addFlow === null || auto) {
      setSaving(trip.key);
      try {
        mine = theirs(await itineraryService.getMyItineraries());
      } catch (e) {
        return failed(e, state, auto);
      }
      if (!open.current) return;
      setSaving(null);
    }
    const over = mine;
    if (!over) return go();
    // Cancel keeps their trip. From a card, or a trip's taste, they stay; for the one trip saved by itself, the quiz is
    // closed, back to where they came from, and done with, as after a save: opened again, it is its first question.
    Alert.alert("Start a New Trip?", `This replaces ${over.title || "My Trip"} and its places.`, [
      {
        text: "Cancel",
        style: "cancel",
        ...(auto
          ? {
              onPress: () => {
                done(state);
                close();
              },
            }
          : null),
      },
      { text: "Replace", onPress: () => go(over) },
    ]);
  };
  const pick = (trip: QuizTrip, state: QuizState, auto = false) => ask(trip, state, auto, (over) => void save(trip, state, over, auto));

  return { saving, saveError, pick, ask, save, forget: () => setSaveError(null) };
}

// The paywall's words (the website's paywall round 4, docs/plans/1.7-app-flow.md section 2): its title, and the button
// before the store has a price (or for a paid trip not yet used); what each offer gives is the page's own list.
const UNLOCK = "Unlock This Trip";
const PAID_UNUSED = "You’ve paid for a trip that isn’t saved yet. Unlock this one at no charge.";
// The short card's line when nothing is sold: a paid trip not yet used; or, should the offer change while it's open
// (Premium arriving from elsewhere), a trip of Premium's or a free one, in the website's words for those.
const NOTHING_SOLD = { credit: PAID_UNUSED, owned: "Included with your Premium and yours to change.", free: "This trip is free." };
// ponytail: a steady 2 s check, 15 times (30 s), for the payment service's answer to catch up with a grant; then the
// went-through message, whose Try Again checks once more.
const RECHECK_MS = 2000;
const RECHECK_TRIES = 15;
const NOTHING = { premium: false, paidTrips: 0 };
// What the account owns, as the payment service answers.
type Owned = Awaited<ReturnType<NonNullable<typeof client.entitlements>["list"]>>;

/**
 * An unlock under way, from the tap on the paywall's button: the account that tapped, the trip and its answers, the trip
 * it replaces, the spend id made at that tap, and what it asked to buy and when (productId null: nothing to buy).
 * granted: bought, so nothing is bought again; saving: from here it is the save's.
 */
type Unlock = {
  uid: string;
  trip: QuizTrip;
  state: QuizState;
  over?: Itinerary;
  spendId: string;
  productId: string | null;
  at: number;
  granted?: boolean;
  saving?: boolean;
};

/**
 * A trip that is paid for (docs/plans/1.7-design.md, "The builder in the app"; the build plan's Task 9): its taste, the
 * paywall, and the unlock, in a fixed order: Start a New Trip? over a trip they have, then the purchase (none for a
 * paid trip not yet used), then the save over their trip, then the paid trip spent (a built trip only). The purchase is
 * the provider's (lib/iap/PurchaseProvider): what came of it is read from it and from what the account owns.
 */
function useUnlock({ uid, ask, save }: { uid: string | null } & Pick<ReturnType<typeof usePickToSave>, "ask" | "save">) {
  const gate = useEntitlementGate(uid);
  const queryClient = useQueryClient();
  const { requestBuy, purchasingProductId, pendingProductId, error, lastGrant } = usePurchaseContext();
  const [unlock, setUnlock] = useState<Unlock | null>(null);
  // The same, as of the last change: one unlock at a time (B5), whatever has been drawn.
  const live = useRef<Unlock | null>(null);
  const set = (u: Unlock | null) => {
    live.current = u;
    setUnlock(u);
  };
  const [paywall, setPaywall] = useState(false);
  const [waitedOut, setWaitedOut] = useState(false);
  // A spend kept from before (F5): being settled, or it can't be.
  const [owing, setOwing] = useState<"settling" | "failed" | null>(null);
  // The account, what it owns and the purchase as of the last draw. A tap's closure, run when an alert is answered, reads
  // these and not what it was drawn with (F1).
  const latest = useRef({ uid, gate, purchasingProductId, pendingProductId });
  latest.current = { uid, gate, purchasingProductId, pendingProductId };
  // What the account owns, as last known for sure, and whose. The provider empties it in the middle of a trip's
  // purchase (B2): the offer on screen stays as it was, and nothing is decided on the empty answer. Another account's
  // (a guest's before a sign-in, F2) is no answer.
  const known = useRef<(typeof NOTHING & { uid: string | null }) | null>(null);
  if (!gate.loading && !gate.unknown) known.current = { uid, premium: gate.premium, paidTrips: gate.paidTrips };
  // Whether it couldn't be checked, as of the last settled answer, and whose. Try again asks again, and with no answer
  // saved that is loading, not unknown: through that reload of the same account's answer it is still can't check, so
  // the one trip's taste and its paywall stay up instead of the waiting screen drawing between, and the bar keeps its
  // line (its button held, as for any load). Nothing is bought on it: every way to buy still stops while loading.
  const cantTell = useCantCheck(gate, uid);
  // A purchase of the product under way, at the App Store or waiting on the server (B14: a level, not a change).
  const under = (productId: string | null) => {
    const now = latest.current;
    return !!productId && (now.purchasingProductId === productId || now.pendingProductId === productId);
  };

  // What keeping the trip costs: null while that isn't known (B1). Once its purchase is granted no price shows,
  // whatever the account's answer still says (B13): the foot shows the purchase under way, or Try Again.
  const offerOf = (trip: QuizTrip): TripOffer | null => {
    const now = latest.current;
    const owned = now.gate.unknown || known.current?.uid !== now.uid ? null : known.current;
    const offer = tripOffer(trip, owned ?? NOTHING);
    return owned || offer.kind === "free" ? offer : null;
  };
  // Whether a trip shows its taste before it's saved: one that is paid for. null while that isn't known.
  const tastes = (trip: QuizTrip) => {
    const offer = offerOf(trip);
    return offer ? offer.kind === "credit" || offer.kind === "buy" : cantTell || null;
  };

  // The account's answer, where the app keeps it (useEntitlements' query): its count of paid trips, as the payment
  // service gave it, so a count from before a spend can't offer the same paid trip again (F5). Not when there's none.
  const counted = (forUid: string, paidTrips: number) => {
    queryClient.setQueryData<Owned>([...QUERY_KEY_PREFIX, "entitlements", forUid], (old) => old && { ...old, paidTrips });
    return paidTrips;
  };
  // One paid trip spent with its own id, sent once: the account's count after it (0 when it had none left), or null
  // when it didn't settle. The request goes out as whoever is signed in, so only as the account it's for: checked
  // before the send, and again before its answer is used (N3).
  const spendTrip = async (forUid: string, spendId: string): Promise<number | null> => {
    const ours = () => auth.currentUser?.uid === forUid;
    if (!ours()) return null;
    try {
      const answer = await client.entitlements!.spendTrip(spendId);
      // A 200 that isn't the service's (a Wi-Fi sign-in page) comes back empty: not spent.
      if (!answer) throw new Error("spendTrip gave no answer");
      return ours() ? counted(forUid, answer.paidTrips) : null;
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) return ours() ? counted(forUid, 0) : null;
      Sentry.captureException(e);
      return null;
    }
  };
  // The spends kept for the account, settled in order with their own ids: the count after the last, undefined if none
  // was kept, null if one still won't settle.
  const settleKept = async (forUid: string): Promise<number | null | undefined> => {
    let left: number | null | undefined;
    let settled = false;
    for (const spendId of await owedSpends(forUid)) {
      left = await spendTrip(forUid, spendId);
      if (left === null) break;
      settled = true;
      await settledSpend(forUid, spendId);
    }
    // A read of the account already on its way could put the old count back: asked again, as after a spend (N4).
    if (settled) gate.recheck();
    return left;
  };
  // Try Again on the can't-check line a kept spend left: settles it, and nothing more. Its end says nothing to an
  // account signed in since (N5).
  const settleAgain = async () => {
    const forUid = uid;
    if (!forUid) return;
    setOwing("settling");
    const left = await settleKept(forUid);
    if (latest.current.uid === forUid) setOwing(left === null ? "failed" : null);
  };

  const finish = async (u: Unlock) => {
    // Saved and spent as whoever is signed in: never for an account that isn't the one that tapped (F2).
    if (auth.currentUser?.uid !== u.uid) return;
    const saving = { ...u, saving: true };
    set(saving);
    setPaywall(false);
    // Spent once the trip is saved, never before (B3). Its id is kept first, and forgotten only on the service's
    // answer: one that doesn't come (the app killed, no signal, another account) leaves the trip saved and opened (the
    // plan's call 3), and the id is settled before the account's next paid trip is unlocked (F5, N1).
    const spend =
      u.trip.kind === "built"
        ? async () => {
            await oweSpend(u.uid, u.spendId);
            if ((await spendTrip(u.uid, u.spendId)) !== null) await settledSpend(u.uid, u.spendId);
            gate.recheck();
          }
        : undefined;
    // Not saved: the paid trip stays on the account, and Unlock again is at no charge.
    if (!(await save(u.trip, u.state, u.over, false, spend)) && live.current === saving) set(null);
  };

  // Run when "Start a New Trip?" is answered, which can be long after the tap: the account is looked at again (F1).
  // Nothing is bought while what it owns is loading or unknown, for another price than the one tapped, or while the
  // product is under way; what has nothing to buy now (a paid trip has come in) goes on to the save.
  const pay = async (trip: QuizTrip, state: QuizState, tapped: TripOffer, over: Itinerary | undefined, spendId: string, tapUid: string | null) => {
    const now = latest.current;
    if (live.current || !tapUid || now.uid !== tapUid || now.gate.loading || now.gate.fetching || now.gate.unknown) return;
    const offer = offerOf(trip);
    if (!offer) return;
    // Nor over a price while the last check failed, or waits for signal (R67): a paid trip still unlocks.
    if (offer.kind === "buy" && (now.gate.failed || tapped.kind !== "buy" || tapped.productId !== offer.productId || under(offer.productId))) return;
    const u: Unlock = { uid: tapUid, trip, state, over, spendId, productId: offer.kind === "buy" ? offer.productId : null, at: Date.now() };
    set(u);
    setWaitedOut(false);
    if (u.productId) return requestBuy(u.productId);
    if (offer.kind === "credit") {
      // A spend kept from before is settled first; while one can't be, no paid trip unlocks anything (F5).
      setOwing("settling");
      const left = await settleKept(u.uid);
      // Dropped meanwhile (another account): nothing said to whoever is in now (N5).
      if (live.current !== u) return;
      setOwing(left === null ? "failed" : null);
      // Not settled: no unlock, and the sheet shut so the line saying why isn't under it (N2). No paid trip left once
      // it is: nothing unlocked, and its price shows.
      if (left === null) setPaywall(false);
      if (left === null || left === 0) return set(null);
    }
    void finish(u);
  };

  // The paywall's button, or Unlock for a trip theirs already. Not while an unlock is under way, nor before what the
  // account owns is known, nor while a check of it is on its way (final review I1: the answer held may miss a purchase
  // made on the website since), nor while a purchase of the product is (B1, B5, B14). The spend id is made here.
  const start = (trip: QuizTrip, state: QuizState) => {
    const offer = offerOf(trip);
    const tapUid = latest.current.uid;
    if (!offer || live.current || latest.current.gate.loading || latest.current.gate.fetching || (offer.kind === "buy" && under(offer.productId))) return;
    const spendId = randomUUID();
    void ask(trip, state, false, (over) => void pay(trip, state, offer, over, spendId, tapUid));
  };

  // A tap on the taste, or its button: the paywall, or "Can't check your purchases" (B1, B7).
  const open = (trip: QuizTrip, state: QuizState) => {
    if (live.current || latest.current.gate.loading) return;
    const offer = offerOf(trip);
    if (offer?.kind === "free" || offer?.kind === "owned") start(trip, state);
    else setPaywall(true);
  };

  // An unlock is the account's that tapped: another account in, or none, drops it, with all that was shown for it (F2).
  useEffect(() => {
    set(null);
    setPaywall(false);
    setWaitedOut(false);
    setOwing(null);
  }, [uid]);
  // What came of the purchase asked for (B13, B14). A grant later than the tap: bought, and nothing is bought again.
  // Over with no grant (cancelled, waiting for approval, failed): the button is back, with the provider's message.
  useEffect(() => {
    const u = live.current;
    if (!u?.productId || u.granted || u.saving) return;
    if (lastGrant?.productId === u.productId && lastGrant.at > u.at) {
      set({ ...u, granted: true });
      setPaywall(false);
    } else if (!under(u.productId)) set(null);
  });
  // Bought, and the account shows it: saved and spent with no other tap (B4).
  useEffect(() => {
    const u = live.current;
    if (!u?.granted || u.saving || gate.loading || gate.unknown) return;
    if (u.trip.kind === "built" ? gate.paidTrips > 0 : gate.premium) void finish(u);
  });
  // Till it does: asked again at a steady pace, then the went-through message (B13). Never over a check of the
  // account already on its way: a recheck would throw it away and start again (F3). The limit is in time.
  const waiting = !!unlock?.granted && !unlock.saving;
  useEffect(() => {
    if (!waiting || !uid) return;
    let tries = 0;
    const timer = setInterval(() => {
      if (++tries > RECHECK_TRIES) {
        clearInterval(timer);
        setWaitedOut(true);
      } else if (!queryClient.isFetching({ queryKey: [...QUERY_KEY_PREFIX, "entitlements", uid] })) gate.recheck();
    }, RECHECK_MS);
    return () => clearInterval(timer);
    // recheck is the same function for one account, and another account ends the wait.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting]);

  /** The trip page's bar: its button, the line over it, and the line under it by offer. saving: a save of the quiz's under way. */
  const tasteFor = (trip: QuizTrip, state: QuizState, saving: boolean) => {
    const offer = offerOf(trip);
    const mine = unlock?.trip.key === trip.key ? unlock : null;
    const product = mine?.productId ?? (offer?.kind === "buy" ? offer.productId : null);
    // The provider's message for it (B14): a purchase waiting, held for approval, or another account's.
    const said = error?.productId === product ? error.message : null;
    const bought = !!mine?.granted && !mine.saving;
    // Bought, and still not shown: Try Again only checks again.
    const stuck = bought && (waitedOut || !!said);
    const cantCheck = owing === "failed" || (!mine?.granted && cantTell);
    return {
      line: unlockLine(trip.kind, offer),
      onUnlock: () => open(trip, state),
      busy: under(product) || (bought && !stuck),
      // Also while an unlock that buys nothing goes on: a kept spend being settled, then the save.
      // A check of what the account owns on its way too: start waits for it, so the button does (final review I1).
      held: saving || gate.loading || gate.fetching || owing === "settling" || (!!mine && !mine.productId),
      message: said ?? (stuck ? UNCHECKED_MESSAGE : cantCheck ? PURCHASE_CHECK_MESSAGE_SHORT : null),
      onRetry: stuck ? gate.recheck : owing === "failed" ? () => void settleAgain() : cantCheck ? gate.recheck : undefined,
    };
  };

  /**
   * The paywall (PremiumFeatureModal, from the builder): one button, with a price only for what is sold. Selling, it is
   * the website's page: this trip on its card, what paying does, what's included, its days and the questions. trips: the
   * cards it was on (its card photo); today: the quiz's one day (its dates).
   */
  const paywallFor = (trip: QuizTrip, state: QuizState, trips: QuizTrip[] | undefined, today: Date) => {
    const offer = offerOf(trip);
    const productId = offer?.kind === "buy" ? offer.productId : trip.kind === "built" ? TRIP_PRODUCT_ID : PREMIUM_PRODUCT_ID;
    return (
      <PremiumFeatureModal
        visible={paywall}
        onClose={() => setPaywall(false)}
        onBuy={() => start(trip, state)}
        from="builder"
        productId={productId}
        title={UNLOCK}
        buyLabel={UNLOCK}
        // What paying does only over a button that charges. No offer known: the can't-check card, which has its own words.
        message={offer?.kind === "buy" ? PAY_ONCE : offer ? NOTHING_SOLD[offer.kind] : undefined}
        paid={offer?.kind !== "buy"}
        // Nor while the last check failed, over a price: the answer held may miss a purchase made since (final review I1).
        unverified={!offer || (gate.failed && offer.kind === "buy")}
        onRetry={gate.recheck}
        checking={gate.loading || gate.fetching}
        trip={<PaywallTrip trip={trip} trips={trips} state={state} today={today} />}
        more={<PaywallMore trip={trip} />}
      />
    );
  };

  return { tastes, tasteFor, paywallFor, unlocking: unlock !== null };
}

export default function BuildTripScreen() {
  const { quiz, answer, back, settle, startAgain, clear, keep } = useQuiz();
  // The way in, for analytics: the tour's last step, the Trips tab and the trip's menu say which they are. The menu
  // says which trip it is, the one a trip picked here replaces.
  const { from, trip: replace } = useLocalSearchParams<{ from?: string; trip?: string }>();
  const way = from === "tour" || from === "trips" || from === "menu" ? from : "other";
  const { session } = useSession();
  // Whether someone is signed in. null while the phone is still reading it: nothing is decided until it knows.
  const signedIn = session.status === "loading" ? null : session.status === "authed";
  // What the website holds for the visit, above its questions, and so here above ours (each is drawn afresh when
  // it is come back to): "Somewhere else?" tapped on the start and on the finish, so every town is showing, and
  // where the swipe cards were left.
  const [allTowns, setAllTowns] = useState(false);
  const [allEnds, setAllEnds] = useState(false);
  const [deck, setDeck] = useState<Deck | null>(null);
  // The api turned their sign-in down as a trip was saved: the account step then opens on Sign in with this email.
  const [again, setAgain] = useState<{ email: string } | null>(null);
  // One day for the whole visit: the trips are built for it and dated from it.
  const [today] = useState(() => new Date());
  // No signal, as Add to Trip judges it: a save would only wait for it, so the cards are held, as its are.
  const netInfo = useNetInfo();
  const offline = netInfo.isConnected === false || netInfo.isInternetReachable === false;

  // The root layout holds the splash screen up and only the (app) and (auth) layouts take it down. This
  // screen is outside both, so opened first it would sit under the splash for good (the stage 0 spike did).
  // Opened from a tab there is nothing to take down, and that failure is let go.
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  // The quiz as it shows: the account step and the cards settled against the sign-in (the website's rule: an
  // account before any trip, and someone signed in goes on past the account step). null until the saved quiz is
  // read, and on those steps until who is signed in is known...
  const shown = quiz && accountStep(quiz, signedIn);
  const { trips, failed } = useTrips(shown, today);
  // One quiz_start each time the quiz is opened, as the website sends one a visit (quiz.js 395–396): none for a
  // quiz opened with its start town already answered, and Start again doesn't send another (its 921).
  const started = useRef<boolean | null>(null);
  if (quiz && started.current === null) started.current = !!quiz.state.start;
  // Each answer taken. The first start town of a visit begins the quiz for analytics, once it is taken: an answer
  // left out (a second tap, or one with a Back, before the screen caught up) sends nothing. In the app only the
  // start and the finish count (owner, 2026-11-28: "steps dont matter in the app only start and finish"): no event
  // for each answer, as the website sends, and none on Back.
  const take = (a: QuizAnswer) => {
    if (!answer(a)) return;
    if (a.step === "start" && !started.current) {
      started.current = true;
      logEvent("quiz_start", { from: way });
    }
  };
  // Saved, the quiz is done with: cleared, so it opens next on its first question (owner, 2026-11-28: "the trip
  // builder doesnt really reset").
  // The one trip that fits is taken once for a set of answers (below); after a sign-in the api turned down, once
  // more as they sign in again.
  const tookOnly = useRef<QuizTrip[] | null>(null);
  const { saving, saveError, pick, ask, save, forget } = usePickToSave({
    today,
    done: clear,
    signedOut: (email) => {
      tookOnly.current = null;
      setAgain({ email });
    },
    keep,
    replace,
  });
  const { tastes, tasteFor, paywallFor, unlocking } = useUnlock({ uid: session.status === "authed" ? session.uid : null, ask, save });
  // ...and what that came to is kept, so Back and a quiz opened again start from what was on screen. Signing in
  // on the account step is a change of session, not a tap: this is what moves the quiz on from it.
  useEffect(() => {
    settle(signedIn);
    // settle is made anew at every draw, and reads the quiz as it stands.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quiz, signedIn]);

  const step = shown?.step;
  const Step = step ? STEPS[step] : undefined;

  // One trip fits: there is nothing to choose, so the cards never show (owner, 2026-11-28: "showing that screen is
  // confusing just skip the trip picking screen if theres only one trip"). A trip that is paid for shows its taste.
  // One that is free or theirs: the waiting screen stays up while it is taken as picked, the way a tap on its card
  // takes it, asking first over a trip they have (the website skips its cards for one trip too: quiz.js 731). Once
  // for a set of answers, which build one set of trips, kept: a failed save has Try Again (the waiting screen's). Held,
  // as a tap is, while there's no signal, and taken once it's back. Till it's known which, the waiting screen.
  const only = trips?.length === 1 ? trips[0] : null;
  const onlyTastes = only ? tastes(only) : null;
  // The trip whose taste is on screen: the one picked from its card (kept with the answers, so the quiz opens on it
  // again), or the one trip that fits.
  const tasted =
    (step === "choice" && shown?.state.pick ? trips?.find((t) => t.key === shown.state.pick) : null) ?? (onlyTastes ? only : null);
  const cards = only || tasted ? null : trips;
  useEffect(() => {
    if (step !== "choice" || !shown || !signedIn || offline || !only || tookOnly.current === trips) return;
    // Only one free or theirs; not while it's unlocked by the taste.
    if (onlyTastes !== false || unlocking) return;
    tookOnly.current = trips;
    void pick(only, shown.state, true);
    // pick and shown are made anew at every draw: this goes by the trips and by what holds a tap.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, trips, signedIn, offline, onlyTastes]);
  const retry = () => only && shown && void pick(only, shown.state, true);

  const onAnswer = (a: QuizAnswer) => {
    // A trip picked from its card: saved, and opened in Trips, if it's free or theirs already; else its taste, kept with
    // the answers. The cards only show once signed in.
    if (a.step === "choice") {
      const trip = trips?.find((t) => t.key === a.value);
      if (!trip || !shown || !signedIn) return;
      if (tastes(trip) === false) void pick(trip, shown.state);
      else answer(a);
      return;
    }
    // Another start town: its finishes begin with "Somewhere else?" shut again, as on the website.
    if (a.step === "start" && a.value !== quiz?.state.start) setAllEnds(false);
    take(a);
  };
  // Nothing of the quiz before is kept: not its error over the one trip, and the same answers again are a new set
  // to take their one trip by itself.
  const restart = () => {
    setAllTowns(false);
    setAllEnds(false);
    setDeck(null);
    setAgain(null);
    forget();
    tookOnly.current = null;
    startAgain();
  };
  // Back is the question before, so not on the first. None from the waiting screen (the trips being built, the
  // build failed, or the one trip that fits being saved), and none while one is being saved or unlocked. From the
  // taste of a trip picked from its card: back to the cards.
  const onBack =
    !quiz || !shown || step === "start" || (step === "choice" && !cards && !tasted) || saving || unlocking
      ? undefined
      : tasted && tasted !== only
        ? () => answer({ step: "choice", value: null })
        : () => back(quiz.step, signedIn === true);
  const held =
    step === "start"
      ? { open: allTowns, onOpen: () => setAllTowns(true) }
      : step === "finish"
        ? { open: allEnds, onOpen: () => setAllEnds(true) }
        : step === "into"
          ? { deck, onDeck: setDeck }
          : step === "account"
            ? { again }
            : null;

  return (
    // The pale page with white buttons on it, as the website's quiz is drawn (the photo breaks too: owner, "stick w
    // current colours"); the status-bar inset is Screen's. The taste: the white page, as the guest's sample trip is drawn.
    <Screen padded={false} background={tasted ? tokens.colors.page : tokens.colors.bgBase}>
      {/* There from the start, Close with it, while the saved quiz and the sign-in are read. */}
      {/* The trip page's top row is Back and Close alone (the website hides its bar there). */}
      <QuizHeader progress={step ? QUIZ_PROGRESS[step] : 0} onBack={onBack} onClose={close} hideBar={!!tasted} />
      {!shown ? (
        <LoadingState />
      ) : tasted ? (
        <TripTaste
          trip={tasted}
          trips={trips ?? undefined}
          state={shown.state}
          today={today}
          // Start again: not while the trip is being unlocked or saved.
          onAgain={unlocking || saving !== null ? undefined : restart}
          {...tasteFor(tasted, shown.state, saving !== null)}
        />
      ) : (
        // The account step's form clear of the keyboard, as the login screen keeps its own: the page shrinks to
        // above it and scrolls, a tap on a button with the keyboard up is the button's, and a drag down puts the
        // keyboard away.
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.fill}>
          {/* Every step is drawn through QuizLayout (the page for the window's width): each step and the trip cards
              hand it their own band and body; the waiting screen is drawn whole as its body. The key: every question
              opens at its top, and the waiting screen is one of its own, as is a failed build's (so a screen reader is
              sent on to what comes after). It never changes with the width, so folding or turning keeps the step. */}
          {Step ? (
            <Step key={step} state={shown.state} onAnswer={onAnswer} {...held} />
          ) : cards ? (
            <ChoiceStep key={step} state={shown.state} trips={cards} onAnswer={onAnswer} saving={saving} offline={offline} onAgain={restart} />
          ) : (
            <QuizLayout
              key={failed ? "failed" : saveError ? "save-failed" : "wait"}
              body={
                <WaitStep
                  failed={failed}
                  offline={!!only && offline}
                  saveError={only ? saveError : null}
                  // Not for the dates taken: the same answers would only run into the same dates again.
                  onRetry={saveError === DATES_TAKEN ? undefined : retry}
                  onAgain={restart}
                />
              }
            />
          )}
        </KeyboardAvoidingView>
      )}
      {shown && tasted ? paywallFor(tasted, shown.state, trips ?? undefined, today) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
