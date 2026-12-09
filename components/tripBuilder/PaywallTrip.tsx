import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";

import { tokens } from "@/lib/ui/tokens";
import { QUESTIONS } from "@/lib/constants/paywall";
import { days, routeName, whenLabel } from "@/lib/tripBuilder/flowWords";
import type { QuizState } from "@/lib/tripBuilder/quizFlow";
import type { QuizStop, QuizTrip } from "@/lib/tripBuilder/quizTrips";
import { heroOf } from "./TripTaste";
import { BandCard, TripPhotos } from "./quizParts";

// The builder's parts of the paywall page (PremiumFeatureModal's trip and more; the website's quiz.js showPrice,
// round 4): the trip the unlock is for, on its card; then its days, each named by its best place; then the questions.

type TripProps = {
  trip: QuizTrip;
  /** The trips on the cards, for its card photo (as the trip page has it). */
  trips?: QuizTrip[];
  state: QuizState;
  today: Date;
};

/** Its card (.q-paytrip): its photos, its name a step quieter than the title, where it goes, its days and when. */
export function PaywallTrip({ trip, trips, state, today }: TripProps) {
  const photos = useMemo(() => heroOf(trip, trips), [trip, trips]);
  const when = whenLabel(state, trip.days.length, today);
  return (
    <View testID="paywall-trip">
      <BandCard photos={photos.length ? <TripPhotos uris={photos} style={styles.photos} /> : null}>
        <View style={styles.card}>
          <Text style={styles.name}>{trip.label}</Text>
          <Text style={styles.line}>{routeName(trip.start, trip.end)}</Text>
          <Text style={styles.line}>{days(trip.days.length) + (when ? ` · ${when}` : "")}</Text>
        </View>
      </BandCard>
    </View>
  );
}

// A day's best place (quiz.js dayStrip): its first stop with a photo of its own that isn't a place to eat or stay.
const plain = (i: QuizStop) => !!i.thumb && !i.category.includes("Food") && !i.category.includes("Stay");

/** "Your trip, day by day" as small cards in a sideways scroll, then the questions. */
export function PaywallMore({ trip }: { trip: QuizTrip }) {
  return (
    <View>
      <Text accessibilityRole="header" style={styles.heading}>
        Your trip, day by day
      </Text>
      <ScrollView testID="paywall-days" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
        {trip.days.map((d, n) => {
          // Else any stop's own photo and its count of places; a day with none, the trip view's own words.
          const best = d.items.find(plain);
          const photo = (best ?? d.items.find((i) => i.thumb))?.thumb;
          const count = d.items.length;
          const name = best?.siteName ?? (count ? `${count} ${count === 1 ? "place" : "places"}` : "Nothing planned yet");
          return (
            // Not a button: a card to read (the website's is a list item).
            <View key={n} accessible accessibilityLabel={`Day ${n + 1}, ${name}`} style={styles.day}>
              {photo ? (
                <Image testID="day-photo" source={{ uri: photo }} style={styles.dayPhoto} contentFit="cover" transition={150} accessible={false} />
              ) : (
                <View style={styles.dayPhoto} />
              )}
              <Text style={styles.dayLabel}>{`Day ${n + 1}`}</Text>
              <Text style={styles.dayName}>{name}</Text>
            </View>
          );
        })}
      </ScrollView>
      <Text accessibilityRole="header" style={styles.heading}>
        Questions
      </Text>
      {QUESTIONS.map(({ q, a }) => (
        <Question key={q} q={q} a={a} />
      ))}
    </View>
  );
}

// One question (.q-faq details): tapped, its answer shows under it, with a minus in place of its plus. The + and the
// minus are two bars, so they sit in the middle of the circle (a typed + sits where its font puts it).
function Question({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.question}>
      <Pressable
        onPress={() => setOpen(!open)}
        accessibilityRole="button"
        accessibilityLabel={q}
        accessibilityState={{ expanded: open }}
        style={styles.ask}
      >
        <View testID="faq-sign" style={styles.sign}>
          <View style={styles.across} />
          {open ? null : <View testID="faq-sign-down" style={styles.down} />}
        </View>
        <Text style={styles.askWords}>{q}</Text>
      </Pressable>
      {open ? <Text style={styles.answer}>{a}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // .q-hero: one big photo and two stacked, twice as wide as tall.
  photos: { aspectRatio: 2 },
  // .q-paytrip p: its name 17 and semibold (a step quieter than the title), then where and when, quiet.
  card: { paddingTop: 14, paddingBottom: 14, paddingHorizontal: 16, gap: 2 },
  name: { fontSize: 17, lineHeight: 24, fontWeight: "600", color: tokens.colors.text },
  line: { fontSize: 15, lineHeight: 21, color: tokens.colors.text2 },
  // .q-pay h3, as the page's What's included.
  heading: { marginTop: 28, marginBottom: 10, fontSize: 21, lineHeight: 26, fontWeight: "800", color: tokens.colors.text },
  // .q-strip, .q-dcards: cards 152 wide, 12 apart, each as tall as the tallest.
  strip: { gap: 12 },
  day: {
    width: 152,
    paddingBottom: 12,
    borderWidth: 1,
    borderColor: tokens.colors.line,
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: tokens.colors.bgCard,
  },
  // Its photo 3 by 2, the pale surface until it loads or where there is none (.q-dc-none).
  dayPhoto: { width: "100%", aspectRatio: 3 / 2, marginBottom: 10, backgroundColor: tokens.colors.bgSurface },
  dayLabel: { paddingHorizontal: 12, fontSize: 14, lineHeight: 20, fontWeight: "600", color: tokens.colors.text2 },
  dayName: { paddingHorizontal: 12, fontSize: 16, lineHeight: 21, fontWeight: "700", color: tokens.colors.text },
  // .q-faq: a line under each, its question a full finger tall, a quiet + or − in a circle before it.
  question: { borderBottomWidth: 1, borderBottomColor: tokens.colors.line },
  ask: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 52 },
  sign: {
    width: 28,
    height: 28,
    marginHorizontal: 6,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: tokens.colors.text2,
    alignItems: "center",
    justifyContent: "center",
  },
  across: { width: 12, height: 2, borderRadius: 1, backgroundColor: tokens.colors.text2 },
  // Out of the flow, so the circle's centring places it on top of the bar across.
  down: { position: "absolute", width: 2, height: 12, borderRadius: 1, backgroundColor: tokens.colors.text2 },
  askWords: { flex: 1, paddingVertical: 12, fontSize: 17, lineHeight: 23, fontWeight: "800", color: tokens.colors.text },
  answer: { marginBottom: 16, paddingLeft: 54, fontSize: 16, lineHeight: 23, color: tokens.colors.text2 },
});
