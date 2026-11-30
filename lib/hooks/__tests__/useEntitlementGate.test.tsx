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

import React from "react";
import {
  IsRestoringProvider,
  QueryClient,
  QueryClientProvider,
  dehydrate,
  hydrate,
  notifyManager,
  onlineManager,
} from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";

import { PREMIUM_PRODUCT_ID, TRIP_PREMIUM_PRODUCT_ID } from "@/lib/constants/commerce";
import type { Site } from "@/lib/models";

// react-query batches observer updates via a real setTimeout by default, which fires
// outside of any act() and can leak into the next test's render. Make it synchronous for tests.
notifyManager.setScheduler((cb) => cb());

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
    const saved = JSON.parse(JSON.stringify(dehydrate(before)));
    mockApi.locations.list.mockClear();
    startApp();
    const client = newClient();
    mockSession = { status: "loading" };
    restoring = true;
    const gate = await mountGate(client);

    hydrate(client, saved);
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

  it("doesn't lock a premium place the api already sent in full when purchases can't be checked", async () => {
    expect((await lockedWhenUnknown())(site())).toBe(false);
  });

  it("still locks a teaser when purchases can't be checked", async () => {
    expect((await lockedWhenUnknown())(site({ description: "" }))).toBe(true);
  });
});
