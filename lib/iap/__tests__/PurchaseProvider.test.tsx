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
jest.mock("@/lib/hooksBag", () => ({
  QUERY_KEY_PREFIX: ["southislandguide"],
  // For the real gate (R14): the package's own hook, on the stand-in client.
  hooksBag: {
    useEntitlements: (uid: string | null) =>
      require("@blacksands/hooks").useEntitlements(
        require("@/lib/api").client,
        { appId: "southislandguide", queryKeyPrefix: ["southislandguide"] },
        uid,
      ),
    useLocations: () => ({ locations: [] }),
  },
}));
jest.mock("@/lib/providers/SessionProvider", () => ({ useSession: jest.fn() }));
// For the app's own save settings (AppProviders): its storage, with its own tests (savedCache.test.tsx), is handed
// over as it is.
jest.mock("@tanstack/query-async-storage-persister", () => ({ createAsyncStoragePersister: (options: unknown) => options }));
jest.mock("@react-native-community/netinfo", () => ({
  __esModule: true,
  default: { addEventListener: jest.fn(() => () => {}), fetch: jest.fn() },
}));
jest.mock("@/lib/hooks/useItineraries", () => ({ registerTripWrites: jest.fn() }));
jest.mock("../deriveAppAccountToken", () => ({ deriveAppAccountToken: jest.fn() }));

import React from "react";
import { Alert, AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { logEvent as fbLogEvent } from "@react-native-firebase/analytics";
import { render, renderHook, act, waitFor } from "@testing-library/react-native";
import {
  QueryClient,
  QueryClientProvider,
  dehydrate,
  hydrate,
  notifyManager,
  onlineManager,
  type DehydrateOptions,
} from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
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
import { useEntitlementGate } from "@/lib/hooks/useEntitlementGate";
import { persistOptions } from "@/lib/providers/AppProviders";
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

// What the app saves on the phone, with its own settings (AppProviders).
const appSave = persistOptions as unknown as {
  dehydrateOptions?: DehydrateOptions;
  persister: { serialize?: (saved: object) => string };
};
const savedOnPhone = (client: QueryClient) =>
  JSON.parse(
    (appSave.persister.serialize ?? JSON.stringify)({
      timestamp: Date.now(),
      buster: "",
      clientState: dehydrate(client, appSave.dehydrateOptions),
    }),
  ).clientState;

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

  // Anything nobody planned for: it mustn't be left showing as under way, or be finished.
  it("an unexpected failure leaves it unfinished, says it's pending, and is reported", async () => {
    const broken = new Error("auth/internal-error");
    mockAuth.authStateReady.mockRejectedValue(broken);
    const { result } = await mount();
    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));

    await deliver(trip);

    expect(result.current.purchasingProductId).toBeNull();
    expect(result.current.error).toEqual({ productId: TRIP_PRODUCT_ID, message: expect.stringMatching(/pending/) });
    expect(Sentry.captureException).toHaveBeenCalledWith(broken);
    expect(mockRegister).not.toHaveBeenCalled();
    expect(finishTransaction).not.toHaveBeenCalled();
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
    expect(result.current.error?.message).toMatch(/reopen the app/);
  });

  // Restore can't find a trip, so the words can't send them there.
  it("gives up after 90 seconds, still unfinished, and says to reopen the app", async () => {
    mockRegister.mockResolvedValue(PENDING);
    const { result } = await mount();
    await deliver(trip);

    for (let i = 0; i < 45; i++) await pollOnce();

    expect(finishTransaction).not.toHaveBeenCalled();
    expect(result.current.pendingProductId).toBeNull();
    expect(result.current.error?.message).toMatch(/reopen the app/);
    expect(result.current.error?.message).not.toMatch(/Restore/);
  });

  // The count rises for something else (another trip landed) and the server still says pending: the poll asks about
  // this transaction once for that rise, then waits for another, and still gives up at its limit.
  it("gives up at its limit even when the count rises for something else, with a bounded number of registers", async () => {
    mockRegister.mockResolvedValue(PENDING);
    const { result } = await mount();
    await deliver(trip);

    mockList.mockResolvedValue(owns([], 1));
    for (let i = 0; i < 60; i++) await pollOnce();

    expect(mockRegister).toHaveBeenCalledTimes(2);
    expect(finishTransaction).not.toHaveBeenCalled();
    expect(result.current.pendingProductId).toBeNull();
    expect(result.current.error?.message).toMatch(/reopen the app/);
  });

  // The last check's answer comes back once another account is in: "reopen the app" is about the last account's trip.
  it("doesn't say a trip is pending to an account that signed in during the last check", async () => {
    mockRegister.mockResolvedValue(PENDING);
    const { result } = await mount();
    await deliver(trip);
    for (let i = 0; i < 44; i++) await pollOnce();
    mockList.mockImplementation(async () => {
      mockAuth.currentUser = account("user-2");
      return owns([], 0);
    });

    await pollOnce();

    expect(result.current.pendingProductId).toBeNull();
    expect(result.current.error).toBeNull();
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

    // The last check's answer comes back once another account is in: the message is about the last account's purchase.
    it("doesn't say 'taking longer' to an account that signed in during the last check", async () => {
      mockRegister.mockResolvedValue(PENDING);
      const { result } = await mount();
      await deliver(purchase("tx-1", productId));
      for (let i = 0; i < 44; i++) await pollOnce();
      mockList.mockImplementation(async () => {
        mockAuth.currentUser = account("user-2");
        return owns([], 0);
      });

      await pollOnce();

      expect(result.current.pendingProductId).toBeNull();
      expect(result.current.error).toBeNull();
    });

    it.each(["a check shows it owned", "another account signs in"])(
      "the 'taking longer' message goes once it's no longer true: %s",
      async (how) => {
        mockRegister.mockResolvedValue(PENDING);
        const { result, rerender } = await mount();
        await deliver(purchase("tx-1", productId));
        for (let i = 0; i < 45; i++) await pollOnce();
        expect(result.current.error?.message).toMatch(/taking a while/);
        const check = () => act(async () => void (await queryClient.refetchQueries({ queryKey: entitlementsKey("user-1") })));

        if (how === "a check shows it owned") {
          // Not yet owned: it stays.
          await check();
          expect(result.current.error?.message).toMatch(/taking a while/);
          mockList.mockResolvedValue(owns([productId], 0));
          await check();
        } else {
          signedInAs("user-2");
          await rerender({});
        }

        expect(result.current.error).toBeNull();
      },
    );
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
    expect(result.current.error).toEqual({ productId, message: expect.stringMatching(/refunded or has already been used/) });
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
    expect(result.current.error?.message).toMatch(/refunded or has already been used/);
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

  // The purchase screen is registering it right now: Restore leaves it to that, and it hasn't failed.
  it("skips a purchase that's being registered, and doesn't count it as failed", async () => {
    let answer!: (value: object) => void;
    mockRegister.mockReturnValueOnce(new Promise((resolve) => (answer = resolve))).mockResolvedValue(GRANTED);
    mockGetAvailablePurchases.mockResolvedValue([trip]);
    const { result } = await mount();
    await deliver(trip);
    let outcome;

    await act(async () => {
      outcome = await result.current.restore();
    });

    expect(outcome).toEqual({ restored: 0, mismatch: false, failed: 0 });
    expect(mockRegister).toHaveBeenCalledTimes(1);
    await act(async () => answer(GRANTED));
    expect(finishTransaction).toHaveBeenCalledTimes(1);
  });

  it("refreshes what the account owns", async () => {
    mockRegister.mockResolvedValue(GRANTED);
    await restore(purchase("tx-1"));

    // Once to open the screen, once after the restore.
    expect(mockList).toHaveBeenCalledTimes(2);
  });

  // Final review M2: a purchase made on the website needs no StoreKit, so it's asked for even when the store can't be
  // (no Apple ID, a StoreKit error). The restore still fails, as it did.
  it("refreshes what the account owns even when the store can't be asked", async () => {
    mockGetAvailablePurchases.mockRejectedValue(new Error("StoreKit unavailable"));
    const { result } = await mount();

    await act(async () => {
      await expect(result.current.restore()).rejects.toThrow("StoreKit unavailable");
    });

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
    // A trip's old count went at the grant (R15).
    expect(known()).toBeUndefined();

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
    // Granted, so the buyer's answer from before is wrong, and there's no fresh one (R14). Not kept on the phone either.
    expect(known()).toBeUndefined();
    expect(known("user-2")).toBeUndefined();
    expect(savedOnPhone(queryClient).queries).toEqual([]);
    expect(result.current.purchasingProductId).toBeNull();
    // "Went through" is about the buyer's purchase: not said to whoever is in now.
    expect(result.current.error).toBeNull();
  });

  // Checked when the answer comes, not only before asking: it may have gone out for the buyer and come back once
  // another account is in.
  it("doesn't keep an answer that comes back after the account changed", async () => {
    mockRegister.mockResolvedValue(GRANTED);
    const { result, answers, answer } = await firstCheckOnItsWay();
    await answer(0, nothing);
    await act(async () => result.current.requestBuy(PREMIUM_PRODUCT_ID));
    await deliver(purchase("tx-1"));
    expect(answers).toHaveLength(2);
    // Every answer put under the buyer's key, even for a moment: the phone's saver could keep it.
    const written: unknown[] = [];
    const stopWatching = queryClient.getQueryCache().subscribe((event) => {
      const buyers = JSON.stringify(event.query.queryKey) === JSON.stringify(entitlementsKey("user-1"));
      if (buyers && event.type === "updated" && event.action.type === "success") written.push(event.query.state.data);
    });

    mockAuth.currentUser = account("user-2");
    await answer(1, owns([TRIP_PREMIUM_PRODUCT_ID], 3));
    stopWatching();

    expect(written).toEqual([]);
    expect(known()).toBeUndefined();
    expect(known("user-2")).toBeUndefined();
    expect(result.current.purchasingProductId).toBeNull();
  });

  // Tried again after a failure: by then the next try would be another account's.
  // A screen that reads the gate puts its own query function back on the query when it re-renders: a retry must still
  // be the refresh's own, which checks the account (G5).
  it("doesn't ask again for the buyer once another account is in, between tries", async () => {
    jest.useFakeTimers();
    mockRegister.mockResolvedValue(GRANTED);
    const { result, rerender } = await mount();
    const reads = mockList.mock.calls.length;
    mockList.mockRejectedValueOnce(new Error("commerce is down")).mockResolvedValue(owns([TRIP_PREMIUM_PRODUCT_ID], 3));
    await act(async () => result.current.requestBuy(PREMIUM_PRODUCT_ID));
    await deliver(purchase("tx-1"));
    expect(mockList.mock.calls.length).toBe(reads + 1);
    await rerender({});

    mockAuth.currentUser = account("user-2");
    await act(async () => void (await jest.advanceTimersByTimeAsync(10_000)));

    expect(mockList.mock.calls.length).toBe(reads + 1);
    expect(known()).toBeUndefined();
    expect(result.current.purchasingProductId).toBeNull();
  });

  // fetchQuery treats an unset retry as none, and the app's client sets none, so there the refresh's own retry: false
  // changes nothing today. It pins that a refresh's fetch never retries inside itself, where a screen's function could
  // run, even with a client whose default is to retry (as this one's is).
  it("doesn't ask again for the buyer once another account is in, even with a client that retries by default", async () => {
    jest.useFakeTimers();
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: 3, gcTime: Infinity } } });
    mockRegister.mockResolvedValue(GRANTED);
    const { result, rerender } = await mount();
    const reads = mockList.mock.calls.length;
    mockList.mockRejectedValueOnce(new Error("commerce is down")).mockResolvedValue(owns([TRIP_PREMIUM_PRODUCT_ID], 3));
    await act(async () => result.current.requestBuy(PREMIUM_PRODUCT_ID));
    await deliver(purchase("tx-1"));
    await rerender({});

    mockAuth.currentUser = account("user-2");
    await act(async () => void (await jest.advanceTimersByTimeAsync(10_000)));

    expect(mockList.mock.calls.length).toBe(reads + 1);
    expect(known()).toBeUndefined();
  });

  // With no signal the refresh waits before its first try, and a screen re-rendering meanwhile puts its own function on
  // the query: once signal is back that one runs, with whoever is signed in by then. Whatever ran, the buyer's key is
  // left empty if the account changed, and the new account's own answer isn't touched (G5).
  it("a refresh held up by no signal, with another account in when it's back, leaves the buyer's key empty", async () => {
    mockRegister.mockImplementation(async () => {
      onlineManager.setOnline(false);
      return GRANTED;
    });
    const view = await mount();
    await act(async () => view.result.current.requestBuy(PREMIUM_PRODUCT_ID));
    await deliver(purchase("tx-1"));
    expect(view.result.current.purchasingProductId).toBe(PREMIUM_PRODUCT_ID);
    await view.rerender({});

    const theirs = owns([TRIP_PREMIUM_PRODUCT_ID], 3);
    await act(async () => void queryClient.setQueryData(entitlementsKey("user-2"), theirs));
    mockList.mockResolvedValue(theirs);
    signedInAs("user-2");
    await view.rerender({});
    await act(async () => onlineManager.setOnline(true));
    await waitFor(() => expect(view.result.current.purchasingProductId).toBeNull());

    expect(known()).toBeUndefined();
    expect(known("user-2")).toEqual(theirs);
  });

  // The poll's own check doesn't empty anything after a no-answer, as a grant's caller does: the refresh has to.
  it("the poll's check, held up by no signal, with another account in when it's back, leaves the buyer's key empty", async () => {
    jest.useFakeTimers();
    mockRegister.mockResolvedValue(PENDING);
    const view = await mount();
    await deliver(purchase("tx-1"));
    await act(async () => onlineManager.setOnline(false));
    await pollOnce();
    await view.rerender({});

    const theirs = owns([TRIP_PREMIUM_PRODUCT_ID], 3);
    await act(async () => void queryClient.setQueryData(entitlementsKey("user-2"), theirs));
    mockList.mockResolvedValue(theirs);
    signedInAs("user-2");
    await view.rerender({});
    await act(async () => onlineManager.setOnline(true));
    await act(async () => {});

    expect(known()).toBeUndefined();
    expect(known("user-2")).toEqual(theirs);
  });

  // The same account, nothing changed: as many tries as before, with the same waits, and the answer kept.
  it("tries four times in all, waiting 1, 2 and 4 seconds, and keeps the answer that comes", async () => {
    jest.useFakeTimers();
    mockRegister.mockResolvedValue(GRANTED);
    const { result } = await mount();
    const reads = mockList.mock.calls.length;
    const down = new Error("commerce is down");
    mockList.mockRejectedValueOnce(down).mockRejectedValueOnce(down).mockRejectedValueOnce(down).mockResolvedValue(owns([PREMIUM_PRODUCT_ID], 0));
    await act(async () => result.current.requestBuy(PREMIUM_PRODUCT_ID));
    await deliver(purchase("tx-1"));
    const asked = () => mockList.mock.calls.length - reads;
    const wait = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
    expect(asked()).toBe(1);

    await wait(999);
    expect(asked()).toBe(1);
    await wait(1);
    expect(asked()).toBe(2);
    await wait(1_999);
    expect(asked()).toBe(2);
    await wait(1);
    expect(asked()).toBe(3);
    expect(result.current.purchasingProductId).toBe(PREMIUM_PRODUCT_ID);
    await wait(3_999);
    expect(asked()).toBe(3);
    await wait(1);

    expect(asked()).toBe(4);
    expect(known()).toEqual(owns([PREMIUM_PRODUCT_ID], 0));
    expect(result.current.purchasingProductId).toBeNull();
    expect(result.current.error).toBeNull();
  });

  // A screen's check for the buyer, asked before the grant, lands after another account is in: dropped all the same,
  // or it puts the count from before the purchase back.
  it.each(ALL)("an older check can't put the buyer's old answer back once another account is in: %s", async (productId) => {
    mockRegister.mockImplementation(async () => {
      mockAuth.currentUser = account("user-2");
      return GRANTED;
    });
    const { answers, answer } = await firstCheckOnItsWay();

    await deliver(purchase("tx-1", productId));
    await answer(0, owns([], 1));

    expect(answers).toHaveLength(1);
    expect(known()).toBeUndefined();
    // Nothing follows it on this path, so it isn't left marked as on its way.
    expect(queryClient.getQueryState(entitlementsKey("user-1"))?.fetchStatus).toBe("idle");
  });

  // With no signal a check is paused, and its own account check never runs: that mustn't leave the buyer's answer from
  // before, or the purchase under way, until there's signal.
  it.each(ALL)("with another account in and no signal, the buyer's answer goes at once and nothing is under way: %s", async (productId) => {
    mockRegister.mockImplementation(async () => {
      mockAuth.currentUser = account("user-2");
      onlineManager.setOnline(false);
      return GRANTED;
    });
    const { result } = await mount();
    expect(known()).toEqual(nothing);
    await act(async () => result.current.requestBuy(productId));

    await deliver(purchase("tx-1", productId));

    expect(known()).toBeUndefined();
    expect(queryClient.getQueryState(entitlementsKey("user-1"))?.status).toBe("pending");
    expect(result.current.purchasingProductId).toBeNull();
    expect(result.current.pendingProductId).toBeNull();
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

// Once the server has said granted, the answer from before is known to be wrong. If no fresh answer can be had, the
// account has none: the gate says it can't check, which offers no purchase. Shown as it was, a trip just paid for (a
// consumable, already finished) could be bought again.
describe("R14: after a grant, the answer from before it never shows as known", () => {
  const nothing = owns([], 0);
  const known = (client = queryClient) => client.getQueryData(entitlementsKey("user-1"));
  const checksFail = () => mockList.mockRejectedValue(new Error("commerce is down"));
  // Long enough for a check and all its tries.
  const outlast = () => act(async () => void (await jest.advanceTimersByTimeAsync(10_000)));
  beforeEach(() => jest.useFakeTimers());

  // The purchase context beside the real gate, as a screen has them.
  async function mountWithGate(client = queryClient) {
    const view = await renderHook(
      () => {
        const { session } = useSession();
        const gate = useEntitlementGate(session.status === "authed" ? session.uid : null);
        return { ...usePurchaseContext(), gate };
      },
      {
        wrapper: ({ children }: { children: React.ReactNode }) => (
          <QueryClientProvider client={client}>
            <PurchaseProvider>{children}</PurchaseProvider>
          </QueryClientProvider>
        ),
      },
    );
    await act(async () => {});
    return view;
  }

  // What the app has of that at the next launch.
  function reopened(client: QueryClient) {
    const next = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    hydrate(next, savedOnPhone(client));
    return next;
  }

  async function grantedThenNoAnswer(productId = TRIP_PRODUCT_ID) {
    mockRegister.mockResolvedValue(GRANTED);
    const view = await mountWithGate();
    expect(known()).toEqual(nothing);
    expect(view.result.current.gate).toMatchObject({ unknown: false, premium: false, paidTrips: 0 });
    await act(async () => view.result.current.requestBuy(productId));
    checksFail();

    await deliver(purchase("tx-1", productId));
    expect(view.result.current.purchasingProductId).toBe(productId);
    await outlast();
    return view;
  }

  it.each(ALL)("%s: no answer after the grant is unknown, with a message, finished once, nothing under way", async (productId) => {
    const { result } = await grantedThenNoAnswer(productId);

    expect(known()).toBeUndefined();
    expect(result.current.gate).toMatchObject({ unknown: true, loading: false });
    expect(result.current.error).toEqual({ productId, message: expect.stringMatching(/went through/) });
    expect(result.current.error!.message).not.toMatch(/full guide|website/i);
    expect(result.current.purchasingProductId).toBeNull();
    expect(result.current.pendingProductId).toBeNull();
    expect(finishTransaction).toHaveBeenCalledTimes(1);
  });

  // The Trips tab, say: it reads the gate and not the purchase, so it only hears of a change to the answer itself.
  it("a screen that shows only the gate hears of it", async () => {
    mockRegister.mockResolvedValue(GRANTED);
    const seen: { unknown?: boolean; paidTrips?: number } = {};
    const buying: { buy?: (productId: string) => void } = {};
    function GateOnly() {
      const { session } = useSession();
      const gate = useEntitlementGate(session.status === "authed" ? session.uid : null);
      seen.unknown = gate.unknown;
      seen.paidTrips = gate.paidTrips;
      return null;
    }
    function BuyButton() {
      buying.buy = usePurchaseContext().requestBuy;
      return null;
    }
    await render(
      <QueryClientProvider client={queryClient}>
        <PurchaseProvider>
          <GateOnly />
          <BuyButton />
        </PurchaseProvider>
      </QueryClientProvider>,
    );
    await act(async () => {});
    expect(seen).toEqual({ unknown: false, paidTrips: 0 });
    await act(async () => buying.buy!(TRIP_PRODUCT_ID));
    checksFail();

    await deliver(trip);
    await outlast();

    expect(seen.unknown).toBe(true);
  });

  it("is still unknown after the phone saves the cache and the app opens again", async () => {
    await grantedThenNoAnswer();
    const next = reopened(queryClient);
    expect(known(next)).toBeUndefined();

    const { result } = await mountWithGate(next);
    await outlast();

    expect(result.current.gate).toMatchObject({ unknown: true, loading: false });
  });

  it.each(["Try Again", "signal back"])("shows the new count once a check works: %s", async (how) => {
    const { result } = await grantedThenNoAnswer();
    mockList.mockResolvedValue(owns([], 1));

    if (how === "Try Again") await act(async () => result.current.gate.recheck());
    else {
      await act(async () => onlineManager.setOnline(false));
      await act(async () => onlineManager.setOnline(true));
    }

    await waitFor(() => expect(result.current.gate.unknown).toBe(false));
    expect(result.current.gate.paidTrips).toBe(1);
  });

  it.each(["Try Again", "another account signs in"])("the message goes once it's no longer true: %s", async (how) => {
    const { result, rerender } = await grantedThenNoAnswer();
    expect(result.current.error?.message).toMatch(/went through/);
    mockList.mockResolvedValue(owns([], 1));

    if (how === "Try Again") await act(async () => result.current.gate.recheck());
    else {
      signedInAs("user-2");
      await rerender({});
    }

    await waitFor(() => expect(result.current.error).toBeNull());
  });

  it("Restore that brought something back, with no answer after it, leaves it unknown too", async () => {
    mockRegister.mockResolvedValue(GRANTED);
    mockGetAvailablePurchases.mockResolvedValue([purchase("tx-1")]);
    const { result } = await mountWithGate();
    checksFail();
    let outcome: object | undefined;

    await act(async () => void result.current.restore().then((value) => (outcome = value)));
    await outlast();

    expect(outcome).toEqual({ restored: 1, mismatch: false, failed: 0 });
    expect(known()).toBeUndefined();
    expect(result.current.gate.unknown).toBe(true);
  });

  // A trip is a consumable: its count from before the purchase is a second charge waiting. So it goes the moment the
  // trip is granted, and the gate says loading until the fresh answer is in. Premium and the bundle keep theirs on
  // screen until then, as before: StoreKit won't sell them twice.
  describe("R15: a granted trip's old answer goes at the grant", () => {
    // From here on, every check waits for its answer.
    function asking() {
      const answers: ((answer: object) => void)[] = [];
      mockList.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
      return answers;
    }

    it("a trip granted, its fresh check not yet answered: no answer shown or saved, and the gate says loading", async () => {
      mockRegister.mockResolvedValue(GRANTED);
      const { result } = await mountWithGate();
      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
      const answers = asking();

      await deliver(trip);

      expect(answers).toHaveLength(1);
      expect(known()).toBeUndefined();
      expect(result.current.gate).toMatchObject({ loading: true, unknown: false });
      expect(result.current.purchasingProductId).toBe(TRIP_PRODUCT_ID);
      // What the phone would keep if the app closed now.
      expect(savedOnPhone(queryClient).queries.map((q: { queryKey: unknown }) => q.queryKey)).not.toContainEqual(entitlementsKey("user-1"));
      expect(known(reopened(queryClient))).toBeUndefined();

      await act(async () => answers[0](owns([], 1)));
      expect(result.current.gate).toMatchObject({ loading: false, unknown: false, paidTrips: 1 });
      expect(result.current.purchasingProductId).toBeNull();
    });

    // A screen's check that began with an answer on the phone is on its way when the trip is granted: it's dropped
    // without putting that answer back (the cancel doesn't revert), so the count from before doesn't return (H3).
    it("a trip granted while a check that began with an answer is on its way: the answer stays empty, loading", async () => {
      mockRegister.mockResolvedValue(GRANTED);
      const { result } = await mountWithGate();
      expect(known()).toEqual(nothing);
      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
      const answers = asking();
      await act(async () => void queryClient.refetchQueries({ queryKey: entitlementsKey("user-1") }));
      expect(answers).toHaveLength(1);

      await deliver(trip);

      expect(answers).toHaveLength(2);
      expect(known()).toBeUndefined();
      expect(result.current.gate).toMatchObject({ loading: true, unknown: false });
    });

    // Tried again after a failure, it's still the same check running: loading, not "can't check", while it waits.
    it("a trip granted, its fresh check failing and tried again: loading between tries too", async () => {
      mockRegister.mockResolvedValue(GRANTED);
      const { result } = await mountWithGate();
      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
      checksFail();

      await deliver(trip);
      expect(result.current.gate).toMatchObject({ loading: true, unknown: false });
      await act(async () => void (await jest.advanceTimersByTimeAsync(500)));
      expect(result.current.gate).toMatchObject({ loading: true, unknown: false });
      await act(async () => void (await jest.advanceTimersByTimeAsync(2_000)));
      expect(result.current.gate).toMatchObject({ loading: true, unknown: false });
      expect(result.current.purchasingProductId).toBe(TRIP_PRODUCT_ID);
    });

    it("a trip granted, its fresh check failing: loading, then unknown with the message, as R14", async () => {
      mockRegister.mockResolvedValue(GRANTED);
      const { result } = await mountWithGate();
      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
      const answers = asking();

      await deliver(trip);
      expect(result.current.gate).toMatchObject({ loading: true, unknown: false });

      checksFail();
      await act(async () => answers[0](Promise.reject(new Error("commerce is down"))));
      await outlast();

      expect(known()).toBeUndefined();
      expect(result.current.gate).toMatchObject({ loading: false, unknown: true });
      expect(result.current.purchasingProductId).toBeNull();
      expect(result.current.error).toEqual({ productId: TRIP_PRODUCT_ID, message: expect.stringMatching(/went through/) });
    });

    it.each(NON_CONSUMABLES)("%s granted, its fresh check not yet answered: the old answer stays, as before", async (productId) => {
      mockRegister.mockResolvedValue(GRANTED);
      const { result } = await mountWithGate();
      await act(async () => result.current.requestBuy(productId));
      const answers = asking();

      await deliver(purchase("tx-1", productId));

      expect(answers).toHaveLength(1);
      expect(known()).toEqual(nothing);
      expect(result.current.gate).toMatchObject({ loading: false, unknown: false, premium: false });
      expect(result.current.purchasingProductId).toBe(productId);

      await act(async () => answers[0](owns([productId], productId === TRIP_PREMIUM_PRODUCT_ID ? 1 : 0)));
      expect(result.current.gate).toMatchObject({ loading: false, premium: true });
      expect(result.current.purchasingProductId).toBeNull();
    });

    it("a trip granted on the poll's second register goes at once too", async () => {
      mockRegister.mockResolvedValueOnce(PENDING).mockResolvedValue(GRANTED);
      const { result } = await mountWithGate();
      await deliver(trip);
      const answers = asking();

      await pollOnce();
      await act(async () => answers[0](owns([], 1)));

      expect(mockRegister).toHaveBeenCalledTimes(2);
      expect(answers).toHaveLength(2);
      expect(known()).toBeUndefined();
      expect(result.current.gate).toMatchObject({ loading: true, unknown: false });
      expect(result.current.pendingProductId).toBe(TRIP_PRODUCT_ID);

      await act(async () => answers[1](owns([], 1)));
      expect(result.current.gate).toMatchObject({ loading: false, paidTrips: 1 });
      expect(result.current.pendingProductId).toBeNull();
    });

    it("a trip granted by Restore goes at once too, and Restore answers after the fresh check", async () => {
      mockRegister.mockResolvedValue(GRANTED);
      mockGetAvailablePurchases.mockResolvedValue([trip]);
      const { result } = await mountWithGate();
      const answers = asking();
      let outcome: object | undefined;

      await act(async () => void result.current.restore().then((value) => (outcome = value)));

      expect(answers.length).toBeGreaterThan(0);
      expect(known()).toBeUndefined();
      expect(result.current.gate).toMatchObject({ loading: true, unknown: false });
      expect(outcome).toBeUndefined();

      await act(async () => answers.forEach((answer) => answer(owns([], 1))));
      expect(outcome).toEqual({ restored: 1, mismatch: false, failed: 0 });
      expect(result.current.gate).toMatchObject({ loading: false, paidTrips: 1 });
    });

    it("a trip granted by Restore with more still to register: loading meanwhile, not unknown", async () => {
      let registerPremium: (outcome: object) => void = () => {};
      mockRegister.mockResolvedValueOnce(GRANTED).mockImplementationOnce(() => new Promise((resolve) => (registerPremium = resolve)));
      mockGetAvailablePurchases.mockResolvedValue([trip, purchase("tx-2", PREMIUM_PRODUCT_ID)]);
      const { result } = await mountWithGate();
      const answers = asking();

      await act(async () => void result.current.restore());

      expect(mockRegister).toHaveBeenCalledTimes(2);
      expect(known()).toBeUndefined();
      expect(result.current.gate).toMatchObject({ loading: true, unknown: false });

      await act(async () => registerPremium(GRANTED));
      await act(async () => answers.forEach((answer) => answer(owns([PREMIUM_PRODUCT_ID], 1))));
      expect(result.current.gate).toMatchObject({ loading: false, premium: true, paidTrips: 1 });
    });

    it.each(NON_CONSUMABLES)("%s granted by Restore, its check not yet answered: the old answer stays, as before", async (productId) => {
      mockRegister.mockResolvedValue(GRANTED);
      mockGetAvailablePurchases.mockResolvedValue([purchase("tx-1", productId)]);
      const { result } = await mountWithGate();
      const answers = asking();

      await act(async () => void result.current.restore());

      expect(answers).toHaveLength(1);
      expect(known()).toEqual(nothing);
      expect(result.current.gate).toMatchObject({ loading: false, unknown: false, premium: false });
    });
  });

  // An ordinary failed check isn't after a grant: the last answer is still the best there is (R13).
  it("a check that fails with nothing granted keeps the last answer", async () => {
    mockRegister.mockResolvedValue(PENDING);
    const { result } = await mountWithGate();
    checksFail();

    await deliver(purchase("tx-1"));
    await act(async () => void (await jest.advanceTimersByTimeAsync(12_000)));

    expect(known()).toEqual(nothing);
    expect(result.current.gate).toMatchObject({ unknown: false, premium: false });
    expect(result.current.pendingProductId).toBe(PREMIUM_PRODUCT_ID);
  });

  // Nothing came back, so nothing is known to be wrong: the last answer is still the best there is.
  it("Restore with nothing restored and a failed check keeps the last answer", async () => {
    mockRegister.mockRejectedValue(new ApiError(503, "unavailable"));
    mockGetAvailablePurchases.mockResolvedValue([purchase("tx-1")]);
    const { result } = await mountWithGate();
    checksFail();
    let outcome: object | undefined;

    await act(async () => void result.current.restore().then((value) => (outcome = value)));
    await outlast();

    expect(outcome).toEqual({ restored: 0, mismatch: false, failed: 1 });
    expect(known()).toEqual(nothing);
    expect(result.current.gate).toMatchObject({ unknown: false, premium: false });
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

  // The count at a Buy tap is for the trip that tap buys. Kept past it, the next trip delivered is compared against a
  // count from before something else changed it.
  it.each(["the sheet is dismissed", "the store says it was cancelled", "it can't start", "the account changes"])(
    "a Buy tap's count isn't used for a later trip once %s",
    async (how) => {
      mockRegister.mockResolvedValueOnce(PENDING).mockResolvedValue(GRANTED);
      const rejectWith = (code: string) =>
        requestPurchase.mockRejectedValue(Object.assign(new Error("Failed to request purchase"), { code }));
      if (how === "the sheet is dismissed") rejectWith("user-cancelled");
      else if (how === "it can't start") rejectWith("sku-not-found");
      else if (how === "the store says it was cancelled") requestPurchase.mockReturnValue(new Promise(() => {}));
      const { result, rerender } = await mount();
      await accountOwns("user-1", owns([], 1));
      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
      if (how === "the store says it was cancelled") {
        const { onPurchaseError } = mockUseIAP.mock.calls.at(-1)![0];
        await act(async () => onPurchaseError({ code: "user-cancelled", message: "" }));
      }
      const buyer = how === "the account changes" ? "user-2" : "user-1";
      if (buyer === "user-2") {
        mockList.mockResolvedValue(owns([], 2));
        signedInAs(buyer);
        await rerender({});
      }

      // When a trip is delivered later the count is 2 (one bought since, or the other account's), and it stays 2.
      await accountOwns(buyer, owns([], 2));
      await deliver(purchase("tx-later", TRIP_PRODUCT_ID));
      await pollOnce();

      expect(mockRegister).toHaveBeenCalledTimes(1);
    },
  );

  // Ask to Buy is still that tap's purchase: once a parent approves, Apple tells the server first, as for any trip.
  it("Ask to Buy keeps the tap's count for when it's approved", async () => {
    mockRegister.mockResolvedValueOnce(PENDING).mockResolvedValue(GRANTED);
    requestPurchase.mockRejectedValue(Object.assign(new Error("Failed to request purchase"), { code: "deferred-payment" }));
    const { result } = await mount();
    await accountOwns("user-1", owns([], 1));
    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));

    // Approved: the server has it, and the phone's copy already says 2 when the trip is delivered.
    await accountOwns("user-1", owns([], 2));
    await deliver(trip);
    await pollOnce();

    expect(mockRegister).toHaveBeenCalledTimes(2);
    expect(finishTransaction).toHaveBeenCalledTimes(1);
  });
});

// The phone's saved cache comes back as the app opens (AppProviders), and StoreKit can deliver a trip before it's in.
// Read or emptied before then, the count is the wrong one: restoring puts the saved answer back over it.
describe("a trip delivered at launch waits for the saved cache", () => {
  // The app as it opens, with this account's answer saved from the last time. The saved copy is in once `restore`.
  async function opening(saved: object) {
    // Kept for good: a query's garbage-collection timer would keep jest running.
    const lastTime = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
    lastTime.setQueryData(entitlementsKey("user-1"), saved);
    let restore!: () => void;
    const restored = new Promise<void>((resolve) => (restore = resolve));
    const persister = {
      persistClient: jest.fn(),
      removeClient: jest.fn(),
      restoreClient: async () => {
        await restored;
        return { timestamp: Date.now(), buster: "", clientState: dehydrate(lastTime) };
      },
    };
    const view = await renderHook(() => usePurchaseContext(), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <PersistQueryClientProvider client={queryClient} persistOptions={{ persister }}>
          <PurchaseProvider>{children}</PurchaseProvider>
        </PersistQueryClientProvider>
      ),
    });
    return { ...view, restore: () => act(async () => restore()) };
  }
  const known = () => queryClient.getQueryData(entitlementsKey("user-1"));

  it("a granted trip's old count doesn't come back from the saved cache", async () => {
    mockRegister.mockResolvedValue(GRANTED);
    const answers: ((answer: object) => void)[] = [];
    mockList.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
    const { restore } = await opening(owns([], 1));

    await deliver(trip);
    await restore();
    await waitFor(() => expect(answers).toHaveLength(1));

    expect(known()).toBeUndefined();
    await act(async () => answers[0](owns([], 2)));
    expect(known()).toEqual(owns([], 2));
  });

  it("the poll compares against the saved count, not a missing one", async () => {
    jest.useFakeTimers();
    mockRegister.mockResolvedValueOnce(PENDING).mockResolvedValue(GRANTED);
    mockList.mockResolvedValue(owns([], 1));
    const { restore } = await opening(owns([], 1));

    await deliver(trip);
    await restore();
    await pollOnce();

    expect(mockRegister).toHaveBeenCalledTimes(1);
  });
});

// For a screen that has just asked for a purchase: "granted, but the account's answer doesn't show it yet" is not
// "cancelled". Memory only, and nothing in the provider reads it.
describe("lastGrant: the last purchase the server granted in this session", () => {
  const NOW = 1_800_000_000_000;
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
  });
  const grantOf = (productId: string, transactionId: string) => ({ productId, transactionId, at: NOW });

  it("is null until something is granted", async () => {
    const { result } = await mount();

    expect(result.current.lastGrant).toBeNull();
  });

  it.each(ALL)("names a new purchase of %s once the server grants it, with when", async (productId) => {
    mockRegister.mockResolvedValue(GRANTED);
    const { result } = await mount();
    await act(async () => result.current.requestBuy(productId));
    expect(result.current.lastGrant).toBeNull();

    await deliver(purchase("tx-1", productId));

    expect(result.current.lastGrant).toEqual(grantOf(productId, "tx-1"));
  });

  it("names one delivered as the app opens, and keeps it once sign-in is back for the same account", async () => {
    let restored!: () => void;
    mockAuth.authStateReady.mockReturnValue(new Promise<void>((resolve) => (restored = resolve)));
    mockAuth.currentUser = null;
    mockUseSession.mockReturnValue({ session: { status: "loading" } });
    mockRegister.mockResolvedValue(GRANTED);
    const { result, rerender } = await mount();
    await deliver(trip);

    mockAuth.currentUser = account("user-1");
    await act(async () => restored());
    expect(result.current.lastGrant).toEqual(grantOf(TRIP_PRODUCT_ID, "tx-trip"));

    signedInAs("user-1");
    await rerender({});
    expect(result.current.lastGrant).toEqual(grantOf(TRIP_PRODUCT_ID, "tx-trip"));
  });

  it("names a pending trip once the poll's second register is granted, not before", async () => {
    mockRegister.mockResolvedValueOnce(PENDING).mockResolvedValue(GRANTED);
    const { result } = await mount();
    await deliver(trip);
    expect(result.current.lastGrant).toBeNull();

    mockList.mockResolvedValue(owns([], 1));
    await pollOnce();

    expect(mockRegister).toHaveBeenCalledTimes(2);
    // Granted at the poll's first tick, 2 s on.
    expect(result.current.lastGrant).toEqual({ ...grantOf(TRIP_PRODUCT_ID, "tx-trip"), at: NOW + 2_000 });
  });

  // Task 9 fix round 1, F4: premium and the bundle answered pending are never registered again; the poll that sees
  // them on the account is the grant, and says so, as a register's would.
  it.each(NON_CONSUMABLES)("names %s answered pending once the poll sees it on the account, for the buyer", async (productId) => {
    mockRegister.mockResolvedValue(PENDING);
    const { result } = await mount();
    await deliver(purchase("tx-1", productId));
    mockList.mockResolvedValue(owns([], 0));
    await pollOnce();
    expect(result.current.lastGrant).toBeNull();

    mockList.mockResolvedValue(owns([productId], 1));
    await pollOnce();

    expect(result.current.lastGrant).toEqual({ ...grantOf(productId, "tx-1"), at: NOW + 4_000 });
    expect(result.current.pendingProductId).toBeNull();
    expect(mockRegister).toHaveBeenCalledTimes(1);
  });

  it.each(NON_CONSUMABLES)("doesn't name %s for another account signed in as the poll sees it", async (productId) => {
    mockRegister.mockResolvedValue(PENDING);
    const { result } = await mount();
    await deliver(purchase("tx-1", productId));
    // The poll reads the account's answer, then looks for the product in it: another account is in by then.
    let read = false;
    mockList.mockImplementation(async () => {
      read = true;
      return owns([productId], 1);
    });
    const getQueryData = queryClient.getQueryData.bind(queryClient);
    const look = jest.spyOn(queryClient, "getQueryData").mockImplementation(((key: unknown) => {
      if (read) {
        read = false;
        mockAuth.currentUser = account("user-2");
      }
      return getQueryData(key as never);
    }) as never);

    await pollOnce();

    expect(look).toHaveBeenCalledWith(entitlementsKey("user-1"));
    expect(mockAuth.currentUser?.uid).toBe("user-2");
    expect(result.current.lastGrant).toBeNull();
    look.mockRestore();
  });

  // A trip is still named only by a register that the server grants: the count the poll sees is a hint, never a grant.
  it("names no trip from the count the poll sees, while its register is still pending", async () => {
    mockRegister.mockResolvedValue(PENDING);
    const { result } = await mount();
    await deliver(trip);

    mockList.mockResolvedValue(owns([], 1));
    await pollOnce();

    expect(mockRegister).toHaveBeenCalledTimes(2);
    expect(result.current.lastGrant).toBeNull();
  });

  it("names one granted by the retry at sign-in", async () => {
    signedInAs(null);
    mockRegister.mockResolvedValue(GRANTED);
    const { result, rerender } = await mount();
    await deliver(trip);
    expect(result.current.lastGrant).toBeNull();

    signedInAs("user-1");
    await rerender({});
    await waitFor(() => expect(finishTransaction).toHaveBeenCalled());

    expect(result.current.lastGrant).toEqual(grantOf(TRIP_PRODUCT_ID, "tx-trip"));
  });

  it("is set by Restore for each purchase it restores: the last one restored", async () => {
    mockRegister.mockImplementation(async (txId: string) => {
      if (txId === "tx-3") throw new ApiError(503, "unavailable");
      return GRANTED;
    });
    mockGetAvailablePurchases.mockResolvedValue([purchase("tx-1"), trip, purchase("tx-3", TRIP_PREMIUM_PRODUCT_ID)]);
    const { result } = await mount();

    await act(async () => void (await result.current.restore()));

    expect(result.current.lastGrant).toEqual(grantOf(TRIP_PRODUCT_ID, "tx-trip"));
  });

  // Whether StoreKit delivers a purchase afterwards: not for a dismissed sheet or one that couldn't start.
  it.each([
    ["the purchase sheet is dismissed", false, () => requestPurchase.mockRejectedValue(Object.assign(new Error("x"), { code: "user-cancelled" }))],
    ["the purchase can't start", false, () => requestPurchase.mockRejectedValue(Object.assign(new Error("x"), { code: "sku-not-found" }))],
    ["the server says pending", true, () => mockRegister.mockResolvedValue(PENDING)],
    ["the server turns it down (403)", true, () => mockRegister.mockRejectedValue(new ApiError(403, "uid_mismatch"))],
    ["the server turns it down (409)", true, () => mockRegister.mockRejectedValue(new ApiError(409, "refunded"))],
  ])("stays null when %s", async (_label, delivered, setUp) => {
    setUp();
    const { result } = await mount();
    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
    if (delivered) await deliver(trip);

    expect(result.current.lastGrant).toBeNull();
  });

  it.each([
    ["another account signs in", "user-2"],
    ["the account signs out", null],
  ])("goes when %s", async (_label, next) => {
    mockRegister.mockResolvedValue(GRANTED);
    const { result, rerender } = await mount();
    await deliver(trip);
    expect(result.current.lastGrant).not.toBeNull();

    signedInAs(next);
    await rerender({});

    expect(result.current.lastGrant).toBeNull();
  });

  // A grant that lands once another account is in, or nobody is, isn't theirs to see (H1).
  it.each([
    ["another account signs in", "user-2"],
    ["the account signs out", null],
  ])("isn't set when %s while the register is on its way", async (_label, next) => {
    let answer!: (value: object) => void;
    mockRegister.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { result, rerender } = await mount();
    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
    await deliver(trip);

    signedInAs(next);
    await rerender({});
    await act(async () => answer(GRANTED));

    expect(result.current.lastGrant).toBeNull();
  });

  it.each([
    ["another account signs in", "user-2"],
    ["the account signs out", null],
  ])("isn't set by Restore when %s while its register is on its way", async (_label, next) => {
    let answer!: (value: object) => void;
    mockRegister.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    mockGetAvailablePurchases.mockResolvedValue([purchase("tx-1")]);
    const { result, rerender } = await mount();
    let restoring!: Promise<unknown>;
    await act(async () => void (restoring = result.current.restore()));

    signedInAs(next);
    await rerender({});
    await act(async () => answer(GRANTED));
    await act(async () => void (await restoring));

    expect(result.current.lastGrant).toBeNull();
  });

  // With nobody signed in there's no account for a later sign-in to take it back from.
  it("isn't set by Restore's answer with nobody signed in, nor once another account signs in after", async () => {
    let answer!: (value: object) => void;
    mockRegister.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    mockGetAvailablePurchases.mockResolvedValue([purchase("tx-1")]);
    const { result, rerender } = await mount();
    let restoring!: Promise<unknown>;
    await act(async () => void (restoring = result.current.restore()));
    signedInAs(null);
    await rerender({});
    await act(async () => answer(GRANTED));
    await act(async () => void (await restoring));

    signedInAs("user-2");
    await rerender({});

    expect(result.current.lastGrant).toBeNull();
  });

  // A screen that doesn't read it sees the context as it was.
  it("is the only field added: the others are as they were", async () => {
    mockRegister.mockResolvedValue(GRANTED);
    const { result } = await mount();
    await deliver(trip);

    const { lastGrant: _added, ...rest } = result.current as typeof result.current & { lastGrant?: unknown };
    expect(Object.keys(rest).sort()).toEqual(
      ["connected", "error", "pendingProductId", "prices", "purchasingProductId", "requestBuy", "restore"].sort(),
    );
    expect(rest).toMatchObject({ connected: true, prices: {}, purchasingProductId: null, pendingProductId: null, error: null });
  });
});

// R17: a trip is the one consumable, so a second App Store purchase of it is a second charge. One that's paid for, or sent
// for approval, and not granted yet is registered again when it's asked for, never bought again.
describe("R17: a trip paid for, or sent for approval, and not granted yet can't be asked for again", () => {
  const purchases = () => requestPurchase.mock.calls.length;
  const starts = () => events().filter(([name]) => name === "purchase_started").length;
  const rejectWith = (code: string) =>
    requestPurchase.mockRejectedValueOnce(Object.assign(new Error("Failed to request purchase"), { code }));

  it("pending at the poll's limit: asking again registers that one, shown as under way, not a second purchase", async () => {
    jest.useFakeTimers();
    mockRegister.mockResolvedValue(PENDING);
    const { result } = await mount();
    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
    await deliver(trip);
    for (let i = 0; i < 45; i++) await pollOnce();
    expect(result.current.error?.message).toMatch(/reopen the app/);
    const [bought, started, registers] = [purchases(), starts(), mockRegister.mock.calls.length];
    let answer!: (value: object) => void;
    mockRegister.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));

    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));

    expect(purchases()).toBe(bought);
    expect(starts()).toBe(started);
    expect(mockRegister).toHaveBeenCalledTimes(registers + 1);
    expect(mockRegister).toHaveBeenLastCalledWith("tx-trip");
    expect(result.current.purchasingProductId).toBe(TRIP_PRODUCT_ID);

    await act(async () => answer(GRANTED));
    expect(result.current.lastGrant).toMatchObject({ productId: TRIP_PRODUCT_ID, transactionId: "tx-trip" });
    expect(result.current.purchasingProductId).toBeNull();
    expect(result.current.pendingProductId).toBeNull();

    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
    expect(purchases()).toBe(bought + 1);
  });

  it.each([
    ["a register that failed (no signal)", () => mockRegister.mockRejectedValueOnce(new TypeError("Network request failed"))],
    ["something nobody planned for", () => mockAuth.authStateReady.mockRejectedValueOnce(new Error("auth/internal-error"))],
  ])("after %s: asking again registers that one, not a second purchase", async (_label, fail) => {
    fail();
    const { result } = await mount();
    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
    await deliver(trip);
    expect(result.current.error?.message).toMatch(/pending/);
    const [bought, started] = [purchases(), starts()];
    mockRegister.mockResolvedValue(GRANTED);

    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));

    expect(purchases()).toBe(bought);
    expect(starts()).toBe(started);
    expect(mockRegister).toHaveBeenLastCalledWith("tx-trip");
    expect(result.current.lastGrant).toMatchObject({ productId: TRIP_PRODUCT_ID, transactionId: "tx-trip" });

    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
    expect(purchases()).toBe(bought + 1);
  });

  it.each(["the purchase's answer", "the store's error event"])(
    "Ask to Buy (%s): asking again says it's waiting for approval; once it's approved and granted, it can be bought",
    async (how) => {
      if (how === "the purchase's answer") rejectWith("deferred-payment");
      else requestPurchase.mockReturnValueOnce(new Promise(() => {}));
      const { result } = await mount();
      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
      if (how === "the store's error event") {
        const { onPurchaseError } = mockUseIAP.mock.calls.at(-1)![0];
        await act(async () => onPurchaseError({ code: "deferred-payment", message: "" }));
      }
      expect(result.current.error?.message).toMatch(/approve/);
      // Another product in between: it takes the message, not the wait.
      rejectWith("user-cancelled");
      await act(async () => result.current.requestBuy(PREMIUM_PRODUCT_ID));
      expect(result.current.error).toBeNull();
      const [bought, started] = [purchases(), starts()];

      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));

      expect(purchases()).toBe(bought);
      expect(starts()).toBe(started);
      expect(result.current.error).toEqual({ productId: TRIP_PRODUCT_ID, message: expect.stringMatching(/approve/) });
      expect(result.current.purchasingProductId).toBeNull();

      mockRegister.mockResolvedValue(GRANTED);
      await deliver(trip);
      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
      expect(purchases()).toBe(bought + 1);
    },
  );

  it("another product bought and cancelled in between, which wipes the message, doesn't lift it", async () => {
    mockRegister.mockRejectedValueOnce(new TypeError("Network request failed"));
    const { result } = await mount();
    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
    await deliver(trip);
    rejectWith("user-cancelled");
    await act(async () => result.current.requestBuy(TRIP_PREMIUM_PRODUCT_ID));
    expect(result.current.error).toBeNull();
    const bought = purchases();
    mockRegister.mockResolvedValue(PENDING);

    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));

    expect(purchases()).toBe(bought);
    expect(mockRegister).toHaveBeenLastCalledWith("tx-trip");
  });

  // Only its own transaction's answer lifts it: another trip granted meanwhile (an older one delivered again) doesn't.
  it("another trip's grant doesn't lift it", async () => {
    mockRegister.mockRejectedValueOnce(new TypeError("Network request failed")).mockResolvedValue(GRANTED);
    const { result } = await mount();
    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
    await deliver(trip);
    await deliver(purchase("tx-older", TRIP_PRODUCT_ID));
    const bought = purchases();
    mockRegister.mockResolvedValue(PENDING);

    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));

    expect(purchases()).toBe(bought);
    expect(mockRegister).toHaveBeenLastCalledWith("tx-trip");
  });

  it.each([
    [403, "another account's"],
    [409, "refunded or used"],
  ])("a refusal (%i, %s) lifts it", async (status) => {
    mockRegister.mockRejectedValueOnce(new TypeError("Network request failed")).mockRejectedValue(new ApiError(status, "no"));
    const { result } = await mount();
    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
    await deliver(trip);
    const bought = purchases();
    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
    expect(purchases()).toBe(bought);
    expect(mockRegister).toHaveBeenCalledTimes(2);

    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));

    expect(purchases()).toBe(bought + 1);
  });

  it("another account signing in lifts it: theirs is bought", async () => {
    mockRegister.mockRejectedValueOnce(new TypeError("Network request failed"));
    const { result, rerender } = await mount();
    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
    await deliver(trip);
    // The first account's trip, registered again for the next account at sign-in, is turned down as theirs.
    mockRegister.mockRejectedValue(new ApiError(403, "uid_mismatch"));
    signedInAs("user-2");
    await rerender({});
    const bought = purchases();

    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));

    expect(purchases()).toBe(bought + 1);
  });

  // Lifted, not just someone else's: the same account back after a sign-out starts afresh.
  it("signing out and back in lifts it", async () => {
    rejectWith("deferred-payment");
    const { result, rerender } = await mount();
    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
    signedInAs(null);
    await rerender({});
    signedInAs("user-1");
    await rerender({});

    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));

    expect(purchases()).toBe(2);
  });

  it.each(["the sheet is dismissed", "it can't start"])("isn't set when %s: the next tap buys", async (how) => {
    rejectWith(how === "the sheet is dismissed" ? "user-cancelled" : "sku-not-found");
    const { result } = await mount();
    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));

    await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));

    expect(purchases()).toBe(2);
  });

  // StoreKit won't sell a non-consumable twice, and a second tap is how they retry.
  it("premium after a failed register is bought again on the next tap, as before", async () => {
    mockRegister.mockRejectedValueOnce(new TypeError("Network request failed"));
    const { result } = await mount();
    await act(async () => result.current.requestBuy(PREMIUM_PRODUCT_ID));
    await deliver(purchase("tx-1"));
    expect(result.current.error?.message).toMatch(/pending/);

    await act(async () => result.current.requestBuy(PREMIUM_PRODUCT_ID));

    expect(purchases()).toBe(2);
  });

  // J1: a trip waits from the moment it's delivered (it's in hand, unfinished) until the server answers it for good
  // for the account signed in, not from when a register ends badly.
  describe("from the moment it's delivered", () => {
    // The next register waits until the test answers it, or fails it.
    const holdRegister = () => {
      const held = {} as { answer: (value: object) => void; fail: (error: unknown) => void };
      mockRegister.mockReturnValueOnce(new Promise((resolve, reject) => Object.assign(held, { answer: resolve, fail: reject })));
      return held;
    };
    const failed = () => new TypeError("Network request failed");

    it("delivered with nobody having tapped, its register on its way: a tap is held, shown as under way", async () => {
      const held = holdRegister();
      const { result } = await mount();
      await deliver(trip);
      expect(mockRegister).toHaveBeenCalledTimes(1);

      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));

      expect(purchases()).toBe(0);
      expect(starts()).toBe(0);
      expect(mockRegister).toHaveBeenCalledTimes(1);
      expect(result.current.purchasingProductId).toBe(TRIP_PRODUCT_ID);

      await act(async () => held.answer(GRANTED));
      expect(result.current.lastGrant).toMatchObject({ productId: TRIP_PRODUCT_ID, transactionId: "tx-trip" });
      expect(result.current.purchasingProductId).toBeNull();
      expect(result.current.pendingProductId).toBeNull();

      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
      expect(purchases()).toBe(1);
    });

    it("the same at sign-in: a trip in hand from before, its retry on its way", async () => {
      signedInAs(null);
      const { result, rerender } = await mount();
      await deliver(trip);
      expect(mockRegister).not.toHaveBeenCalled();
      const held = holdRegister();
      signedInAs("user-1");
      await rerender({});
      await waitFor(() => expect(mockRegister).toHaveBeenCalledTimes(1));

      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));

      expect(purchases()).toBe(0);
      expect(starts()).toBe(0);
      expect(mockRegister).toHaveBeenCalledTimes(1);
      expect(result.current.purchasingProductId).toBe(TRIP_PRODUCT_ID);

      await act(async () => held.answer(GRANTED));
      expect(result.current.lastGrant).toMatchObject({ productId: TRIP_PRODUCT_ID, transactionId: "tx-trip" });
      expect(result.current.purchasingProductId).toBeNull();

      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
      expect(purchases()).toBe(1);
    });

    it("two trips waiting: a tap registers both; once one is granted, a tap is still held and registers the other", async () => {
      const second = purchase("tx-trip-2", TRIP_PRODUCT_ID);
      mockRegister.mockRejectedValue(failed());
      const { result } = await mount();
      await deliver(trip);
      await deliver(second);
      let registers = mockRegister.mock.calls.length;
      mockRegister.mockImplementation(async (txId: string) => {
        if (txId === "tx-trip-2") return GRANTED;
        throw failed();
      });

      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));

      expect(mockRegister.mock.calls.slice(registers)).toEqual([["tx-trip"], ["tx-trip-2"]]);
      expect(finishTransaction).toHaveBeenCalledWith({ purchase: second, isConsumable: true });
      registers = mockRegister.mock.calls.length;

      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));

      expect(purchases()).toBe(0);
      expect(mockRegister.mock.calls.slice(registers)).toEqual([["tx-trip"]]);
    });

    it("a trip granted whose finish failed doesn't hold the next tap: it's granted", async () => {
      mockRegister.mockResolvedValue(GRANTED);
      finishTransaction.mockRejectedValue(new Error("finish failed"));
      const { result } = await mount();
      await deliver(trip);
      expect(result.current.lastGrant).toMatchObject({ transactionId: "tx-trip" });

      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));

      expect(purchases()).toBe(1);
      expect(mockRegister).toHaveBeenCalledTimes(1);
    });

    it("a trip refused (403) for this account doesn't hold its taps; another account is held while its retry is on its way", async () => {
      mockRegister.mockRejectedValue(new ApiError(403, "uid_mismatch"));
      const { result, rerender } = await mount();
      await deliver(trip);
      rejectWith("user-cancelled");
      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
      expect(purchases()).toBe(1);
      holdRegister();
      signedInAs("user-2");
      await rerender({});
      await waitFor(() => expect(mockRegister).toHaveBeenCalledTimes(2));

      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));

      expect(purchases()).toBe(1);
      expect(mockRegister).toHaveBeenCalledTimes(2);
      expect(result.current.purchasingProductId).toBe(TRIP_PRODUCT_ID);
    });

    // The answer is the account's it was asked for: one that lands once another is in says nothing about theirs.
    it("an answer for the account that left doesn't count for the next: still held, and registered for them", async () => {
      const held = holdRegister();
      const { result, rerender } = await mount();
      await deliver(trip);
      signedInAs("user-2");
      await rerender({});
      await act(async () => held.fail(new ApiError(403, "uid_mismatch")));
      expect(mockRegister).toHaveBeenCalledTimes(1);
      mockRegister.mockResolvedValue(GRANTED);

      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));

      expect(purchases()).toBe(0);
      expect(mockRegister).toHaveBeenCalledTimes(2);
      expect(finishTransaction).toHaveBeenCalledWith({ purchase: trip, isConsumable: true });
    });

    it("Restore turning down a trip in hand (403, another account's) lifts it: the next tap buys", async () => {
      mockRegister.mockRejectedValueOnce(failed()).mockRejectedValue(new ApiError(403, "uid_mismatch"));
      mockGetAvailablePurchases.mockResolvedValue([trip]);
      const { result } = await mount();
      await deliver(trip);
      await act(async () => void (await result.current.restore()));
      expect(finishTransaction).not.toHaveBeenCalled();

      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));

      expect(purchases()).toBe(1);
      expect(mockRegister).toHaveBeenCalledTimes(2);
    });

    // M5: the count is for a purchase this tap starts, and a held tap starts none. Kept, the poll's next register would
    // compare against it, from before the rise it has just seen.
    it("a held tap saves no Buy-tap count: the poll's next register compares against the count just before it", async () => {
      jest.useFakeTimers();
      const held = holdRegister();
      mockRegister.mockResolvedValue(PENDING);
      const { result } = await mount();
      await deliver(trip);
      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
      await act(async () => held.answer(PENDING));
      mockList.mockResolvedValue(owns([], 1));
      await pollOnce();
      expect(mockRegister).toHaveBeenCalledTimes(2);

      await pollOnce();
      await pollOnce();

      expect(mockRegister).toHaveBeenCalledTimes(2);
    });

    it("Ask to Buy answered once another account is in holds only the account that asked", async () => {
      let reject!: (error: unknown) => void;
      requestPurchase.mockReturnValueOnce(new Promise((_resolve, fail) => (reject = fail)));
      const { result, rerender } = await mount();
      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
      signedInAs("user-2");
      await rerender({});
      await act(async () => reject(Object.assign(new Error("Failed to request purchase"), { code: "deferred-payment" })));

      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));

      expect(purchases()).toBe(2);
    });

    // Re-review 3's Minor 1: the poll goes on after Restore finished it, and says pending at its limit.
    it("a pending trip Restore grants and finishes, then the poll's limit: the next tap buys", async () => {
      jest.useFakeTimers();
      mockRegister.mockResolvedValue(PENDING);
      mockGetAvailablePurchases.mockResolvedValue([trip]);
      const { result } = await mount();
      await deliver(trip);
      mockRegister.mockResolvedValue(GRANTED);
      await act(async () => void (await result.current.restore()));
      expect(finishTransaction).toHaveBeenCalledWith({ purchase: trip, isConsumable: true });
      for (let i = 0; i < 45; i++) await pollOnce();
      expect(result.current.pendingProductId).toBeNull();

      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));

      expect(purchases()).toBe(1);
    });

    it("Ask to Buy waiting, Restore answers another, older trip: still held, saying so; once a trip is delivered and granted, the next tap buys", async () => {
      rejectWith("deferred-payment");
      mockRegister.mockResolvedValue(GRANTED);
      mockGetAvailablePurchases.mockResolvedValue([purchase("tx-older", TRIP_PRODUCT_ID)]);
      const { result } = await mount();
      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
      await act(async () => void (await result.current.restore()));
      expect(finishTransaction).toHaveBeenCalledTimes(1);
      rejectWith("user-cancelled");
      await act(async () => result.current.requestBuy(PREMIUM_PRODUCT_ID));
      expect(result.current.error).toBeNull();

      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));

      expect(purchases()).toBe(2);
      expect(result.current.error).toEqual({ productId: TRIP_PRODUCT_ID, message: expect.stringMatching(/approve/) });

      await deliver(trip);
      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
      expect(purchases()).toBe(3);
    });

    // J2: the tap (or a delivery) registers it again; if that's pending it starts a poll of its own, so the one whose
    // check was on its way stops.
    it.each(["a tap", "the store delivering it again"])(
      "%s while the poll's check is on its way leaves one poll, not two",
      async (how) => {
        jest.useFakeTimers();
        mockRegister.mockResolvedValue(PENDING);
        const { result } = await mount();
        await deliver(trip);
        let answer!: (value: object) => void;
        mockList.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
        await pollOnce();
        const registers = mockRegister.mock.calls.length;

        if (how === "a tap") await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
        else await deliver(trip);
        expect(mockRegister).toHaveBeenCalledTimes(registers + 1);
        expect(result.current.pendingProductId).toBe(TRIP_PRODUCT_ID);
        await act(async () => answer(owns([], 0)));
        const reads = mockList.mock.calls.length;

        await pollOnce();
        await pollOnce();

        expect(mockList.mock.calls.length).toBe(reads + 2);
      },
    );

    it("a tap granted while the poll's check is on its way: no poll goes on", async () => {
      jest.useFakeTimers();
      mockRegister.mockResolvedValue(PENDING);
      const { result } = await mount();
      await deliver(trip);
      let answer!: (value: object) => void;
      mockList.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
      await pollOnce();
      mockRegister.mockResolvedValue(GRANTED);
      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
      expect(finishTransaction).toHaveBeenCalledTimes(1);
      await act(async () => answer(owns([], 0)));
      // The held check's own tries settle first.
      await act(async () => void (await jest.advanceTimersByTimeAsync(10_000)));
      const reads = mockList.mock.calls.length;

      await act(async () => void (await jest.advanceTimersByTimeAsync(90_000)));

      expect(mockList.mock.calls.length).toBe(reads);
      expect(mockRegister).toHaveBeenCalledTimes(2);
      expect(result.current.error).toBeNull();
    });

    // J3.
    it("a tap's re-register answered pending shows as pending, and is polled", async () => {
      jest.useFakeTimers();
      mockRegister.mockRejectedValueOnce(failed());
      const { result } = await mount();
      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
      await deliver(trip);
      mockRegister.mockResolvedValueOnce(PENDING).mockResolvedValue(GRANTED);

      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));

      expect(result.current.pendingProductId).toBe(TRIP_PRODUCT_ID);
      expect(result.current.purchasingProductId).toBeNull();
      expect(result.current.error).toBeNull();
      mockList.mockResolvedValue(owns([], 1));
      await pollOnce();
      expect(mockRegister).toHaveBeenCalledTimes(3);
      expect(finishTransaction).toHaveBeenCalledWith({ purchase: trip, isConsumable: true });
      expect(result.current.pendingProductId).toBeNull();
    });

    it.each([
      ["granted", (held: ReturnType<typeof holdRegister>) => held.answer(GRANTED)],
      ["pending", (held: ReturnType<typeof holdRegister>) => held.answer(PENDING)],
      ["failed", (held: ReturnType<typeof holdRegister>) => held.fail(failed())],
      ["refused", (held: ReturnType<typeof holdRegister>) => held.fail(new ApiError(403, "uid_mismatch"))],
    ])("a tap while it's already being registered: one register, and not under way once that's answered %s", async (_label, settle) => {
      jest.useFakeTimers();
      const held = holdRegister();
      const { result } = await mount();
      await deliver(trip);
      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
      expect(result.current.purchasingProductId).toBe(TRIP_PRODUCT_ID);

      await act(async () => settle(held));

      expect(mockRegister).toHaveBeenCalledTimes(1);
      expect(purchases()).toBe(0);
      expect(result.current.purchasingProductId).toBeNull();
    });

    it("the account that left: nothing of its waits for the next once refused; the buyer back is held during the retry, and after it if it fails", async () => {
      mockRegister.mockRejectedValueOnce(failed());
      const { result, rerender } = await mount();
      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
      await deliver(trip);
      // The sign-in retry for the next account: the server says it's another account's.
      mockRegister.mockRejectedValueOnce(new ApiError(403, "uid_mismatch"));
      signedInAs("user-2");
      await rerender({});
      await waitFor(() => expect(mockRegister).toHaveBeenCalledTimes(2));
      rejectWith("user-cancelled");
      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
      expect(purchases()).toBe(2);

      const held = holdRegister();
      signedInAs("user-1");
      await rerender({});
      await waitFor(() => expect(mockRegister).toHaveBeenCalledTimes(3));
      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
      expect(purchases()).toBe(2);
      expect(mockRegister).toHaveBeenCalledTimes(3);
      expect(result.current.purchasingProductId).toBe(TRIP_PRODUCT_ID);

      await act(async () => held.fail(failed()));
      expect(result.current.purchasingProductId).toBeNull();
      mockRegister.mockRejectedValue(failed());
      await act(async () => result.current.requestBuy(TRIP_PRODUCT_ID));
      expect(purchases()).toBe(2);
      expect(mockRegister).toHaveBeenCalledTimes(4);
    });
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
      message: "Couldn’t start the purchase. Try again.",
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

    it("isn't an error for user-cancelled", async () => {
      const result = await storeError("user-cancelled");

      expect(result.current.error).toBeNull();
      expect(Sentry.captureMessage).not.toHaveBeenCalled();
    });

    // Ask to Buy, if this is all that comes: told nothing, they'd ask again, and a parent could approve two trips.
    it("for deferred-payment, says it's waiting for approval, and isn't reported", async () => {
      const result = await storeError("deferred-payment");

      expect(result.current.error).toEqual({ productId: TRIP_PRODUCT_ID, message: expect.stringMatching(/approve/) });
      expect(result.current.error?.message).not.toMatch(/try again/i);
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

  describe("when the store can't be asked", () => {
    beforeEach(() => {
      jest.useFakeTimers();
      fetchProducts.mockRejectedValue(new Error("query-product"));
    });
    const wait = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
    // React Native's own stand-in for the app's state, in tests.
    const appState = (to: string) =>
      act(async () =>
        (AppState.addEventListener as jest.Mock).mock.calls
          .filter(([type]) => type === "change")
          .forEach(([, listener]) => listener(to)),
      );

    it("asks again a few times, waiting longer each time, then stops", async () => {
      await mount();
      expect(fetchProducts).toHaveBeenCalledTimes(1);

      await wait(2_000);
      expect(fetchProducts).toHaveBeenCalledTimes(2);
      await wait(3_999);
      expect(fetchProducts).toHaveBeenCalledTimes(2);
      await wait(1);
      expect(fetchProducts).toHaveBeenCalledTimes(3);
      await wait(60 * 60_000);
      expect(fetchProducts).toHaveBeenCalledTimes(4);
    });

    it("stops asking once the provider is gone", async () => {
      const { unmount } = await mount();
      await unmount();
      await wait(60 * 60_000);

      expect(fetchProducts).toHaveBeenCalledTimes(1);
    });

    // iOS says the app is active again after any system sheet: that mustn't cut the retries short.
    it("coming back while a retry is waiting keeps the retries as they were", async () => {
      await mount();
      await wait(1_000);
      await appState("active");
      expect(fetchProducts).toHaveBeenCalledTimes(1);

      await wait(1_000);
      expect(fetchProducts).toHaveBeenCalledTimes(2);
      await wait(4_000);
      expect(fetchProducts).toHaveBeenCalledTimes(3);
      await wait(8_000);
      expect(fetchProducts).toHaveBeenCalledTimes(4);
    });

    it("asks once more when the app comes back with no prices, and not when it has them", async () => {
      const { rerender } = await mount();
      await wait(60 * 60_000);
      expect(fetchProducts).toHaveBeenCalledTimes(4);

      await appState("background");
      expect(fetchProducts).toHaveBeenCalledTimes(4);
      await appState("active");
      expect(fetchProducts).toHaveBeenCalledTimes(5);
      await wait(60 * 60_000);
      expect(fetchProducts).toHaveBeenCalledTimes(5);

      store({ products });
      await rerender({});
      await appState("active");
      expect(fetchProducts).toHaveBeenCalledTimes(5);
    });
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
