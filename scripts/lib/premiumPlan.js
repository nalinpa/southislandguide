// Which places are premium, from the free list (scripts/data/free-places.json, { areas, places }):
// a place is free when its area is listed or its id is, and premium otherwise.
//
// blocked: each free trip's stop that wouldn't be free (premium, or not in the list at all).
// Someone without premium would open that free trip full of locked stops (design call 17).
function planPremium(places, free, templates) {
  const areas = new Set(free.areas);
  const named = new Set(free.places);
  const plan = { premium: [], free: [], blocked: [] };
  for (const p of places) (areas.has(p.area) || named.has(p.id) ? plan.free : plan.premium).push(p.id);
  const isFree = new Set(plan.free);
  for (const t of templates.filter((t) => t.free)) {
    for (const d of t.days) for (const i of d.items) if (!isFree.has(i.siteId)) plan.blocked.push({ trip: t.key, siteId: i.siteId });
  }
  return plan;
}

module.exports = { planPremium };
