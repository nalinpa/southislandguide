import { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Camera, Car, Footprints, Utensils } from "lucide-react-native";

import { AppButton } from "@/lib/uiKit";
import { tokens } from "@/lib/ui/tokens";
import { PurchasePendingBanner } from "@/components/purchase/PurchasePendingBanner";
import { LockedTrip } from "@/components/itinerary/LockedTrip";
import { activityLines, missingLine, routeName, seasonTip, tripSpan } from "@/lib/tripBuilder/flowWords";
import { quizLogic as site, type QuizState } from "@/lib/tripBuilder/quizFlow";
import { tripBody, type QuizTrip } from "@/lib/tripBuilder/quizTrips";
import { BandCard, ON_PHOTO, QUIZ_BUTTON, QUIZ_COLUMN, QuizHead, TripPhotos } from "./quizParts";

type Props = {
  trip: QuizTrip;
  /** The trips on the cards, for this one's card photo (the website's photosOf). Left out: this trip alone. */
  trips?: QuizTrip[];
  /** The answers: the card's dates or days, the Why rows, where each activity is, the season tip. */
  state: QuizState;
  /** The quiz's one day: whether the day picked is still to come. */
  today: Date;
  /** Under the button: what unlocking it adds (flowWords unlockLine). */
  line: string;
  /** A tap on a day, or on the button. */
  onUnlock: () => void;
  /** A purchase under way, or waited on: shown in the purchase's own words, in place of the button. */
  busy?: boolean;
  /** The button waits, and takes no tap (the trip being saved, or what the account owns still loading). */
  held?: boolean;
  /** Over the button: the purchase's message, or why it can't go on. */
  message?: string | null;
  /** In place of Unlock, a Try again that only checks again. */
  onRetry?: () => void;
  /** Start again, under the trip. Left out while an unlock or a save is under way, and beside a purchase under way (busy). */
  onAgain?: () => void;
};

// Each Why row's subject, by its picture (the website's WHY_ICON, the app's icons).
const WHY_ICON = { Pace: Footprints, Driving: Car, Interests: Camera, Food: Utensils };

/** A trip's card photos (the website's photosOf): its card's photo first, as the cards picked it, then two of its days' own
 *  (none when its card has a default). trips: the cards it was on; left out, this trip alone. */
export function heroOf(trip: QuizTrip, trips?: QuizTrip[]): string[] {
  const list = trips?.includes(trip) ? trips : [trip];
  return site.heroPhotos(trip, site.tripPhotos(list)[list.indexOf(trip)]);
}

// The trip page (the website's quiz.js reveal; docs/plans/1.7-app-flow.md, Task 10), built the taste way (owner,
// 2026-12-04): "Your trip" and its name, the trip's card with "Why this trip?" joined under it, what the route has
// nothing for, then "Day by day" over the locked day list (the guest's trip view: day 1 beside it on a wide screen),
// where each activity is, the season tip and Start again. Scrolling and reading are free; a tap on a day asks to unlock
// it, and so does the button in the bar fixed under it, with no price (the paywall has it).
export function TripTaste({ trip, trips, state, today, line, onUnlock, busy = false, held = false, message, onRetry, onAgain }: Props) {
  const insets = useSafeAreaInsets();
  // The trip as the app draws one, each stop with an id. Dated in the past, as the guest's sample is: the locked view
  // shows no dates, and no row is ever today.
  const days = useMemo(() => {
    let n = 0;
    return tripBody(trip, "2026-02-01", () => `taste_${++n}`).days;
  }, [trip]);
  const photos = useMemo(() => heroOf(trip, trips), [trip, trips]);
  // A place by its id, as whyBoxes asks for each of the trip's stops: the stops carry their place's kinds and activities.
  const stops = new Map(trip.days.flatMap((d) => d.items.map((i) => [i.siteId, i] as const)));
  const why = site.whyBoxes(trip, state, (id) => stops.get(id)!);
  const missing = missingLine(trip);
  const tip = seasonTip(state, today);

  const head = (
    <View style={styles.head}>
      <QuizHead kicker="Your trip" title={trip.label} />
      <BandCard photos={photos.length ? <TripPhotos uris={photos} style={styles.photos} /> : null}>
        <View style={styles.card}>
          <Text style={styles.route}>{routeName(trip.start, trip.end)}</Text>
          <Text style={styles.when}>{tripSpan(state, trip.days.length, today)}</Text>
        </View>
        {why.length ? (
          <View style={styles.why}>
            {/* Its heading for a screen reader only (the website's .q-vh): seen, the rows are the card's. */}
            <View testID="why-unseen" style={styles.unseen}>
              <Text accessibilityRole="header" style={styles.unseenWords}>
                Why this trip?
              </Text>
            </View>
            {why.map((b, n) => {
              const Icon = WHY_ICON[b.label];
              return (
                <View key={b.label} testID={`why-${b.label}`} style={[styles.whyRow, n > 0 && styles.whyLine]}>
                  <View testID={`why-icon-${b.label}`} style={styles.whyIcon}>
                    <Icon size={20} strokeWidth={2.2} color={ON_PHOTO} />
                  </View>
                  <Text style={styles.whyWords}>
                    <Text style={styles.whyAnswer}>{b.said}</Text>, {b.line}
                  </Text>
                </View>
              );
            })}
          </View>
        ) : null}
      </BandCard>
      {missing ? <Text style={styles.missing}>{missing}</Text> : null}
    </View>
  );

  const below = (
    <View style={styles.below}>
      {activityLines(trip, state.activities ?? []).map((words) => (
        <Text key={words} style={styles.note}>
          {words}
        </Text>
      ))}
      {tip ? <Text style={styles.tip}>{tip}</Text> : null}
      {onAgain && !busy ? (
        <AppButton variant="ghost" fullWidth onPress={onAgain}>
          Start again
        </AppButton>
      ) : null}
    </View>
  );

  return (
    <LockedTrip
      title="Day by day"
      days={days}
      onTap={onUnlock}
      header={head}
      below={below}
      footer={
        <View testID="taste-foot" style={[styles.foot, { paddingBottom: insets.bottom }]}>
          {message ? <Text style={styles.message}>{message}</Text> : null}
          {busy ? (
            <PurchasePendingBanner />
          ) : (
            <>
              <AppButton variant="primary" fullWidth shape={QUIZ_BUTTON} disabled={held} loading={held} onPress={onRetry ?? onUnlock}>
                {onRetry ? "Try again" : "Unlock this trip"}
              </AppButton>
              <Text style={styles.line}>{line}</Text>
            </>
          )}
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  // The head, inside the list's scroll: 20 over "Day by day" (.q-sect).
  head: { gap: 12, marginBottom: 20 },
  // .q-hero: one big photo and two stacked, twice as wide as tall.
  photos: { aspectRatio: 2 },
  // .q-paytrip p: where it goes in bold, then its dates or days, at the trip page's size.
  card: { paddingTop: 14, paddingBottom: 14, paddingHorizontal: 16, gap: 2 },
  route: { fontSize: 17, lineHeight: 24, fontWeight: "800", color: tokens.colors.text },
  when: { fontSize: 17, lineHeight: 24, color: tokens.colors.text2 },
  // .q-why, joined under the card: a hairline over it, its rows a hairline apart.
  why: { paddingHorizontal: 16, paddingVertical: 2, borderTopWidth: 1, borderTopColor: tokens.colors.line },
  whyRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  whyLine: { borderTopWidth: 1, borderTopColor: tokens.colors.line },
  // .q-why-i: a 36 circle, the icon white on the app's teal (owner, "stick w current colours").
  whyIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: tokens.colors.accent, alignItems: "center", justifyContent: "center" },
  whyWords: { flex: 1, fontSize: 16, lineHeight: 22, color: tokens.colors.text2 },
  whyAnswer: { fontWeight: "700", color: tokens.colors.text },
  // For a screen reader only, as the swipe cards' question is (QuizSteps unseen): a 1 pt box that clips.
  unseen: { position: "absolute", top: 0, left: 0, width: 1, height: 1, overflow: "hidden" },
  unseenWords: { width: QUIZ_COLUMN },
  // .q-miss: quiet, a step bolder.
  missing: { fontSize: 16, lineHeight: 22, fontWeight: "600", color: tokens.colors.text2 },
  // After the days: each activity's line and the season tip on the pale surface (the website's yellow and warm panel).
  below: { gap: 8, paddingTop: 12 },
  note: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, overflow: "hidden", backgroundColor: tokens.colors.bgSurface, fontSize: 15, lineHeight: 20, fontWeight: "600", color: tokens.colors.text },
  tip: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: 16, overflow: "hidden", backgroundColor: tokens.colors.bgSurface, fontSize: 16, lineHeight: 23, color: tokens.colors.text },
  // The bar's words at the quiz's column width, centred (the website's .q-tbar on a wide screen).
  foot: { gap: tokens.space.xs, width: "100%", maxWidth: QUIZ_COLUMN, alignSelf: "center" },
  // The paywall's own line for the same (PremiumFeatureModal).
  message: { fontSize: 13, color: tokens.colors.danger, textAlign: "center" },
  // #q-unlock-line: small, in the words' colour, centred.
  line: { fontSize: 15, lineHeight: 20, color: tokens.colors.text, textAlign: "center" },
});
