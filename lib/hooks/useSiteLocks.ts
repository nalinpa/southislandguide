import { useMemo } from "react";

import { useEntitlementGate } from "@/lib/hooks/useEntitlementGate";
import type { Site } from "@/lib/models";
import { useSession } from "@/lib/providers/SessionProvider";

// "locked": a premium place this person can't open. "checking": a premium place while purchases
// are still being read, so not yet known to be locked, but never shown as open either.
export type SiteLock = "locked" | "checking";

// The one rule for a list of places (Explore, the featured card, Saved Places): a premium place
// may print its description only once the gate has settled and says it is open. The cache can
// hold a premium description for someone who shouldn't see it (signed out of a premium account,
// a refund), so a list hands each place's lock to ListItem, which then prints no description.
// Free places aren't in the map, in any state.
export function useSiteLocks(sites: Site[]): ReadonlyMap<string, SiteLock> {
  const { session } = useSession();
  const { loading, isSiteLocked } = useEntitlementGate(session.status === "authed" ? session.uid : null);
  return useMemo(() => {
    const locks = new Map<string, SiteLock>();
    for (const site of sites) {
      if (!site.isPremium) continue;
      if (loading) locks.set(site.id, "checking");
      else if (isSiteLocked(site)) locks.set(site.id, "locked");
    }
    return locks;
  }, [sites, loading, isSiteLocked]);
}
