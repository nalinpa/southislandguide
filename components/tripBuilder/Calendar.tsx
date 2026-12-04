// The calendar on "When does your trip start?" (Task 8): the website's (kiwiguide-site public/plan/quiz.js calParts,
// styles.css .q-cal), drawn from its copied rules (quizLogic.js: monthGrid, dayIn, calMonths, viewFor, calOpens,
// firstPick, tripRange, dayName). Days are "YYYY-MM-DD" and months "YYYY-MM" throughout, counted in whole days; only
// today is the visitor's own. In the app's colours (owner: "stick w current colours"): the trip's ends filled teal.
import { AccessibilityInfo, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { ChevronLeft, ChevronRight } from "lucide-react-native";

import { tokens } from "@/lib/ui/tokens";
import { quizLogic as site, type QuizState } from "@/lib/tripBuilder/quizFlow";
import { ON_PHOTO, RoundButton } from "./quizParts";

/** What the calendar shows: the month in view, and the trip's first day picked (none yet). Nothing is an answer until Continue. */
export type CalendarPick = { view: string; date: string | null };

/**
 * Where it opens (the website's calStart): on the date picked's month, else the month chosen, else the season's first
 * coming one, never before tomorrow's; the date picked shows picked while it can still be picked.
 */
export function calendarOpens(state: QuizState, today: Date): CalendarPick {
  const date = site.dateOk(state.date) && (state.date as string) >= site.firstPick(today) ? state.date : null;
  return { view: site.calOpens(state, today), date };
}

// What VoiceOver says after a day's name, by where it is in the trip.
const SAYS = { first: ", first day of your trip", in: ", in your trip", last: ", last day of your trip", "": "" };
// ponytail: a day's number stops growing at 1.6 times (27 pt), as the website's stops at 8.5vw, so two digits fit a seventh
// of a 320 wide column at the largest text. A narrower column would need it lower.
const GROW = 1.6;

type Props = {
  value: CalendarPick;
  /** The trip's days: how long the band is. */
  days: number;
  /** Tomorrow is the first day that can be picked. */
  today: Date;
  onChange: (next: CalendarPick) => void;
};

/**
 * A Monday-first month with Previous and Next (never before tomorrow's month; no end), and the month below while the trip
 * runs into it. A tap picks the trip's first day and the whole trip shows as one band: its first and last days filled,
 * the days between pale with an edge above and below. A trip that would run on past the month below brings its own month
 * up. Each day is a button that says its whole name and where it is in the trip.
 */
export function Calendar({ value, days, today, onChange }: Props) {
  const first = site.firstPick(today);
  const min = first.slice(0, 7);
  const last = value.date ? site.tripRange(value.date, days).last : null;
  // A month coming into view is said: the website's month is a polite live region, and iOS has none.
  const show = (next: CalendarPick) => {
    if (next.view !== value.view) AccessibilityInfo.announceForAccessibilityWithOptions(site.monthName(next.view), { queue: true });
    onChange(next);
  };
  const month = (n: number) => {
    const ym = site.monthAdd(value.view, n);
    show({ ...value, view: ym < min ? min : ym });
  };
  return (
    <View testID="calendar" style={styles.cal}>
      <View style={styles.nav}>
        <RoundButton icon={ChevronLeft} label="Previous month" onPress={() => month(-1)} disabled={value.view <= min} />
        <Text accessibilityRole="header" style={[styles.title, styles.navTitle]}>
          {site.monthName(value.view)}
        </Text>
        <RoundButton icon={ChevronRight} label="Next month" onPress={() => month(1)} />
      </View>
      {site.calMonths(value.view, value.date, days).map((ym, i) => (
        <View key={ym}>
          {i ? (
            <Text accessibilityRole="header" style={[styles.title, styles.below]}>
              {site.monthName(ym)}
            </Text>
          ) : null}
          {/* The letters are for the eye: each day says its whole name. */}
          <View testID="cal-weekdays" style={[styles.week, styles.weekdays]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {["M", "T", "W", "T", "F", "S", "S"].map((l, n) => (
              <Text key={n} style={styles.weekday} maxFontSizeMultiplier={GROW}>
                {l}
              </Text>
            ))}
          </View>
          {site.monthGrid(ym).map((week) => (
            <View key={week.find(Boolean)} testID="cal-week" style={styles.week}>
              {week.map((d, n) => {
                if (!d) return <View key={n} style={styles.cell} />;
                const at = site.dayIn(d, value.date, days);
                const end = at === "first" || d === last;
                const off = d < first;
                return (
                  <View key={d} style={styles.cell}>
                    <TouchableOpacity
                      style={[
                        styles.day,
                        at === "in" && styles.in,
                        end && styles.end,
                        at === "first" && d !== last && styles.opens,
                        d === last && at !== "first" && styles.closes,
                        off && styles.off,
                      ]}
                      activeOpacity={0.7}
                      disabled={off}
                      onPress={() => show({ date: d, view: site.viewFor(value.view, d, days) })}
                      accessibilityRole="button"
                      accessibilityLabel={site.dayName(d) + SAYS[at]}
                    >
                      <Text style={[styles.number, end && styles.numberEnd, off && styles.numberOff]} maxFontSizeMultiplier={GROW} numberOfLines={1}>
                        {+d.slice(8)}
                      </Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // .q-cal: across the column, 26rem at most, in its middle.
  cal: { width: "100%", maxWidth: 416, alignSelf: "center" },
  // .q-cal-nav: the round Previous and Next either side of the month's name.
  nav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  title: { fontSize: 17, lineHeight: 22, fontWeight: "800", textAlign: "center", color: tokens.colors.text },
  // The month in view takes the row between Previous and Next; the month below is a line of its own, 16 under the one
  // above, as tall as its words.
  navTitle: { flex: 1 },
  below: { marginTop: 16 },
  // .q-cal-grid: 4 under the month's name, seven columns sharing the width; th 4 above and below, td 2.
  week: { flexDirection: "row" },
  weekdays: { marginTop: 4 },
  weekday: { flex: 1, paddingVertical: 4, fontSize: 13, fontWeight: "600", textAlign: "center", color: tokens.colors.text2 },
  cell: { flex: 1, paddingVertical: 2 },
  // .q-day: a full finger tall, a seventh of the row. A frame is drawn inside that box, so a pick moves nothing.
  day: { minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: 12 },
  // .q-in: the days between, pale, an edge above and below and none at the sides, so the band runs on with no joins. The
  // picked answer's pale teal and edge (OptionButton's): the fill's teal is the same in light, and 1.6:1 on it in dark.
  in: { borderTopWidth: 2, borderBottomWidth: 2, borderRadius: 0, borderColor: tokens.colors.selected, backgroundColor: tokens.colors.selFill },
  // .q-first and .q-last: filled (the teal made for white words), framed all round in the band's edge, square where it runs on.
  // The side towards the middle is framed in the fill's own teal, so no line parts an end from the middle (the website's
  // ends are framed in their fill); the frame stays all round, so the number sits where every day's does.
  end: { borderWidth: 2, borderColor: tokens.colors.selected, backgroundColor: tokens.colors.accent },
  opens: { borderTopRightRadius: 0, borderBottomRightRadius: 0, borderRightColor: tokens.colors.accent },
  closes: { borderTopLeftRadius: 0, borderBottomLeftRadius: 0, borderLeftColor: tokens.colors.accent },
  // A day before tomorrow (aria-disabled): quiet and faded.
  off: { opacity: 0.45 },
  number: { fontSize: 17, fontWeight: "600", fontVariant: ["tabular-nums"], color: tokens.colors.text },
  numberEnd: { fontWeight: "800", color: ON_PHOTO },
  numberOff: { color: tokens.colors.text2 },
});
