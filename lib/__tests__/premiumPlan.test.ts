// Marking places premium from the free list (scripts/data/free-places.json). planPremium says
// which places are free and which premium, and which stops of a free trip would be locked
// (design call 17). mark-premium's run writes only isPremium, only where it changes, after
// printing what it will change, and nothing at all when a free trip would be blocked; it runs
// here against a stand-in database, never Firestore. upload-places keeps what it set.
import { planPremium } from "../../scripts/lib/premiumPlan";
import { run } from "../../scripts/mark-premium";
import { toDocs } from "../../scripts/upload-places";

const FREE = { areas: ["christchurch"], places: [] as string[] };

const LIVE = [
  { id: "gardens", area: "christchurch" }, // free, never marked: no change
  { id: "gondola", area: "christchurch", isPremium: true }, // to free
  { id: "fergburger", area: "queenstown" }, // to premium
  { id: "larnach", area: "dunedin", isPremium: true }, // premium already: no change
  { id: "tunnel-beach", area: "dunedin", isPremium: false }, // to premium
];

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
// replaces the whole doc) or a write outside a batch throws.
function standIn(events: unknown[]) {
  const writes: [string, unknown][] = [];
  const db = {
    writes,
    collection: (name: string) => ({ doc: (id: string) => `${name}/${id}` }),
    batch: () => {
      const ops: [string, unknown][] = [];
      return {
        update: (ref: string, data: unknown) => ops.push([ref, data]),
        commit: async () => {
          events.push("commit");
          writes.push(...ops);
        },
      };
    },
  };
  return db;
}

function setup(events: unknown[] = []) {
  const db = standIn(events);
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
});
