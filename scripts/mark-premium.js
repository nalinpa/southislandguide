/**
 * Mark places premium or free in Firestore `locations`, from scripts/data/free-places.json:
 *
 *   { "areas": ["christchurch"], "places": [] }
 *
 * Every place whose `area` (the town it's visited from) is listed is free, and so is every
 * place listed by id (its slug); every other place is premium. To free more, add to that file.
 *
 *   node scripts/mark-premium.js --check    # (the default) writes nothing
 *   node scripts/mark-premium.js --apply    # write: switch-on day only, on the owner's word
 *
 * Both read the live list once through the api, switched-off places too (its KV copy: no
 * Firestore reads), print free and premium per town and what --apply changes, and refuse
 * (exit 1, nothing written) when a free suggested trip has a stop that wouldn't be free, or the
 * free list names a town or place the live list hasn't got. A free trip's switched-off stop is
 * only a warning. --apply writes only `isPremium` (update(): an update mask of that one field),
 * only on the places whose value changes (no isPremium counts as free), in batches of 500,
 * then drops the api's copy of the list (clear-places-cache.js). If it can't (npx isn't on Git
 * Bash's path on the owner's machine), it says so and prints the command: run that from
 * PowerShell. A place's own page locks as soon as its batch commits (the api reads a single
 * place from Firestore); only the list and the map wait for the cache clear. Even after it, a
 * phone can use its saved list for up to a day unless it's pulled to refresh
 * (lib/providers/AppProviders.tsx). If a batch fails, the ones before it stay written and the
 * cache isn't cleared: re-run --apply to finish.
 * Re-run this after uploading new places: a new place has no isPremium, so it's free.
 *
 * Credentials for --apply: GOOGLE_APPLICATION_CREDENTIALS, as in upload-places.js. --check needs none.
 * Node warns that lib/itineraryTemplates.ts is reparsed as an ES module: harmless.
 */
const fs = require("fs");
const path = require("path");
const { planPremium } = require("./lib/premiumPlan");

const EXPECTED_PROJECT = "southislandguide";
const COLLECTION = "locations";
const LIVE_LIST = "https://api.blacksands.app/v1/southislandguide/locations?includeInactive=true";
const FREE_LIST = path.join(__dirname, "data/free-places.json");

// Everything but the network and the key, so a test can run it against a stand-in: db() is
// called only to write, which is also why --check needs no credentials.
async function run({ apply, live, free, templates, db, clearCache, log = console.log }) {
  if (!Array.isArray(free.areas) || !Array.isArray(free.places)) throw new Error("The free list must be { areas: [...], places: [...] }.");
  const plan = planPremium(live, free, templates);
  const isFree = new Set(plan.free);

  const off = new Set(live.filter((p) => p.active === false).map((p) => p.id));
  log(`${apply ? "APPLY" : "CHECK"} -> ${EXPECTED_PROJECT}/${COLLECTION}: ${live.length} places in the live list, ${off.size} of them switched off`);
  const towns = new Map();
  for (const p of live) {
    const t = towns.get(p.area) ?? { free: 0, premium: 0 };
    t[isFree.has(p.id) ? "free" : "premium"]++;
    towns.set(p.area, t);
  }
  for (const [area, t] of [...towns].sort(([a], [b]) => String(a).localeCompare(String(b)))) log(`  ${area}: ${t.free} free, ${t.premium} premium`);

  const freeTrips = templates.filter((t) => t.free);
  log(`  free trips: ${freeTrips.map((t) => t.key).join(", ") || "none"}`);
  for (const t of freeTrips) {
    for (const d of t.days) for (const i of d.items) if (off.has(i.siteId)) log(`  warning: free trip ${t.key} has a stop that is switched off: ${i.siteId}`);
  }

  const ids = new Set(live.map((p) => p.id));
  const problems = [
    ...plan.blocked.map((b) => `a free trip would have a premium stop: ${b.trip}: ${b.siteId}`),
    ...free.areas.filter((a) => !towns.has(a)).map((a) => `free town not in the live list: ${a}`),
    ...free.places.filter((id) => !ids.has(id)).map((id) => `free place not in the live list: ${id}`),
  ];
  if (problems.length) throw new Error(`Refusing, nothing written:\n  ${problems.join("\n  ")}`);
  log("  every stop of a free trip is free");

  const premium = new Set(plan.premium);
  const changes = live.filter((p) => (p.isPremium === true) !== premium.has(p.id)).map((p) => ({ id: p.id, isPremium: premium.has(p.id) }));
  for (const [label, v] of [["to premium", true], ["to free", false]]) {
    const these = changes.filter((c) => c.isPremium === v).map((c) => c.id);
    log(`  ${label} (${these.length}): ${these.join(", ") || "none"}`);
  }

  if (!apply) return log("\nNothing written. Re-run with --apply on switch-on day.");
  if (!changes.length) return log("\nNothing to change.");

  const firestore = db();
  const col = firestore.collection(COLLECTION);
  const batches = Math.ceil(changes.length / 500);
  for (let i = 0; i < changes.length; i += 500) {
    const batch = firestore.batch(); // Firestore allows up to 500 writes a batch
    for (const c of changes.slice(i, i + 500)) batch.update(col.doc(c.id), { isPremium: c.isPremium });
    await batch.commit().catch((e) => {
      log(`\n${i / 500} of ${batches} batches (${i} of ${changes.length} places) were written before this one failed; the list cache wasn't cleared: re-run --apply to write the rest.`);
      throw e;
    });
  }
  log(`\nWrote isPremium on ${changes.length} places.`);
  clearCache();
  log("Once the list cache is clear, node scripts/mark-premium.js --check should show nothing to change.");
}

function firestore() {
  const keyPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (!keyPath) throw new Error("GOOGLE_APPLICATION_CREDENTIALS is not set - see the header of upload-places.js.");
  const key = require(path.resolve(keyPath));
  if (key.project_id !== EXPECTED_PROJECT) throw new Error(`Refusing: key is for "${key.project_id}", expected "${EXPECTED_PROJECT}".`);
  const { initializeApp, cert } = require("firebase-admin/app");
  const { getFirestore } = require("firebase-admin/firestore");
  initializeApp({ credential: cert(key) });
  return getFirestore();
}

async function main() {
  const res = await fetch(LIVE_LIST);
  if (!res.ok) throw new Error(`live list: HTTP ${res.status}`);
  const live = (await res.json()).data.locations;
  const free = JSON.parse(fs.readFileSync(FREE_LIST, "utf8"));
  const { ITINERARY_TEMPLATES } = await import("../lib/itineraryTemplates.ts"); // Node 24 strips the types
  const { clearPlacesCache } = require("./clear-places-cache");
  await run({ apply: process.argv.includes("--apply"), live, free, templates: ITINERARY_TEMPLATES, db: firestore, clearCache: clearPlacesCache });
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
module.exports = { run };
