// What's unlocked, and when the places on the phone are fetched again. Ported from rotorua-guide, with the package's
// own hooks and a real query client instead of mocks: here it matters how many times the place list (about 650 KB)
// is downloaded, and what the saved cache still holds at the next launch.
const mockApi = {
  entitlements: { list: jest.fn() },
  locations: { list: jest.fn(), get: jest.fn() },
};
jest.mock("@/lib/hooksBag", () => {
  const hooks = require("@blacksands/hooks");
  const config = { queryKeyPrefix: ["southislandguide"], normalizeLocation: (raw: unknown) => raw };
  return {
    QUERY_KEY_PREFIX: ["southislandguide"],
    hooksBag: {
      useEntitlements: (uid: string | null) => hooks.useEntitlements(mockApi, config, uid),
      useLocations: () => hooks.useLocations(mockApi, config),
    },
  };
});
let mockSession: { status: string; uid?: string };
jest.mock("@/lib/providers/SessionProvider", () => ({ useSession: () => ({ session: mockSession }) }));
// For the app's own save settings (AppProviders). The phone's storage, which waits a second between saves, has its
// own tests (savedCache.test.tsx): here its settings are handed over as they are.
jest.mock("@tanstack/query-async-storage-persister", () => ({ createAsyncStoragePersister: (options: unknown) => options }));
jest.mock("@react-native-community/netinfo", () => ({
  __esModule: true,
  default: { addEventListener: jest.fn(() => () => {}), fetch: jest.fn() },
}));
jest.mock("@/lib/hooks/useItineraries", () => ({ registerTripWrites: jest.fn() }));
jest.mock("@/lib/firebase", () => ({ auth: {} }));

import React from "react";
import {
  IsRestoringProvider,
  QueryClient,
  QueryClientProvider,
  dehydrate,
  hydrate,
  notifyManager,
  type DehydrateOptions,
  onlineManager,
  timeoutManager,
} from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { BlacksandsClient } from "@blacksands/client";
import { useLocation, useLocations, type HooksConfig } from "@blacksands/hooks";

import { PREMIUM_PRODUCT_ID, TRIP_PREMIUM_PRODUCT_ID } from "@/lib/constants/commerce";
import type { Site } from "@/lib/models";
import { persistOptions } from "@/lib/providers/AppProviders";

// react-query batches observer updates via a real setTimeout by default, which fires
// outside of any act() and can leak into the next test's render. Make it synchronous for tests.
notifyManager.setScheduler((cb) => cb());
// A place's page is kept for two weeks whatever the client says, and that timer would keep jest running.
timeoutManager.setTimeoutProvider({
  setTimeout: (run, ms) => setTimeout(run, ms).unref(),
  clearTimeout,
  setInterval,
  clearInterval,
});

const PLACES = ["southislandguide", "locations"];
const PLACE_PAGE = ["southislandguide", "location", "p1"];
const UNLOCK_KEY = ["southislandguide", "unlockKey"];
const entitlementsKey = (uid: string) => ["southislandguide", "entitlements", uid];

const full = { id: "p1", isPremium: true, description: "the full write-up" };
const teaser = { id: "p1", isPremium: true, description: "" };

const owns = (...productIds: string[]) => ({
  entitlements: productIds.map((productId) => ({ productId, purchaseId: "p", grantedAt: "2026-11-30" })),
  paidTrips: 0,
});

// As the app's own client has them (lib/providers/AppProviders.tsx), but nothing is garbage collected: its timers
// would keep jest running after the tests.
function newClient() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity, staleTime: 60_000 } } });
  client.setQueryDefaults(PLACES, { staleTime: 24 * 60 * 60 * 1000 });
  return client;
}

// A phone that already holds the place list and one place's page, and what its account owns.
function phone(uid?: string, answer?: object) {
  const client = newClient();
  client.setQueryData(PLACES, [full]);
  client.setQueryData(PLACE_PAGE, full);
  if (uid && answer) client.setQueryData(entitlementsKey(uid), answer);
  return client;
}

// The gate as a new run of the app has it, with nothing it kept in memory. React and the query library stay this
// file's own, or the hooks would belong to another React.
let useGate: typeof import("@/lib/hooks/useEntitlementGate").useEntitlementGate;
const ownModules = { react: require("react"), "@tanstack/react-query": require("@tanstack/react-query") };
function startApp() {
  jest.isolateModules(() => {
    for (const [name, own] of Object.entries(ownModules)) jest.doMock(name, () => own);
    useGate = require("@/lib/hooks/useEntitlementGate").useEntitlementGate;
  });
}

// What the app saves on the phone, and what it has of that at the next launch.
const appSave = persistOptions as unknown as {
  dehydrateOptions?: DehydrateOptions;
  persister: { serialize?: (saved: object) => string };
};
const savedOnPhone = (client: QueryClient) =>
  (appSave.persister.serialize ?? JSON.stringify)({
    timestamp: Date.now(),
    buster: "",
    clientState: dehydrate(client, appSave.dehydrateOptions),
  });
const restoreOnto = (client: QueryClient, saved: string) => hydrate(client, JSON.parse(saved).clientState);

let restoring = false;
const mountGate = (client: QueryClient) =>
  renderHook(() => useGate(mockSession.status === "authed" ? mockSession.uid! : null), {
    wrapper: ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={client}>
        <IsRestoringProvider value={restoring}>{children}</IsRestoringProvider>
      </QueryClientProvider>
    ),
  });

const downloads = () => mockApi.locations.list.mock.calls.length;
const pageIsStale = (client: QueryClient) => client.getQueryState(PLACE_PAGE)?.isInvalidated;
const signIn = (uid: string) => {
  mockSession = { status: "authed", uid };
};
const asGuest = () => {
  mockSession = { status: "guest" };
};

beforeEach(() => {
  jest.clearAllMocks();
  startApp();
  restoring = false;
  signIn("user-1");
  mockApi.entitlements.list.mockResolvedValue(owns());
  mockApi.locations.list.mockResolvedValue([full]);
});

afterEach(() => onlineManager.setOnline(true));

describe("loading", () => {
  it("stays loading while the persisted query cache is restoring", async () => {
    restoring = true;
    const { result } = await mountGate(phone("user-1", owns()));

    expect(result.current.loading).toBe(true);
  });

  it("stays loading while entitlements are still fetching", async () => {
    mockApi.entitlements.list.mockReturnValue(new Promise(() => {}));
    const { result } = await mountGate(phone());

    expect(result.current.loading).toBe(true);
  });

  it("stays loading while sign-in is being restored", async () => {
    mockSession = { status: "loading" };
    const { result } = await mountGate(phone());

    expect(result.current.loading).toBe(true);
  });

  it("is not loading once all three have settled", async () => {
    const { result } = await mountGate(phone("user-1", { ...owns("prod-1"), paidTrips: 2 }));

    expect(result.current.loading).toBe(false);
    expect(result.current.unknown).toBe(false);
    expect(result.current.entitledProductIds).toEqual(new Set(["prod-1"]));
    expect(result.current.paidTrips).toBe(2);
  });
});

describe("premium", () => {
  const gateFor = async (answer: object) => (await mountGate(phone("user-1", answer))).result.current;

  it("the bundle's key alone is premium; a paid trip with no key is not", async () => {
    expect((await gateFor(owns(TRIP_PREMIUM_PRODUCT_ID))).premium).toBe(true);
    expect((await gateFor(owns(PREMIUM_PRODUCT_ID))).premium).toBe(true);

    const tripOnly = await gateFor({ ...owns(), paidTrips: 1 });
    expect(tripOnly.premium).toBe(false);
    expect(tripOnly.paidTrips).toBe(1);
  });

  it("another app's product is not premium", async () => {
    expect((await gateFor(owns("full_guide_unlock"))).premium).toBe(false);
  });
});

describe("fetching the places again", () => {
  it("once when what's unlocked changes, not per screen or while loading", async () => {
    let answer!: (value: object) => void;
    mockApi.entitlements.list.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const client = phone();
    await mountGate(client);
    await mountGate(client); // a second screen
    expect(downloads()).toBe(0);

    await act(async () => answer(owns()));
    expect(downloads()).toBe(1);
    expect(pageIsStale(client)).toBe(true);
  });

  it.each([
    ["a purchase", owns(), owns(PREMIUM_PRODUCT_ID)],
    ["a refund", owns(PREMIUM_PRODUCT_ID), owns()],
  ])("after %s", async (_label, before, after) => {
    const client = phone("user-1", before);
    await mountGate(client);
    await mountGate(client);
    const settled = downloads();
    client.setQueryData(PLACE_PAGE, full);

    await act(async () => void client.setQueryData(entitlementsKey("user-1"), after));

    expect(downloads()).toBe(settled + 1);
    expect(pageIsStale(client)).toBe(true);
  });

  it("not when only the paid trips change: they open no places", async () => {
    const client = phone("user-1", owns());
    await mountGate(client);
    const settled = downloads();

    await act(async () => void client.setQueryData(entitlementsKey("user-1"), { ...owns(), paidTrips: 1 }));

    expect(downloads()).toBe(settled);
  });

  it.each([
    ["a sign-in", asGuest, () => signIn("user-1")],
    ["a sign-out", () => signIn("user-1"), asGuest],
    ["a switch of account", () => signIn("user-1"), () => signIn("user-2")],
  ])("after %s", async (_label, before, after) => {
    before();
    const client = phone("user-1", owns());
    client.setQueryData(entitlementsKey("user-2"), owns());
    const gate = await mountGate(client);
    const settled = downloads();
    client.setQueryData(PLACE_PAGE, full);

    after();
    await gate.rerender({});

    expect(downloads()).toBe(settled + 1);
    expect(pageIsStale(client)).toBe(true);
  });
});

// The last unlock state lives in the saved cache, with the places it describes. Rotorua keeps it in memory, so
// every cold start downloads its places again.
describe("a cold start", () => {
  // The app closed and opened again. As on a phone: the cache comes back first, then the sign-in.
  async function reopen(before: QueryClient, session: () => void) {
    const saved = savedOnPhone(before);
    mockApi.locations.list.mockClear();
    startApp();
    const client = newClient();
    mockSession = { status: "loading" };
    restoring = true;
    const gate = await mountGate(client);

    restoreOnto(client, saved);
    restoring = false;
    await gate.rerender({});

    session();
    await gate.rerender({});
    return { client, gate };
  }

  // One settled session, so the phone has saved what it last saw.
  async function used(uid: string | undefined, answer = owns()) {
    if (uid) signIn(uid);
    else asGuest();
    const client = phone(uid, answer);
    const gate = await mountGate(client);
    await waitFor(() => expect(client.getQueryState(PLACES)?.fetchStatus).toBe("idle"));
    client.setQueryData(PLACE_PAGE, full);
    await gate.unmount();
    return client;
  }

  it.each([
    ["the same account with premium", "user-1", owns(PREMIUM_PRODUCT_ID)],
    ["the same account with nothing", "user-1", owns()],
    ["a guest", undefined, owns()],
  ])("fetches nothing again for %s", async (_label, uid, answer) => {
    const { client, gate } = await reopen(await used(uid, answer), () => (uid ? signIn(uid) : asGuest()));

    expect(gate.result.current.loading).toBe(false);
    expect(downloads()).toBe(0);
    expect(pageIsStale(client)).toBe(false);
  });

  it("fetches again when something was bought or refunded in between", async () => {
    const before = await used("user-1", owns());
    before.setQueryData(entitlementsKey("user-1"), owns(PREMIUM_PRODUCT_ID));

    const { client } = await reopen(before, () => signIn("user-1"));

    expect(downloads()).toBe(1);
    expect(pageIsStale(client)).toBe(true);
  });

  it("fetches again when the account was signed out in between", async () => {
    const { client } = await reopen(await used("user-1"), asGuest);

    expect(downloads()).toBe(1);
    expect(pageIsStale(client)).toBe(true);
  });

  // In memory the app goes on using that answer; without the saved copy, someone who's paid would be `unknown`.
  it("with no signal, after a check that failed, keeps to the last answer and fetches nothing again", async () => {
    const before = await used("user-1", owns(PREMIUM_PRODUCT_ID));
    await before
      .fetchQuery({ queryKey: entitlementsKey("user-1"), queryFn: () => Promise.reject(new Error("commerce is down")), staleTime: 0 })
      .catch(() => {});
    onlineManager.setOnline(false);

    const { client, gate } = await reopen(before, () => signIn("user-1"));

    expect(gate.result.current).toMatchObject({ premium: true, unknown: false, loading: false });
    expect(downloads()).toBe(0);
    expect(pageIsStale(client)).toBe(false);
  });

  // The first launch after the update that brings this in.
  it("fetches once when no unlock state is saved, and not at the launch after", async () => {
    const updated = await reopen(phone("user-1", owns()), () => signIn("user-1"));
    expect(downloads()).toBe(1);
    await waitFor(() => expect(updated.client.getQueryState(PLACES)?.fetchStatus).toBe("idle"));
    await updated.gate.unmount();

    await reopen(updated.client, () => signIn("user-1"));
    expect(downloads()).toBe(0);
  });
});

describe("when the purchases can't be checked", () => {
  const outage = () => mockApi.entitlements.list.mockRejectedValue(new Error("commerce is down"));
  const recover = (client: QueryClient, answer: object) =>
    act(async () => void client.setQueryData(entitlementsKey("user-1"), answer));

  it("says unknown, not loading", async () => {
    outage();
    const { result } = await mountGate(phone());

    await waitFor(() => expect(result.current.unknown).toBe(true));
    expect(result.current.loading).toBe(false);
  });

  // AppProviders pauses queries with no signal instead of letting them fail, and a paused query is neither loading
  // nor in error. Rotorua doesn't pause, so there the request fails and this is "unknown" too.
  it("says unknown with no signal and nothing saved, and fetches nothing again", async () => {
    onlineManager.setOnline(false);
    const client = phone();
    client.setQueryData(UNLOCK_KEY, `user-1:${PREMIUM_PRODUCT_ID}`);
    const { result } = await mountGate(client);

    expect(result.current.unknown).toBe(true);
    expect(result.current.loading).toBe(false);
    expect(client.getQueryData(UNLOCK_KEY)).toBe(`user-1:${PREMIUM_PRODUCT_ID}`);
    expect(pageIsStale(client)).toBe(false);
  });

  it("with no signal, keeps to the last answer the phone has", async () => {
    onlineManager.setOnline(false);
    const { result } = await mountGate(phone("user-1", owns(PREMIUM_PRODUCT_ID)));

    expect(result.current.premium).toBe(true);
    expect(result.current.unknown).toBe(false);
  });

  it("never says unknown for a guest, who has nothing to check", async () => {
    onlineManager.setOnline(false);
    asGuest();
    const { result } = await mountGate(phone());

    expect(result.current.loading).toBe(false);
    expect(result.current.unknown).toBe(false);
  });

  it("leaves the saved unlock state alone, so an outage that changes nothing fetches nothing", async () => {
    outage();
    const client = phone();
    client.setQueryData(UNLOCK_KEY, `user-1:${PREMIUM_PRODUCT_ID}`);
    const { result } = await mountGate(client);
    await waitFor(() => expect(result.current.unknown).toBe(true));
    expect(downloads()).toBe(0);

    // Commerce comes back saying what it said before the outage.
    await recover(client, owns(PREMIUM_PRODUCT_ID));
    expect(result.current.unknown).toBe(false);
    expect(downloads()).toBe(0);
  });

  it("fetches once when it comes back with a different answer", async () => {
    outage();
    const client = phone();
    client.setQueryData(UNLOCK_KEY, "user-1:");
    const gate = await mountGate(client);
    await waitFor(() => expect(gate.result.current.unknown).toBe(true));

    await recover(client, owns(PREMIUM_PRODUCT_ID));
    expect(downloads()).toBe(1);

    await gate.rerender({});
    expect(downloads()).toBe(1);
  });

  it("still fetches for another account: the saved places belong to the last one", async () => {
    outage();
    const client = phone();
    client.setQueryData(UNLOCK_KEY, `user-0:${PREMIUM_PRODUCT_ID}`);
    const { result } = await mountGate(client);

    await waitFor(() => expect(result.current.unknown).toBe(true));
    expect(downloads()).toBe(1);
    expect(pageIsStale(client)).toBe(true);
  });

  it.each([
    ["a switch of account", () => signIn("user-2"), "user-2:"],
    ["a sign-out", asGuest, "null:"],
  ])("fetches nothing for the same account, but does after %s", async (_label, change, unlockKey) => {
    outage();
    const client = phone();
    client.setQueryData(UNLOCK_KEY, `user-1:${PREMIUM_PRODUCT_ID}`);
    const gate = await mountGate(client);
    await waitFor(() => expect(gate.result.current.unknown).toBe(true));
    await gate.rerender({});
    expect(downloads()).toBe(0);
    expect(pageIsStale(client)).toBe(false);

    change();
    await gate.rerender({});

    await waitFor(() => expect(downloads()).toBe(1));
    expect(pageIsStale(client)).toBe(true);
    expect(client.getQueryData(UNLOCK_KEY)).toBe(unlockKey);
  });

  // Every Buy branches on this: offering one while it can't be told whether the account owns the product already
  // asks a possible owner to pay twice.
  it("checks again on demand", async () => {
    outage();
    const { result } = await mountGate(phone());
    await waitFor(() => expect(result.current.unknown).toBe(true));

    mockApi.entitlements.list.mockResolvedValue(owns(PREMIUM_PRODUCT_ID));
    await act(async () => result.current.recheck());

    await waitFor(() => expect(result.current.premium).toBe(true));
    expect(result.current.unknown).toBe(false);
  });
});

// Final review I1: an answer held from before isn't what the account owns now (Premium bought on the website since).
// Every Buy waits while a check is on its way (`fetching`), and a paywall can't sell on one whose last check failed
// (`failed`). Neither is `loading` or `unknown`: the screens go on drawing the held answer.
describe("an answer held from before", () => {
  it("says fetching while a check of it is on its way, and not once that lands", async () => {
    let land!: (value: object) => void;
    mockApi.entitlements.list.mockReturnValue(new Promise((resolve) => (land = resolve)));
    const { result } = await mountGate(phone("user-1", owns()));
    expect(result.current.fetching).toBe(false);

    await act(async () => result.current.recheck());
    expect(result.current).toMatchObject({ fetching: true, loading: false, unknown: false, failed: false });

    await act(async () => land(owns(PREMIUM_PRODUCT_ID)));
    expect(result.current).toMatchObject({ fetching: false, premium: true, failed: false });
  });

  // R67: with no signal the check waits, and would hold Buy at "Loading…" till signal is back. It counts as failed
  // instead: the paywall's "can't check" card with Try Again.
  it("says failed, not fetching, while the check waits for signal, and not once it's done", async () => {
    onlineManager.setOnline(false);
    const { result } = await mountGate(phone("user-1", owns()));

    await act(async () => result.current.recheck());
    expect(result.current).toMatchObject({ fetching: false, failed: true, loading: false, unknown: false });

    await act(async () => void onlineManager.setOnline(true));
    await waitFor(() => expect(result.current).toMatchObject({ fetching: false, failed: false }));
  });

  // R13, with no signal: a held Premium answer keeps the places open.
  it("keeps a Premium owner's places open while the check waits for signal", async () => {
    onlineManager.setOnline(false);
    const client = phone("user-1", owns(PREMIUM_PRODUCT_ID));
    const { result } = await mountGate(client);

    await act(async () => result.current.recheck());

    expect(result.current).toMatchObject({ failed: true, premium: true });
    expect(result.current.isSiteLocked(client.getQueryData<Site>(PLACE_PAGE)!)).toBe(false);
  });

  it("says failed when its check fails, and not once one works", async () => {
    mockApi.entitlements.list.mockRejectedValue(new Error("commerce is down"));
    const { result } = await mountGate(phone("user-1", owns()));

    await act(async () => result.current.recheck());
    await waitFor(() => expect(result.current.failed).toBe(true));
    expect(result.current).toMatchObject({ fetching: false, loading: false, unknown: false, premium: false });

    mockApi.entitlements.list.mockResolvedValue(owns());
    await act(async () => result.current.recheck());
    await waitFor(() => expect(result.current.failed).toBe(false));
  });

  // R13: what an owner of Premium has paid for stays open with no answer from the payment service.
  it("keeps a Premium owner's places open when the check fails", async () => {
    mockApi.entitlements.list.mockRejectedValue(new Error("commerce is down"));
    const client = phone("user-1", owns(PREMIUM_PRODUCT_ID));
    const { result } = await mountGate(client);

    await act(async () => result.current.recheck());
    await waitFor(() => expect(result.current.failed).toBe(true));

    expect(result.current.premium).toBe(true);
    expect(result.current.isSiteLocked(client.getQueryData<Site>(PLACE_PAGE)!)).toBe(false);
    expect(result.current.isSiteLocked({ ...full, description: "" } as Site)).toBe(false);
  });
});

// A place list fetched without a token is a 200 of teasers, kept for a day: what's unlocked never changed, so
// nothing above fetches it again. Someone with premium would see open places with nothing in them.
describe("teaser repair", () => {
  async function holding(answer: ReturnType<typeof owns>, place: object) {
    const client = phone("user-1", answer);
    client.setQueryData(UNLOCK_KEY, `user-1:${answer.entitlements.map((e) => e.productId).join(",")}`);
    client.setQueryData(PLACES, [place]);
    const gate = await mountGate(client);
    return { client, gate };
  }

  it("fetches the places again when someone with premium holds a teaser", async () => {
    const { client } = await holding(owns(TRIP_PREMIUM_PRODUCT_ID), teaser);

    expect(downloads()).toBe(1);
    expect(pageIsStale(client)).toBe(true);
  });

  it("only once, so a place that stays a teaser can't loop", async () => {
    mockApi.locations.list.mockResolvedValue([teaser]);
    const { client, gate } = await holding(owns(PREMIUM_PRODUCT_ID), teaser);
    await waitFor(() => expect(client.getQueryState(PLACES)?.fetchStatus).toBe("idle"));
    expect(downloads()).toBe(1);

    // The gate stops holding a teaser, then holds one again.
    await act(async () => void client.setQueryData(PLACES, [full]));
    await act(async () => void client.setQueryData(PLACES, [teaser]));
    await gate.rerender({});

    expect(downloads()).toBe(1);
  });

  it("leaves teasers alone without premium: that's the right version for them", async () => {
    await holding(owns(), teaser);

    expect(downloads()).toBe(0);
  });
});

// Security finding S1. A refetch that fails keeps the copy that was there, so after an account change the last
// account's full places are still on the phone. While purchases can't be checked, a full copy is taken as proof that
// this account may see it, so it has to be this account's own copy.
describe("another account's saved places, while purchases can't be checked", () => {
  const free = { id: "p2", isPremium: false, description: "open to everyone" };
  const api = mockApi as unknown as BlacksandsClient<Site>;
  const config: HooksConfig<Site> = {
    appId: "southislandguide",
    queryKeyPrefix: ["southislandguide"],
    storage: AsyncStorage,
    normalizeLocation: (raw) => raw,
  };

  // The map, which works out what's locked only when the places or the gate change, and one place's page. Every
  // render is kept, too: where they end up doesn't show what was on screen for a moment.
  const shown: { uid: string | null; unknown: boolean; open: boolean }[] = [];
  const mountScreens = (client: QueryClient) =>
    renderHook(
      () => {
        const uid = mockSession.status === "authed" ? mockSession.uid! : null;
        const { unknown, isSiteLocked } = useGate(uid);
        const { locations } = useLocations(api, config);
        const { location } = useLocation(api, config, "p1");
        const map = React.useMemo(() => locations.filter((l) => !isSiteLocked(l)).map((l) => l.id), [locations, isSiteLocked]);
        const page = React.useMemo(() => !!location && !isSiteLocked(location), [location, isSiteLocked]);
        shown.push({ uid, unknown, open: page || map.includes("p1") });
        return { unknown, saved: locations.map((l) => l.description), map, page };
      },
      {
        wrapper: ({ children }: { children: React.ReactNode }) => (
          <QueryClientProvider client={client}>
            <IsRestoringProvider value={restoring}>{children}</IsRestoringProvider>
          </QueryClientProvider>
        ),
      },
    );
  type Screens = Awaited<ReturnType<typeof mountScreens>>;

  const settle = async (client: QueryClient) => {
    await act(async () => {});
    await waitFor(() => expect(client.isFetching()).toBe(0));
  };
  const serve = (list: "full" | "fails", page: "full" | "fails") => {
    const down = new Error("no answer");
    if (list === "full") mockApi.locations.list.mockResolvedValue([{ ...full }, { ...free }]);
    else mockApi.locations.list.mockRejectedValue(down);
    if (page === "full") mockApi.locations.get.mockResolvedValue({ ...full });
    else mockApi.locations.get.mockRejectedValue(down);
  };
  const commerceDown = () => mockApi.entitlements.list.mockRejectedValue(new Error("commerce is down"));

  // Account A has premium, and has opened the map and the page: both are full on its phone.
  async function usedByA() {
    signIn("A");
    serve("full", "full");
    const client = newClient();
    client.setQueryData(entitlementsKey("A"), owns(PREMIUM_PRODUCT_ID));
    const view = await mountScreens(client);
    await settle(client);
    expect(view.result.current).toMatchObject({ map: ["p1", "p2"], page: true });
    return { client, view };
  }

  async function change(client: QueryClient, view: Screens, session: () => void) {
    session();
    await view.rerender({});
    await settle(client);
  }

  // The app closed and opened again, with only what it had saved. The cache usually comes back before the sign-in.
  async function restart(client: QueryClient, view: Screens, session: () => void, signInFirst = false) {
    await view.unmount();
    const saved = savedOnPhone(client);
    jest.clearAllMocks();
    startApp();
    const next = newClient();
    mockSession = { status: "loading" };
    if (signInFirst) session();
    restoring = true;
    const nextView = await mountScreens(next);
    restoreOnto(next, saved);
    restoring = false;
    await nextView.rerender({});
    await change(next, nextView, session);
    return { client: next, view: nextView };
  }

  it("A's premium place locks for B at once and after a restart; nothing's removed, and free places stay open", async () => {
    const { client, view } = await usedByA();
    commerceDown();
    serve("fails", "fails");

    await change(client, view, () => signIn("B"));
    const lockedForB = { unknown: true, saved: [full.description, free.description], map: ["p2"], page: false };
    expect(view.result.current).toEqual(lockedForB);

    const reopened = await restart(client, view, () => signIn("B"));
    expect(reopened.view.result.current).toEqual(lockedForB);
  });

  // With no signal B is `unknown` from its first render, before A's copies are marked.
  it("A's premium place isn't open for B for even one render", async () => {
    const { view } = await usedByA();
    onlineManager.setOnline(false);
    shown.length = 0;

    signIn("B");
    await view.rerender({});
    await act(async () => {});

    const forB = shown.filter(({ uid }) => uid === "B");
    expect(forB[0].unknown).toBe(true);
    expect(forB.filter(({ open }) => open)).toEqual([]);
  });

  it("the same holds when the sign-in is back before the saved cache: locked for B, open for A", async () => {
    const forB = await usedByA();
    commerceDown();
    serve("fails", "fails");
    const asB = await restart(forB.client, forB.view, () => signIn("B"), true);
    expect(asB.view.result.current).toMatchObject({ unknown: true, map: ["p2"], page: false });

    const forA = await usedByA();
    forA.client.removeQueries({ queryKey: entitlementsKey("A") });
    commerceDown();
    serve("fails", "fails");
    const asA = await restart(forA.client, forA.view, () => signIn("A"), true);
    expect(asA.view.result.current).toMatchObject({ unknown: true, map: ["p1", "p2"], page: true });
  });

  it.each([
    ["list", { map: ["p1", "p2"], page: false }],
    ["page", { map: ["p2"], page: true }],
  ])("fetching only the %s again for B doesn't make A's other copy B's", async (fetched, shows) => {
    const { client, view } = await usedByA();
    commerceDown();
    serve(fetched === "list" ? "full" : "fails", fetched === "page" ? "full" : "fails");

    await change(client, view, () => signIn("B"));
    expect(view.result.current).toMatchObject({ unknown: true, ...shows });

    serve("fails", "fails");
    const reopened = await restart(client, view, () => signIn("B"));
    expect(reopened.view.result.current).toMatchObject({ unknown: true, ...shows });
  });

  it("B's own full fetch opens, at once and after a restart", async () => {
    const { client, view } = await usedByA();
    commerceDown();

    await change(client, view, () => signIn("B"));
    expect(view.result.current).toMatchObject({ unknown: true, map: ["p1", "p2"], page: true });

    const reopened = await restart(client, view, () => signIn("B"));
    expect(reopened.view.result.current).toMatchObject({ unknown: true, map: ["p1", "p2"], page: true });
  });

  // Asked for with A's sign-in, and answered after B's. Once over a copy A already had, once as the first copy.
  describe.each(["with a saved copy", "with none yet"])("A's request still on its way, %s", (which) => {
    async function askedByA() {
      const used = await usedByA();
      const land: { list?: (v: unknown) => void; page?: (v: unknown) => void } = {};
      if (which === "with none yet") {
        await used.view.unmount();
        used.client.removeQueries({ queryKey: PLACES });
        used.client.removeQueries({ queryKey: PLACE_PAGE });
      }
      mockApi.locations.list.mockReturnValueOnce(new Promise((resolve) => (land.list = resolve)));
      mockApi.locations.get.mockReturnValueOnce(new Promise((resolve) => (land.page = resolve)));
      const view = which === "with none yet" ? await mountScreens(used.client) : used.view;
      await act(async () => {
        void used.client.invalidateQueries({ queryKey: PLACES });
        void used.client.invalidateQueries({ queryKey: PLACE_PAGE });
      });
      expect(Object.keys(land)).toEqual(["list", "page"]);
      commerceDown();
      serve("fails", "fails");
      const landAll = () =>
        act(async () => {
          land.list!([{ ...full }, { ...free }]);
          land.page!({ ...full });
        });
      return { client: used.client, view, landAll };
    }

    it("doesn't count as B's when it lands", async () => {
      const { client, view, landAll } = await askedByA();
      signIn("B");
      await view.rerender({});
      await waitFor(() => expect(view.result.current.unknown).toBe(true));

      await landAll();
      await settle(client);

      expect(view.result.current.map).not.toContain("p1");
      expect(view.result.current.page).toBe(false);
    });

    it("doesn't count as B's when it lands while nobody's signed in", async () => {
      const { client, view, landAll } = await askedByA();
      asGuest();
      await view.rerender({});
      await landAll();
      await settle(client);

      await change(client, view, () => signIn("B"));
      expect(view.result.current.unknown).toBe(true);
      expect(view.result.current.map).not.toContain("p1");
      expect(view.result.current.page).toBe(false);
    });
  });

  // Nothing's on the phone yet, and the list (about 650 KB) is on its way.
  async function firstDownload() {
    const land: ((list: object[]) => void)[] = [];
    mockApi.locations.list.mockImplementation(() => new Promise((resolve) => land.push(resolve)));
    mockApi.locations.get.mockResolvedValue({ ...full });
    mockSession = { status: "loading" };
    const client = newClient();
    const view = await mountScreens(client);
    expect(land).toHaveLength(1);
    return { client, view, land };
  }

  it("leaves a guest's first download to finish, not started again", async () => {
    const { client, view, land } = await firstDownload();
    asGuest();
    await view.rerender({});

    await act(async () => land[0]([{ ...full }, { ...free }]));
    await settle(client);

    expect(land).toHaveLength(1);
    expect(view.result.current.saved).toEqual([full.description, free.description]);
  });

  // Dropped with nothing asked in its place, the screen would have no places until the purchases check is done.
  it("asks again at once for a download it drops at a sign-in", async () => {
    const { view, land } = await firstDownload();
    asGuest();
    await view.rerender({});
    mockApi.entitlements.list.mockReturnValue(new Promise(() => {}));

    signIn("B");
    await view.rerender({});
    expect(land).toHaveLength(2);

    await act(async () => land[0]([{ ...full }, { ...free }]));
    expect(view.result.current.saved).toEqual([]);
    await act(async () => land[1]([{ ...full }, { ...free }]));
    expect(view.result.current.saved).toEqual([full.description, free.description]);
  });

  type Marked = { id: string; otherAccount?: boolean };
  const marks = (client: QueryClient) => ({
    list: client.getQueryData<Marked[]>(PLACES)!.map((p) => [p.id, "otherAccount" in p]),
    page: "otherAccount" in client.getQueryData<Marked>(PLACE_PAGE)!,
  });

  it("marks premium places only, and only B's own fetch of a copy takes that copy's mark off", async () => {
    const { client, view } = await usedByA();
    expect(marks(client)).toEqual({ list: [["p1", false], ["p2", false]], page: false });
    commerceDown();
    serve("fails", "fails");

    // B's fetches fail, and fail again.
    await change(client, view, () => signIn("B"));
    await act(async () => void client.invalidateQueries());
    await settle(client);
    const marked = { list: [["p1", true], ["p2", false]], page: true };
    expect(marks(client)).toEqual(marked);
    const reopened = await restart(client, view, () => signIn("B"));
    expect(marks(reopened.client)).toEqual(marked);

    serve("full", "fails");
    await act(async () => void reopened.client.invalidateQueries());
    await settle(reopened.client);
    expect(marks(reopened.client)).toEqual({ list: [["p1", false], ["p2", false]], page: true });

    serve("fails", "full");
    await act(async () => void reopened.client.invalidateQueries());
    await settle(reopened.client);
    expect(marks(reopened.client)).toEqual({ list: [["p1", false], ["p2", false]], page: false });
  });

  // A guest's own fetch takes the mark off too, so the next sign-in has to put it back.
  it("what's fetched while nobody's signed in isn't taken for B's", async () => {
    const { client, view } = await usedByA();
    await change(client, view, asGuest);
    expect(marks(client)).toEqual({ list: [["p1", false], ["p2", false]], page: false });
    commerceDown();
    serve("fails", "fails");

    await change(client, view, () => signIn("B"));
    expect(marks(client)).toEqual({ list: [["p1", true], ["p2", false]], page: true });
    expect(view.result.current).toMatchObject({ unknown: true, map: ["p2"], page: false });
  });

  it("the same account stays open, at once and after a restart, and fetches nothing again", async () => {
    const { client, view } = await usedByA();
    await view.unmount();
    client.removeQueries({ queryKey: entitlementsKey("A") });
    commerceDown();
    serve("fails", "fails");
    jest.clearAllMocks();

    const again = await mountScreens(client);
    await settle(client);
    expect(again.result.current).toMatchObject({ unknown: true, map: ["p1", "p2"], page: true });

    const reopened = await restart(client, again, () => signIn("A"));
    expect(reopened.view.result.current).toMatchObject({ unknown: true, map: ["p1", "p2"], page: true });
    expect(mockApi.locations.list).not.toHaveBeenCalled();
    expect(mockApi.locations.get).not.toHaveBeenCalled();
  });

  // A's copies from before the last change. The second way, B is gone before its purchases are known.
  it.each(["after B's check fails", "before B's check is done"])("A's earlier copies stay locked back on A, %s", async (when) => {
    const { client, view } = await usedByA();
    if (when === "before B's check is done") mockApi.entitlements.list.mockReturnValue(new Promise(() => {}));
    else commerceDown();
    serve("fails", "fails");
    signIn("B");
    await view.rerender({});
    await act(async () => {});

    client.removeQueries({ queryKey: entitlementsKey("A") });
    commerceDown();
    signIn("A");
    await view.rerender({});
    await waitFor(() => expect(view.result.current.unknown).toBe(true));

    expect(view.result.current).toMatchObject({ map: ["p2"], page: false });
  });

  it("with no record of whose they are, they lock, at once and after a restart", async () => {
    const client = newClient();
    client.setQueryData(PLACES, [{ ...full }, { ...free }]);
    client.setQueryData(PLACE_PAGE, { ...full });
    commerceDown();
    serve("fails", "fails");
    const view = await mountScreens(client);
    await settle(client);
    expect(view.result.current).toMatchObject({ unknown: true, map: ["p2"], page: false });

    const reopened = await restart(client, view, () => signIn("user-1"));
    expect(reopened.view.result.current).toMatchObject({ unknown: true, map: ["p2"], page: false });
  });
});

describe("isSiteLocked", () => {
  const site = (over: Partial<Site> = {}) => ({ ...full, name: "Site", ...over }) as Site;
  const lockedFor = async (answer: object) => (await mountGate(phone("user-1", answer))).result.current.isSiteLocked;
  const lockedWhenUnknown = async () => {
    mockApi.entitlements.list.mockRejectedValue(new Error("commerce is down"));
    const { result } = await mountGate(phone());
    await waitFor(() => expect(result.current.unknown).toBe(true));
    return result.current.isSiteLocked;
  };

  it("never locks a free place", async () => {
    const isSiteLocked = await lockedFor(owns());
    expect(isSiteLocked(site({ isPremium: false }))).toBe(false);
    expect(isSiteLocked(site({ isPremium: undefined }))).toBe(false);
  });

  it("locks a premium place without premium; either premium product opens it, a paid trip doesn't", async () => {
    expect((await lockedFor(owns()))(site())).toBe(true);
    expect((await lockedFor({ ...owns(), paidTrips: 1 }))(site())).toBe(true);
    expect((await lockedFor(owns(PREMIUM_PRODUCT_ID)))(site())).toBe(false);
    expect((await lockedFor(owns(TRIP_PREMIUM_PRODUCT_ID)))(site())).toBe(false);
  });

  // Handed the phone's own copy of the place, as the gate has left it: unmarked only when the phone's record says it was
  // fetched for this account. With no record, the gate marks it as maybe another account's, and it locks.
  it.each([
    ["the phone's record says it was fetched for this account", "user-1", false],
    ["there's no record of whose it is", undefined, true],
  ])("a premium place the api already sent in full, when purchases can't be checked: %s", async (_label, record, locked) => {
    mockApi.entitlements.list.mockRejectedValue(new Error("commerce is down"));
    const client = phone();
    if (record) client.setQueryData([...UNLOCK_KEY, "account"], record);
    const { result } = await mountGate(client);
    await waitFor(() => expect(result.current.unknown).toBe(true));

    expect(result.current.isSiteLocked(client.getQueryData<Site>(PLACE_PAGE)!)).toBe(locked);
  });

  it("still locks a teaser when purchases can't be checked", async () => {
    expect((await lockedWhenUnknown())(site({ description: "" }))).toBe(true);
  });
});
