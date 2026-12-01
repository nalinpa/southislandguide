// A premium place the api cut down for a caller without Premium (enginev1/api
// src/routes/locations.ts, teaser(): the description emptied, opening hours, durations and
// everything else off its allowlist left out). The app tells one the same way
// (lib/hooks/useEntitlementGate.ts): a full place always has a description.
const isTeaser = (p) => p.isPremium === true && !p.description;

module.exports = { isTeaser };
