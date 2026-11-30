// The token the shared api client attaches, as rotorua-guide's: it waits for sign-in to be restored, and asks for a
// fresh token once if the cached one fails. A request for places that goes out without a token is answered with
// premium teasers, which the app then keeps as if they were the places.
jest.mock("@/lib/firebase", () => ({ auth: { currentUser: null, authStateReady: jest.fn() } }));

import { auth } from "@/lib/firebase";
import { getToken } from "@/lib/api/auth";

type MockAuth = { currentUser: { getIdToken: jest.Mock } | null; authStateReady: jest.Mock };
const mockAuth = auth as unknown as MockAuth;

beforeEach(() => {
  mockAuth.currentUser = null;
  mockAuth.authStateReady.mockReset().mockResolvedValue(undefined);
});

describe("getToken", () => {
  it("returns null when there is no signed-in user", async () => {
    await expect(getToken()).resolves.toBeNull();
  });

  it("waits for the saved sign-in before reading who's signed in", async () => {
    let restored!: () => void;
    mockAuth.authStateReady.mockReturnValue(new Promise<void>((resolve) => (restored = resolve)));
    const getIdToken = jest.fn().mockResolvedValue("tok123");
    const token = getToken();

    // As at a cold start: nobody's signed in until Firebase has read the saved sign-in.
    mockAuth.currentUser = { getIdToken };
    restored();

    await expect(token).resolves.toBe("tok123");
  });

  it("returns the current user's cached id token", async () => {
    const getIdToken = jest.fn().mockResolvedValue("tok123");
    mockAuth.currentUser = { getIdToken };

    await expect(getToken()).resolves.toBe("tok123");
    expect(getIdToken.mock.calls).toEqual([[]]);
  });

  it("asks for a fresh token, once, when the cached one fails", async () => {
    const getIdToken = jest.fn().mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce("fresh");
    mockAuth.currentUser = { getIdToken };

    await expect(getToken()).resolves.toBe("fresh");
    expect(getIdToken.mock.calls).toEqual([[], [true]]);
  });

  it("lets a token failure reach the client rather than inventing a token, after one more try", async () => {
    const getIdToken = jest.fn().mockRejectedValue(new Error("network"));
    mockAuth.currentUser = { getIdToken };

    await expect(getToken()).rejects.toThrow("network");
    expect(getIdToken.mock.calls).toEqual([[], [true]]);
  });

  it("doesn't wait for good when sign-in can't be restored", async () => {
    mockAuth.authStateReady.mockRejectedValue(new Error("auth/internal-error"));

    await expect(getToken()).rejects.toThrow("auth/internal-error");
  });
});
