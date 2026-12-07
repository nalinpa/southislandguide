import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Alert, AppState } from "react-native";
import { router } from "expo-router";
import { useIAP, ErrorCode, getAvailablePurchases, getUserFriendlyErrorMessage, type Purchase } from "expo-iap";
import { hashKey, useIsRestoring, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@blacksands/client";
import * as Sentry from "@sentry/react-native";

import { useSession } from "@/lib/providers/SessionProvider";
import { client } from "@/lib/api";
import { logEvent, logPurchaseDone } from "@/lib/analytics";
import { auth } from "@/lib/firebase";
import { QUERY_KEY_PREFIX } from "@/lib/hooksBag";
import { PREMIUM_PRODUCT_IDS, TRIP_PRODUCT_ID } from "@/lib/constants/commerce";
import { deriveAppAccountToken } from "./deriveAppAccountToken";

// Where @blacksands/hooks' useEntitlements keeps an account's answer.
const entitlementsKey = (uid: string | null) => [...QUERY_KEY_PREFIX, "entitlements", uid];
type Entitlements = Awaited<ReturnType<NonNullable<typeof client.entitlements>["list"]>>;

// ponytail: fixed 2s x 45 poll (90s) for the webhook-lag window, not a backoff/websocket.
// Rotorua's was 30s; its first TestFlight sandbox purchase (2026-09-13) took ~40s for Apple's
// notification to land, so the poll gave up and the paywall reappeared mid-purchase.
const POLL_INTERVAL_MS = 2000;
const POLL_MAX_ATTEMPTS = 45;
const SUPPORT_EMAIL = "info@blacksandsdigital.nz";
const PENDING_MESSAGE = "Your purchase is pending and will finish on its own. If it doesn’t, reopen the app.";
const SIGN_IN_MESSAGE = "Sign in with the account you bought this on to finish your purchase.";
export const UNCHECKED_MESSAGE = "Your purchase went through. It will show here once we can check it.";
const TAKING_LONGER_MESSAGE =
  "Your purchase went through but is taking a while to unlock. Check back soon or tap Restore Purchases in Account.";
const APPROVAL_MESSAGE = "Your purchase is waiting for someone to approve it. It unlocks once they do.";
// ponytail: 3 more tries at 2, 4 and 8 s, then one each time the app comes back with none. Prices
// only show what a purchase costs; StoreKit's own sheet still has the price.
const PRICE_RETRIES = 3;
const PRICE_RETRY_MS = 2000;
// A check for one account, answered once another is signed in: never kept, and not tried again.
const ACCOUNT_CHANGED = new Error("Another account is signed in");
export const UID_MISMATCH_MESSAGE = `This purchase belongs to another Kiwi Guide account or one that has been deleted. Sign in with that account or email ${SUPPORT_EMAIL} and we’ll move it to this one.`;

const transactionIdOf = (purchase: Purchase) => purchase.transactionId ?? purchase.id;

// The server's final answers. Everything else is worth another go: 401 (expired or revoked
// session, clock skew, or @blacksands/client turning a failed getToken into a 401), 400/404
// (client or config bugs a later build can fix), network/5xx.
//   403 uid_mismatch: tied to another account.  409: refunded or already claimed.
function isFinalRejection(e: unknown): e is ApiError {
  return e instanceof ApiError && (e.status === 403 || e.status === 409);
}

function finalRejectionMessage(e: ApiError): string {
  return e.status === 403
    ? UID_MISMATCH_MESSAGE
    : `This purchase was refunded or has already been used on another account. Email ${SUPPORT_EMAIL} if that’s not right.`;
}

// register reads the ID token via getToken(), which returns Firebase's cached token. On a 401,
// force-refresh it once and retry. If the refresh itself fails (offline), that error propagates
// and the transaction stays unfinished.
async function registerTransaction(txId: string) {
  try {
    return await client.entitlements!.register(txId);
  } catch (e) {
    if (!(e instanceof ApiError && e.status === 401) || !auth.currentUser) throw e;
    await auth.currentUser.getIdToken(true);
    return client.entitlements!.register(txId);
  }
}

type FinishTransaction = ReturnType<typeof useIAP>["finishTransaction"];
type Outcome = { finished: boolean } & (
  | { status: "granted" }
  | { status: "pending" }
  | { status: "rejected"; error: ApiError }
  | { status: "failed"; error: unknown }
);

// Registers a transaction, and finishes it if that can't lose it. Everything that finishes one
// comes through here (a purchase, one delivered at launch, the poll, Restore), so this is the
// only place the rule is written:
//   A trip is a consumable: once finished, StoreKit never delivers it again and Restore can't
//   find it. So it's finished only when the server says granted (pending means Apple hasn't
//   confirmed it), or on a 409, which is final. Not on a 403: it's another account's paid trip,
//   which that account can still get by signing in.
//   Premium and the bundle finish on any answer but a retryable error. Restore finds them again.
// Unfinished, StoreKit delivers it again at the next launch. Registering one again is safe: the
// server counts each transaction once.
async function registerAndFinish(purchase: Purchase, finishTransaction: FinishTransaction): Promise<Outcome> {
  const isTrip = purchase.productId === TRIP_PRODUCT_ID;
  // A finish that fails doesn't undo the server's answer: the next launch finishes it.
  const finish = () =>
    finishTransaction({ purchase, isConsumable: isTrip }).then(
      () => true,
      (e) => {
        Sentry.captureException(e);
        return false;
      },
    );
  try {
    const answer = await registerTransaction(transactionIdOf(purchase));
    // @blacksands/client answers undefined for a 200 that isn't JSON (a hotel's Wi-Fi sign-in page,
    // say). Nothing is known, so it's left for another go.
    if (!answer) return { status: "failed", error: new Error("register gave no answer"), finished: false };
    const { granted } = answer;
    return { status: granted ? "granted" : "pending", finished: (granted || !isTrip) && (await finish()) };
  } catch (error) {
    if (!isFinalRejection(error)) return { status: "failed", error, finished: false };
    return { status: "rejected", error, finished: !(isTrip && error.status === 403) && (await finish()) };
  }
}

type PurchaseContextValue = {
  connected: boolean;
  // The store's own price for each product, in the shopper's currency. Empty until it answers.
  prices: Record<string, string>;
  requestBuy: (productId: string) => void;
  purchasingProductId: string | null;
  pendingProductId: string | null;
  error: { productId: string; message: string } | null;
  // mismatch: at least one purchase belongs to another account (show UID_MISMATCH_MESSAGE).
  // failed: purchases left unfinished for a retry (network, 5xx, 401, a pending trip, ...).
  restore: () => Promise<{ restored: number; mismatch: boolean; failed: number }>;
  // The last purchase the server granted in this session, for the signed-in account. A screen that
  // has just asked for one can tell "granted, but the account's answer doesn't show it yet" from
  // "cancelled", and not offer it again. Memory only; nothing in the provider reads it.
  lastGrant: { productId: string; transactionId: string; at: number } | null;
};

const PurchaseContext = createContext<PurchaseContextValue | null>(null);

export function PurchaseProvider({ children }: { children: React.ReactNode }) {
  const { session } = useSession();
  const uid = session.status === "authed" ? session.uid : null;
  const queryClient = useQueryClient();
  const [purchasingProductId, setPurchasingProductId] = useState<string | null>(null);
  const [pendingProductId, setPendingProductId] = useState<string | null>(null);
  // forUid: the account a message is about, for one that stops being true (see the effects below).
  const [error, setError] = useState<{ productId: string; message: string; forUid?: string } | null>(null);
  // The saved cache comes back from the phone as the app opens (AppProviders). A purchase delivered
  // before then waits: its count would be read from nothing, and an answer emptied before the
  // restore would be put back by it.
  const isRestoring = useIsRestoring();
  const [cacheRestored] = useState(() => {
    let restored!: () => void;
    return { promise: new Promise<void>((resolve) => (restored = resolve)), restored };
  });
  useEffect(() => {
    if (!isRestoring) cacheRestored.restored();
  }, [isRestoring, cacheRestored]);
  // expo-iap can deliver the same transaction twice for one purchase (its own purchaseToken-based
  // dedup misses this because Apple re-signs a fresh purchaseToken per delivery path — requestPurchase's
  // return value vs its native purchaseUpdatedListener). Guard on transactionId ourselves; cleared in
  // `finally` so a genuine later redelivery (e.g. next app launch, after a real failure) still goes through.
  const inFlightTransactionIdsRef = useRef(new Set<string>());
  // Delivered since the app opened and not finished, by transaction id.
  const unfinishedRef = useRef(new Map<string, Purchase>());
  const pollTimeoutsRef = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  // The account's paid trips when Buy was last tapped for one, until the next trip is delivered.
  const tripsAtBuyRef = useRef<number | null>(null);
  const [lastGrant, setLastGrant] = useState<PurchaseContextValue["lastGrant"]>(null);
  // Whose it is, so another account's sign-in (or a sign-out) takes it back.
  const lastGrantUidRef = useRef<string | null>(null);
  const noteGrant = (purchase: Purchase, forUid: string | null) => {
    // Only the signed-in account's: a grant that lands once another account is in, or nobody is,
    // isn't theirs, and nothing would take it back.
    if (!forUid || auth.currentUser?.uid !== forUid) return;
    lastGrantUidRef.current = forUid;
    setLastGrant({ productId: purchase.productId, transactionId: transactionIdOf(purchase), at: Date.now() });
  };
  // R17. A trip is the one consumable, so one paid for and not settled is registered again when Buy
  // is tapped, never bought again. Every trip in unfinishedRef waits until the server answers it for
  // good for the account signed in: these are those answers (granted, or turned down), forgotten when
  // the account changes. Memory only: after a relaunch StoreKit delivers it again.
  const answeredTripsRef = useRef(new Set<string>());
  const tripAnswered = (forUid: string | null, transactionId: string) => {
    // An answer that lands once another account is in was about the last one's.
    if (forUid && auth.currentUser?.uid === forUid) answeredTripsRef.current.add(transactionId);
  };
  // Ask to Buy has no transaction until it's approved: the account that asked waits till a trip is delivered.
  const askToBuyRef = useRef<string | null>(null);

  useEffect(() => {
    const timeouts = pollTimeoutsRef.current;
    return () => timeouts.forEach((timeout) => clearTimeout(timeout));
  }, []);

  const cachedTrips = (forUid: string) =>
    queryClient.getQueryData<Entitlements>(entitlementsKey(forUid))?.paidTrips ?? 0;

  // Asks what the account owns, and waits for the answer (or for it to fail). A check already on
  // its way may have been asked before the grant, and while there's no answer yet a refetch would
  // keep that one, then count what it says as fresh for 5 minutes: someone who's just paid would
  // be offered it again. So drop it, silently: whoever is waiting for that one gets this one.
  // Not a refetch: that needs a screen on this account (there's none yet at launch), and doesn't
  // wait for signal. Tried as often as a screen's own check. Says whether a fresh answer came.
  async function refreshOwned(forUid: string): Promise<boolean> {
    const queryKey = entitlementsKey(forUid);
    // Dropped even if another account is in by now: landing after a grant's forgetOwned, a check
    // from before it would put the old count back. With another account in nothing follows it, so
    // not silently: a silent cancel would leave it marked as on its way.
    const sameAccount = auth.currentUser?.uid === forUid;
    void queryClient.cancelQueries({ queryKey }, { silent: sameAccount, revert: false });
    // Another account's answer would go under this one's key. After a grant, the caller forgets the
    // old one (forgetOwned), so it's asked for if they come back. Checked here first: with no
    // signal a fetch is paused and never runs its function, so the checks in it would wait for
    // signal. Then again at every try and answer.
    if (!sameAccount) return false;
    // Each try is its own fetch, given this function: a screen reading the gate puts its own query
    // function back on the query when it re-renders, and React Query's own retry would run that one,
    // which checks no account. As many tries, with the same waits (1, 2, 4 s), as its retry: 3; the
    // wait is at the start of the next try, so the check shows as running throughout (R15). Signal is
    // looked for when a try starts, before its wait: if it drops during the wait, the try goes out
    // and is spent, not held.
    const ownTry = (wait: number) => async () => {
      if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
      if (auth.currentUser?.uid !== forUid) throw ACCOUNT_CHANGED;
      const answer = await client.entitlements!.list();
      if (auth.currentUser?.uid !== forUid) throw ACCOUNT_CHANGED;
      return answer;
    };
    for (let failures = 0; ; failures += 1) {
      const wait = failures === 0 ? 0 : Math.min(1000 * 2 ** (failures - 1), 30_000);
      const failure = await queryClient
        .fetchQuery({ queryKey, queryFn: ownTry(wait), staleTime: 0, retry: false })
        .then(
          () => null,
          (e: unknown) => e,
        );
      // Whatever function ran (a fetch held up by no signal runs the one on the query when signal is
      // back), another account in by now means the answer may be theirs: emptied, and no answer.
      if (auth.currentUser?.uid !== forUid) {
        forgetOwned(forUid);
        return false;
      }
      if (failure === null) return true;
      if (failures >= 3) return false;
    }
  }

  // After a grant the answer from before it is known to be wrong: a trip just paid for, shown as
  // not bought, could be bought again. So with no fresh answer, the account has none. The gate then
  // can't check, which offers no purchase, and AppProviders saves no answer without data. Emptied,
  // not removed, so the screens showing it hear of it. Never the old count plus one: a trip
  // registered again, by the poll or at the next launch, would count twice.
  const forgetOwned = (forUid: string) =>
    queryClient
      .getQueryCache()
      .find({ queryKey: entitlementsKey(forUid), exact: true })
      ?.setState({ data: undefined, dataUpdatedAt: 0, status: "pending" });

  // Only this product's: another's purchase may be under way.
  const unlessFor = (productId: string) => (current: string | null) => (current === productId ? null : current);
  const stopWaiting = (productId: string) => {
    setPurchasingProductId(unlessFor(productId));
    setPendingProductId(unlessFor(productId));
  };

  function pollForGrant(purchase: Purchase, pollUid: string, tripsBefore: number, attempt = 0) {
    const { productId } = purchase;
    if (attempt >= POLL_MAX_ATTEMPTS) {
      stopWaiting(productId);
      // Silently dropping back to the Buy card here reads as "the purchase failed". Restore
      // can't find a trip, so that one says to reopen the app.
      // Not once another account is in: either message is about this account's purchase.
      if (auth.currentUser?.uid !== pollUid) return;
      if (productId === TRIP_PRODUCT_ID) setError({ productId, message: PENDING_MESSAGE });
      else setError({ productId, message: TAKING_LONGER_MESSAGE, forUid: pollUid });
      return;
    }
    const timeout = setTimeout(async () => {
      // Signed out, or another account in: a refetch would put its answer under this one's key.
      if (auth.currentUser?.uid !== pollUid) return stopWaiting(productId);
      await refreshOwned(pollUid);
      // Registered again while this check was on its way (a tap, or delivered again): that register
      // decides what follows, so this poll stops rather than run beside it.
      if (pollTimeoutsRef.current.get(transactionIdOf(purchase)) !== timeout) return;
      if (productId === TRIP_PRODUCT_ID) {
        // Only a hint that it's been granted, never a reason to finish: ask the server about
        // this transaction again.
        if (cachedTrips(pollUid) > tripsBefore) return void completePurchase(purchase);
      } else if (
        queryClient.getQueryData<Entitlements>(entitlementsKey(pollUid))?.entitlements.some((e) => e.productId === productId)
      ) {
        // On the account: granted, as a register's answer would say (premium and the bundle aren't registered again).
        noteGrant(purchase, pollUid);
        return stopWaiting(productId);
      }
      pollForGrant(purchase, pollUid, tripsBefore, attempt + 1);
    }, POLL_INTERVAL_MS);
    pollTimeoutsRef.current.set(transactionIdOf(purchase), timeout);
  }

  async function completePurchase(purchase: Purchase) {
    const { productId } = purchase;
    const txId = transactionIdOf(purchase);
    if (inFlightTransactionIdsRef.current.has(txId)) {
      return;
    }
    inFlightTransactionIdsRef.current.add(txId);
    unfinishedRef.current.set(txId, purchase);
    // Delivered again, or asked for again, while it's pending: its poll starts over, if it's still needed.
    clearTimeout(pollTimeoutsRef.current.get(txId));
    pollTimeoutsRef.current.delete(txId);
    try {
      // StoreKit can deliver a purchase as the app opens, before Firebase has restored the
      // session. Register (its getToken waits too) speaks for whoever is signed in by then, so
      // it's their entitlements that change: this render's uid may still be null.
      await Promise.all([auth.authStateReady(), cacheRestored.promise]);
      const buyerUid = auth.currentUser?.uid;
      if (!buyerUid) {
        stopWaiting(productId);
        setError({ productId, message: SIGN_IN_MESSAGE });
        return;
      }
      let tripsBefore = cachedTrips(buyerUid);
      if (productId === TRIP_PRODUCT_ID) {
        tripsBefore = tripsAtBuyRef.current ?? tripsBefore;
        tripsAtBuyRef.current = null;
      }

      const outcome = await registerAndFinish(purchase, finishTransaction);
      if (outcome.finished) unfinishedRef.current.delete(txId);
      if (outcome.finished && outcome.status !== "rejected") {
        const price = productsRef.current.find((p) => p.id === productId)?.price;
        logPurchaseDone(txId, { product: productId, ...(price != null && { price }) });
      }

      if (productId === TRIP_PRODUCT_ID && (outcome.status === "granted" || outcome.status === "rejected")) {
        tripAnswered(buyerUid, txId);
      }
      if (outcome.status === "granted") {
        setError(null);
        noteGrant(purchase, buyerUid);
        // A trip is a consumable: its count from before the grant is a second charge waiting, on
        // screen and in the copy saved to the phone. So it goes now, and the gate says loading while
        // the fresh check runs. Premium and the bundle keep theirs till then: StoreKit won't sell them twice.
        if (productId === TRIP_PRODUCT_ID) forgetOwned(buyerUid);
        // Await the answer before clearing purchasing: screens show the pending banner while
        // it's set, and clearing it first flashed the locked paywall back until the answer landed.
        const answered = await refreshOwned(buyerUid);
        if (!answered) forgetOwned(buyerUid);
        stopWaiting(productId);
        // After stopWaiting: the pending banner would hide it. Not once another account is in: it's
        // about the buyer's purchase (and taken back if the account changes later, below).
        if (!answered && auth.currentUser?.uid === buyerUid) {
          setError({ productId, message: UNCHECKED_MESSAGE, forUid: buyerUid });
        }
      } else if (outcome.status === "pending") {
        setError(null);
        setPendingProductId(productId);
        setPurchasingProductId(unlessFor(productId));
        pollForGrant(purchase, buyerUid, tripsBefore);
      } else {
        // Clear the waiting states so the message is actually visible: PurchasePendingBanner
        // outranks the error text while one is set, which spun "Finishing your purchase" forever.
        stopWaiting(productId);
        if (outcome.status === "rejected") {
          setError({ productId, message: finalRejectionMessage(outcome.error) });
          return;
        }
        // No pollForGrant here — register never reached the server, so there's no grant coming,
        // and its refetches flip the entitlement gate's full-screen loader.
        // 400/404 won't fix themselves, so make sure they're seen.
        const e = outcome.error;
        if (e instanceof ApiError && e.status !== 401 && e.status >= 400 && e.status < 500) Sentry.captureException(e);
        setError({ productId, message: PENDING_MESSAGE });
      }
    } catch (e) {
      // Nothing anyone planned for (sign-in's restore failing, say). Nothing more is finished: it's
      // left for the sign-in retry or the next launch, and it mustn't keep showing as under way.
      Sentry.captureException(e);
      stopWaiting(productId);
      setError({ productId, message: PENDING_MESSAGE });
    } finally {
      inFlightTransactionIdsRef.current.delete(txId);
    }
  }

  const { connected, products, requestPurchase, finishTransaction, fetchProducts } = useIAP({
    onPurchaseSuccess: (purchase) => {
      // Ask to Buy's, approved, or any trip: from here the transaction itself is what waits.
      if (purchase.productId === TRIP_PRODUCT_ID) askToBuyRef.current = null;
      void completePurchase(purchase);
    },
    onPurchaseError: (err) => {
      setPurchasingProductId(null);
      // Ask to Buy is still that tap's purchase, delivered once it's approved.
      if (err.code !== ErrorCode.DeferredPayment) tripsAtBuyRef.current = null;
      if (err.code === ErrorCode.UserCancelled) return;
      // Not an error. Said here too: requestBuy's rejection may not come, and told nothing they'd
      // ask again, and a parent could approve two trips.
      if (err.code === ErrorCode.DeferredPayment) {
        if (purchasingProductId) setError({ productId: purchasingProductId, message: APPROVAL_MESSAGE });
        if (purchasingProductId === TRIP_PRODUCT_ID) askToBuyRef.current = uid;
        return;
      }
      // A real store failure used to be stored and never reported, and (off the place page)
      // never rendered either. Report it.
      Sentry.captureMessage(`iap purchase error: ${err.code}`, "error");
      // expo-iap's own words: err.message can name the app's build setup.
      if (purchasingProductId) setError({ productId: purchasingProductId, message: getUserFriendlyErrorMessage(err) });
    },
  });
  // Read when a purchase is finished: the poll that finishes it can start before the store answers.
  const productsRef = useRef(products);
  productsRef.current = products;

  // Asked again a few times if the store can't answer, and once more whenever the app comes back
  // without them.
  useEffect(() => {
    if (!connected) return;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let gone = false;
    const ask = (tries: number) =>
      fetchProducts({ skus: [...PREMIUM_PRODUCT_IDS, TRIP_PRODUCT_ID], type: "in-app" }).catch(() => {
        if (gone || tries >= PRICE_RETRIES) return;
        retry = setTimeout(() => {
          retry = undefined;
          ask(tries + 1);
        }, PRICE_RETRY_MS * 2 ** tries);
      });
    ask(0);
    // Not while a retry is waiting: iOS says "active" after any system sheet, and that retry's
    // chain would be cut short.
    const back = AppState.addEventListener("change", (state) => {
      if (state !== "active" || productsRef.current.length > 0 || retry) return;
      ask(PRICE_RETRIES);
    });
    return () => {
      gone = true;
      clearTimeout(retry);
      back.remove();
    };
  }, [connected, fetchProducts]);

  // StoreKit delivers an unfinished purchase again only at the next launch, but someone told to
  // sign in with another account has just done it. Register what's still unfinished for them now.
  // A count from a Buy tap, or a message about the last account's purchase, isn't this one's.
  useEffect(() => {
    tripsAtBuyRef.current = null;
    setError((current) => (current?.forUid && current.forUid !== uid ? null : current));
    if (lastGrantUidRef.current !== null && lastGrantUidRef.current !== uid) {
      lastGrantUidRef.current = null;
      setLastGrant(null);
    }
    // R17: the last account's answers, and its Ask to Buy, aren't this one's: its trips wait till the
    // retry below is answered.
    answeredTripsRef.current.clear();
    askToBuyRef.current = null;
    if (uid) unfinishedRef.current.forEach((purchase) => void completePurchase(purchase));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  // A fresh answer for the account: "went through" has shown, and "taking longer" has once the
  // product is in it.
  useEffect(
    () =>
      queryClient.getQueryCache().subscribe((event) => {
        if (event.type !== "updated" || event.action.type !== "success") return;
        const owned = event.query.state.data as Entitlements | undefined;
        setError((current) =>
          current?.forUid &&
          event.query.queryHash === hashKey(entitlementsKey(current.forUid)) &&
          (current.message === UNCHECKED_MESSAGE || !!owned?.entitlements?.some((e) => e.productId === current.productId))
            ? null
            : current,
        );
      }),
    [queryClient],
  );

  const value = useMemo<PurchaseContextValue>(
    () => ({
      connected,
      prices: Object.fromEntries(products.map((p) => [p.id, p.displayPrice])),
      purchasingProductId,
      pendingProductId,
      error: error && { productId: error.productId, message: error.message },
      lastGrant,
      requestBuy: (productId: string) => {
        // What's bought is given to an account (server-side, synced across devices), so a guest
        // has to sign in first.
        if (!uid) {
          Alert.alert("Sign In to Unlock", "Sign in or create an account so your purchase is saved to it.", [
            { text: "Not Now", style: "cancel" },
            { text: "Sign In", onPress: () => router.push("/(auth)/login") },
          ]);
          return;
        }
        // R17: each trip waiting is registered again, shown as under way (one already being registered
        // is left to that); with none, Ask to Buy's says so again. No second purchase either way.
        if (productId === TRIP_PRODUCT_ID) {
          const waiting = [...unfinishedRef.current].filter(
            ([txId, p]) => p.productId === TRIP_PRODUCT_ID && !answeredTripsRef.current.has(txId),
          );
          if (waiting.length) {
            setError(null);
            setPurchasingProductId(productId);
            waiting.forEach(([, p]) => void completePurchase(p));
            return;
          }
          if (askToBuyRef.current === uid) return setError({ productId, message: APPROVAL_MESSAGE });
        }
        logEvent("purchase_started", { product: productId });
        if (productId === TRIP_PRODUCT_ID) tripsAtBuyRef.current = cachedTrips(uid);
        setError(null);
        setPurchasingProductId(productId);
        deriveAppAccountToken(uid)
          .then((appAccountToken) =>
            requestPurchase({ request: { apple: { sku: productId, appAccountToken } }, type: "in-app" }),
          )
          .catch((e) => {
            // Some rejections (not connected, Android — this request only sets `apple`, etc.) never
            // reach onPurchaseError, so clear state here or the button stays disabled forever.
            setPurchasingProductId(null);
            // Nothing was bought, so the count isn't for anything. Ask to Buy's is: it's delivered later.
            if (e?.code !== ErrorCode.DeferredPayment) tripsAtBuyRef.current = null;
            // expo-iap rejects for every failed purchase as well as firing onPurchaseError, and a
            // dismissed StoreKit sheet counts as one. That is not an error: say nothing.
            if (e?.code === ErrorCode.UserCancelled) return;
            // Ask to Buy: it's delivered once a parent approves it. Told to try again, they'd be
            // asked to approve, and pay for, a second trip.
            if (e?.code === ErrorCode.DeferredPayment) {
              setError({ productId, message: APPROVAL_MESSAGE });
              if (productId === TRIP_PRODUCT_ID) askToBuyRef.current = uid;
              return;
            }
            Sentry.captureException(e, { tags: { iap_error_code: String(e?.code) } });
            setError({ productId, message: "Couldn’t start the purchase. Try again." });
          });
      },
      restore: async () => {
        // A purchase made on the website needs no StoreKit: what the account owns is asked for even when the store
        // can't be (no Apple ID, a StoreKit error), and the restore still fails (final review M2, R65).
        const purchases = await getAvailablePurchases().catch((e: unknown) => {
          const ownerUid = auth.currentUser?.uid;
          if (ownerUid) void refreshOwned(ownerUid);
          throw e;
        });
        let restored = 0;
        let failed = 0;
        let mismatch = false;
        // One bad purchase mustn't stop the rest restoring: registerAndFinish never throws.
        for (const purchase of purchases) {
          // Being registered by a purchase or its poll right now: left to that, and not a failure.
          if (inFlightTransactionIdsRef.current.has(transactionIdOf(purchase))) continue;
          // Whose it is: the account signed in when it's registered, not when it's answered.
          const registeredFor = auth.currentUser?.uid ?? null;
          const outcome = await registerAndFinish(purchase, finishTransaction);
          if (outcome.finished) unfinishedRef.current.delete(transactionIdOf(purchase));
          if (purchase.productId === TRIP_PRODUCT_ID && (outcome.status === "granted" || outcome.status === "rejected")) {
            tripAnswered(registeredFor, transactionIdOf(purchase));
          }
          if (outcome.status === "granted") {
            restored += 1;
            noteGrant(purchase, registeredFor);
          } else if (outcome.status === "rejected") mismatch ||= outcome.error.status === 403;
          else if (!outcome.finished) failed += 1;
          if (outcome.status === "failed") Sentry.captureException(outcome.error);
          // A trip's old count goes now, as at a purchase, with a check so the gate says loading
          // till the one below replaces it.
          const tripUid = outcome.status === "granted" && purchase.productId === TRIP_PRODUCT_ID && auth.currentUser?.uid;
          if (tripUid) {
            forgetOwned(tripUid);
            void refreshOwned(tripUid);
          }
        }
        // Only waited for if something came back: with no signal, that wait lasts until there's some.
        // Something did come back, so without a fresh answer the old one is wrong (forgetOwned).
        const ownerUid = auth.currentUser?.uid;
        if (ownerUid) {
          const refreshed = refreshOwned(ownerUid);
          if (restored > 0 && !(await refreshed)) forgetOwned(ownerUid);
        }
        return { restored, mismatch, failed };
      },
    }),
    [connected, products, purchasingProductId, pendingProductId, error, lastGrant, uid, requestPurchase, finishTransaction, queryClient],
  );

  return <PurchaseContext.Provider value={value}>{children}</PurchaseContext.Provider>;
}

export function usePurchaseContext(): PurchaseContextValue {
  const ctx = useContext(PurchaseContext);
  if (!ctx) throw new Error("usePurchaseContext must be used within PurchaseProvider");
  return ctx;
}
