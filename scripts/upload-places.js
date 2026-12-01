/**
 * Upload a places JSON file into the app's Firestore `locations` collection.
 *
 *   node scripts/upload-places.js [file]            # dry run (default) — writes nothing
 *   node scripts/upload-places.js [file] --apply    # write
 *
 * [file] defaults to assets/data/christchurch_places_all.json.
 *
 * Credentials: GOOGLE_APPLICATION_CREDENTIALS must point at the southislandguide
 * service-account key. It lives in enginev1/api/scripts/ — deliberately not
 * copied into this repo:
 *
 *   $env:GOOGLE_APPLICATION_CREDENTIALS = "C:\Users\User\source\enginev1\api\scripts\southislandguide-firebase-adminsdk-fbsvc-a2c89b2fb0.json"
 *
 * Idempotent: each doc's id is its slug, so re-running overwrites the same docs
 * instead of duplicating them. A slug change therefore creates a NEW doc and
 * leaves the old one behind — delete it by hand if you rename.
 *
 * A replaced place keeps its isPremium. A new place has none, so it's free, and the
 * summary says so. After switch-on day, once the list cache is clear, run
 * node scripts/mark-premium.js --check: new places outside the free list should be under
 * "to premium". Then --apply, on the owner's word, marks them.
 *
 * After --apply it drops the api's 14-day copy of the place list, or the app keeps
 * showing the old places (clear-places-cache.js). After an edit in the Firebase
 * console, drop it by hand: node scripts/clear-places-cache.js, or from enginev1/api
 *
 *   npx wrangler kv key delete --binding APP_CONFIG --remote "locations:southislandguide"
 */
const fs = require("fs");
const path = require("path");

const EXPECTED_PROJECT = "southislandguide";
const COLLECTION = "locations"; // registry collections.locations
const PRICES = new Set(["Free", "Cheap", "Moderate", "Expensive"]);
// The RegionId vocabulary in lib/guideContent.ts, which the admin panel's Region
// dropdown shares. A Dunedin file once went in as "otago", which is neither.
const REGIONS = new Set([
  "canterbury", "kaikoura", "marlborough", "nelson-tasman", "west-coast",
  "aoraki-mackenzie", "queenstown-wanaka", "fiordland", "dunedin-otago", "southland-catlins",
  // North Island, loaded switched off (2026-11-04). Not in lib/guideContent.ts until
  // the island goes live, so the guide doesn't show empty region tabs.
  "northland", "auckland", "coromandel", "waikato", "bay-of-plenty", "rotorua",
  "taupo-ruapehu", "gisborne", "hawkes-bay", "taranaki", "manawatu-whanganui", "wellington",
]);

// The file's `premium`/`isPremium` is never written: scripts/mark-premium.js sets
// isPremium from the free list (scripts/data/free-places.json), and an upload keeps
// what Firestore has (toDocs). enginev1/api's locations route strips isPremium docs to
// teasers for any caller without an unlock, so a stray flag in a file would lock a place.
//
// `sourceUrl`/`confidence` are research notes from the place-gathering step (where
// a fact came from, how sure the researcher was). The api serves every field of a
// location to the app, so they stay in the JSON and out of Firestore.
const toDoc = ({ premium, isPremium, sourceUrl, confidence, ...rest }) => ({ ...rest, id: rest.slug });

// The docs to write: the file's places, plus what the live docs (a Map of id -> data) hold
// that a replace would otherwise lose. ratingSum/ratingCount are tallied by the api from
// users' reviews; a replace must carry them over or every review on the place stops counting.
// isPremium is mark-premium.js's, so a re-upload never frees or locks a place. The photo and
// its credit are attached in the admin panel, so they're carried over too, unless the file
// sets its own.
function toDocs(places, live) {
  return places.map(toDoc).map((d) => {
    const prev = live.get(d.id) ?? {};
    for (const k of ["ratingSum", "ratingCount", "isPremium"]) if (prev[k] !== undefined) d[k] = prev[k];
    for (const k of ["imageUrl", "imageThumbnailUrl", "imageCredit"]) {
      if (d[k] === undefined && prev[k] !== undefined) d[k] = prev[k];
    }
    return d;
  });
}

// The lines printed before a write: docs against the ids that already have a doc.
function summary(docs, existing) {
  const updates = docs.filter((d) => existing.has(d.id)).length;
  const rated = docs.filter((d) => d.ratingCount !== undefined).map((d) => d.id);
  return [
    `  new:      ${docs.length - updates}`,
    `  replace:  ${updates}`,
    ...(rated.length ? [`  ratings kept: ${rated.join(", ")}`] : []),
    // A new place has no isPremium to carry over. --check, not --apply: harmless on any day. It
    // reads the api's saved list, so before the clear (or for about a minute after it) it can miss them.
    ...(docs.length > updates ? ["  new places have no isPremium, so they're free: after switch-on day, clear the list cache (this upload does, unless it says NOT cleared), wait a minute, then run node scripts/mark-premium.js --check: any outside the free list should be under \"to premium\""] : []),
  ];
}

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const file = path.resolve(args.find((a) => !a.startsWith("--")) ?? path.join(__dirname, "../assets/data/christchurch_places_all.json"));

  const keyPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (!keyPath) {
    console.error("GOOGLE_APPLICATION_CREDENTIALS is not set — see the header of this file.");
    process.exit(1);
  }
  const key = require(path.resolve(keyPath));
  // Guard against writing another app's locations with the wrong key in scope.
  if (key.project_id !== EXPECTED_PROJECT) {
    console.error(`Refusing: key is for "${key.project_id}", expected "${EXPECTED_PROJECT}".`);
    process.exit(1);
  }

  const places = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!Array.isArray(places)) {
    console.error("Expected a JSON array of places.");
    process.exit(1);
  }

  // Refuse bad data rather than writing half of it.
  const problems = [];
  const seen = new Set();
  places.forEach((p, i) => {
    const at = `#${i} ${p.name ?? "(no name)"}`;
    if (!p.name) problems.push(`${at}: missing name`);
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.slug ?? "")) problems.push(`${at}: bad slug "${p.slug}"`);
    if (seen.has(p.slug)) problems.push(`${at}: duplicate slug "${p.slug}"`);
    seen.add(p.slug);
    if (typeof p.lat !== "number" || typeof p.lng !== "number") problems.push(`${at}: lat/lng must be numbers`);
    if (!Array.isArray(p.category) || p.category.length === 0) problems.push(`${at}: category must be a non-empty array`);
    if (!REGIONS.has(p.region)) problems.push(`${at}: unknown region "${p.region}"`);
    if (p.price != null && !PRICES.has(p.price)) problems.push(`${at}: unknown price "${p.price}"`);
    if (typeof p.description !== "string" || !p.description.trim()) problems.push(`${at}: missing description`);
  });
  if (problems.length) {
    console.error(`Refusing to write — ${problems.length} problem(s):\n  ${problems.join("\n  ")}`);
    process.exit(1);
  }

  const { initializeApp, cert } = require("firebase-admin/app");
  const { getFirestore } = require("firebase-admin/firestore");
  const { clearPlacesCache } = require("./clear-places-cache");
  initializeApp({ credential: cert(key) });
  const db = getFirestore();

  const col = db.collection(COLLECTION);
  // Read only this file's docs: reading the whole collection on every run used up the
  // free plan's 50k reads a day across a 30-file upload, and the api went down with it.
  const ids = places.map((p) => p.slug);
  const snaps = await db.getAll(...ids.map((id) => col.doc(id)));
  const live = new Map(snaps.filter((s) => s.exists).map((s) => [s.id, s.data()]));
  const existing = new Set(live.keys());
  const docs = toDocs(places, live);

  console.log(`${apply ? "APPLY" : "DRY RUN"} → ${EXPECTED_PROJECT}/${COLLECTION}`);
  console.log(`  source:   ${path.relative(process.cwd(), file)} (${docs.length} places)`);
  for (const line of summary(docs, existing)) console.log(line);

  if (!apply) {
    console.log("\nNothing written. Re-run with --apply.");
    return;
  }

  const batch = db.batch(); // one atomic commit; Firestore allows up to 500 writes
  for (const d of docs) batch.set(col.doc(d.id), d);
  await batch.commit();
  console.log(`\nWrote ${docs.length} docs.`);
  clearPlacesCache();
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
module.exports = { toDocs, summary };
