// The planner's words that the page half of the website's quiz.js says (kiwiguide-site at 63b063b), as the app
// has them in flowWords.ts. Every case is the website's own, its strings copied as they are, with its dot ("∙",
// U+2219: test/pagewire.test.js reads the trip so far as its parts joined with " ∙ ") and the no-break space it
// holds the finish to its arrow with. The website counts from new Date(); here from a fixed day, so its
// computed strings (the second summer month's dates) are written out for that day.
import {
  activityLines,
  breakPhotos,
  missingLine,
  routeName,
  seasonTip,
  soFarParts,
  townPhoto,
  tripDates,
  tripSpan,
  unlockLine,
  whenLabel,
} from "@/lib/tripBuilder/flowWords";
import { blankQuiz, type QuizState, type QuizStep } from "@/lib/tripBuilder/quizFlow";
import { quizTrips, type QuizTrip } from "@/lib/tripBuilder/quizTrips";
import { PREMIUM_PRODUCT_ID, TRIP_PREMIUM_PRODUCT_ID, TRIP_PRODUCT_ID } from "@/lib/constants/commerce";

const TODAY = new Date(2026, 10, 27);
// pagewire.test.js's ANSWERS, CHRIST_QT and CAL, with summer()[1] (the second summer month still to come) for TODAY.
const ANSWERS = (start: string, end: string, days: number): QuizState => ({
  ...blankQuiz(),
  start,
  end,
  band: "weekend",
  days,
  season: "unsure",
  month: null,
  pace: "some",
  drive: 240,
  who: "couple",
  age: "30-44",
  vibes: ["relax"],
  into: [],
  food: true,
  activities: [],
  pick: null,
});
const CHRIST_QT = () => ANSWERS("christchurch", "queenstown", 4);
const SUMMER_1 = { month: 0, year: 2027 };
const CAL = (more: Partial<QuizState>): QuizState => ({ ...CHRIST_QT(), season: "summer", month: SUMMER_1, date: null, ...more });
// The trip so far as pagewire.test.js's soFar reads it: undefined when there is none.
const soFar = (step: QuizStep, state: QuizState) => {
  const parts = soFarParts(step, state, TODAY);
  return parts.length ? parts.join(" ∙ ") : undefined;
};

describe("the trip so far", () => {
  // pagewire.test.js:5094, "the trip so far, under the answers of every question after the first"
  it("has only the answers to the steps before it, never on the start, a break, the calendar, the swipe cards or from the account step on", () => {
    // const d = ymOf(summer()[1]) + "-10", dates = tripDates(d, Z.plusDays(d, 3)), to = "Christchurch → Queenstown"
    const d = "2027-01-10";
    const dates = "10–13 Jan 2027";
    const to = "Christchurch →\u00a0Queenstown";
    const p = CAL({ date: d });
    const want: [QuizStep, string | undefined][] = [
      ["start", undefined],
      ["band", "From Christchurch"],
      ["days", "From Christchurch ∙ A long weekend"],
      ["finish", "From Christchurch ∙ 4 days"],
      ["break1", undefined],
      ["season", to + " ∙ 4 days"],
      ["month", to + " ∙ 4 days ∙ Summer"],
      ["dates", undefined], // (the calendar's own line instead: V2 fix 18)
      ["pace", to + " ∙ " + dates],
      ["drive", to + " ∙ " + dates],
      ["who", to + " ∙ " + dates],
      ["age", to + " ∙ " + dates],
      ["vibe", to + " ∙ " + dates],
      ["break2", undefined],
      ["into", undefined], // (What are you into?: the cards alone, owner 2026-12-04)
      ["food", to + " ∙ " + dates],
      // (heard: the website's to + " ∙ " + dates; the app never asks it)
      ["account", undefined],
    ];
    for (const [step, line] of want) expect([step, soFar(step, p)]).toEqual([step, line]);
    expect(tripDates(d, "2027-01-13")).toBe(dates);

    // Not sure yet: no when at all
    expect(soFar("pace", CHRIST_QT())).toBe(to + " ∙ 4 days");
    // signed in: the cards have none
    expect(soFar("choice", CHRIST_QT())).toBeUndefined();
  });

  // pagewire.test.js:5272, "a trip that ends where it starts is a loop, never 'and back'"
  it("calls a trip that ends where it starts a loop", () => {
    expect(soFar("season", ANSWERS("christchurch", "christchurch", 2))).toBe("Christchurch loop ∙ 2 days");
  });

  // pagewire.test.js:4236 and 4250 (C-3): How active?'s trip so far has the date picked, not the month chosen
  it("has the dates picked on How active?, else the days and the month", () => {
    // july = summer()[1].year + "-07-20", jan = ymOf(summer()[1]) + "-10"
    expect(soFar("pace", CAL({ date: "2027-07-20" }))).toBe("Christchurch →\u00a0Queenstown ∙ 20–23 Jul 2027");
    expect(soFar("pace", CAL({ date: "2027-01-10" }))).toBe("Christchurch →\u00a0Queenstown ∙ 10–13 Jan 2027");
    // I don't know my dates yet: the month, as before
    expect(soFar("pace", CAL({ date: "unsure" }))).toBe("Christchurch →\u00a0Queenstown ∙ 4 days ∙ January 2027");
    // (from the rule, whenOf: a date gone by is no date, so the month again)
    expect(soFar("pace", CAL({ date: "2020-02-02" }))).toBe("Christchurch →\u00a0Queenstown ∙ 4 days ∙ January 2027");
  });

  // pagewire.test.js:4127, 4259 and 4320: none on the calendar, a date picked or not, a loop or not
  it("has none on the calendar", () => {
    expect(soFar("dates", CAL({ date: "2027-01-10" }))).toBeUndefined();
    expect(soFar("dates", CAL({}))).toBeUndefined();
    expect(soFar("dates", { ...CAL({}), end: "christchurch", days: 2 })).toBeUndefined();
  });
});

describe("the trip's dates", () => {
  // account.test.js:139-142
  it("says them as account.js's tripDates does", () => {
    expect(tripDates("2027-03-01", "2027-03-10")).toBe("1–10 Mar 2027");
    expect(tripDates("2027-02-28", "2027-03-03")).toBe("28 Feb – 3 Mar 2027");
    expect(tripDates("2026-12-30", "2027-01-02")).toBe("30 Dec 2026 – 2 Jan 2027");
    expect(tripDates("x", "y")).toBe("");
  });

  // calendar.test.js:208-210, a trip's last day from its first (tripRange)
  it("runs from a trip's first day to its last", () => {
    const last = (first: string, days: number) => whenLabel({ ...CAL({}), date: first }, days, TODAY);
    expect(last("2027-02-14", 10)).toBe("14–23 Feb 2027");
    expect(last("2027-02-27", 4)).toBe("27 Feb – 2 Mar 2027");
    expect(last("2027-12-22", 21)).toBe("22 Dec 2027 – 11 Jan 2028");
  });
});

// quiz.js whenLabel: the dates when a day was picked, else the month chosen, else the season; "" when not sure
describe("when they're going", () => {
  it("is the dates, else the month, else the season, else nothing", () => {
    expect(whenLabel(CAL({ date: "2027-01-10" }), 4, TODAY)).toBe("10–13 Jan 2027");
    expect(whenLabel(CAL({ date: "unsure" }), 4, TODAY)).toBe("January 2027");
    expect(whenLabel(CAL({ month: null, date: "unsure" }), 4, TODAY)).toBe("Summer");
    expect(whenLabel(CHRIST_QT(), 4, TODAY)).toBe("");
  });
});

// quiz.js span (the account step's card, and the trip page's): the dates alone when a day was picked, as they say how long;
// else the days, then the month or the season if they said
describe("how long and when, on a trip's card", () => {
  it("is the dates, else the days and the month or the season, else the days", () => {
    expect(tripSpan(CAL({ date: "2027-01-10" }), 4, TODAY)).toBe("10–13 Jan 2027");
    expect(tripSpan(CAL({ date: "unsure" }), 4, TODAY)).toBe("4 days · January 2027");
    expect(tripSpan(CAL({ month: null, date: "unsure" }), 4, TODAY)).toBe("4 days · Summer");
    expect(tripSpan(CHRIST_QT(), 1, TODAY)).toBe("1 day");
  });
});

// The account step's card photo: the start town's own (quiz.js screens.account, home.img)
describe("a town's photo", () => {
  it("is its card photo, or none", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const site = require("@/lib/tripBuilder/quizLogic");
    expect(townPhoto("christchurch")).toBe(site.TOWNS.find((t: { id: string }) => t.id === "christchurch").img);
    expect(townPhoto("christchurch")).toMatch(/^https:/);
    expect(townPhoto(null)).toBe("");
  });
});

// quiz.js soFar's first part once the finish is in: the finish held to its arrow by a no-break space
describe("where it goes", () => {
  it("is a loop, or the start to the finish", () => {
    expect(routeName("christchurch", "christchurch")).toBe("Christchurch loop");
    expect(routeName("christchurch", "queenstown")).toBe("Christchurch →\u00a0Queenstown");
  });
});

// pagewire.test.js:5147, "the photo breaks": break 1's photos are the start town's card photo (the only big one: places'
// own photos are 400 px), then two of its featured places, never Food or Stay, nor the place the card photo shows (TOWNS
// site); the card photo alone when the town hasn't two (quiz.js screens.break1)
describe("break 1's photos", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const site = require("@/lib/tripBuilder/quizLogic");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const data = require("@/assets/data/builder-data.json");
  const img = (id: string) => site.TOWNS.find((t: { id: string }) => t.id === id).img;
  const thumb = (id: string) => data.places[id].thumb;

  it.each([
    // its first featured place is Riverside Markets, a place to eat: the next two
    ["christchurch", ["awaroa-godley-head-loop", "bridle-path"]],
    // Larnach Castle is featured, but it's what the card photo shows: the next two
    ["dunedin", ["royal-albatross-centre", "st-clair-hot-salt-water-pool"]],
    // its one featured place is the card photo's: the card photo alone
    ["queenstown", []],
    // one featured place besides the card photo's is not two: the card photo alone
    ["picton", []],
  ])("are %s's card photo and %j", (start, places) => {
    expect(breakPhotos(start)).toEqual([img(start), ...places.map(thumb)]);
  });

  it("are none without a start town", () => {
    expect(breakPhotos(null)).toEqual([]);
  });
});

// The trip page's words (quiz.js reveal, its UNLOCK_LINE and unlockLine; pagewire.test.js G-2 and C-3).
describe("the trip page's words", () => {
  const MORE = "Save it, change anything and get every place in the guide.";
  const TRIP = "Save it to Trips and change anything.";
  const CREDIT = "Save it at no charge. You’ve already paid for a trip.";

  // The line under the button, by what unlocking it takes: the bundle or Premium adds every place; the trip alone
  // (Premium already) and a trip not known yet only the trip, as the website's for an account it hasn't read.
  it.each([
    ["a built trip sold with Premium (the bundle)", "built", { kind: "buy", productId: TRIP_PREMIUM_PRODUCT_ID }, MORE],
    ["a hand-checked trip (Premium)", "suggested", { kind: "buy", productId: PREMIUM_PRODUCT_ID }, MORE],
    ["a built trip alone (Premium already)", "built", { kind: "buy", productId: TRIP_PRODUCT_ID }, TRIP],
    ["a paid trip not yet used", "built", { kind: "credit" }, CREDIT],
    ["a built trip, the account not known yet", "built", null, TRIP],
    ["a hand-checked trip, the account not known yet", "suggested", null, MORE],
  ])("under the button for %s", (_what, kind, offer, line) => {
    expect(unlockLine(kind as "built" | "suggested", offer as never)).toBe(line);
  });

  // G-2: Christchurch to Queenstown in 4, stargazing and wine asked for; no wine on that route.
  it("says what the route has nothing for, and where each activity asked for is, for built and hand-checked trips", () => {
    const answers = { ...CHRIST_QT(), into: ["Scenic", "Walks"], activities: ["stargazing", "wine"] };
    const trips = quizTrips(answers, TODAY);
    for (const key of ["built-christchurch-4-oneway", "christchurch-to-queenstown-via-tekapo-and-mount-cook"]) {
      const t = trips.find((x) => x.key === key) as QuizTrip;
      expect([key, missingLine(t)]).toEqual([key, "Nothing for wine on this route."]);
      const lines = activityLines(t, answers.activities);
      expect([key, lines.length]).toEqual([key, 1]);
      expect(lines[0]).toMatch(/^Stargazing: [^:]+ \(Day \d\)$/);
    }
  });

  it("names each place an activity is at with its day, in the trip's order, and says nothing of one it isn't", () => {
    const stop = (siteName: string, activities: string[]) => ({ siteName, activities });
    const t = {
      missing: [],
      days: [
        { items: [stop("Hanmer Springs Thermal Pools", ["hot-pools"]), stop("A café", [])] },
        { items: [stop("Mt John Observatory", ["stargazing"]), stop("Tekapo Springs", ["hot-pools", "stargazing"])] },
      ],
    };
    expect(activityLines(t as never, ["stargazing", "hot-pools", "wine"])).toEqual([
      "Stargazing: Mt John Observatory (Day 2), Tekapo Springs (Day 2)",
      "Hot pools: Hanmer Springs Thermal Pools (Day 1), Tekapo Springs (Day 2)",
    ]);
    expect(activityLines(t as never, [])).toEqual([]);
  });

  it.each([
    [[], ""],
    [["wine"], "Nothing for wine on this route."],
    [["wine", "kayaking"], "Nothing for wine or kayaking on this route."],
    [["skiing", "wine", "kayaking"], "Nothing for skiing, wine or kayaking on this route."],
  ])("says the route has nothing for %j as %j", (missing, line) => {
    expect(missingLine({ missing } as never)).toBe(line);
  });

  // C-3: the tip is the season of the date picked, else the season chosen; none when not sure.
  it.each([
    ["a date in July", CAL({ date: "2027-07-20" }), /^Winter: /],
    ["a date in January", CAL({ date: "2027-01-10" }), /^Summer: /],
    ["a season, no date", { ...CHRIST_QT(), season: "autumn", date: "unsure" }, /^Autumn: /],
  ])("gives the season tip for %s", (_what, state, tip) => {
    expect(seasonTip(state as QuizState, TODAY)).toMatch(tip);
  });

  it("gives no season tip when they're not sure when", () => {
    expect(seasonTip(CHRIST_QT(), TODAY)).toBe("");
  });
});
