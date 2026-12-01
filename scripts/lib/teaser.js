// For export-site-trips.mjs: whether the api's place list is good enough to export, and the
// token that gets the full one.

// A premium place as the api sends it to a caller without Premium (enginev1/api
// src/routes/locations.ts, teaser()): the description emptied, and opening hours, durations and
// everything else off its allowlist left out. The app tells one the same way
// (lib/hooks/useEntitlementGate.ts). An upload can't save a place with no description, but the
// admin portal can, and that one looks like a teaser too.
const isTeaser = (p) => p.isPremium === true && !p.description;

const RETRY = "Set KIWI_ID_TOKEN to the ID token of an account that owns Premium, or an admin's, and run again.";

// Why this list mustn't be exported, or null. The second check is for a teaser isTeaser can't
// see, if the api ever sends one with a description: hours are never on a teaser, and only all
// of them missing counts, so one premium place with no hours doesn't block the export.
function refusal(places) {
  const premium = places.filter((p) => p.isPremium === true);
  const cut = premium.filter(isTeaser).map((p) => p.id);
  if (cut.length) {
    const more = cut.length > 5 ? ` and ${cut.length - 5} more` : "";
    return `${cut.length} premium places have no description (${cut.slice(0, 5).join(", ")}${more}), as when the api cuts them down, without opening hours or durations: nothing written. ${RETRY} If the token is right, those places may simply have no description: add one in the admin portal.`;
  }
  if (premium.length && !premium.some((p) => p.hoursNote)) {
    return `none of the ${premium.length} premium places has opening hours, as when the api cuts them down: nothing written. ${RETRY} If the token is right, check what the api sends for a premium place.`;
  }
  return null;
}

// KIWI_ID_TOKEN, trimmed, or null when there's none. fetch's own error for a header it won't
// send (a line break in the middle) prints the whole value, so a value that isn't shaped like
// an ID token is refused before that. The error must never contain the value.
function idToken(value) {
  const token = value?.trim();
  if (!token) return null;
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) {
    throw new Error("KIWI_ID_TOKEN isn't an ID token: it should be three parts joined by dots, with no spaces, quotes or line breaks. Nothing written.");
  }
  return token;
}

module.exports = { isTeaser, refusal, idToken };
