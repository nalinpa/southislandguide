// What's still on the phone after the app is closed and opened again, with the app's own client, save settings and
// storage. A refetch that fails keeps its copy on screen, but React Query only saves a copy whose last fetch worked:
// one failure, and it was gone at the next launch.
jest.mock("@react-native-community/netinfo", () => ({
  __esModule: true,
  default: { addEventListener: jest.fn(() => () => {}), fetch: jest.fn() },
}));
jest.mock("@/lib/hooks/useItineraries", () => ({ registerTripWrites: jest.fn() }));
jest.mock("@/lib/providers/SessionProvider", () => ({ SessionProvider: ({ children }: any) => children }));
jest.mock("@/lib/firebase", () => ({ auth: { authStateReady: jest.fn(), currentUser: null } }));
jest.mock("@/lib/api", () => ({ client: {} }));
jest.mock("@/lib/hooksBag", () => ({ hooksBag: { useDraftsStore: { setState: jest.fn() } } }));
jest.mock("@sentry/react-native", () => ({ captureException: jest.fn() }));
jest.mock("@/lib/tripBuilder/quizStorage", () => ({ clearQuiz: () => Promise.resolve() }));
jest.mock("@/lib/tripBuilder/quizTrips", () => ({ tripSave: { reset: jest.fn() } }));

import AsyncStorage from "@react-native-async-storage/async-storage";
import { QueryObserver, dehydrate, timeoutManager, type QueryKey } from "@tanstack/react-query";
import { persistQueryClientRestore, persistQueryClientSave } from "@tanstack/react-query-persist-client";
import { ApiError } from "@blacksands/client";

import { persistOptions, queryClient } from "@/lib/providers/AppProviders";
import { clearLocalUserData } from "@/lib/services/userService";

// The app keeps what it has for two weeks, and those timers would keep jest running.
timeoutManager.setTimeoutProvider({
  setTimeout: (run, ms) => setTimeout(run, ms).unref(),
  clearTimeout,
  setInterval,
  clearInterval,
});

const PLACES = ["southislandguide", "locations"];
const PLACE_PAGE = ["southislandguide", "location", "p1"];
const ENTITLEMENTS = ["southislandguide", "entitlements", "uid-1"];
const TRIPS = ["southislandguide", "itineraries", "uid-1"];
const place = { id: "p1", description: "the full write-up" };
const owned = { entitlements: [{ productId: "kiwiguide_premium", purchaseId: "p", grantedAt: "" }], paidTrips: 1 };
const KEPT: [string, QueryKey, unknown][] = [
  ["the place list", PLACES, [place]],
  ["a single place", PLACE_PAGE, place],
  ["an account's entitlements", ENTITLEMENTS, owned],
];

const refused = Object.assign(new ApiError(503, "the api's own words"), { response: "the api's own answer" });
const refuse = (queryKey: QueryKey) =>
  queryClient.fetchQuery({ queryKey, queryFn: () => Promise.reject(refused), staleTime: 0, retry: false }).catch(() => {});

async function heldAfterAFailure(queryKey: QueryKey, data: unknown) {
  queryClient.setQueryData(queryKey, data);
  await refuse(queryKey);
  expect(queryClient.getQueryState(queryKey)).toMatchObject({ status: "error", data });
}

// As the app does both (PersistQueryClientProvider), through the phone's storage.
async function save(): Promise<string> {
  await persistQueryClientSave({ queryClient, ...persistOptions });
  return (await AsyncStorage.getItem("REACT_QUERY_OFFLINE_CACHE"))!;
}
async function reopen() {
  queryClient.clear();
  await persistQueryClientRestore({ queryClient, ...persistOptions });
}
const savedKeys = (saved: string) => JSON.parse(saved).clientState.queries.map((q: { queryKey: QueryKey }) => q.queryKey);

// Whether a screen that opens it now asks for it again, however long the copy would have been good for.
function asksAgain(queryKey: QueryKey) {
  const ask = jest.fn(() => new Promise(() => {}));
  const observer = new QueryObserver(queryClient, { queryKey, queryFn: ask, staleTime: 14 * 24 * 60 * 60 * 1000 });
  observer.subscribe(() => {})();
  return ask.mock.calls.length > 0;
}

beforeEach(async () => {
  queryClient.clear();
  await AsyncStorage.clear();
});
afterAll(() => queryClient.clear());

describe.each(KEPT)("%s", (_label, queryKey, data) => {
  it("is still there after a failed refetch and a restart, and is still due one", async () => {
    await heldAfterAFailure(queryKey, data);
    await save();
    await reopen();

    expect(queryClient.getQueryData(queryKey)).toEqual(data);
    expect(asksAgain(queryKey)).toBe(true);
  });

  // The app may be closed and opened again before a refetch works.
  it("is still there, and still due, after a second restart", async () => {
    await heldAfterAFailure(queryKey, data);
    await save();
    await reopen();
    await save();
    await reopen();

    expect(queryClient.getQueryData(queryKey)).toEqual(data);
    expect(asksAgain(queryKey)).toBe(true);
  });

  it("isn't asked for again after a restart when nothing failed", async () => {
    queryClient.setQueryData(queryKey, data);
    await save();
    await reopen();

    expect(queryClient.getQueryData(queryKey)).toEqual(data);
    expect(asksAgain(queryKey)).toBe(false);
  });

  // Written to the phone with the rest of the query unless it's taken out: an error's own fields, such as its status
  // or the api's answer.
  it("is saved without what went wrong", async () => {
    await heldAfterAFailure(queryKey, data);
    const saved = await save();

    expect(savedKeys(saved)).toEqual([queryKey]);
    expect(saved).not.toMatch(/503|ApiError|own words|own answer/);
    const { state } = JSON.parse(saved).clientState.queries[0];
    expect(state).toMatchObject({ data, error: null, fetchFailureReason: null, isInvalidated: true });
  });

  it("isn't saved with nothing in it", async () => {
    await refuse(queryKey);
    expect(queryClient.getQueryState(queryKey)).toMatchObject({ status: "error", data: undefined });

    expect(savedKeys(await save())).toEqual([]);
  });
});

it("signing out still takes the account's entitlements off the phone, and leaves the places", async () => {
  for (const [, queryKey, data] of KEPT) await heldAfterAFailure(queryKey, data);
  expect(savedKeys(await save())).toContainEqual(ENTITLEMENTS);

  await clearLocalUserData("uid-1");

  const saved = await save();
  expect(savedKeys(saved)).toEqual([PLACES, PLACE_PAGE]);
  expect(saved).not.toMatch(/kiwiguide_premium|uid-1/);
});

describe("everything else is saved as it was before", () => {
  // What React Query itself saves, without the app's settings.
  const asBefore = () => JSON.parse(JSON.stringify(dehydrate(queryClient)));
  const noTimes = (queries: { dehydratedAt: number }[]) => queries.map(({ dehydratedAt: _, ...query }) => query);

  it("a trip, and a trip change still waiting for signal", async () => {
    queryClient.setQueryData(TRIPS, [{ id: "t1", title: "South Island in 7 Days" }]);
    queryClient.setQueryData(["savedSites", "uid-1"], ["p1"]);
    // Its refetch failed once, and is being tried again.
    queryClient.getQueryCache().find({ queryKey: TRIPS })!.setState({ fetchFailureCount: 1, fetchFailureReason: refused });
    queryClient.getMutationCache().build(
      queryClient,
      { mutationKey: ["southislandguide", "saveTrip"] },
      {
        context: undefined,
        data: undefined,
        error: null,
        failureCount: 1,
        failureReason: refused,
        isPaused: true,
        status: "pending",
        variables: { id: "t1" },
        submittedAt: 1,
      },
    );
    const before = asBefore();

    const { queries, mutations } = JSON.parse(await save()).clientState;

    expect(queries.map((q: { queryKey: QueryKey }) => q.queryKey)).toEqual([TRIPS, ["savedSites", "uid-1"]]);
    expect(noTimes(queries)).toEqual(noTimes(before.queries));
    expect(mutations).toHaveLength(1);
    expect(mutations).toEqual(before.mutations);
  });

  // The owner decides about these separately.
  it.each([
    ["trips", TRIPS],
    ["saved places", ["savedSites", "uid-1"]],
    ["a place's reviews", ["southislandguide", "publicReviews", "p1"]],
  ])("%s, after a failed refetch, still aren't saved", async (_label, queryKey) => {
    await heldAfterAFailure(queryKey, [{ id: "x" }]);

    expect(savedKeys(await save())).toEqual([]);
  });
});
