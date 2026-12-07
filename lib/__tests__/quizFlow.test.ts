// The quiz's memory in the app: the steps, where each answer leads, what it clears, where Back goes, and where
// a saved quiz opens again. The rules are the website's (kiwiguide-site public/plan/quiz.js, the page half),
// run over the copied quiz logic.
import { execFileSync } from "child_process";
import path from "path";

import * as flow from "@/lib/tripBuilder/quizFlow";
import {
  QUIZ_STEPS,
  accountStep,
  answerQuiz,
  backQuiz,
  blankQuiz,
  datePassed,
  resumeQuiz,
  type Quiz,
  type QuizAnswer,
  type QuizState,
} from "@/lib/tripBuilder/quizFlow";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const site = require("@/lib/tripBuilder/quizLogic");

// Every question answered, as someone taps through it: a week's loop from Queenstown in January, the dates not known yet.
const ANSWERS: QuizAnswer[] = [
  { step: "start", value: "queenstown" },
  { step: "band", value: "week" },
  { step: "days", value: 7 },
  { step: "finish", value: "queenstown" },
  { step: "break1" },
  { step: "season", value: "summer" },
  { step: "month", value: { month: 0, year: 2027 } },
  { step: "dates", value: "unsure" },
  { step: "pace", value: "some" },
  { step: "drive", value: 240 },
  { step: "who", value: "couple" },
  { step: "age", value: "30-44" },
  { step: "vibe", value: ["nature"] },
  { step: "break2" },
  { step: "into", value: { into: ["Scenic", "Walks"], activities: ["hot-pools"] } },
  { step: "food", value: true },
  { step: "choice", value: "trip-a" },
];
const TODAY = new Date(2026, 10, 27);
// The quiz after these answers, one after the other.
const after = (answers: QuizAnswer[], from: QuizState = blankQuiz()): Quiz =>
  answers.reduce<Quiz>((quiz, a) => answerQuiz(quiz.state, a), { state: from, step: "start" });
// The whole quiz answered, then some answers changed.
const done = (...changes: QuizAnswer[]) => after(changes, after(ANSWERS).state);
// Every question answered: on the account step, nothing picked.
const ON_ACCOUNT = after(ANSWERS.slice(0, -1));
// The same, signed in: on the trip cards.
const ON_CARDS: Quiz = { ...ON_ACCOUNT, step: "choice" };
// A trip picked, which saves it (owner, 2026-11-27: "save on pick"): still the trip cards, the pick kept.
const PICKED = after(ANSWERS);

describe("the app's steps", () => {
  // A step added on the website fails here, so its rule gets written before it reaches a phone.
  it("are the website's in its order, less the three the app doesn't show", () => {
    expect(QUIZ_STEPS).toEqual([
      "start", "band", "days", "finish", "break1", "season", "month", "dates", "pace", "drive",
      "who", "age", "vibe", "break2", "into", "food", "account", "choice",
    ]);
    // the trip, read-only before it is saved: in the app a picked trip is saved and opens in Trips
    expect(site.STEPS.filter((s: string) => !(QUIZ_STEPS as string[]).includes(s))).toEqual(["heard", "reveal", "done"]);
  });
});

describe("a blank quiz", () => {
  it("has the website's answers, all empty, with how they heard of the app skipped", () => {
    expect(blankQuiz()).toEqual({
      start: null, end: null, band: null, days: null, season: null, month: null, date: null, pace: null, drive: null,
      who: null, age: null, vibes: null, into: null, food: null, activities: null, heard: "skip", pick: null,
    });
  });
});

describe("an answer", () => {
  // The account step is left by signing in, not by an answer (accountStep). A trip picked from the cards is saved and
  // opened in Trips (the screen's), so the quiz stays on the cards with the pick: there when it is opened again.
  it("leads to the website's next step, with no stop for how they heard: from the last question to the account step", () => {
    const steps = ANSWERS.map((_a, i) => after(ANSWERS.slice(0, i + 1)).step);
    expect(steps).toEqual([...QUIZ_STEPS.slice(1, QUIZ_STEPS.indexOf("account") + 1), "choice"]);
    expect(ON_ACCOUNT.step).toBe("account");
    expect(PICKED).toEqual({ state: { ...ON_CARDS.state, pick: "trip-a" }, step: "choice" });
  });

  // 1.7: the pick is the trip whose taste is on screen; Back from it lets the pick go, back to the cards.
  it("lets the picked trip go, staying on the cards", () => {
    expect(answerQuiz(PICKED.state, { step: "choice", value: null })).toEqual({ state: { ...PICKED.state, pick: null }, step: "choice" });
  });

  it("is kept in the website's shape, so the copied logic reads the builder's answers from it", () => {
    const { state } = after(ANSWERS);
    expect(state).toEqual({
      start: "queenstown", end: "queenstown", band: "week", days: 7, season: "summer", month: { month: 0, year: 2027 },
      date: "unsure", pace: "some", drive: 240, who: "couple", age: "30-44", vibes: ["nature"], into: ["Scenic", "Walks"],
      food: true, activities: ["hot-pools"], heard: "skip", pick: "trip-a",
    });
    expect(site.answersFor(state)).toEqual({
      start: "queenstown", end: "queenstown", days: 7, pace: "some", drive: 240, vibes: ["nature"],
      into: ["Scenic", "Walks"], food: true, activities: ["hot-pools"],
    });
  });

  it("leaves the answers it was given alone", () => {
    const before = blankQuiz();
    answerQuiz(before, { step: "start", value: "picton" });
    expect(before).toEqual(blankQuiz());
  });
});

describe("an answer changed", () => {
  it("a new start town clears the finish; the same one keeps it", () => {
    expect(done({ step: "start", value: "christchurch" }).state).toMatchObject({ start: "christchurch", end: null, band: "week", days: 7 });
    expect(done({ step: "start", value: "queenstown" }).state.end).toBe("queenstown");
  });

  it("a new rough length clears the days; the same one keeps them", () => {
    expect(done({ step: "band", value: "ten" }).state).toMatchObject({ band: "ten", days: null, end: "queenstown" });
    expect(done({ step: "band", value: "week" }).state.days).toBe(7);
  });

  // Queenstown to Picton takes 6 days at least (the copied MIN_DAYS).
  it("fewer days clear a finish they can't reach, and keep one they can", () => {
    const toPicton = done({ step: "finish", value: "picton" }).state;
    expect(answerQuiz(toPicton, { step: "days", value: 5 }).state).toMatchObject({ days: 5, end: null });
    expect(answerQuiz(toPicton, { step: "days", value: 6 }).state).toMatchObject({ days: 6, end: "picton" });
  });

  // The website's clicks: the date goes with its season or month.
  it("another season clears the month and the date; the same one keeps them", () => {
    expect(done({ step: "season", value: "winter" })).toMatchObject({ step: "month", state: { season: "winter", month: null, date: null } });
    expect(done({ step: "season", value: "unsure" }).state).toMatchObject({ season: "unsure", month: null, date: null });
    expect(done({ step: "season", value: "summer" })).toMatchObject({ step: "month", state: { month: { month: 0, year: 2027 }, date: "unsure" } });
  });

  it("another month clears the date; the same one keeps it", () => {
    const dated = { ...after(ANSWERS).state, date: "2027-01-10" };
    expect(answerQuiz(dated, { step: "month", value: { month: 0, year: 2027 } }).state.date).toBe("2027-01-10");
    // cleared: the calendar asks again
    expect(answerQuiz(dated, { step: "month", value: { month: 1, year: 2027 } }).state.date).toBeNull();
    expect(answerQuiz(dated, { step: "month", value: null }).state.date).toBeNull();
  });

  // C-2: every change of the date clears the trip picked; the same date (or the same I don't know) keeps it.
  it("a new date clears the picked trip; the same one keeps it", () => {
    const dated = { ...after(ANSWERS).state, date: "2027-01-10" };
    expect(answerQuiz(dated, { step: "dates", value: "2027-01-10" })).toEqual({ state: dated, step: "pace" });
    expect(answerQuiz(dated, { step: "dates", value: "2027-01-20" })).toEqual({ state: { ...dated, date: "2027-01-20", pick: null }, step: "pace" });
    expect(answerQuiz(dated, { step: "dates", value: "unsure" })).toEqual({ state: { ...dated, date: "unsure", pick: null }, step: "pace" });
    expect(done({ step: "dates", value: "unsure" }).state.pick).toBe("trip-a");
  });

  // The trips are built from these, so the trip picked before may be gone.
  it.each<QuizAnswer>([
    { step: "start", value: "queenstown" },
    { step: "band", value: "week" },
    { step: "days", value: 7 },
    { step: "finish", value: "queenstown" },
    { step: "season", value: "summer" },
    { step: "month", value: null },
    { step: "dates", value: "2027-01-10" },
    { step: "pace", value: "some" },
    { step: "drive", value: 240 },
    { step: "vibe", value: ["nature"] },
    { step: "into", value: { into: ["Scenic", "Walks"], activities: ["hot-pools"] } },
    { step: "food", value: true },
  ])("$step answered again clears the picked trip", (a) => {
    expect(done(a).state.pick).toBeNull();
  });

  // Who's travelling and their age don't change the trips, and a photo break answers nothing.
  it.each<QuizAnswer>([{ step: "who", value: "solo" }, { step: "age", value: "skip" }, { step: "break1" }, { step: "break2" }])(
    "$step keeps the picked trip",
    (a) => {
      expect(done(a).state.pick).toBe("trip-a");
    },
  );
});

describe("a step skipped", () => {
  it("Not sure yet for the season: no month is asked", () => {
    expect(done({ step: "season", value: "unsure" })).toMatchObject({ step: "pace", state: { season: "unsure", month: null } });
  });

  // C-1: the calendar comes straight after the month, whatever its answer, and How active? after it.
  it("the calendar comes after the month, Not sure which month too, and How active? after a date or I don't know", () => {
    const st = after(ANSWERS.slice(0, 6)).state;
    expect(answerQuiz(st, { step: "month", value: { month: 0, year: 2027 } })).toEqual({ step: "dates", state: { ...st, month: { month: 0, year: 2027 } } });
    expect(answerQuiz(st, { step: "month", value: null })).toEqual({ step: "dates", state: { ...st, month: null } });
    expect(answerQuiz(st, { step: "dates", value: "2027-01-14" })).toMatchObject({ step: "pace", state: { date: "2027-01-14" } });
    expect(answerQuiz(st, { step: "dates", value: "unsure" })).toMatchObject({ step: "pace", state: { date: "unsure" } });
  });

  // Christchurch to Picton in 2 days is over 2 hours' driving a day (the copied LONG_DRIVES); in 3 it isn't.
  it("a long way in few days: the driving isn't asked, it is Happy to drive", () => {
    const far = done({ step: "start", value: "christchurch" }, { step: "days", value: 2 }, { step: "finish", value: "picton" });
    expect(far.state.drive).toBe(240);
    expect(answerQuiz(far.state, { step: "pace", value: "easy" })).toMatchObject({ step: "who", state: { pace: "easy", drive: 360 } });

    const near = answerQuiz(far.state, { step: "days", value: 3 });
    expect(answerQuiz(near.state, { step: "pace", value: "easy" })).toMatchObject({ step: "drive", state: { pace: "easy", drive: 240 } });
  });
});

describe("Back", () => {
  it("goes to the question before, never to a photo break", () => {
    const { state } = after(ANSWERS);
    expect(QUIZ_STEPS.map((step) => [step, backQuiz(state, step)])).toEqual([
      ["start", "start"],
      ["band", "start"],
      ["days", "band"],
      ["finish", "days"],
      ["break1", "finish"],
      ["season", "finish"],
      ["month", "season"],
      ["dates", "month"],
      ["pace", "dates"],
      ["drive", "pace"],
      ["who", "drive"],
      ["age", "who"],
      ["vibe", "age"],
      ["break2", "vibe"],
      ["into", "vibe"],
      ["food", "into"],
      // past the website's "How did you hear about us?"
      ["account", "food"],
      ["choice", "account"],
    ]);
  });

  // C-1: to the calendar after any month answer (Not sure which month too), or past it and the month for Not sure yet.
  it("from How active? goes to the calendar, or past it and the month when the season was Not sure yet", () => {
    expect(backQuiz(done({ step: "month", value: null }, { step: "dates", value: "unsure" }).state, "pace")).toBe("dates");
    expect(backQuiz(done({ step: "season", value: "unsure" }).state, "pace")).toBe("season");
  });

  // Signed in, the account step would only send them on to the cards again (the website's prevStep).
  it("from the trip cards goes past the account step when signed in, and to it when not", () => {
    const { state } = after(ANSWERS);
    expect(backQuiz(state, "choice", true)).toBe("food");
    expect(backQuiz(state, "choice", false)).toBe("account");
    // from the account step itself: the last question
    expect(backQuiz(state, "account", false)).toBe("food");
  });

  // The driving question a long, short trip skipped on the way in is skipped on the way back too (owner, 2026-11-27).
  it("from Who's travelling? goes to the driving question, or past it when a long, short trip skipped it", () => {
    const far = done({ step: "start", value: "christchurch" }, { step: "days", value: 2 }, { step: "finish", value: "picton" }, { step: "pace", value: "easy" });
    expect(far.step).toBe("who");
    expect(backQuiz(far.state, "who")).toBe("pace");
    expect(backQuiz(after(ANSWERS.slice(0, 10)).state, "who")).toBe("drive");
  });
});

// The website's render, before it draws: an account step with a sign-in goes on to the trip cards (quiz.js 721),
// and the trip cards without one go to the account step (725). Trips require an account (owner, 2026-11-27).
describe("the account step, settled against the sign-in", () => {
  it("goes on to the trip cards once signed in", () => {
    expect(accountStep(ON_ACCOUNT, true)).toEqual(ON_CARDS);
  });

  it("stays up for someone not signed in", () => {
    expect(accountStep(ON_ACCOUNT, false)).toBe(ON_ACCOUNT);
  });

  it("is where the trip cards go for someone not signed in, the trip picked kept for when they are", () => {
    expect(accountStep(ON_CARDS, false)).toEqual(ON_ACCOUNT);
    expect(accountStep(PICKED, false)).toEqual({ state: PICKED.state, step: "account" });
    expect(accountStep(PICKED, false)!.state.pick).toBe("trip-a");
  });

  it("leaves the trip cards to someone signed in, and the questions to anyone", () => {
    expect(accountStep(ON_CARDS, true)).toBe(ON_CARDS);
    expect(accountStep(PICKED, true)).toBe(PICKED);
    const food = after(ANSWERS.slice(0, 15));
    expect(food.step).toBe("food");
    expect(accountStep(food, true)).toBe(food);
    expect(accountStep(food, false)).toBe(food);
  });

  // The phone reads the sign-in when the app opens: until it is known, neither the account step nor a trip is shown.
  it("decides nothing while the sign-in is still being read: no account step and no trips, the questions as they are", () => {
    expect(accountStep(ON_ACCOUNT, null)).toBeNull();
    expect(accountStep(ON_CARDS, null)).toBeNull();
    const food = after(ANSWERS.slice(0, 15));
    expect(accountStep(food, null)).toBe(food);
  });

  // A screen settles the quiz as it draws, every time: what it builds the trips from mustn't look new each time.
  it("keeps the very answers it was given", () => {
    expect(accountStep(ON_ACCOUNT, true)!.state).toBe(ON_ACCOUNT.state);
    expect(accountStep(ON_CARDS, false)!.state).toBe(ON_CARDS.state);
  });
});

describe("a saved quiz opened again", () => {
  it("comes back on the step it was left on, with its answers", () => {
    const half = after(ANSWERS.slice(0, 9));
    expect(half.step).toBe("drive");
    expect(resumeQuiz(half, TODAY)).toEqual(half);
  });

  // "How did you hear about us?" counts as answered, so the copied logic never stops there.
  it("comes back on the account step or the trip cards when every question is answered, the trip picked kept", () => {
    expect(resumeQuiz(ON_ACCOUNT, TODAY)).toEqual(ON_ACCOUNT);
    expect(resumeQuiz(ON_CARDS, TODAY)).toEqual(ON_CARDS);
    expect(resumeQuiz(PICKED, TODAY)).toEqual(PICKED);
  });

  // Left on the trip, the read-only step the app had before a picked trip was saved: the cards, the pick kept.
  it("on the trip of an older version comes back on the trip cards", () => {
    expect(resumeQuiz({ ...PICKED, step: "reveal" }, TODAY)).toEqual(PICKED);
  });

  // Signed in since it was left (on the Account tab, say): the account step only sends them on.
  it("on the account step goes on to the trip cards for someone signed in by then", () => {
    expect(accountStep(resumeQuiz(ON_ACCOUNT, TODAY), true)).toEqual(ON_CARDS);
  });

  it("with nothing saved is a blank quiz on the first question", () => {
    expect(resumeQuiz(null, TODAY)).toEqual({ state: blankQuiz(), step: "start" });
    expect(resumeQuiz(undefined, TODAY)).toEqual({ state: blankQuiz(), step: "start" });
  });

  it("never lands past a question with no answer", () => {
    const { state } = after(ANSWERS);
    expect(resumeQuiz({ state: { ...state, pace: null }, step: "food" }, TODAY).step).toBe("pace");
    expect(resumeQuiz({ state: { ...state, pick: null }, step: "reveal" }, TODAY).step).toBe("choice");
    expect(resumeQuiz({ state: { ...state, food: null }, step: "account" }, TODAY).step).toBe("food");
    // an earlier step than the gap is left alone
    expect(resumeQuiz({ state: { ...state, pace: null }, step: "days" }, TODAY).step).toBe("days");
  });

  // The copied cleanState: 30 days isn't a length the quiz offers.
  it("drops an answer that doesn't fit and every answer after it", () => {
    const { state } = after(ANSWERS);
    expect(resumeQuiz({ state: { ...state, days: 30 }, step: "reveal" }, TODAY)).toEqual({
      state: { ...blankQuiz(), start: "queenstown", band: "week" },
      step: "days",
    });
  });

  // A month already gone by the time the quiz is opened again, with I don't know my dates yet: nothing would ask the
  // month again, so it and the answers after it go (the copied cleanState), and the calendar is asked (C-2).
  it("drops a month that has passed, and asks from the calendar on", () => {
    const at = resumeQuiz(after(ANSWERS), new Date(2027, 2, 1));
    expect(at.step).toBe("dates");
    expect(at.state).toMatchObject({ season: "summer", month: null, date: null, pace: null });
  });

  // C-2: saved before the calendar came in (no date at all), it is asked first, from every later step, every other
  // answer kept: the trip picked too, as no date changed.
  it("from before the calendar opens on the calendar, every other answer kept", () => {
    const { date: _d, ...old } = PICKED.state;
    for (const step of QUIZ_STEPS.slice(QUIZ_STEPS.indexOf("dates")))
      expect([step, resumeQuiz({ state: old, step }, TODAY)]).toEqual([step, { state: { ...PICKED.state, date: null }, step: "dates" }]);
    // an earlier step opens where it was left: the month, on its way to the calendar
    const { date: _m, ...onMonth } = after(ANSWERS.slice(0, 6)).state;
    expect(resumeQuiz({ state: onMonth, step: "month" }, TODAY)).toEqual(after(ANSWERS.slice(0, 6)));
    // Not sure yet asks no date
    const unsure = done({ step: "season", value: "unsure" }, { step: "pace", value: "some" });
    const { date: _u, ...oldUnsure } = unsure.state;
    expect(resumeQuiz({ state: oldUnsure, step: unsure.step }, TODAY)).toEqual(unsure);
  });

  // ...and its month gone by (fix round 1 of the website's C-2): the month and the date are cleared, the answers after
  // them stay, and the calendar is asked.
  it("from before the calendar, with a month that has passed, keeps the answers after it and asks the calendar", () => {
    const { date: _d, ...old } = after(ANSWERS.slice(0, 9)).state;
    expect(resumeQuiz({ state: old, step: "drive" }, new Date(2027, 2, 1))).toEqual({
      state: { ...after(ANSWERS.slice(0, 9)).state, month: null, date: null },
      step: "dates",
    });
  });

  // C-2: a bad date, or one that has passed, is asked again; only a date that has passed takes the trip picked with it.
  it("with a bad date, or one that has passed, opens on the calendar", () => {
    expect(resumeQuiz({ state: { ...PICKED.state, date: "2027-02-30" }, step: "choice" }, TODAY)).toEqual({ state: { ...PICKED.state, date: null }, step: "dates" });
    expect(resumeQuiz({ state: { ...PICKED.state, date: "2026-11-26" }, step: "choice" }, TODAY)).toEqual({
      state: { ...PICKED.state, date: null, pick: null },
      step: "dates",
    });
    // today's date is still to come until today is over, and a date over a year away is kept
    for (const date of ["2026-11-27", "2028-03-10"])
      expect(resumeQuiz({ state: { ...PICKED.state, date }, step: "choice" }, TODAY)).toEqual({ state: { ...PICKED.state, date }, step: "choice" });
  });

  it("no month step for a season of Not sure yet", () => {
    const unsure = done({ step: "season", value: "unsure" }).state;
    expect(resumeQuiz({ state: unsure, step: "month" }, TODAY).step).toBe("season");
  });

  it.each([["a step the app doesn't have", "heard"], ["the website's last step", "done"], ["no step", undefined], ["a step that isn't one", 7]])(
    "with %s opens on the first question, answers kept",
    (_name, step) => {
      const { state } = after(ANSWERS);
      expect(resumeQuiz({ state, step }, TODAY)).toEqual({ state, step: "start" });
    },
  );

  it.each([["text", "nonsense"], ["a number", 5], ["a list", []], ["the wrong shape", { state: "x", step: "food" }], ["an unknown town", { state: { start: "auckland" }, step: "band" }]])(
    "with %s saved is a blank quiz on the first question",
    (_name, saved) => {
      expect(resumeQuiz(saved, TODAY)).toEqual({ state: blankQuiz(), step: "start" });
    },
  );
});

// The rules above against the copied checks, over thousands of taps: wherever answering and Back can take the quiz,
// a save made there opens on the same step. A rule that left the answers in a state the copied logic won't take
// (a month kept after "Not sure yet", no driving answer after its question was skipped) would open on an earlier
// question, and fails here.
describe("an answer taken in", () => {
  it("keeps the days between the fewest from the start town and 21, whole, as the website's picker does", () => {
    const st = after(ANSWERS.slice(0, 2)).state;
    expect(answerQuiz(st, { step: "days", value: 40 }).state.days).toBe(21);
    expect(answerQuiz(st, { step: "days", value: 0 }).state.days).toBe(site.leastFrom("queenstown"));
    expect(answerQuiz(st, { step: "days", value: 6.6 }).state.days).toBe(7);
  });

  it("puts the vibes in the website's order, each once, and none it doesn't know", () => {
    const st = after(ANSWERS.slice(0, 11)).state;
    const vibes = answerQuiz(st, { step: "vibe", value: ["adventure", "relax", "relax", "nonsense"] }).state.vibes;
    expect(vibes).toEqual(["relax", "adventure"]);
  });

  it("keeps lists of its own: a later change to the ones handed in doesn't reach the answers", () => {
    const vibes = ["nature"];
    const into = ["Scenic"];
    const activities = ["wine"];
    const a = answerQuiz(after(ANSWERS.slice(0, 11)).state, { step: "vibe", value: vibes }).state;
    const b = answerQuiz(a, { step: "into", value: { into, activities } }).state;
    vibes.push("relax");
    into.push("Walks");
    activities.push("skiing");
    expect(a.vibes).toEqual(["nature"]);
    expect(b.into).toEqual(["Scenic"]);
    expect(b.activities).toEqual(["wine"]);
  });
});

describe("anywhere the quiz can get to", () => {
  const ids = (list: { id: string | number }[]) => list.map((x) => x.id);
  // The choices each step offers for the answers so far (the copied lists; the seasons, vibes and cards aren't handed out).
  const choices = (st: QuizState, step: string): QuizAnswer[] => {
    const all: Record<string, unknown[]> = {
      start: ids(site.TOWNS),
      band: ids(site.BANDS),
      days: [2, 3, 4, 5, 7, 10, 14, 21],
      finish: st.start && st.days ? site.endsFor(st.start, st.days) : [],
      season: ["summer", "autumn", "winter", "spring", "unsure"],
      month: [null, ...site.monthsOf(st.season, TODAY)],
      // tomorrow, one in the month after, and I don't know my dates yet
      dates: ["2026-11-28", "2027-02-27", "unsure"],
      pace: ids(site.PACES),
      drive: [120, 240, 360],
      who: ids(site.WHO),
      age: ["skip", ...ids(site.AGES)],
      vibe: [[], ["relax"], ["sightseeing", "adventure"]],
      into: [{ into: [], activities: [] }, { into: ["Scenic", "Nature"], activities: ["wildlife", "wine"] }],
      food: [true, false],
      choice: ["trip-a", "trip-b"],
    };
    return /^break/.test(step) ? [{ step } as QuizAnswer] : (all[step] ?? []).map((value) => ({ step, value }) as QuizAnswer);
  };

  it.each([1, 2, 3, 4, 5])("opens again on the same step, with nothing but answers that were given (walk %i)", (seed) => {
    // The same walk every run: a small fixed-step generator, not Math.random.
    let n = seed;
    const roll = (below: number) => (n = (n * 48271) % 2147483647) % below;
    let quiz: Quiz = { state: blankQuiz(), step: "start" };
    // Not signed in at first: the account step is on the way.
    let signedIn = false;
    const seen = new Set<string>();
    for (let tap = 0; tap < 3000; tap++) {
      const options = choices(quiz.state, quiz.step);
      // Once a trip is picked (and saved), Start Again now and then, so first answers are given many times over;
      // signed out now and then by the time it is (from the Account tab), so the account step comes round again.
      if (quiz.step === "choice" && quiz.state.pick && roll(2)) {
        quiz = { state: blankQuiz(), step: "start" };
        signedIn = roll(2) === 0;
      }
      // On the account step, signing in now and then.
      else if (quiz.step === "account" && roll(2)) signedIn = true;
      // Back every other tap, so the walk wanders over the whole quiz, and always from the account step (no answer
      // to give).
      else if (!options.length || roll(2) === 0) quiz = { state: quiz.state, step: backQuiz(quiz.state, quiz.step, signedIn) };
      else quiz = answerQuiz(quiz.state, options[roll(options.length)]);
      quiz = accountStep(quiz, signedIn)!;
      seen.add(quiz.step);
      const again = resumeQuiz(JSON.parse(JSON.stringify(quiz)), TODAY);
      // As on the website, the answers after a question waiting to be asked again (the finish, after a new start
      // town) aren't kept by a save; the ones that come back are the ones given.
      const given = Object.entries(again.state).every(([k, v]) => v === null || JSON.stringify(v) === JSON.stringify(quiz.state[k as keyof QuizState]));
      // Together the two checks cover every answer before the step: the step only matches when none of them is
      // missing, and `given` fails one that came back changed.
      // One check per tap would take seconds: the first tap that goes wrong fails the walk, with where it was.
      if (again.step !== quiz.step || !given) return expect({ tap, again }).toEqual({ tap, again: quiz });
    }
    // the walk got everywhere
    expect([...seen].sort()).toEqual([...QUIZ_STEPS].sort());
  });
});

// C-2 (the website's render, fix round 1): a date that passes while the quiz stays open is asked again at the next step,
// and the trip picked goes with it. Until its day is over it stays, and so do a later date and I don't know my dates yet.
describe("a date that passes while the quiz is open", () => {
  const ON_WHO: Quiz = { state: { ...PICKED.state, date: "2027-01-14" }, step: "who" };

  it("is asked again, the trip picked going with it, the rest kept", () => {
    expect(datePassed(ON_WHO, new Date(2027, 0, 15, 0, 30))).toEqual({ state: { ...ON_WHO.state, date: null, pick: null }, step: "dates" });
    // from the trip cards too, so no trip is saved with a day nobody picked
    expect(datePassed({ ...ON_WHO, step: "choice" }, new Date(2027, 0, 16)).step).toBe("dates");
    // on a step before the calendar, that step stays: the calendar is asked when it comes
    expect(datePassed({ ...ON_WHO, step: "season" }, new Date(2027, 0, 16))).toEqual({ state: { ...ON_WHO.state, date: null, pick: null }, step: "season" });
  });

  it("stays until its day is over, and leaves a later date and I don't know my dates yet alone", () => {
    expect(datePassed(ON_WHO, new Date(2027, 0, 14, 23, 59))).toBe(ON_WHO);
    for (const date of ["2028-01-14", "unsure"]) {
      const q = { ...ON_WHO, state: { ...ON_WHO.state, date } };
      expect(datePassed(q, new Date(2027, 0, 16))).toBe(q);
    }
    const unsure = done({ step: "season", value: "unsure" });
    expect(datePassed(unsure, new Date(2030, 0, 1))).toBe(unsure);
  });
});

// The date cases in three time zones (the website runs its own in Pacific/Auckland, America/Los_Angeles and UTC). A
// test can't move its own clock to another zone (jest's process.env is a copy, so TZ set here never reaches Node), so
// each zone runs the same calls in a node of its own: quizFlow.ts as it is (Node strips its types), its copied rules
// (quizLogic.*) and the moment each is given, a time on the visitor's own clock. Each zone must give what is written
// here: only "today" is the visitor's own, and every date is counted in whole days.
describe("the dates, in three time zones", () => {
  // A time on the visitor's clock, made in the zone the case runs in: [year, month from 0, day, hour, minute].
  type At = { at: number[] };
  const at = (...t: number[]): At => ({ at: t });
  // A whole quiz, a date picked: 14 January 2027, in January's summer.
  const FULL = { ...PICKED.state, date: "2027-01-14" };
  // [what, the call ("quizLogic.x" for a copied rule), its arguments, what it gives]
  const CASES: [string, string, unknown[], unknown][] = [
    ["tomorrow, late at night", "quizLogic.firstPick", [at(2027, 0, 13, 23, 59)], "2027-01-14"],
    ["tomorrow, just after midnight", "quizLogic.firstPick", [at(2027, 0, 14, 0, 30)], "2027-01-15"],
    ["tomorrow, across New Year", "quizLogic.firstPick", [at(2026, 11, 31, 23, 59)], "2027-01-01"],
    ["tomorrow, 29 February", "quizLogic.firstPick", [at(2028, 1, 28, 23, 30)], "2028-02-29"],
    ["tomorrow, as New Zealand's clocks go forward", "quizLogic.firstPick", [at(2027, 8, 26, 2, 30)], "2027-09-27"],
    ["tomorrow, as America's clocks go forward", "quizLogic.firstPick", [at(2027, 2, 14, 2, 30)], "2027-03-15"],
    ["the date picked, the last minute of its day", "quizLogic.pickedDate", [FULL, at(2027, 0, 14, 23, 59)], "2027-01-14"],
    ["the date picked, the next day", "quizLogic.pickedDate", [FULL, at(2027, 0, 15, 0, 1)], null],
    ["the saved trip's first day: the date picked", "quizLogic.startDateFor", [FULL, at(2026, 10, 20, 9, 30)], "2027-01-14"],
    ["the saved trip's first day: I don't know, the month's 1st", "quizLogic.startDateFor", [{ ...FULL, date: "unsure" }, at(2026, 10, 20, 23, 59)], "2027-01-01"],
    ["the calendar opens on the date picked's month", "quizLogic.calOpens", [{ ...FULL, date: "2028-03-10" }, at(2026, 10, 20, 0, 30)], "2028-03"],
    ["the calendar opens on tomorrow's month, across New Year", "quizLogic.calOpens", [{ ...FULL, month: { month: 11, year: 2026 }, date: null }, at(2026, 11, 31, 23, 59)], "2027-01"],
    ["February 2027 starts on a Monday", "quizLogic.monthGrid", ["2027-02"], [["2027-02-01", "2027-02-02", "2027-02-03", "2027-02-04", "2027-02-05", "2027-02-06", "2027-02-07"], ["2027-02-08", "2027-02-09", "2027-02-10", "2027-02-11", "2027-02-12", "2027-02-13", "2027-02-14"], ["2027-02-15", "2027-02-16", "2027-02-17", "2027-02-18", "2027-02-19", "2027-02-20", "2027-02-21"], ["2027-02-22", "2027-02-23", "2027-02-24", "2027-02-25", "2027-02-26", "2027-02-27", "2027-02-28"]]],
    ["August 2027 starts on a Sunday", "quizLogic.monthGrid", ["2027-08"], [["", "", "", "", "", "", "2027-08-01"], ["2027-08-02", "2027-08-03", "2027-08-04", "2027-08-05", "2027-08-06", "2027-08-07", "2027-08-08"], ["2027-08-09", "2027-08-10", "2027-08-11", "2027-08-12", "2027-08-13", "2027-08-14", "2027-08-15"], ["2027-08-16", "2027-08-17", "2027-08-18", "2027-08-19", "2027-08-20", "2027-08-21", "2027-08-22"], ["2027-08-23", "2027-08-24", "2027-08-25", "2027-08-26", "2027-08-27", "2027-08-28", "2027-08-29"], ["2027-08-30", "2027-08-31", "", "", "", "", ""]]],
    ["a day's name", "quizLogic.dayName", ["2027-02-14"], "Sunday 14 February 2027"],
    ["29 February's name", "quizLogic.dayName", ["2028-02-29"], "Tuesday 29 February 2028"],
    ["21 days across New Year", "quizLogic.tripRange", ["2027-12-22", 21], { first: "2027-12-22", last: "2028-01-11" }],
    ["the last day of 4 across 29 February", "quizLogic.dayIn", ["2028-03-02", "2028-02-28", 4], "last"],
    ["a trip into the next month shows it", "quizLogic.calMonths", ["2027-01", "2027-01-30", 4], ["2027-01", "2027-02"]],
    ["a trip past the month below brings its own month up", "quizLogic.viewFor", ["2027-01", "2027-02-27", 4], "2027-02"],
    ["a saved quiz, its date the last minute of its day", "resumeQuiz", [{ state: FULL, step: "who" }, at(2027, 0, 14, 23, 59)], { state: FULL, step: "who" }],
    ["a saved quiz, its date the day after", "resumeQuiz", [{ state: FULL, step: "who" }, at(2027, 0, 15, 0, 1)], { state: { ...FULL, date: null, pick: null }, step: "dates" }],
    ["a quiz left open, its date the last minute of its day", "datePassed", [{ state: FULL, step: "who" }, at(2027, 0, 14, 23, 59)], { state: FULL, step: "who" }],
    ["a quiz left open, its date the day after", "datePassed", [{ state: FULL, step: "who" }, at(2027, 0, 15, 0, 1)], { state: { ...FULL, date: null, pick: null }, step: "dates" }],
  ];
  const named = (out: unknown[]) => CASES.map(([what], i) => [what, out[i]]);
  const WANT = named(CASES.map((c) => c[3]));
  // The same call wherever it runs: the moments made on that clock, then quizFlow's function, or one of its rules.
  const revive = (v: unknown): unknown =>
    Array.isArray(v) ? v.map(revive) : v && typeof v === "object" ? ("at" in v ? new Date(...((v as At).at as [number, number])) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, revive(x)]))) : v;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const call = (from: any, name: string, args: unknown[]) => name.split(".").reduce((o, k) => o[k], from)(...(revive(args) as unknown[]));
  // A node of its own in the zone: quizFlow.ts loaded as Node runs it (an ES module, its types stripped; its require
  // given it), the calls read from stdin and the answers written out.
  const CHILD = `
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { readFileSync } from "node:fs";
const file = process.argv[1];
globalThis.require = createRequire(file);
const from = await import(pathToFileURL(file).href);
const revive = (v) => Array.isArray(v) ? v.map(revive) : v && typeof v === "object" ? ("at" in v ? new Date(...v.at) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, revive(x)]))) : v;
const call = (name, args) => name.split(".").reduce((o, k) => o[k], from)(...revive(args));
const out = JSON.parse(readFileSync(0, "utf8")).map(([, name, args]) => call(name, args));
process.stdout.write(JSON.stringify([Intl.DateTimeFormat().resolvedOptions().timeZone, new Date(2027, 0, 14, 12).getTimezoneOffset(), out]));
`;
  const inZone = (tz: string) =>
    JSON.parse(
      execFileSync(process.execPath, ["--input-type=module", "--no-warnings", "-e", CHILD, path.join(__dirname, "../tripBuilder/quizFlow.ts")], {
        env: { ...process.env, TZ: tz },
        input: JSON.stringify(CASES),
        encoding: "utf8",
        // a child that hangs fails the test, not the run
        timeout: 15000,
      }),
    );

  it("give the same here", () => {
    expect(named(CASES.map(([, name, args]) => call(flow, name, args)))).toEqual(WANT);
  });

  // The zone's own offset in January, so a run that didn't take the zone fails here and not quietly.
  it.each([
    ["Pacific/Auckland", -780],
    ["America/Los_Angeles", 480],
    ["UTC", 0],
  ])("give the same in %s", (tz, offset) => {
    const [zone, minutes, out] = inZone(tz);
    expect([zone, minutes]).toEqual([tz, offset]);
    expect(named(out)).toEqual(WANT);
  });
});
