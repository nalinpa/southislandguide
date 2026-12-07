import { useCallback, useEffect, useSyncExternalStore } from "react";
import { notifyManager, useIsRestoring, useQueryClient } from "@tanstack/react-query";

import { hasPremium } from "@/lib/constants/commerce";
import { hooksBag, QUERY_KEY_PREFIX } from "@/lib/hooksBag";
import type { Site } from "@/lib/models";
import { useSession } from "@/lib/providers/SessionProvider";

// The api only sends premium places' full content to accounts that have premium, and the
// places cache is persisted, so anything fetched under a different unlock state (before a
// purchase, sign-in or refund, possibly in an earlier session) is the wrong version. Refetch
// the places whenever the settled unlock state differs from the last one seen.
// The last one seen is kept in that same cache, so it lasts exactly as long as the places it
// describes: a cold start with nothing changed fetches nothing (the place list is 650 KB, and
// each place's page costs a Firestore read). Rotorua keeps it in memory and refetches at every
// cold start. AppProviders keeps anything from trying to fetch it. Shared by every screen
// using this hook, so a change triggers one refetch, not one each.
const UNLOCK_KEY = [...QUERY_KEY_PREFIX, "unlockKey"];
// Whose phone this has been since the last account change, saved the same way. Under the unlock
// key, so what AppProviders says about that covers it too.
const ACCOUNT_KEY = [...UNLOCK_KEY, "account"];
// The place list, or one place's page, with its premium places marked as saved before that change.
const markSaved = (saved: unknown): unknown =>
  Array.isArray(saved) ? saved.map(markSaved) : (saved as Site | undefined)?.isPremium ? { ...(saved as Site), otherAccount: true } : saved;
// A premium doc with no description is a teaser: the api only strips content for a caller it
// saw as locked. Someone with premium holding one means a places fetch went out
// unauthenticated (@blacksands/client's optionalAuthGet swallows a getToken failure and retries
// anonymously), and its 200 of teasers is now cached with no unlock change to invalidate it.
// Repair once per unlock key: bounded, so an answer that stays teasers (the api genuinely
// disagreeing about the unlock) can't spin.
let lastRepairKey: string | null = null;

// ponytail: PersistQueryClientProvider (lib/providers/AppProviders.tsx) restores a
// persisted cache on cold start; react-query reports isFetching/isPending as false for
// restoring observers, so useEntitlements' own loading flag can't see that. Folding
// useIsRestoring in here keeps every gated screen fail-closed until restore settles.
export function useEntitlementGate(uid: string | null) {
  const isRestoring = useIsRestoring();
  const { session } = useSession();
  const queryClient = useQueryClient();
  const entitlements = hooksBag.useEntitlements(uid);
  const { entitledProductIds, paidTrips } = entitlements;
  const { locations } = hooksBag.useLocations();
  // Not before sign-in is back, either: until then a signed-in launch looks like a guest's, and
  // would refetch the places for the guest and then again for the account.
  const settled = !entitlements.loading && !isRestoring && session.status !== "loading";
  // Commerce unreachable and no answer at all. With no signal AppProviders pauses a query rather
  // than letting it fail, and the hook calls a paused one neither loading nor unknown; without an
  // answer it's just as unknown.
  const unknown =
    entitlements.unknown ||
    (settled && !!uid && queryClient.getQueryData([...QUERY_KEY_PREFIX, "entitlements", uid]) === undefined);
  const unlockKey = `${uid}:${Array.from(entitledProductIds).sort().join(",")}`;
  const premium = hasPremium(entitledProductIds);
  const holdsTeaser = premium && locations.some((l) => l.isPremium && !l.description);

  // A refetch that fails keeps the last account's copy, so as soon as the account changes, mark
  // every premium place saved here, in the list and in each place's page. Fetching one again
  // replaces that copy, mark and all. Never removed: free places still have to open with no signal.
  // A request already on its way was asked for the last account and would land unmarked, so drop
  // it, and ask again if a screen is waiting. A guest is never `unknown`, so it waits for a sign-in.
  useEffect(() => {
    if (isRestoring || session.status === "loading" || queryClient.getQueryData(ACCOUNT_KEY) === `${uid}`) return;
    queryClient.setQueryData(ACCOUNT_KEY, `${uid}`);
    if (!uid) return;
    const places = ["locations", "location"].flatMap((name) =>
      queryClient.getQueryCache().findAll({ queryKey: [...QUERY_KEY_PREFIX, name] }),
    );
    for (const query of places) {
      const waiting = query.isActive() && query.state.fetchStatus !== "idle";
      void query.cancel({ revert: true });
      query.setState({ data: markSaved(query.state.data) });
      if (waiting) query.fetch().catch(() => {});
    }
  }, [isRestoring, session.status, uid, queryClient]);

  useEffect(() => {
    if (!settled) return;
    const lastUnlockKey = queryClient.getQueryData<string>(UNLOCK_KEY) ?? null;
    if (unlockKey === lastUnlockKey) return;
    // An outage gives an empty set meaning "couldn't tell", not "bought nothing". Recording
    // that as the unlock key would settle the gate on a locked state and invalidate the
    // places cache the api is still serving paid content from, paywalling a paying user.
    // Leave the last known key alone instead: when commerce recovers and the real state
    // differs, the invalidation below still fires, exactly once.
    // A uid change is the one exception: the persisted places cache belongs to whoever
    // fetched it, so a sign-out or account switch must drop it even while entitlements are
    // unknown, or the next account reads the previous one's premium docs out of the cache.
    const sameUid =
      lastUnlockKey === null || lastUnlockKey.slice(0, lastUnlockKey.indexOf(":")) === `${uid}`;
    if (unknown && sameUid) return;
    queryClient.setQueryData(UNLOCK_KEY, unlockKey);
    queryClient.invalidateQueries({ queryKey: [...QUERY_KEY_PREFIX, "locations"] });
    queryClient.invalidateQueries({ queryKey: [...QUERY_KEY_PREFIX, "location"] });
  }, [settled, unknown, uid, unlockKey, queryClient]);

  useEffect(() => {
    if (!settled || !holdsTeaser || lastRepairKey === unlockKey) return;
    lastRepairKey = unlockKey;
    queryClient.invalidateQueries({ queryKey: [...QUERY_KEY_PREFIX, "locations"] });
    queryClient.invalidateQueries({ queryKey: [...QUERY_KEY_PREFIX, "location"] });
  }, [settled, holdsTeaser, unlockKey, queryClient]);

  // The api, not this hook, decides what a premium place's document contains: an account with
  // premium gets the full place, everyone else gets a teaser with no description. So while
  // entitlements are unknown, the document we already hold is the better evidence: a premium
  // place that came back with a description was served to an entitled account, and drawing a
  // paywall over it would hide content this user has paid for. A teaser still locks, because
  // there is nothing to show either way. So does a copy that may be another account's (above).
  const isSiteLocked = useCallback(
    (site: Site) =>
      !!site.isPremium &&
      !premium &&
      (!unknown || !site.description || !!site.otherAccount || queryClient.getQueryData(ACCOUNT_KEY) !== `${uid}`),
    [premium, unknown, uid, queryClient],
  );

  // Entitlements are a react-query query in @blacksands/hooks, keyed off the shared prefix,
  // so the "can't check" cards can ask for another look without knowing the key themselves.
  const recheck = useCallback(() => {
    queryClient.refetchQueries({ queryKey: [...QUERY_KEY_PREFIX, "entitlements", uid] });
  }, [queryClient, uid]);

  // Final review I1: an answer already held reads as known (for 5 minutes, or after a check that failed), but a purchase
  // made since on the website isn't in it. So every Buy also waits while a check is running (`fetching`), and a paywall
  // says "can't check" when the last check failed (`failed`), or while one waits for signal (R67: not "Loading…" till
  // it's back). Only for selling: the places go by the held answer, so a Premium owner's stay open with no answer (R13).
  // Read from the query cache, told in the same batch as the hook's own answer, since useEntitlements doesn't report a
  // check on its way.
  const fetchStatus = useSyncExternalStore(
    useCallback((changed: () => void) => queryClient.getQueryCache().subscribe(notifyManager.batchCalls(changed)), [queryClient]),
    () => queryClient.getQueryState([...QUERY_KEY_PREFIX, "entitlements", uid])?.fetchStatus ?? "idle",
  );
  const fetching = fetchStatus === "fetching";
  const failed = entitlements.err !== "" || fetchStatus === "paused";

  return { entitledProductIds, premium, paidTrips, loading: !settled, unknown, recheck, isSiteLocked, fetching, failed };
}
