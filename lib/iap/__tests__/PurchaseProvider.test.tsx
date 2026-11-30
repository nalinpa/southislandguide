// The purchase code, ported from rotorua-guide and grown to three products. M1 to M5 are the money rules: a trip is a
// consumable, so finishing one too soon loses it for good (StoreKit never delivers it again, Restore can't find it).
jest.mock("expo-iap", () => ({
  useIAP: jest.fn(),
  getAvailablePurchases: jest.fn(),
  getUserFriendlyErrorMessage: jest.fn(() => "Store service error. Please try again later."),
  ErrorCode: { UserCancelled: "user-cancelled", DeferredPayment: "deferred-payment" },
}));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("expo-updates", () => ({ channel: null }));
jest.mock("@sentry/react-native", () => ({ captureException: jest.fn(), captureMessage: jest.fn() }));
jest.mock("@/lib/api", () => ({ client: { entitlements: { list: jest.fn(), register: jest.fn() } } }));
jest.mock("@/lib/firebase", () => ({ auth: { currentUser: null, authStateReady: jest.fn() } }));
jest.mock("@/lib/hooksBag", () => ({ QUERY_KEY_PREFIX: ["southislandguide"] }));
jest.mock("@/lib/providers/SessionProvider", () => ({ useSession: jest.fn() }));
jest.mock("../deriveAppAccountToken", () => ({ deriveAppAccountToken: jest.fn() }));

import React from "react";
import { Alert } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { logEvent as fbLogEvent } from "@react-native-firebase/analytics";
import { renderHook, act, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider, notifyManager, onlineManager } from "@tanstack/react-query";
import { ApiError } from "@blacksands/client";
import { useEntitlements } from "@blacksands/hooks";
import { useIAP, getAvailablePurchases } from "expo-iap";
import { router } from "expo-router";
import * as Sentry from "@sentry/react-native";

import { client } from "@/lib/api";
import { PREMIUM_PRODUCT_ID, TRIP_PREMIUM_PRODUCT_ID, TRIP_PRODUCT_ID } from "@/lib/constants/commerce";
import { auth } from "@/lib/firebase";
import { useSession } from "@/lib/providers/SessionProvider";
import { PurchaseProvider, usePurchaseContext, UID_MISMATCH_MESSAGE } from "@/lib/iap/PurchaseProvider";
import { deriveAppAccountToken } from "@/lib/iap/deriveAppAccountToken";

// react-query batches observer updates via a real setTimeout by default, which fires
// outside of any act() and can leak into the next test's render. Make it synchronous for tests.
notifyManager.setScheduler((cb) => cb());

const mockUseIAP = useIAP as jest.Mock;
const mockGetAvailablePurchases = getAvailablePurchases as jest.Mock;
const mockRegister = client.entitlements!.register as jest.Mock;
const mockList = client.entitlements!.list as jest.Mock;
const mockUseSession = useSession as jest.Mock;
const mockAuth = auth as unknown as {
  currentUser: { uid: string; getIdToken: jest.Mock } | null;
  authStateReady: jest.Mock;
};

const GRANTED = { granted: true };
const PENDING = { granted: false, pending: true };
const NON_CONSUMABLES = [PREMIUM_PRODUCT_ID, TRIP_PREMIUM_PRODUCT_ID];
const ALL = [...NON_CONSUMABLES, TRIP_PRODUCT_ID];

const purchase = (transactionId: string, productId = PREMIUM_PRODUCT_ID) => ({ id: transactionId, transactionId, productId });
const trip = purchase("tx-trip", TRIP_PRODUCT_ID);
const owns = (productIds: string[], paidTrips?: number) => ({
  entitlements: productIds.map((productId) => ({ productId, purchaseId: "p", grantedAt: "2026-11-30" })),
  paidTrips,
});
const entitlementsKey = (uid: string) => ["southislandguide", "entitlements", uid];

const finishTransaction = jest.fn();
const requestPurchase = jest.fn();
const fetchProducts = jest.fn();
const store = (over: object = {}) =>
  mockUseIAP.mockReturnValue({ connected: true, products: [], requestPurchase, finishTransaction, fetchProducts, ...over });

const account = (uid: string) => ({ uid, getIdToken: jest.fn().mockResolvedValue("fresh") });
function signedInAs(uid: string | null) {
  mockAuth.currentUser = uid ? account(uid) : null;
  mockUseSession.mockReturnValue({ session: uid ? { status: "authed", uid } : { status: "guest" } });
}

let queryClient: QueryClient;
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={queryClient}>
    <PurchaseProvider>{children}</PurchaseProvider>
  </QueryClientProvider>
);

// The purchase context, on a screen that also reads what the account owns through the package's own hook, as every
// gated screen does: the poll and the refresh have to work on the key that hook keeps it under.
const mount = async () => {
  const view = await renderHook(
    () => {
      const { session } = useSession();
      useEntitlements(
        client,
        { appId: "southislandguide", queryKeyPrefix: ["southislandguide"], storage: AsyncStorage },
        session.status === "authed" ? session.uid : null,
      );
      return usePurchaseContext();
    },
    { wrapper },
  );
  await act(async () => {});
  return view;
};

// Delivers a purchase the way StoreKit does, and lets what it sets off settle.
async function deliver(p: ReturnType<typeof purchase>) {
  const { onPurchaseSuccess } = mockUseIAP.mock.calls.at(-1)![0];
  await act(async () => {
    onPurchaseSuccess(p);
  });
}

// What the account owns, as the phone's copy now has it and as the server answers from now on.
async function accountOwns(uid: string, answer: ReturnType<typeof owns>) {
  mockList.mockResolvedValue(answer);
  await act(async () => void queryClient.setQueryData(entitlementsKey(uid), answer));
}

const pollOnce = () => act(async () => void (await jest.advanceTimersByTimeAsync(2000)));
const events = () => (fbLogEvent as jest.Mock).mock.calls.map(([, name, params]) => [name, params]);

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  finishTransaction.mockResolvedValue(undefined);
  requestPurchase.mockResolvedValue(null);
  fetchProducts.mockResolvedValue(undefined);
  mockRegister.mockReset();
  mockList.mockResolvedValue(owns([], 0));
  mockAuth.authStateReady.mockResolvedValue(undefined);
  (deriveAppAccountToken as jest.Mock).mockResolvedValue("token");
  store();
  signedInAs("user-1");
});

afterEach(() => {
  jest.useRealTimers();
  onlineManager.setOnline(true);
});

describe("completing a purchase", () => {
  it("the trip is finished as a consumable; premium and the bundle are not", async () => {
    mockRegister.mockResolvedValue(GRANTED);
    const { result } = await mount();

    for (const [i, productId] of ALL.entries()) {
      const p = purchase(`tx-${i}`, productId);
      await deliver(p);
      expect(finishTransaction).toHaveBeenLastCalledWith({ purchase: p, isConsumable: productId === TRIP_PRODUCT_ID });
    }

    expect(finishTransaction).toHaveBeenCalledTimes(3);
    expect(result.current.error).toBeNull();
  });

  it("shows what was bought before the purchase stops showing as under way", async () => {
    mockRegister.mockResolvedValue(GRANTED);
    const { result } = await mount();
    await act(async () => result.current.requestBuy(PREMIUM_PRODUCT_ID));
    let refreshed!: (answer: object) => void;
    mockList.mockReturnValue(new Promise((resolve) => (refreshed = resolve)));

    await deliver(purchase("tx-1"));
    expect(result.current.purchasingProductId).toBe(PREMIUM_PRODUCT_ID);

    await act(async () => refreshed(owns([PREMIUM_PRODUCT_ID], 0)));
    expect(result.current.purchasingProductId).toBeNull();
  });

  it("on 401 force-refreshes the token and retries register once", async () => {
    mockRegister.mockRejectedValueOnce(new ApiError(401, "unauthorized")).mockResolvedValueOnce(GRANTED);
    await mount();

    await deliver(purchase("tx-1"));

    expect(finishTransaction).toHaveBeenCalledTimes(1);
    expect(mockAuth.currentUser!.getIdToken).toHaveBeenCalledWith(true);
    expect(mockRegister).toHaveBeenCalledTimes(2);
  });

  // An unfinished purchase comes back at the next launch; a finished one never does.
  describe.each(ALL)("%s is left unfinished", (productId) => {
    async function expectLeft() {
      const { result } = await mount();
      await act(async () => result.current.requestBuy(productId));
      await deliver(purchase("tx-1", productId));

      expect(result.current.error).toEqual({ productId, message: expect.stringMatching(/pending/) });
      expect(result.current.purchasingProductId).toBeNull();
      expect(result.current.pendingProductId).toBeNull();
      expect(finishTransaction).not.toHaveBeenCalled();
    }

    it("when register still returns 401 after a refresh", async () => {
      mockRegister.mockRejectedValue(new ApiError(401, "unauthorized"));
      await expectLeft();
      expect(mockRegister).toHaveBeenCalledTimes(2);
    });

    it("when the token refresh fails (offline)", async () => {
      mockRegister.mockRejectedValue(new ApiError(401, "unauthorized"));
      mockAuth.currentUser!.getIdToken.mockRejectedValue(new Error("auth/network-request-failed"));
      await expectLeft();
    });

    it.each([
      ["400", new ApiError(400, "invalid_body")],
      ["404", new ApiError(404, "unknown_app")],
      ["5xx", new ApiError(503, "unavailable")],
      ["a network error", new TypeError("Network request failed")],
    ])("on %s", async (_label, err) => {
      mockRegister.mockRejectedValue(err);
      await expectLeft();
    });

    // @blacksands/client answers undefined for a 200 that isn't JSON: a hotel's Wi-Fi sign-in page, say.
    it("on a 200 that says nothing", async () => {
      mockRegister.mockResolvedValue(undefined);
      await expectLeft();
    });
  });

  it("reports the failures a retry won't fix, and not a dropped connection", async () => {
    mockRegister.mockRejectedValueOnce(new TypeError("Network request failed"));
    mockRegister.mockRejectedValueOnce(new ApiError(404, "unknown_app"));
    await mount();

    await deliver(purchase("tx-1"));
    expect(Sentry.captureException).not.toHaveBeenCalled();

    await deliver(purchase("tx-2"));
    expect(Sentry.captureException).toHaveBeenCalledWith(expect.objectContaining({ status: 404 }));
  });

  // The server has granted it, so it has to show: told it failed, they'd pay again. StoreKit delivers it again at
  // the next launch, and it's finished then.
  it("unlocks what was granted even if finishing fails", async () => {
    mockRegister.mockResolvedValue(GRANTED);
    finishTransaction.mockRejectedValue(new Error("StoreKit unavailable"));
    const { result } = await mount();
    const reads = mockList.mock.calls.length;

    await deliver(trip);

    expect(result.current.error).toBeNull();
    expect(mockList.mock.calls.length).toBe(reads + 1);
    expect(Sentry.captureException).toHaveBeenCalled();
    expect(events()).toEqual([]);
  });

  // expo-iap can deliver one purchase twice: requestPurchase's answer and its listener.
  it("registers a purchase delivered twice at once only once", async () => {
    mockRegister.mockResolvedValue(GRANTED);
    await mount();
    const { onPurchaseSuccess } = mockUseIAP.mock.calls.at(-1)![0];

    await act(async () => {
      onPurchaseSuccess(trip);
      onPurchaseSuccess(trip);
    });

    expect(mockRegister).toHaveBeenCalledTimes(1);
    expect(finishTransaction).toHaveBeenCalledTimes(1);
  });

  it("doesn't stop another product's purchase from showing as under way", async () => {
    mockRegister.mockResolvedValue(GRANTED);
    const { result } = await mount();
    await act(async () => result.current.requestBuy(PREMIUM_PRODUCT_ID));

    await deliver(trip);

    expect(result.current.purchasingProductId).toBe(PREMIUM_PRODUCT_ID);
  });
});

describe("M1: a trip is finished only when the server says granted", () => {
  beforeEach(() => jest.useFakeTimers());

  it("stays unfinished, and shows as pending, while the server can't check it with Apple", async () => {
    mockRegister.mockResolvedValue(PENDING);
    const { result } = await mount();
    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));

    await deliver(trip);

    expect(finishTransaction).not.toHaveBeenCalled();
    expect(result.current.pendingProductId).toBe(TRIP_PRODUCT_ID);
    expect(result.current.purchasingProductId).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it("buying the trip waits for paidTrips to rise, not for a product key", async () => {
    mockRegister.mockResolvedValueOnce(PENDING).mockResolvedValue(GRANTED);
    const { result } = await mount();
    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
    await deliver(trip);

    mockList.mockResolvedValue(owns([TRIP_PRODUCT_ID], 0));
    await pollOnce();
    expect(result.current.pendingProductId).toBe(TRIP_PRODUCT_ID);
    expect(mockRegister).toHaveBeenCalledTimes(1);

    mockList.mockResolvedValue(owns([], 1));
    await pollOnce();
    expect(mockRegister).toHaveBeenCalledTimes(2);
    expect(mockRegister).toHaveBeenLastCalledWith("tx-trip");
    expect(finishTransaction).toHaveBeenCalledTimes(1);
    expect(finishTransaction).toHaveBeenCalledWith({ purchase: trip, isConsumable: true });
    expect(result.current.pendingProductId).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it("the count alone never finishes it: still pending when registered again", async () => {
    mockRegister.mockResolvedValue(PENDING);
    const { result } = await mount();
    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
    await deliver(trip);

    mockList.mockResolvedValue(owns([], 1));
    await pollOnce();
    expect(mockRegister).toHaveBeenCalledTimes(2);
    expect(finishTransaction).not.toHaveBeenCalled();
    expect(result.current.pendingProductId).toBe(TRIP_PRODUCT_ID);

    // Another rise (that one was someone else's trip), and this time it's granted.
    mockRegister.mockResolvedValue(GRANTED);
    mockList.mockResolvedValue(owns([], 2));
    await pollOnce();
    expect(finishTransaction).toHaveBeenCalledTimes(1);
    expect(result.current.pendingProductId).toBeNull();
  });

  it("the count alone never finishes it: registering again fails", async () => {
    mockRegister.mockResolvedValueOnce(PENDING).mockRejectedValue(new ApiError(503, "unavailable"));
    const { result } = await mount();
    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
    await deliver(trip);

    mockList.mockResolvedValue(owns([], 1));
    await pollOnce();

    expect(mockRegister).toHaveBeenCalledTimes(2);
    expect(finishTransaction).not.toHaveBeenCalled();
    expect(result.current.pendingProductId).toBeNull();
    expect(result.current.error?.message).toMatch(/Reopen the app/);
  });

  // Restore can't find a trip, so the words can't send them there.
  it("gives up after 90 seconds, still unfinished, and says to reopen the app", async () => {
    mockRegister.mockResolvedValue(PENDING);
    const { result } = await mount();
    await deliver(trip);

    for (let i = 0; i < 45; i++) await pollOnce();

    expect(finishTransaction).not.toHaveBeenCalled();
    expect(result.current.pendingProductId).toBeNull();
    expect(result.current.error?.message).toMatch(/Reopen the app/);
    expect(result.current.error?.message).not.toMatch(/Restore/);
  });

  it("polls once for a purchase that's delivered again while it's pending", async () => {
    mockRegister.mockResolvedValue(PENDING);
    await mount();
    await deliver(trip);
    await deliver(trip);
    const reads = mockList.mock.calls.length;

    await pollOnce();

    expect(mockList.mock.calls.length).toBe(reads + 1);
  });

  it("stops checking when the account changes", async () => {
    mockRegister.mockResolvedValue(PENDING);
    const { result, rerender } = await mount();
    await deliver(trip);
    signedInAs(null);
    await rerender({});
    const reads = mockList.mock.calls.length;

    await pollOnce();
    await pollOnce();

    expect(mockList.mock.calls.length).toBe(reads);
    expect(result.current.pendingProductId).toBeNull();
    expect(finishTransaction).not.toHaveBeenCalled();
  });

  // Non-consumable, so Restore finds them again: as Rotorua's.
  describe.each(NON_CONSUMABLES)("%s", (productId) => {
    it("is finished while pending, then waits for its own key, not for a paid trip", async () => {
      mockRegister.mockResolvedValue(PENDING);
      const { result } = await mount();
      const p = purchase("tx-1", productId);
      await deliver(p);
      expect(finishTransaction).toHaveBeenCalledWith({ purchase: p, isConsumable: false });
      expect(result.current.pendingProductId).toBe(productId);

      mockList.mockResolvedValue(owns([], 1));
      await pollOnce();
      expect(result.current.pendingProductId).toBe(productId);

      mockList.mockResolvedValue(owns([productId], 1));
      await pollOnce();
      expect(result.current.pendingProductId).toBeNull();
      expect(finishTransaction).toHaveBeenCalledTimes(1);
      expect(mockRegister).toHaveBeenCalledTimes(1);
    });

    it("gives up after 90 seconds and points to Restore Purchases", async () => {
      mockRegister.mockResolvedValue(PENDING);
      const { result } = await mount();
      await deliver(purchase("tx-1", productId));

      for (let i = 0; i < 45; i++) await pollOnce();

      expect(result.current.pendingProductId).toBeNull();
      expect(result.current.error).toEqual({ productId, message: expect.stringMatching(/Restore Purchases/) });
    });
  });
});

describe("M2: a purchase the server turns down", () => {
  it("names Kiwi Guide and its support address", () => {
    expect(UID_MISMATCH_MESSAGE).toMatch(/another Kiwi Guide account/);
    expect(UID_MISMATCH_MESSAGE).toMatch(/info@blacksandsdigital\.nz/);
  });

  it("403 on a trip shows the message and doesn't finish it", async () => {
    mockRegister.mockRejectedValue(new ApiError(403, "uid_mismatch"));
    const { result } = await mount();
    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));

    await deliver(trip);

    expect(result.current.error).toEqual({ productId: TRIP_PRODUCT_ID, message: UID_MISMATCH_MESSAGE });
    expect(result.current.purchasingProductId).toBeNull();
    expect(finishTransaction).not.toHaveBeenCalled();
  });

  // The message says to, and StoreKit won't deliver it again until the next launch.
  it("signing in with the account that paid gives it the trip, and finishes it", async () => {
    signedInAs("account-b");
    mockRegister.mockRejectedValue(new ApiError(403, "uid_mismatch"));
    const { result, rerender } = await mount();
    await deliver(trip);
    expect(finishTransaction).not.toHaveBeenCalled();

    mockRegister.mockResolvedValue(GRANTED);
    signedInAs(null);
    await rerender({});
    expect(mockRegister).toHaveBeenCalledTimes(1);
    signedInAs("account-a");
    await rerender({});

    await waitFor(() => expect(finishTransaction).toHaveBeenCalledWith({ purchase: trip, isConsumable: true }));
    expect(result.current.error).toBeNull();

    // Finished, so it's not registered for the next account.
    signedInAs("account-b");
    await rerender({});
    expect(mockRegister).toHaveBeenCalledTimes(2);
  });

  it.each(NON_CONSUMABLES)("403 on %s finishes it and shows the message", async (productId) => {
    mockRegister.mockRejectedValue(new ApiError(403, "uid_mismatch"));
    const { result } = await mount();
    const p = purchase("tx-1", productId);

    await deliver(p);

    expect(finishTransaction).toHaveBeenCalledWith({ purchase: p, isConsumable: false });
    expect(result.current.error).toEqual({ productId, message: UID_MISMATCH_MESSAGE });
  });

  it.each(ALL)("409 on %s is final: it's finished, and says it was refunded or used", async (productId) => {
    mockRegister.mockRejectedValue(new ApiError(409, "refunded"));
    const { result } = await mount();
    const p = purchase("tx-1", productId);

    await deliver(p);

    expect(finishTransaction).toHaveBeenCalledWith({ purchase: p, isConsumable: productId === TRIP_PRODUCT_ID });
    expect(result.current.error).toEqual({ productId, message: expect.stringMatching(/refunded or already used/) });
    expect(result.current.error?.message).toMatch(/info@blacksandsdigital\.nz/);
  });

  it("a trip refunded while it was pending is finished by the poll", async () => {
    jest.useFakeTimers();
    mockRegister.mockResolvedValueOnce(PENDING).mockRejectedValue(new ApiError(409, "refunded"));
    const { result } = await mount();
    await deliver(trip);

    mockList.mockResolvedValue(owns([], 1));
    await pollOnce();

    expect(finishTransaction).toHaveBeenCalledWith({ purchase: trip, isConsumable: true });
    expect(result.current.pendingProductId).toBeNull();
    expect(result.current.error?.message).toMatch(/refunded or already used/);
  });
});

describe("M3: Restore follows the same rules", () => {
  async function restore(...purchases: ReturnType<typeof purchase>[]) {
    mockGetAvailablePurchases.mockResolvedValue(purchases);
    const { result } = await mount();
    let outcome;
    await act(async () => {
      outcome = await result.current.restore();
    });
    return outcome;
  }

  it("keeps going after a 403 on the first purchase and reports the mismatch", async () => {
    const first = purchase("tx-1");
    const second = purchase("tx-2", TRIP_PREMIUM_PRODUCT_ID);
    mockRegister.mockImplementation(async (txId: string) => {
      if (txId === "tx-1") throw new ApiError(403, "uid_mismatch");
      return GRANTED;
    });

    expect(await restore(first, second)).toEqual({ restored: 1, mismatch: true, failed: 0 });
    expect(finishTransaction).toHaveBeenCalledWith({ purchase: first, isConsumable: false });
    expect(finishTransaction).toHaveBeenCalledWith({ purchase: second, isConsumable: false });
  });

  it("counts retryable errors as failed and leaves those purchases unfinished", async () => {
    mockRegister.mockRejectedValue(new ApiError(503, "unavailable"));

    expect(await restore(purchase("tx-1"), trip)).toEqual({ restored: 0, mismatch: false, failed: 2 });
    expect(finishTransaction).not.toHaveBeenCalled();
  });

  it("finishes a granted trip as a consumable", async () => {
    mockRegister.mockResolvedValue(GRANTED);

    expect(await restore(trip)).toEqual({ restored: 1, mismatch: false, failed: 0 });
    expect(finishTransaction).toHaveBeenCalledWith({ purchase: trip, isConsumable: true });
  });

  it("leaves a pending trip unfinished, as one to try again; pending premium is finished", async () => {
    const premium = purchase("tx-1");
    mockRegister.mockResolvedValue(PENDING);

    expect(await restore(premium, trip)).toEqual({ restored: 0, mismatch: false, failed: 1 });
    expect(finishTransaction).toHaveBeenCalledTimes(1);
    expect(finishTransaction).toHaveBeenCalledWith({ purchase: premium, isConsumable: false });
  });

  it("leaves another account's trip unfinished", async () => {
    mockRegister.mockRejectedValue(new ApiError(403, "uid_mismatch"));

    expect(await restore(trip)).toEqual({ restored: 0, mismatch: true, failed: 0 });
    expect(finishTransaction).not.toHaveBeenCalled();
  });

  it("finishes a refunded trip", async () => {
    mockRegister.mockRejectedValue(new ApiError(409, "refunded"));

    expect(await restore(trip)).toEqual({ restored: 0, mismatch: false, failed: 0 });
    expect(finishTransaction).toHaveBeenCalledWith({ purchase: trip, isConsumable: true });
  });

  it("refreshes what the account owns", async () => {
    mockRegister.mockResolvedValue(GRANTED);
    await restore(purchase("tx-1"));

    // Once to open the screen, once after the restore.
    expect(mockList).toHaveBeenCalledTimes(2);
  });
});

describe("M4: a purchase delivered when the app opens waits for sign-in", () => {
  it.each(ALL)("an unfinished purchase delivered when the app opens is registered and finished: %s", async (productId) => {
    let restored!: () => void;
    mockAuth.authStateReady.mockReturnValue(new Promise<void>((resolve) => (restored = resolve)));
    mockAuth.currentUser = null;
    mockUseSession.mockReturnValue({ session: { status: "loading" } });
    mockRegister.mockResolvedValue(GRANTED);
    const p = purchase("tx-1", productId);
    await mount();

    await deliver(p);
    expect(mockRegister).not.toHaveBeenCalled();
    expect(finishTransaction).not.toHaveBeenCalled();

    mockAuth.currentUser = account("user-1");
    await act(async () => restored());
    expect(mockRegister).toHaveBeenCalledWith("tx-1");
    expect(finishTransaction).toHaveBeenCalledWith({ purchase: p, isConsumable: productId === TRIP_PRODUCT_ID });
  });

  // The render that delivered it had no account yet: its uid would refresh, and poll, nobody's purchases.
  it("refreshes what the account signed in by then owns", async () => {
    mockUseSession.mockReturnValue({ session: { status: "loading" } });
    queryClient.setQueryData(entitlementsKey("user-1"), owns([], 0));
    mockRegister.mockResolvedValue(GRANTED);
    mockList.mockResolvedValue(owns([], 1));
    await mount();
    expect(mockList).not.toHaveBeenCalled();

    await deliver(trip);

    expect(mockList).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryData(entitlementsKey("user-1"))).toEqual(owns([], 1));
  });

  it("polls what the account signed in by then owns", async () => {
    jest.useFakeTimers();
    let restored!: () => void;
    mockAuth.authStateReady.mockReturnValue(new Promise<void>((resolve) => (restored = resolve)));
    mockAuth.currentUser = null;
    mockUseSession.mockReturnValue({ session: { status: "loading" } });
    let answer!: (value: object) => void;
    mockRegister.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const { rerender } = await mount();
    await deliver(trip);

    // Sign-in comes back, and the screens hear of it while the purchase is being registered: once, not twice.
    mockAuth.currentUser = account("user-1");
    await act(async () => restored());
    signedInAs("user-1");
    await rerender({});
    await act(async () => answer(PENDING));
    expect(mockRegister).toHaveBeenCalledTimes(1);

    mockRegister.mockResolvedValue(GRANTED);
    mockList.mockResolvedValue(owns([], 1));
    await pollOnce();
    expect(finishTransaction).toHaveBeenCalledWith({ purchase: trip, isConsumable: true });
  });

  it("with nobody signed in, nothing is registered or finished until someone signs in", async () => {
    signedInAs(null);
    mockRegister.mockResolvedValue(GRANTED);
    const { result, rerender } = await mount();

    await deliver(trip);
    expect(mockRegister).not.toHaveBeenCalled();
    expect(finishTransaction).not.toHaveBeenCalled();
    expect(result.current.error).toEqual({ productId: TRIP_PRODUCT_ID, message: expect.stringMatching(/^Sign in/) });

    signedInAs("user-1");
    await rerender({});
    await waitFor(() => expect(finishTransaction).toHaveBeenCalledWith({ purchase: trip, isConsumable: true }));
    expect(result.current.error).toBeNull();
  });
});

// A check already on its way may have been asked before the grant. While there's no answer yet React Query keeps that
// one, and counts what it says as fresh for five minutes: someone who's just paid is offered the same thing again.
describe("a purchase shows even if a check was already on its way", () => {
  // Every check waits for its answer here. The account's first one is on its way, so nothing is known yet.
  async function firstCheckOnItsWay() {
    const answers: ((answer: object) => void)[] = [];
    mockList.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
    const view = await mount();
    expect(answers).toHaveLength(1);
    const answer = (i: number, value: object) => act(async () => answers[i](value));
    return { ...view, answers, answer };
  }
  const known = (uid = "user-1") => queryClient.getQueryData(entitlementsKey(uid));
  const nothing = owns([], 0);
  const bought = (productId: string) =>
    owns(productId === TRIP_PRODUCT_ID ? [] : [productId], productId === PREMIUM_PRODUCT_ID ? 0 : 1);

  it.each(ALL)("%s: asks again after the grant, and stays under way until that's answered", async (productId) => {
    mockRegister.mockResolvedValue(GRANTED);
    const { result, answers, answer } = await firstCheckOnItsWay();
    await act(async () => result.current.requestBuy(productId));

    await deliver(purchase("tx-1", productId));
    expect(answers).toHaveLength(2);

    // From before the grant: it isn't used, and the purchase is still under way.
    await answer(0, nothing);
    expect(known()).toBeUndefined();
    expect(result.current.purchasingProductId).toBe(productId);

    await answer(1, bought(productId));
    expect(known()).toEqual(bought(productId));
    expect(result.current.purchasingProductId).toBeNull();
  });

  it("stays under way while that check is tried again, and stops when it has failed", async () => {
    jest.useFakeTimers();
    mockRegister.mockResolvedValue(GRANTED);
    const { result } = await mount();
    await act(async () => result.current.requestBuy(PREMIUM_PRODUCT_ID));
    mockList.mockRejectedValue(new Error("commerce is down"));

    await deliver(purchase("tx-1"));
    expect(result.current.purchasingProductId).toBe(PREMIUM_PRODUCT_ID);

    await act(async () => void (await jest.advanceTimersByTimeAsync(10_000)));
    expect(result.current.purchasingProductId).toBeNull();
    // The old answer stays, due another look.
    expect(queryClient.getQueryState(entitlementsKey("user-1"))).toMatchObject({ data: nothing, isInvalidated: true });
  });

  it("stays under way with no signal, until there's some and it's answered", async () => {
    mockRegister.mockImplementation(async () => {
      onlineManager.setOnline(false);
      return GRANTED;
    });
    const { result } = await mount();
    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
    mockList.mockResolvedValue(bought(TRIP_PRODUCT_ID));

    await deliver(trip);
    expect(result.current.purchasingProductId).toBe(TRIP_PRODUCT_ID);
    expect(known()).toEqual(nothing);

    await act(async () => onlineManager.setOnline(true));
    await waitFor(() => expect(result.current.purchasingProductId).toBeNull());
    expect(known()).toEqual(bought(TRIP_PRODUCT_ID));
  });

  // The second grant replaces the first one's check. The first purchase waits for that one, not for the one dropped.
  it("with two granted together, waits for an answer from after both", async () => {
    mockRegister.mockResolvedValue(GRANTED);
    const { result, answers, answer } = await firstCheckOnItsWay();
    await act(async () => result.current.requestBuy(PREMIUM_PRODUCT_ID));
    await deliver(purchase("tx-1"));
    await deliver(trip);
    expect(answers).toHaveLength(3);

    await answer(1, owns([PREMIUM_PRODUCT_ID], 0));
    expect(result.current.purchasingProductId).toBe(PREMIUM_PRODUCT_ID);
    expect(known()).toBeUndefined();

    await answer(2, owns([PREMIUM_PRODUCT_ID], 1));
    expect(result.current.purchasingProductId).toBeNull();
    expect(known()).toEqual(owns([PREMIUM_PRODUCT_ID], 1));
  });

  it("doesn't save another account's answer as the buyer's, if the account changes first", async () => {
    mockRegister.mockImplementation(async () => {
      mockAuth.currentUser = account("user-2");
      return GRANTED;
    });
    const { result } = await mount();
    const reads = mockList.mock.calls.length;
    mockList.mockResolvedValue(owns([TRIP_PREMIUM_PRODUCT_ID], 3));

    await deliver(purchase("tx-1"));

    expect(mockList.mock.calls.length).toBe(reads);
    expect(queryClient.getQueryState(entitlementsKey("user-1"))).toMatchObject({ data: nothing, isInvalidated: true });
    expect(known("user-2")).toBeUndefined();
    expect(result.current.purchasingProductId).toBeNull();
  });

  it.each(NON_CONSUMABLES)("the poll asks again too: %s", async (productId) => {
    jest.useFakeTimers();
    mockRegister.mockResolvedValue(PENDING);
    const { result, answers, answer } = await firstCheckOnItsWay();
    await deliver(purchase("tx-1", productId));

    await pollOnce();
    expect(answers).toHaveLength(2);
    await answer(0, nothing);
    expect(known()).toBeUndefined();
    expect(result.current.pendingProductId).toBe(productId);

    await answer(1, bought(productId));
    expect(result.current.pendingProductId).toBeNull();
  });

  it("the poll asks again too, for a trip, and once more after it's granted", async () => {
    jest.useFakeTimers();
    mockRegister.mockResolvedValueOnce(PENDING).mockResolvedValue(GRANTED);
    const { result, answers, answer } = await firstCheckOnItsWay();
    await deliver(trip);

    await pollOnce();
    expect(answers).toHaveLength(2);
    await answer(0, nothing);
    expect(mockRegister).toHaveBeenCalledTimes(1);

    await answer(1, bought(TRIP_PRODUCT_ID));
    expect(finishTransaction).toHaveBeenCalledTimes(1);
    expect(answers).toHaveLength(3);
    expect(result.current.pendingProductId).toBe(TRIP_PRODUCT_ID);

    await answer(2, bought(TRIP_PRODUCT_ID));
    expect(result.current.pendingProductId).toBeNull();
  });

  it("Restore asks again too, and finishes once that's answered", async () => {
    mockRegister.mockResolvedValue(GRANTED);
    mockGetAvailablePurchases.mockResolvedValue([purchase("tx-1")]);
    const { result, answers, answer } = await firstCheckOnItsWay();
    let outcome: object | undefined;
    await act(async () => void result.current.restore().then((value) => (outcome = value)));
    expect(answers).toHaveLength(2);

    await answer(0, nothing);
    expect(outcome).toBeUndefined();
    expect(known()).toBeUndefined();

    await answer(1, bought(PREMIUM_PRODUCT_ID));
    expect(outcome).toEqual({ restored: 1, mismatch: false, failed: 0 });
    expect(known()).toEqual(bought(PREMIUM_PRODUCT_ID));
  });

  // It can't register anything either, so there's nothing new to wait for: it has to say it failed.
  it("Restore doesn't wait for signal when nothing came back", async () => {
    mockRegister.mockRejectedValue(new TypeError("Network request failed"));
    mockGetAvailablePurchases.mockResolvedValue([purchase("tx-1")]);
    const { result } = await mount();
    onlineManager.setOnline(false);
    let outcome: object | undefined;

    await act(async () => void result.current.restore().then((value) => (outcome = value)));

    expect(outcome).toEqual({ restored: 0, mismatch: false, failed: 1 });
  });
});

describe("M5: what the trip's poll compares against", () => {
  beforeEach(() => jest.useFakeTimers());

  it("for a trip bought now, the count when Buy was tapped", async () => {
    mockRegister.mockResolvedValueOnce(PENDING).mockResolvedValue(GRANTED);
    const { result } = await mount();
    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));

    // Apple tells the server first: the count is up before the phone hears about the purchase.
    await accountOwns("user-1", owns([], 1));
    await deliver(trip);
    await pollOnce();

    expect(mockRegister).toHaveBeenCalledTimes(2);
    expect(finishTransaction).toHaveBeenCalledTimes(1);
  });

  it("for one delivered at launch, the count just before it's registered", async () => {
    mockRegister.mockResolvedValueOnce(PENDING).mockResolvedValue(GRANTED);
    const { result } = await mount();
    await accountOwns("user-1", owns([], 1));
    await deliver(trip);

    await pollOnce();
    expect(mockRegister).toHaveBeenCalledTimes(1);
    expect(result.current.pendingProductId).toBe(TRIP_PRODUCT_ID);

    mockList.mockResolvedValue(owns([], 2));
    await pollOnce();
    expect(mockRegister).toHaveBeenCalledTimes(2);
    expect(finishTransaction).toHaveBeenCalledTimes(1);
  });

  it("a missing count is 0", async () => {
    mockList.mockResolvedValue(owns([]));
    mockRegister.mockResolvedValueOnce(PENDING).mockResolvedValue(GRANTED);
    const { result } = await mount();
    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
    await deliver(trip);

    await pollOnce();
    expect(mockRegister).toHaveBeenCalledTimes(1);

    mockList.mockResolvedValue(owns([], 1));
    await pollOnce();
    expect(finishTransaction).toHaveBeenCalledTimes(1);
  });

  it("doesn't reuse one purchase's count for the next", async () => {
    mockRegister.mockResolvedValue(GRANTED);
    const { result } = await mount();
    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
    await accountOwns("user-1", owns([], 1));
    await deliver(trip);

    mockRegister.mockReset();
    mockRegister.mockResolvedValue(PENDING);
    await deliver(purchase("tx-other", TRIP_PRODUCT_ID));
    await pollOnce();

    expect(mockRegister).toHaveBeenCalledTimes(1);
  });
});

describe("buying", () => {
  it("sends the product with the account's token", async () => {
    const { result } = await mount();

    await act(async () => result.current.requestBuy(TRIP_PREMIUM_PRODUCT_ID));

    expect(deriveAppAccountToken).toHaveBeenCalledWith("user-1");
    expect(requestPurchase).toHaveBeenCalledWith({
      request: { apple: { sku: TRIP_PREMIUM_PRODUCT_ID, appAccountToken: "token" } },
      type: "in-app",
    });
    expect(result.current.purchasingProductId).toBe(TRIP_PREMIUM_PRODUCT_ID);
  });

  it("asks a guest to sign in first, and buys nothing", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    signedInAs(null);
    const { result } = await mount();

    await act(async () => result.current.requestBuy(PREMIUM_PRODUCT_ID));

    expect(requestPurchase).not.toHaveBeenCalled();
    expect(result.current.purchasingProductId).toBeNull();
    alert.mock.calls[0][2]!.find((button) => button.text === "Sign In")!.onPress!();
    expect(router.push).toHaveBeenCalledWith("/(auth)/login");
    alert.mockRestore();
  });

  // expo-iap rejects requestPurchase with an error carrying the store's code.
  async function buyRejectingWith(code: string) {
    requestPurchase.mockRejectedValue(Object.assign(new Error("Failed to request purchase"), { code }));
    const { result } = await mount();
    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
    expect(result.current.purchasingProductId).toBeNull();
    return result;
  }

  it("stays quiet when the rejection is a cancelled purchase sheet", async () => {
    const result = await buyRejectingWith("user-cancelled");

    expect(result.current.error).toBeNull();
    expect(Sentry.captureException).not.toHaveBeenCalled();
  });

  it("reports any other rejection with its code and shows the retry message", async () => {
    const result = await buyRejectingWith("sku-not-found");

    expect(result.current.error).toEqual({
      productId: TRIP_PRODUCT_ID,
      message: "Couldn't start purchase. Please try again.",
    });
    expect(Sentry.captureException).toHaveBeenCalledWith(expect.any(Error), { tags: { iap_error_code: "sku-not-found" } });
  });

  // Ask to Buy: a parent has it to approve. Told to try again, they'd buy the trip twice.
  it("says a purchase is waiting for approval, never to try again", async () => {
    const result = await buyRejectingWith("deferred-payment");

    expect(result.current.error?.message).toMatch(/approve/);
    expect(result.current.error?.message).not.toMatch(/try again/i);
    expect(Sentry.captureException).not.toHaveBeenCalled();
  });

  describe("the store's error event", () => {
    async function storeError(code: string) {
      requestPurchase.mockReturnValue(new Promise(() => {}));
      const { result } = await mount();
      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
      const { onPurchaseError } = mockUseIAP.mock.calls.at(-1)![0];
      await act(async () => onPurchaseError({ code, message: "missing StoreKit configuration for com.example" }));
      expect(result.current.purchasingProductId).toBeNull();
      return result;
    }

    // expo-iap's own words for the code: the message can name the app's build setup.
    it("is reported, and shown in words meant for customers", async () => {
      const result = await storeError("service-error");

      expect(result.current.error).toEqual({
        productId: TRIP_PRODUCT_ID,
        message: "Store service error. Please try again later.",
      });
      expect(Sentry.captureMessage).toHaveBeenCalledWith("iap purchase error: service-error", "error");
    });

    it.each(["user-cancelled", "deferred-payment"])("isn't an error for %s", async (code) => {
      const result = await storeError(code);

      expect(result.current.error).toBeNull();
      expect(Sentry.captureMessage).not.toHaveBeenCalled();
    });
  });
});

describe("prices", () => {
  const products = [
    { id: PREMIUM_PRODUCT_ID, displayPrice: "NZ$34.99", price: 34.99 },
    { id: TRIP_PREMIUM_PRODUCT_ID, displayPrice: "¥2,200", price: 2200 },
    { id: TRIP_PRODUCT_ID, displayPrice: "14,99 €", price: 14.99 },
  ];

  it("prices come from the store, by product", async () => {
    store({ products });
    const { result } = await mount();

    expect(fetchProducts).toHaveBeenCalledWith({ skus: expect.arrayContaining(ALL), type: "in-app" });
    expect(fetchProducts.mock.calls[0][0].skus).toHaveLength(3);
    expect(result.current.prices).toEqual({
      [PREMIUM_PRODUCT_ID]: "NZ$34.99",
      [TRIP_PREMIUM_PRODUCT_ID]: "¥2,200",
      [TRIP_PRODUCT_ID]: "14,99 €",
    });
  });

  it("there are none when the store can't be asked", async () => {
    fetchProducts.mockRejectedValue(new Error("query-product"));
    const { result } = await mount();

    expect(result.current.prices).toEqual({});
  });

  it("waits for the store to connect", async () => {
    store({ connected: false });
    await mount();

    expect(fetchProducts).not.toHaveBeenCalled();
  });
});

describe("events", () => {
  const products = [{ id: TRIP_PRODUCT_ID, displayPrice: "$15.00", price: 15 }];

  it("purchase_started names the product, once someone signed in taps Buy", async () => {
    const { result } = await mount();
    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));

    expect(events()).toEqual([["purchase_started", { product: TRIP_PRODUCT_ID }]]);
  });

  it("purchase_started isn't logged for a guest", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    signedInAs(null);
    const { result } = await mount();
    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));

    expect(events()).toEqual([]);
    alert.mockRestore();
  });

  it("purchase_done has the product and the store's number, and no ids", async () => {
    store({ products });
    mockRegister.mockResolvedValue(GRANTED);
    await mount();

    await deliver(trip);

    await waitFor(() => expect(events()).toEqual([["purchase_done", { product: TRIP_PRODUCT_ID, price: 15 }]]));
  });

  it("purchase_done leaves the price out when it isn't known", async () => {
    mockRegister.mockResolvedValue(GRANTED);
    await mount();

    await deliver(trip);

    await waitFor(() => expect(events()).toEqual([["purchase_done", { product: TRIP_PRODUCT_ID }]]));
  });

  it("purchase_done is logged once for a transaction, however often it's delivered", async () => {
    mockRegister.mockResolvedValue(GRANTED);
    const first = await mount();
    await deliver(purchase("tx-1"));
    await deliver(purchase("tx-1"));
    // Apple gives back the first transaction when someone buys again what they own, so a later launch counts too.
    await first.unmount();
    await mount();
    await deliver(purchase("tx-1"));
    await deliver(purchase("tx-2"));

    await waitFor(() => expect(events()).toHaveLength(2));
    await act(async () => {});
    expect(mockRegister).toHaveBeenCalledTimes(4);
    expect(events()).toHaveLength(2);
  });

  it("a pending trip logs purchase_done only when it's finished, with a price that came in since", async () => {
    jest.useFakeTimers();
    mockRegister.mockResolvedValueOnce(PENDING).mockResolvedValue(GRANTED);
    const { rerender } = await mount();
    await deliver(trip);
    expect(events()).toEqual([]);

    store({ products });
    await rerender({});
    mockList.mockResolvedValue(owns([], 1));
    await pollOnce();

    expect(events()).toEqual([["purchase_done", { product: TRIP_PRODUCT_ID, price: 15 }]]);
  });

  it("premium logs it when it's finished, pending or not", async () => {
    mockRegister.mockResolvedValue(PENDING);
    await mount();

    await deliver(purchase("tx-1"));

    await waitFor(() => expect(events()).toEqual([["purchase_done", { product: PREMIUM_PRODUCT_ID }]]));
  });

  it.each([403, 409])("a purchase turned down with %i isn't a sale", async (status) => {
    mockRegister.mockRejectedValue(new ApiError(status, "no"));
    await mount();

    await deliver(purchase("tx-1"));
    await act(async () => {});

    expect(finishTransaction).toHaveBeenCalled();
    expect(events()).toEqual([]);
  });

  it("Restore logs nothing", async () => {
    mockRegister.mockResolvedValue(GRANTED);
    mockGetAvailablePurchases.mockResolvedValue([purchase("tx-1"), trip]);
    const { result } = await mount();

    await act(async () => void (await result.current.restore()));
    await act(async () => {});

    expect(finishTransaction).toHaveBeenCalledTimes(2);
    expect(events()).toEqual([]);
  });
});
