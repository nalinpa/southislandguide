// Marking places premium from the free list (scripts/data/free-places.json). planPremium says
// which places are free and which premium, and which stops of a free trip would be locked
// (design call 17). mark-premium's run writes only isPremium, only where it changes, after
// printing what it will change, and nothing at all when a free trip would be blocked; it runs
// here against a stand-in database, never Firestore. upload-places keeps what it set, and says
// when it writes new places (free until marked). isTeaser and refusal are how
// export-site-trips.mjs tells that the api cut premium places down, so it can refuse to write a
// builder file without hours; idToken checks its KIWI_ID_TOKEN and never repeats it.
import { inspect } from "node:util";
import { planPremium } from "../../scripts/lib/premiumPlan";
import { idToken, isTeaser, refusal } from "../../scripts/lib/teaser";
import { run } from "../../scripts/mark-premium";
import { summary, toDocs } from "../../scripts/upload-places";

const FREE = { areas: ["christchurch"], places: [] as string[] };

const LIVE = [
  { id: "gardens", area: "christchurch" }, // free, never marked: no change
  { id: "gondola", area: "christchurch", isPremium: true }, // to free
  { id: "fergburger", area: "queenstown" }, // to premium
  { id: "larnach", area: "dunedin", isPremium: true }, // premium already: no change
  { id: "tunnel-beach", area: "dunedin", isPremium: false }, // to premium
];

// The Christchurch places and 501 Queenstown ones with no isPremium yet: 501 to write.
const MANY = [{ id: "gardens", area: "christchurch" }, { id: "gondola", area: "christchurch" }, ...Array.from({ length: 501 }, (_, i) => ({ id: `qt-${i}`, area: "queenstown" }))];

const trip = (key: string, siteIds: string[], free?: boolean) => ({ key, ...(free ? { free } : {}), days: [{ items: siteIds.map((siteId) => ({ siteId })) }] });
const TEMPLATES = [trip("cc-day", ["gardens", "gondola"], true), trip("qt-day", ["fergburger", "gardens"])];

describe("planPremium", () => {
  it('with areas ["christchurch"]: every Christchurch place free, the rest premium', () => {
    expect(planPremium(LIVE, FREE, TEMPLATES)).toEqual({
      free: ["gardens", "gondola"],
      premium: ["fergburger", "larnach", "tunnel-beach"],
      blocked: [],
    });
  });

  it("a place listed in places is free in a premium town", () => {
    expect(planPremium(LIVE, { areas: ["christchurch"], places: ["larnach"] }, TEMPLATES)).toEqual({
      free: ["gardens", "gondola", "larnach"],
      premium: ["fergburger", "tunnel-beach"],
      blocked: [],
    });
  });

  it("a free trip's stop outside the free set is reported blocked", () => {
    const templates = [trip("cc-day", ["gardens", "fergburger", "larnach"], true), trip("qt-day", ["tunnel-beach"])];
    expect(planPremium(LIVE, FREE, templates).blocked).toEqual([
      { trip: "cc-day", siteId: "fergburger" },
      { trip: "cc-day", siteId: "larnach" },
    ]);
  });

  it("a free trip's stop missing from the live list is reported blocked too", () => {
    expect(planPremium(LIVE, FREE, [trip("cc-day", ["gardens", "switched-off-place"], true)]).blocked).toEqual([{ trip: "cc-day", siteId: "switched-off-place" }]);
  });
});

// A Firestore stand-in with only what the write may use: batch().update(). A set() (which
// replaces the whole doc) or a write outside a batch throws. failOn: the commit (1-based) that fails.
function standIn(events: unknown[], failOn = 0) {
  const writes: [string, unknown][] = [];
  let commits = 0;
  const db = {
    writes,
    collection: (name: string) => ({ doc: (id: string) => `${name}/${id}` }),
    batch: () => {
      const ops: [string, unknown][] = [];
      return {
        update: (ref: string, data: unknown) => ops.push([ref, data]),
        commit: async () => {
          if (++commits === failOn) throw new Error("DEADLINE_EXCEEDED");
          events.push("commit");
          writes.push(...ops);
        },
      };
    },
  };
  return db;
}

function setup(events: unknown[] = [], failOn = 0) {
  const db = standIn(events, failOn);
  return {
    db,
    getDb: jest.fn(() => db),
    clearCache: jest.fn(() => events.push("clear")),
    log: jest.fn((line: string) => events.push(line)),
    text: () => events.filter((e) => typeof e === "string" && e !== "commit" && e !== "clear").join("\n"),
  };
}

describe("mark-premium", () => {
  it("--check prints free and premium per town and what --apply would change, and touches no database or cache", async () => {
    const s = setup();
    await run({ apply: false, live: LIVE, free: FREE, templates: TEMPLATES, db: s.getDb, clearCache: s.clearCache, log: s.log });
    expect(s.getDb).not.toHaveBeenCalled();
    expect(s.clearCache).not.toHaveBeenCalled();
    const text = s.text();
    expect(text).toContain("christchurch: 2 free, 0 premium");
    expect(text).toContain("dunedin: 0 free, 2 premium");
    expect(text).toContain("queenstown: 0 free, 1 premium");
    expect(text).toContain("to premium (2): fergburger, tunnel-beach");
    expect(text).toContain("to free (1): gondola");
    expect(text).not.toMatch(/larnach|gardens/); // unchanged places aren't in the change list
    expect(text).toContain("free trips: cc-day");
  });

  it("with no free trips it says none were checked", async () => {
    const s = setup();
    await run({ apply: false, live: LIVE, free: FREE, templates: [trip("qt-day", ["fergburger"])], db: s.getDb, clearCache: s.clearCache, log: s.log });
    expect(s.text()).toContain("free trips: none");
  });

  it("a free trip's stop that is switched off is a warning, not a refusal", async () => {
    const s = setup();
    const live = LIVE.map((p) => (p.id === "gondola" ? { ...p, active: false } : p));
    await run({ apply: true, live, free: FREE, templates: TEMPLATES, db: s.getDb, clearCache: s.clearCache, log: s.log });
    expect(s.text()).toMatch(/warning: .*cc-day.*switched off.*gondola/);
    expect(s.text()).not.toMatch(/warning: .*gardens/);
    expect(s.db.writes).toHaveLength(3);
  });

  it("501 changes are written in two commits, then the list cache is cleared", async () => {
    const events: unknown[] = [];
    const s = setup(events);
    await run({ apply: true, live: MANY, free: FREE, templates: TEMPLATES, db: s.getDb, clearCache: s.clearCache, log: s.log });
    expect(s.db.writes).toHaveLength(501);
    expect(new Set(s.db.writes.map(([ref]) => ref)).size).toBe(501);
    expect(events.filter((e) => e === "commit")).toHaveLength(2);
    expect(s.clearCache).toHaveBeenCalledTimes(1);
  });

  it("a failed second commit: the first 500 stay written, the run rejects without clearing the cache, and it says a re-run finishes", async () => {
    const s = setup([], 2);
    await expect(run({ apply: true, live: MANY, free: FREE, templates: TEMPLATES, db: s.getDb, clearCache: s.clearCache, log: s.log })).rejects.toThrow("DEADLINE_EXCEEDED");
    expect(s.db.writes).toHaveLength(500);
    expect(s.clearCache).not.toHaveBeenCalled();
    expect(s.text()).toMatch(/1 of 2 batches[\s\S]*re-run --apply/);
  });

  it("a free list without both arrays is refused before any write", async () => {
    const s = setup();
    await expect(run({ apply: true, live: LIVE, free: { areas: ["christchurch"] }, templates: TEMPLATES, db: s.getDb, clearCache: s.clearCache, log: s.log })).rejects.toThrow(/free list must be/);
    expect(s.getDb).not.toHaveBeenCalled();
  });

  it("--apply writes only isPremium, only on the places whose value changes, after printing them, then clears the list cache", async () => {
    const events: unknown[] = [];
    const s = setup(events);
    await run({ apply: true, live: LIVE, free: FREE, templates: TEMPLATES, db: s.getDb, clearCache: s.clearCache, log: s.log });
    expect(s.db.writes).toEqual([
      ["locations/gondola", { isPremium: false }],
      ["locations/fergburger", { isPremium: true }],
      ["locations/tunnel-beach", { isPremium: true }],
    ]);
    const printed = events.findIndex((e) => typeof e === "string" && e.includes("fergburger, tunnel-beach"));
    expect(printed).toBeGreaterThanOrEqual(0);
    expect(events.indexOf("commit")).toBeGreaterThan(printed);
    expect(events.indexOf("clear")).toBeGreaterThan(events.indexOf("commit"));
    expect(s.clearCache).toHaveBeenCalledTimes(1);
  });

  it("--apply with nothing to change writes nothing and clears nothing", async () => {
    const s = setup();
    const settled = LIVE.map((p) => ({ ...p, isPremium: p.area !== "christchurch" }));
    await run({ apply: true, live: settled, free: FREE, templates: TEMPLATES, db: s.getDb, clearCache: s.clearCache, log: s.log });
    expect(s.getDb).not.toHaveBeenCalled();
    expect(s.clearCache).not.toHaveBeenCalled();
  });

  it("a free trip with a premium stop: --apply refuses, writes nothing and clears nothing", async () => {
    const s = setup();
    const templates = [trip("cc-day", ["gardens", "fergburger"], true)];
    await expect(run({ apply: true, live: LIVE, free: FREE, templates, db: s.getDb, clearCache: s.clearCache, log: s.log })).rejects.toThrow(/cc-day: fergburger/);
    expect(s.getDb).not.toHaveBeenCalled();
    expect(s.clearCache).not.toHaveBeenCalled();
  });

  it("a town or place in the free list that the live list hasn't got is refused, before any write", async () => {
    const s = setup();
    const free = { areas: ["christchurch", "dunedn"], places: ["larnach-castle"] };
    await expect(run({ apply: true, live: LIVE, free, templates: TEMPLATES, db: s.getDb, clearCache: s.clearCache, log: s.log })).rejects.toThrow(/dunedn[\s\S]*larnach-castle/);
    expect(s.getDb).not.toHaveBeenCalled();
  });
});

describe("upload-places", () => {
  it("upload keeps isPremium from Firestore", () => {
    const places = [
      { slug: "gondola", name: "Gondola", premium: true, isPremium: false },
      { slug: "fergburger", name: "Fergburger", premium: false },
      { slug: "new-place", name: "New Place", premium: true, isPremium: true },
    ];
    const live = new Map<string, object>([
      ["gondola", { isPremium: true, ratingSum: 9, ratingCount: 2 }],
      ["fergburger", { isPremium: false }],
    ]);
    const docs = toDocs(places, live) as Record<string, unknown>[];
    // Firestore's value wins over the file's; a place Firestore hasn't got gets none from the file.
    expect(docs.map((d) => [d.id, d.isPremium])).toEqual([["gondola", true], ["fergburger", false], ["new-place", undefined]]);
    expect(docs.filter((d) => "premium" in d || ("isPremium" in d && d.isPremium === undefined))).toEqual([]);
    expect(docs[0]).toMatchObject({ ratingSum: 9, ratingCount: 2 });
  });

  it("an upload with new places says they're free and points at mark-premium.js --check; with none it doesn't", () => {
    const places = [{ slug: "gondola", name: "Gondola" }, { slug: "new-place", name: "New Place" }];
    const withNew = summary(toDocs(places, new Map([["gondola", {}]])), new Set(["gondola"])).join("\n");
    expect(withNew).toContain("new:      1");
    expect(withNew).toMatch(/free.*node scripts\/mark-premium\.js --check/);
    // The clear comes first: --check reads the api's saved list, which hasn't got the new places until then.
    expect(withNew).toMatch(/clear the list cache.*then run node scripts\/mark-premium\.js --check.*outside the free list.*"to premium"/);
    expect(withNew).not.toMatch(/--apply/);
    const none = summary(toDocs(places, new Map()), new Set(["gondola", "new-place"])).join("\n");
    expect(none).toContain("new:      0");
    expect(none).not.toMatch(/mark-premium/);
  });
});

describe("isTeaser", () => {
  it("a full premium place isn't a teaser", () => {
    expect(isTeaser({ id: "fergburger", isPremium: true, description: "Burgers until late.", hoursNote: "Daily 8am to 4am", recommendedDurationSlots: 2 })).toBe(false);
  });

  it("a teaser is: a premium place the api cut down", () => {
    // enginev1/api routes/locations.ts teaser(): { description: "" } plus the allowlisted fields
    expect(isTeaser({ description: "", id: "fergburger", name: "Fergburger", area: "queenstown", isPremium: true, active: true })).toBe(true);
  });

  it("a free place with an empty description isn't", () => {
    expect(isTeaser({ id: "gardens", description: "" })).toBe(false);
    expect(isTeaser({ id: "gardens", isPremium: false, description: "" })).toBe(false);
  });
});

describe("refusal", () => {
  const full = (id: string, extra = {}) => ({ id, isPremium: true, description: "A full write-up.", hoursNote: "Daily 9am to 5pm", ...extra });
  const cut = (id: string) => ({ id, isPremium: true, description: "" });

  it("names the first few places with no description, and says they may simply have none", () => {
    const why = refusal([full("whole"), ...[1, 2, 3, 4, 5, 6, 7].map((n) => cut(`cut-${n}`))]);
    expect(why).toMatch(/^7 premium places/);
    expect(why).toContain("(cut-1, cut-2, cut-3, cut-4, cut-5 and 2 more)");
    expect(why).not.toMatch(/cut-6|whole/);
    expect(why).toMatch(/nothing written.*KIWI_ID_TOKEN.*If the token is right.*no description.*admin portal/);
    expect(refusal([full("whole"), cut("only-one")])).toContain("(only-one)");
  });

  it("premium places and none with an hoursNote: refused, whatever their descriptions say", () => {
    const places = [full("a", { hoursNote: undefined }), full("b", { hoursNote: "" }), { id: "free", description: "Free.", hoursNote: "Daily 9am to 5pm" }];
    expect(refusal(places)).toMatch(/none of the 2 premium places has opening hours.*nothing written.*KIWI_ID_TOKEN/);
  });

  it("one premium place without hours doesn't block the export", () => {
    expect(refusal([full("a"), full("b", { hoursNote: undefined })])).toBeNull();
  });

  it("no premium places (before switch-on day): never refused", () => {
    expect(refusal([{ id: "free", description: "" }, { id: "also-free", isPremium: false, description: "Free." }])).toBeNull();
  });
});

// Fake tokens only: the shape of an ID token, and FAKE in every part so a leak of any part shows.
const FAKE_TOKEN = "eyFAKEhead.eyFAKEbody.FAKEsig";

describe("idToken", () => {
  it.each([
    ["a line break in the middle", "eyFAKEhead.eyFAKE\nbody.FAKEsig"],
    ["a Windows line break in the middle", "eyFAKEhead.eyFAKE\r\nbody.FAKEsig"],
    ["quotes round it", `"${FAKE_TOKEN}"`],
    ["a placeholder in its place", "<FAKE Firebase ID token>"],
  ])("a value with %s is refused, and the error doesn't contain any of it", (_what, value) => {
    let error: unknown;
    try {
      idToken(value);
    } catch (e) {
      error = e;
    }
    expect(inspect(error, { depth: null })).toMatch(/KIWI_ID_TOKEN isn't an ID token/);
    expect(inspect(error, { depth: null })).not.toMatch(/FAKE/); // message, stack and cause, as Node prints them
  });

  it("spaces and line breaks round a good token are trimmed", () => {
    expect(idToken(`  ${FAKE_TOKEN}\r\n`)).toBe(FAKE_TOKEN);
  });

  it("a good token is used as it is", () => {
    expect(idToken(FAKE_TOKEN)).toBe(FAKE_TOKEN);
  });

  it("nothing, or only spaces, counts as no token", () => {
    expect([undefined, "", "   ", "\r\n"].map((v) => idToken(v))).toEqual([null, null, null, null]);
  });
});
