// No purchase starts without the paywall page (A-5, Task 12): in the app only the page's own button buys. Every
// `requestBuy(` is the `onBuy` of a <PremiumFeatureModal>, one per screen that draws one, except the trip planner's,
// which still goes through its `start` (app/build-trip.tsx: start, then pay). usePurchase's `buy()` is used nowhere.
// Read from the source, so a new direct buy (an Unlock button calling requestBuy itself) fails here.
import { readFileSync, readdirSync } from "fs";
import { join } from "path";

const ROOT = join(__dirname, "../../..");
// Where a purchase is defined, not started.
const DEFINED = ["lib/iap/PurchaseProvider.tsx", "lib/iap/usePurchase.ts"];
// The screens whose paywall page buys: each one's requestBuy is its page's onBuy.
const PAGES = [
  "app/(app)/(tabs)/map/index.tsx",
  "components/itinerary/CreateItineraryModal.tsx",
  "components/itinerary/EditItemModal.tsx",
  "components/itinerary/ItineraryDetailView.tsx",
  "components/sites/detail/SiteDetail.tsx",
];
const PLANNER = "app/build-trip.tsx";

// The app's own source: every .ts/.tsx under app, components and lib, tests left out.
const files = ["app", "components", "lib"].flatMap((dir) =>
  (readdirSync(join(ROOT, dir), { recursive: true }) as string[])
    .map((f) => `${dir}/${f.replace(/\\/g, "/")}`)
    .filter((f) => /\.tsx?$/.test(f) && !/(^|\/)__tests__\//.test(f) && !/\.test\./.test(f)),
);
const read = (f: string) => readFileSync(join(ROOT, f), "utf8");
// Where each call is: the text before it.
const callsIn = (source: string) => [...source.matchAll(/\brequestBuy\(/g)].map((m) => source.slice(0, m.index));

it("finds the app's source", () => {
  expect(files).toEqual(expect.arrayContaining([...DEFINED, ...PAGES, PLANNER]));
});

it("buys only from a paywall page's button, and the trip planner's start", () => {
  const found = Object.fromEntries(
    files
      .filter((f) => !DEFINED.includes(f))
      .map((f) => [f, callsIn(read(f)).length] as const)
      .filter(([, n]) => n > 0),
  );
  expect(found).toEqual(Object.fromEntries([...PAGES, PLANNER].map((f) => [f, 1])));

  for (const f of PAGES) {
    const [before] = callsIn(read(f));
    // Inside a <PremiumFeatureModal> not yet closed, in the last prop opened before it: its onBuy.
    const element = before.slice(before.lastIndexOf("<PremiumFeatureModal"));
    expect([f, before.includes("<PremiumFeatureModal")]).toEqual([f, true]);
    expect([f, element.includes("/>")]).toEqual([f, false]);
    expect([f, [...element.matchAll(/(\w+)=\{/g)].pop()?.[1]]).toEqual([f, "onBuy"]);
  }
  // The planner's: in its pay, called once, from its start.
  const source = read(PLANNER);
  const [planner] = callsIn(source);
  const enclosing = (before: string) => [...before.matchAll(/const (\w+) = (?:async )?\(/g)].pop()?.[1];
  expect(enclosing(planner)).toBe("pay");
  const pays = [...source.matchAll(/\bpay\(/g)].map((m) => source.slice(0, m.index));
  expect(pays.map(enclosing)).toEqual(["start"]);
});

it("never hands requestBuy on under another name, or uncalled", () => {
  for (const f of files.filter((f) => !DEFINED.includes(f))) {
    // Taken from the provider as itself (no `requestBuy: other`), then only ever called.
    const source = read(f).replace(/const \{[^}]*\} = usePurchaseContext\(\);/g, (d) => d.replace(/\brequestBuy\b(?!\s*:)/, ""));
    const named = (source.match(/\brequestBuy\b/g) ?? []).length;
    expect([f, named]).toEqual([f, callsIn(source).length]);
  }
});

// Nothing in the app uses usePurchase today (its own test is the only other place that names it), so any mention, an
// import under another name or of its file included, is a way round the page.
it("never buys through usePurchase", () => {
  for (const f of files.filter((f) => f !== "lib/iap/usePurchase.ts")) {
    expect([f, /\busePurchase\b/.test(read(f)), /\bbuy\(/.test(read(f))]).toEqual([f, false, false]);
  }
});
