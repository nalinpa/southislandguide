// The quiz's questions, one component each. The questions, the options, their order and their
// words are the website's (the page half of kiwiguide-site public/plan/quiz.js: its `screens`), drawn from the
// copied lists (quizLogic.js). Each hands its pick back in quizFlow's shape; where it leads is quizFlow's.
// The pieces and their look are in quizParts.
import { useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Minus, Plus } from "lucide-react-native";

import builderData from "@/assets/data/builder-data.json";
import { AppButton } from "@/lib/uiKit";
import { tokens } from "@/lib/ui/tokens";
import { areaName } from "@/lib/areas";
import type { BuilderAnswers } from "@/lib/tripBuilder";
import { breakPhotos, days, routeName, soFarParts, townName, tripDates } from "@/lib/tripBuilder/flowWords";
import { quizLogic, type QuizAnswer, type QuizState, type QuizStep } from "@/lib/tripBuilder/quizFlow";
import type { QuizTrip } from "@/lib/tripBuilder/quizTrips";
import {
  BandCard,
  DaysSlider,
  OptionButton,
  QUIZ_BUTTON,
  QUIZ_COLUMN,
  QuietButton,
  QuizHead,
  SoFarCard,
  TownCard,
  TripCard,
  TripPhotos,
  fetchAhead,
} from "./quizParts";
import { QuizLayout, useBook } from "./QuizLayout";
import { SwipeDeck } from "./SwipeDeck";
import { Calendar, calendarOpens } from "./Calendar";

type Town = { id: string; name: string; sub: string; out: string; img: string; more?: boolean };
type Season = { id: string; label: string; hint: string; feel: string };
type Option<Id = string> = { id: Id; label: string; hint: string };
/** What the swipe cards are dealt from: the builder's places, each with its name and the activities it is tagged with. */
type DeckData = { places: Record<string, { name: string; activities: string[] }> };
/** A swipe card: a kind of place (into), an activity (act) or both, with one real place's photo (site). */
type SiteCard = { id: string; label: string; hint: string; into?: string; act?: string; site: string; img: string; alt: string; credit: string };
/** Where someone is in the swipe cards: the card they are on and the cards said yes to, for one deal (key). */
export type Deck = { idx: number; yes: string[]; key: string };

// eslint-disable-next-line @typescript-eslint/no-require-imports
const site = require("@/lib/tripBuilder/quizLogic") as {
  TOWNS: Town[];
  BANDS: { id: string; label: string; hint: string; days: number }[];
  SEASONS: Season[];
  MONTH_NAMES: string[];
  leastFrom: (start: string | null) => number;
  finishCards: (start: string | null, days: number | null, open: boolean) => { home: boolean; towns: string[]; behind: string[] };
  monthsOf: (season: string, today: Date) => { month: number; year: number }[];
  PACES: Option<BuilderAnswers["pace"]>[];
  DRIVES: Option<BuilderAnswers["drive"]>[];
  WHO: Option[];
  AGES: { id: string; label: string }[];
  VIBES: Option[];
  // The first day of the trip as the answers have it ("2027-01-01"): which month's activities are on offer.
  startDateFor: (st: QuizState, today: Date) => string;
  // The swipe cards (the website's deck): the cards on offer, a new deck or one come back to, the yes cards
  // behind answers already given, and one card answered (deck: null once the last one is, with the answers in st).
  cardsFor: (data: DeckData, startMonth: number) => SiteCard[];
  deckStart: (ids: string[], picked: string[] | null) => { idx: number; yes: string[] };
  deckYes: (cards: SiteCard[], st: QuizState) => string[] | null;
  deckAnswer: (deck: Deck, cards: SiteCard[], yes: boolean, st: QuizState) => { deck: Deck | null; st: QuizState };
  // 1: a head and the town's line (its photo is the town's own). 2: the website's photo for the vibe, with its credit.
  breakLine: typeof quizLogic.breakLine;
  // A photo for each trip's card: one of its own places', never one an earlier card has. "": the trip has none.
  tripPhotos: (trips: QuizTrip[]) => string[];
};

export type StepProps = {
  state: QuizState;
  onAnswer: (a: QuizAnswer) => void;
  /**
   * Start and finish: the towns behind "Somewhere else?" are showing. The screen holds it, for the visit as on
   * the website, because a question is drawn afresh each time it is come back to.
   */
  open?: boolean;
  onOpen?: () => void;
  /**
   * The swipe cards: where they were left. Held by the screen too, for the visit as on the website, so leaving
   * the cards part way and coming back carries on from the same card. null: not started, or finished.
   */
  deck?: Deck | null;
  onDeck?: (deck: Deck | null) => void;
  /**
   * The account step: the api turned their sign-in down as a trip was being saved, and they were signed out. It
   * opens on Sign in with this email in. Held by the screen, which saw it happen.
   */
  again?: { email: string } | null;
};

// The website's own small helpers (its page half, which the copy leaves out).
const town = (id: string | null) => site.TOWNS.find((t) => t.id === id);
const or = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}`);
// The days picker's quick numbers.
const CHIPS = [3, 5, 7, 10, 12, 14, 17, 21];
// The second break's four photos are the website's own files, so they load from it.
const SITE = "https://kiwiguide.app";
// The month the trip starts in, from 0, as the answers have it: which activities' swipe cards are on offer
// (skiing is only offered June to October).
const startMonth = (state: QuizState, today: Date) => +site.startDateFor(state, today).slice(5, 7) - 1;

/** Queenstown, Christchurch and Picton, then "Somewhere else?" for the rest, open already when one of them is the pick. */
export function StartStep({ state, onAnswer, open, onOpen }: StepProps) {
  const all = open || !!town(state.start)?.more;
  const more = site.TOWNS.filter((t) => t.more);
  // "Somewhere else?" was tapped here, and goes: a screen reader's focus moves to the first town it shows.
  const asked = useRef(false);
  return (
    <QuizLayout
      pairs
      band={<QuizHead quiet kicker="Plan your South Island trip in a minute" title="Where do you start?" />}
      body={
        <>
          {site.TOWNS.filter((t) => all || !t.more).map((t) => (
            <TownCard
              key={t.id}
              img={t.img}
              title={t.name}
              line={t.sub}
              selected={state.start === t.id}
              focus={asked.current && t.id === more[0].id}
              onPress={() => onAnswer({ step: "start", value: t.id })}
            />
          ))}
          {all ? null : (
            <TownCard
              img={more[0].img}
              title="Somewhere else?"
              line={or(more.map((t) => t.name))}
              onPress={() => {
                asked.current = true;
                onOpen?.();
              }}
            />
          )}
        </>
      }
    />
  );
}

/**
 * The trip so far, under a question's answers (and over its own button, at the foot), or under the question on a
 * book's left page (QuizLayout): the answers before it, with the start town's photo. None when nothing before it is
 * answered.
 */
function SoFar({ step, state }: { step: QuizStep; state: QuizState }) {
  const parts = soFarParts(step, state, new Date());
  return parts.length ? <SoFarCard img={town(state.start)?.img ?? ""} parts={parts} /> : null;
}

/** Every rough length this start town can do. */
export function BandStep({ state, onAnswer }: StepProps) {
  const least = site.leastFrom(state.start);
  return (
    <QuizLayout
      pairs
      band={<QuizHead title="How long have you got?" />}
      body={site.BANDS.filter((b) => b.days >= least).map((b) => (
        <OptionButton key={b.id} label={b.label} hint={b.hint} selected={state.band === b.id} onPress={() => onAnswer({ step: "band", value: b.id })} />
      ))}
      soFar={<SoFar step="band" state={state} />}
    />
  );
}

/** Opens on the days picked before, or the rough length's number; from the fewest the start town's trips take to 21. */
export function DaysStep({ state, onAnswer }: StepProps) {
  const least = site.leastFrom(state.start);
  const band = site.BANDS.find((b) => b.id === state.band);
  const [n, setN] = useState(state.days || Math.max(band?.days ?? least, least));
  const within = (to: number) => Math.max(least, Math.min(21, to));
  // From a button, the new count is also read out, after anything being said: the website's number is a polite
  // live region, and iOS has none. Not from the slider, which reads its own value to a screen reader.
  const press = (to: number) => {
    const next = within(to);
    if (next === n) return;
    setN(next);
    AccessibilityInfo.announceForAccessibilityWithOptions(days(next), { queue: true });
  };
  const picker = (
    <>
      <View style={styles.stepper}>
        <TouchableOpacity
          style={[styles.stepBtn, n <= least && styles.stepBtnOff]}
          onPress={() => press(n - 1)}
          disabled={n <= least}
          accessibilityRole="button"
          accessibilityLabel="One day fewer"
        >
          <Minus color={tokens.colors.text} size={28} strokeWidth={2.2} />
        </TouchableOpacity>
        <View testID="days-count" style={styles.count} accessible accessibilityLabel={days(n)}>
          {/* Shrinks to its box before it is cut off, at the largest text sizes. */}
          <Text style={styles.countNumber} numberOfLines={1} adjustsFontSizeToFit>
            {n}
          </Text>
          <Text style={styles.countWord}>days</Text>
        </View>
        <TouchableOpacity
          style={[styles.stepBtn, n >= 21 && styles.stepBtnOff]}
          onPress={() => press(n + 1)}
          disabled={n >= 21}
          accessibilityRole="button"
          accessibilityLabel="One day more"
        >
          <Plus color={tokens.colors.text} size={28} strokeWidth={2.2} />
        </TouchableOpacity>
      </View>
      <View style={styles.range}>
        <DaysSlider value={n} min={least} max={21} onChange={(to) => setN(within(to))} />
        {/* The slider says its own ends to a screen reader. */}
        <View testID="days-ends" style={styles.ends} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Text style={styles.end}>{least}</Text>
          <Text style={styles.end}>21</Text>
        </View>
      </View>
      <View style={styles.chips}>
        {CHIPS.filter((c) => c >= least).map((c) => {
          const on = c === n;
          return (
            <TouchableOpacity
              key={c}
              style={[styles.chip, on && styles.chipOn]}
              onPress={() => press(c)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={days(c)}
              accessibilityState={{ selected: on }}
            >
              <Text style={styles.chipText}>{c}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </>
  );
  return (
    <QuizLayout
      band={<QuizHead title="How many days?" lead={`Pick anything from ${least} to 21.`} />}
      body={picker}
      soFar={<SoFar step="days" state={state} />}
      foot={
        <AppButton variant="primary" fullWidth shape={QUIZ_BUTTON} onPress={() => onAnswer({ step: "days", value: n })}>
          Next
        </AppButton>
      }
    />
  );
}

/** Only the towns the days can reach: the loop first, then the others, the further ones behind "Somewhere else?". */
export function FinishStep({ state, onAnswer, open, onOpen }: StepProps) {
  const home = town(state.start);
  // open already when the pick is one of the towns behind "Somewhere else?"
  const cards = site.finishCards(state.start, state.days, !!open || !!(state.end && state.end !== state.start && town(state.end)?.more));
  const finish = (id: string) => onAnswer({ step: "finish", value: id });
  // "Somewhere else?" was tapped here: the first town that was behind it, for a screen reader's focus to move to.
  const asked = useRef<string | null>(null);
  // The first photo break is next, whichever town is picked: its photos are the start town's, so they are fetched now
  // and it opens with them (as the vibe fetches the second's).
  useEffect(() => fetchAhead(breakPhotos(state.start)), [state.start]);
  return (
    <QuizLayout
      pairs
      band={<QuizHead title="Where does your trip finish?" />}
      body={
        <>
          {cards.home && home ? (
            <TownCard
              home
              img={home.img}
              title={`Finish back in ${home.name}`}
              line="A loop, back where you started"
              selected={state.end === home.id}
              onPress={() => finish(home.id)}
            />
          ) : null}
          {cards.towns.map(town).map((t) =>
            t ? (
              <TownCard
                key={t.id}
                img={t.img}
                title={t.name}
                line={t.out}
                selected={state.end === t.id}
                focus={asked.current === t.id}
                onPress={() => finish(t.id)}
              />
            ) : null,
          )}
          {cards.behind.length ? (
            <TownCard
              img={town(cards.behind[0])?.img ?? ""}
              title="Somewhere else?"
              line={or(cards.behind.map((id) => town(id)?.name ?? id))}
              onPress={() => {
                asked.current = cards.behind[0];
                onOpen?.();
              }}
            />
          ) : null}
        </>
      }
      soFar={<SoFar step="finish" state={state} />}
    />
  );
}

/**
 * The first photo break, the trip so far (the website's screens.break1): "Your trip so far" at the head, then a card of
 * the start town's card photo big across the top and two of its featured places under it (breakPhotos), where it goes a
 * step bigger, its days, and the owner's line about the town led by its name. Sideways the photos are the left page.
 */
export function BreakStep({ state, onAnswer }: StepProps) {
  const b = site.breakLine(1, state);
  const book = useBook();
  const photos = <TripPhotos across uris={breakPhotos(state.start)} style={styles.breakPhotos} />;
  return (
    <QuizLayout
      band={<QuizHead title={b.head} />}
      photos={<BandCard photos={photos} style={styles.fill} />}
      body={
        <BandCard photos={book ? null : photos} style={!book && styles.fill}>
          <View style={styles.breakWords}>
            <Text style={styles.breakRoute}>{routeName(state.start, state.end)}</Text>
            <Text style={styles.breakDays}>{days(state.days)}</Text>
            <Text style={styles.breakLine}>
              <Text style={styles.breakName}>{town(state.start)?.name}.</Text> {b.body}
            </Text>
          </View>
        </BandCard>
      }
      foot={
        <AppButton variant="primary" fullWidth shape={QUIZ_BUTTON} onPress={() => onAnswer({ step: "break1" })}>
          {b.next}
        </AppButton>
      }
    />
  );
}

export function SeasonStep({ state, onAnswer }: StepProps) {
  const pick = (id: string) => onAnswer({ step: "season", value: id });
  return (
    <QuizLayout
      pairs
      band={<QuizHead long title="When are you travelling?" lead="Southern hemisphere seasons!" />}
      body={
        <>
          {site.SEASONS.map((s) => (
            <OptionButton key={s.id} label={s.label} hint={`${s.hint}. ${s.feel}`} selected={state.season === s.id} onPress={() => pick(s.id)} />
          ))}
          <OptionButton label="Not sure yet" hint="Set your dates later in the app." selected={state.season === "unsure"} onPress={() => pick("unsure")} />
        </>
      }
      soFar={<SoFar step="season" state={state} />}
    />
  );
}

/** The season's months still to come, soonest first. today: which year each falls in. */
export function MonthStep({ state, onAnswer, today = new Date() }: StepProps & { today?: Date }) {
  const season = site.SEASONS.find((s) => s.id === state.season);
  if (!season) return null;
  return (
    <QuizLayout
      pairs
      band={<QuizHead title="Which month?" />}
      body={
        <>
          {site.monthsOf(season.id, today).map((m) => (
            <OptionButton
              key={m.month}
              label={`${site.MONTH_NAMES[m.month]} ${m.year}`}
              selected={state.month?.month === m.month}
              onPress={() => onAnswer({ step: "month", value: m })}
            />
          ))}
          <OptionButton label="Not sure which month" onPress={() => onAnswer({ step: "month", value: null })} />
        </>
      }
      soFar={<SoFar step="month" state={state} />}
    />
  );
}

/**
 * When the trip starts (the website's screens.dates): the calendar, then the trip's dates and days and where it goes
 * (the town alone for a loop), said as they change; Continue, off until a day is picked; and I don't know my dates yet.
 * No trip so far: its own line says it all. today: tomorrow is the first day that can be picked.
 */
export function DatesStep({ state, onAnswer, today = new Date() }: StepProps & { today?: Date }) {
  const [cal, setCal] = useState(() => calendarOpens(state, today));
  const n = state.days ?? 0;
  // where it goes, the finish held to its arrow; the town alone for a loop
  const towns = state.end === state.start ? townName(state.start) : routeName(state.start, state.end);
  const datesOf = (d: string | null) => (d ? tripDates(d, quizLogic.tripRange(d, n).last) : "");
  const said = (d: string | null) => [datesOf(d), days(n), towns].filter(Boolean).join(", ");
  return (
    <QuizLayout
      band={<QuizHead title="When does your trip start?" />}
      body={
        <>
          <Calendar
            value={cal}
            days={n}
            today={today}
            onChange={(next) => {
              // the website's line is role="status": said when a day is picked
              if (next.date !== cal.date) AccessibilityInfo.announceForAccessibilityWithOptions(said(next.date), { queue: true });
              setCal(next);
            }}
          />
          <View testID="cal-sum" accessible accessibilityLabel={said(cal.date)}>
            <Text style={styles.calDates}>{cal.date ? `${datesOf(cal.date)} · ${days(n)}` : days(n)}</Text>
            <Text style={styles.calTowns}>{towns}</Text>
          </View>
        </>
      }
      foot={
        <>
          <AppButton variant="primary" fullWidth shape={QUIZ_BUTTON} disabled={!cal.date} onPress={() => cal.date && onAnswer({ step: "dates", value: cal.date })}>
            Continue
          </AppButton>
          <QuietButton label="I don’t know my dates yet" line="Set your dates later in the app." onPress={() => onAnswer({ step: "dates", value: "unsure" })} />
        </>
      }
    />
  );
}

export function PaceStep({ state, onAnswer }: StepProps) {
  return (
    <QuizLayout
      pairs
      band={<QuizHead title="How active?" />}
      body={site.PACES.map((p) => (
        <OptionButton key={p.id} label={p.label} hint={p.hint} selected={state.pace === p.id} onPress={() => onAnswer({ step: "pace", value: p.id })} />
      ))}
      soFar={<SoFar step="pace" state={state} />}
    />
  );
}

/** Not shown on a long way in few days: quizFlow goes from the pace straight to who, and Back comes straight back. */
export function DriveStep({ state, onAnswer }: StepProps) {
  return (
    <QuizLayout
      pairs
      band={<QuizHead title="How much driving?" />}
      body={site.DRIVES.map((d) => (
        <OptionButton key={d.id} label={d.label} hint={d.hint} selected={state.drive === d.id} onPress={() => onAnswer({ step: "drive", value: d.id })} />
      ))}
      soFar={<SoFar step="drive" state={state} />}
    />
  );
}

export function WhoStep({ state, onAnswer }: StepProps) {
  return (
    <QuizLayout
      pairs
      band={<QuizHead title="Who’s travelling?" />}
      body={site.WHO.map((w) => (
        <OptionButton key={w.id} label={w.label} hint={w.hint} selected={state.who === w.id} onPress={() => onAnswer({ step: "who", value: w.id })} />
      ))}
      soFar={<SoFar step="who" state={state} />}
    />
  );
}

/** For the numbers only, so it can be skipped: the website's quiet Skip, at the foot. */
export function AgeStep({ state, onAnswer }: StepProps) {
  const pick = (id: string) => onAnswer({ step: "age", value: id });
  return (
    <QuizLayout
      pairs
      band={<QuizHead title="How old are you?" />}
      body={site.AGES.map((a) => (
        <OptionButton key={a.id} label={a.label} selected={state.age === a.id} onPress={() => pick(a.id)} />
      ))}
      soFar={<SoFar step="age" state={state} />}
      foot={<QuietButton label="Skip" onPress={() => pick("skip")} />}
    />
  );
}

/** Several can be ticked, or none: the button at the foot is Next once one is, Skip until then. */
export function VibeStep({ state, onAnswer }: StepProps) {
  const [ticked, setTicked] = useState<string[]>(state.vibes ?? []);
  const tick = (id: string) => setTicked((now) => (now.includes(id) ? now.filter((v) => v !== id) : [...now, id]));
  // In the website's order, as it keeps them, whatever order they were tapped in.
  const picks = site.VIBES.map((v) => v.id).filter((id) => ticked.includes(id));
  const next = () => onAnswer({ step: "vibe", value: picks });
  // The break that follows is the website's photo for the first vibe ticked. Which one is known from the ticks, so it is
  // fetched now and the break opens on it.
  const photo = SITE + site.breakLine(2, { ...state, vibes: picks }).img;
  useEffect(() => fetchAhead([photo]), [photo]);
  return (
    <QuizLayout
      pairs
      band={<QuizHead title="What’s the vibe?" lead="Pick as many as you like." />}
      body={site.VIBES.map((v) => (
        <OptionButton key={v.id} box label={v.label} hint={v.hint} selected={ticked.includes(v.id)} onPress={() => tick(v.id)} />
      ))}
      soFar={<SoFar step="vibe" state={state} />}
      foot={
        <AppButton variant="primary" fullWidth shape={QUIZ_BUTTON} onPress={next}>
          {ticked.length ? "Next" : "Skip"}
        </AppButton>
      }
    />
  );
}

/**
 * The second photo break (the website's photoBreak): its title and the line under it at the head, then the website's
 * photo for the first vibe ticked as a card, its credit one quiet line under the photo (the four are Creative Commons
 * photos, so the credit shows). Sideways the photo's card is the left page.
 */
export function Break2Step({ state, onAnswer, today = new Date(), data = builderData }: StepProps & { today?: Date; data?: DeckData }) {
  const b = site.breakLine(2, state);
  const book = useBook();
  // The swipe cards are next: their first two photos are fetched while this shows, so they open with a photo.
  const month = startMonth(state, today);
  useEffect(() => fetchAhead(site.cardsFor(data, month).slice(0, 2).map((c) => c.img)), [data, month]);
  const card = (
    <BandCard photos={<TripPhotos uris={[SITE + b.img]} style={styles.breakPhotos} />} style={styles.fill}>
      <Text style={styles.credit}>{b.credit}</Text>
    </BandCard>
  );
  return (
    <QuizLayout
      band={<QuizHead title={b.head} lead={b.body} />}
      photos={card}
      body={book ? null : card}
      foot={
        <AppButton variant="primary" fullWidth shape={QUIZ_BUTTON} onPress={() => onAnswer({ step: "break2" })}>
          {b.next}
        </AppButton>
      }
    />
  );
}

/**
 * The swipe cards: a card for each kind of place and each activity on offer, yes or no to each. The last card's
 * answer hands the quiz both lists.
 * today: for the month the trip starts in. data: the builder's places.
 */
export function IntoStep({ state, onAnswer, deck, onDeck, today = new Date(), data = builderData }: StepProps & { today?: Date; data?: DeckData }) {
  const month = startMonth(state, today);
  const cards = useMemo(() => site.cardsFor(data, month), [data, month]);
  const ids = cards.map((c) => c.id);
  const key = ids.join();
  // The deck as it was left, unless the cards on offer have changed since (the website's rule). Otherwise it is
  // dealt now: from the first card, or, back at a deck already answered, on its last card with that card's yes
  // taken back.
  const now: Deck = deck && deck.key === key ? deck : { ...site.deckStart(ids, site.deckYes(cards, state)), key };
  const count = `${now.idx + 1} of ${cards.length}`;
  // As the website words the credit on a card: the place in the photo, then whose photo it is.
  const face = (c: SiteCard) => ({ id: c.id, label: c.label, hint: c.hint, img: c.img, alt: c.alt, credit: `${data.places[c.site]?.name}. Photo: ${c.credit}` });
  const answer = (yes: boolean) => {
    const next = site.deckAnswer(now, cards, yes, state);
    onDeck?.(next.deck);
    if (!next.deck) onAnswer({ step: "into", value: { into: next.st.into ?? [], activities: next.st.activities ?? [] } });
  };
  // The cards alone (owner, 2026-12-04: the website's .q-deck-head.q-vh): the question and the count are a screen
  // reader's only, in a 1 pt box that clips, over the page's corner. Not hidden from it: the question is where it starts.
  return (
    <QuizLayout
      body={
        <>
          <View testID="unseen" style={styles.unseen}>
            <View style={styles.unseenWords}>
              <QuizHead
                title="What are you into?"
                under={
                  <>
                    <Text style={styles.deckCount}>{count}</Text> · Swipe right for yes, left for no.
                  </>
                }
              />
            </View>
          </View>
          <SwipeDeck
            card={face(cards[now.idx])}
            next={now.idx + 1 < cards.length ? face(cards[now.idx + 1]) : undefined}
            count={count}
            first={now.idx === 0}
            onAnswer={answer}
          />
        </>
      }
    />
  );
}

export function FoodStep({ state, onAnswer }: StepProps) {
  return (
    <QuizLayout
      pairs
      band={<QuizHead title="Food tips?" lead="Cafés and places to eat, placed along each day." />}
      body={
        <>
          <OptionButton label="Yes" hint="Add the good places to eat" selected={state.food === true} onPress={() => onAnswer({ step: "food", value: true })} />
          <OptionButton label="No" hint="Just the places to see" selected={state.food === false} onPress={() => onAnswer({ step: "food", value: false })} />
        </>
      }
      soFar={<SoFar step="food" state={state} />}
    />
  );
}

/**
 * While the trips are built: the website's waiting words. failed: building them failed, and its words for a load
 * that failed stand in. Its way on is Start again: trying the same answers again would build them the same way.
 * With one trip there are no cards: the screen stays up while that trip is saved (the screen's), and says why when it
 * can't be. offline: no signal, in Add to Trip's words (it is saved once the signal is back). saveError: the save
 * failed, in the app's words, with Try Again (onRetry, when trying again could help) and Start again.
 */
export function WaitStep({
  failed,
  offline,
  saveError,
  onRetry,
  onAgain,
}: {
  failed?: boolean;
  offline?: boolean;
  saveError?: string | null;
  onRetry?: () => void;
  onAgain?: () => void;
}) {
  if (failed || saveError) {
    return (
      <View style={styles.step}>
        <QuizHead title="Something went wrong" lead={saveError ?? "The trips would not load."} />
        <View style={styles.foot}>
          {saveError && onRetry ? (
            <AppButton variant="primary" fullWidth shape={QUIZ_BUTTON} onPress={onRetry}>
              Try Again
            </AppButton>
          ) : null}
          <AppButton variant={saveError && onRetry ? "ghost" : "primary"} fullWidth shape={QUIZ_BUTTON} onPress={onAgain}>
            Start again
          </AppButton>
        </View>
      </View>
    );
  }
  return (
    <View style={styles.step}>
      <QuizHead kicker="One moment" title="Picking the places that fit you…" />
      {offline ? <Text style={styles.offline}>Reconnect to Add</Text> : null}
    </View>
  );
}

/**
 * A photo for each trip's card, as the website picks them. A place with no photo of its own has its kind's
 * stand-in, which is one of the website's files. "": no photo.
 */
export const tripCardPhotos = (trips: QuizTrip[]) => site.tripPhotos(trips).map((p) => (p.startsWith("/") ? SITE + p : p));

// The website's routeLine: the start town, then the town each day ends in, a town said once while the trip stays in it.
function townsOf(trip: QuizTrip) {
  const names = [areaName(trip.start)];
  for (const d of trip.days) if (names[names.length - 1] !== areaName(d.town)) names.push(areaName(d.town));
  const line = names.join(", ");
  return line.length > 110 ? `${line.slice(0, 110).replace(/,?\s+\S*$/, "")}…` : line;
}

/**
 * The trips that fit, a card each (one trip: one card): the app's hand-checked trips first, then the ones built for
 * the answers. A tap picks the trip, which the screen saves and opens in Trips; the one saved last is marked.
 * saving: the trip being saved, its card busy and every card held till it is done. offline: no signal, so every card
 * is held, as Add to Trip holds its own (a save would only wait for it). onAgain: Start again, at the foot.
 */
export function ChoiceStep({
  state,
  onAnswer,
  trips,
  saving = null,
  offline = false,
  onAgain,
}: StepProps & { trips: QuizTrip[]; saving?: string | null; offline?: boolean; onAgain?: () => void }) {
  const photos = tripCardPhotos(trips);
  const from = town(state.start)?.name;
  // The website's words: a trip back where it started is a loop.
  const where = state.end === state.start ? `a ${from} loop` : `${from} to ${town(state.end)?.name}`;
  return (
    <QuizLayout
      pairs
      band={
        <>
          <QuizHead kicker={`${trips.length === 1 ? "1 trip fits" : `${trips.length} trips fit`} ${where} · ${days(state.days)}`} title="Which one sounds like you?" />
          {offline ? <Text style={styles.offline}>Reconnect to Add</Text> : null}
        </>
      }
      body={trips.map((t, n) => (
        <TripCard
          key={t.key}
          img={photos[n]}
          badge={t.kind === "built" ? "Built for you" : "Hand-checked trip"}
          checked={t.kind !== "built"}
          title={t.label}
          line={townsOf(t)}
          foot={`${days(t.days.length)} · ${t.end === t.start ? `Loop · back in ${areaName(t.start)}` : `Ends in ${areaName(t.end)}`}`}
          selected={state.pick === t.key}
          busy={saving === t.key}
          disabled={saving !== null || offline}
          onPress={() => onAnswer({ step: "choice", value: t.key })}
        />
      ))}
      foot={
        <AppButton variant="ghost" fullWidth disabled={saving !== null} onPress={onAgain}>
          Start again
        </AppButton>
      }
    />
  );
}

const styles = StyleSheet.create({
  // .q-main: a column as tall as the screen has room for, 12 between its parts. The buttons and cards in it
  // take their share of the spare height (quizParts, useShare).
  step: { flexGrow: 1, gap: 12 },
  // A pause's card on one page, and on a book's left page: it takes the spare height, and its photos what is left of it,
  // 200 at the least (more text, then the page scrolls), as the website's (.q-brk .q-hero).
  fill: { flexGrow: 1 },
  breakPhotos: { flexGrow: 1, minHeight: 200 },
  // Break 1's lines (.q-paytrip.q-brk p): where it goes a step bigger, the news; its days; then the town's line in the
  // words' colour, led by its name in bold.
  breakWords: { paddingTop: 14, paddingBottom: 14, paddingHorizontal: 16 },
  breakRoute: { marginBottom: 2, fontSize: 20, lineHeight: 28, fontWeight: "800", color: tokens.colors.text },
  breakDays: { fontSize: 18, lineHeight: 25, color: tokens.colors.text2 },
  breakLine: { marginTop: 10, fontSize: 17, lineHeight: 24, color: tokens.colors.text },
  breakName: { fontWeight: "800" },
  // .q-brk-credit: one small, quiet line under the photo, in the card.
  credit: { paddingVertical: 8, paddingHorizontal: 12, fontSize: 13, lineHeight: 17.5, color: tokens.colors.text2 },
  // The swipe cards' question and count: for a screen reader only (the website's .q-vh), a 1 pt box that clips, laid
  // over the corner so it takes no room.
  unseen: { position: "absolute", top: 0, left: 0, width: 1, height: 1, overflow: "hidden" },
  // Its words laid out at the column's width, on lines of their own size (the website's nowrap), not a letter a line
  // down the box: VoiceOver rings what it reads where the words are.
  unseenWords: { width: QUIZ_COLUMN },
  // The swipe cards' count, in bold in the line under the question.
  deckCount: { fontWeight: "800" },
  // .q-cal-sum: the trip's dates and days in bold, where it goes under them in the quiet words, both centred.
  calDates: { fontSize: 17, lineHeight: 24, fontWeight: "800", textAlign: "center", color: tokens.colors.text },
  calTowns: { fontSize: 17, lineHeight: 24, textAlign: "center", color: tokens.colors.text2 },
  // No signal: Add to Trip's quiet line for the same, over the cards (its nearby list's), or on the waiting screen.
  offline: { fontSize: 14, color: tokens.colors.textMuted },
  // .q-next: the button at the foot of the screen, on the steps QuizLayout doesn't lay out (the waiting screen's Try
  // Again and Start again).
  foot: { flexGrow: 1, justifyContent: "flex-end", gap: 8 },
  // .q-stepper, .q-step and .q-num: 64 round buttons either side of a large count.
  stepper: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 24, marginTop: 4 },
  stepBtn: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: tokens.colors.line,
    backgroundColor: tokens.colors.bgCard,
  },
  // At the fewest days or at 21.
  stepBtnOff: { opacity: 0.4 },
  count: { minWidth: 110, flexShrink: 1, alignItems: "center" },
  countNumber: { fontSize: 64, lineHeight: 68, fontWeight: "800", color: tokens.colors.text },
  countWord: { fontSize: 17, fontWeight: "600", color: tokens.colors.text2 },
  // .q-range and .q-ends: the slider a little in from the sides, its ends named under it.
  range: { marginHorizontal: 12 },
  ends: { flexDirection: "row", justifyContent: "space-between" },
  end: { fontSize: 13, fontWeight: "600", color: tokens.colors.text2 },
  // .q-chips and .q-chip; the one the count is on has the picked option's teal.
  chips: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 },
  chip: {
    minWidth: 48,
    minHeight: 44,
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: tokens.colors.line,
    borderRadius: 12,
    backgroundColor: tokens.colors.bgCard,
  },
  chipOn: { borderColor: tokens.colors.selected, backgroundColor: tokens.colors.selFill },
  chipText: { fontSize: 17, fontWeight: "600", color: tokens.colors.text },
});


