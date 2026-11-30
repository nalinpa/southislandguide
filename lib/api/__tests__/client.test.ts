// What the app owns and registers goes to commerce. Without its address the client has no entitlements at all: the
// gate would take everyone to own nothing, and no purchase could be registered.
jest.mock("@/lib/api/auth", () => ({ getToken: async () => "tok123" }));

import { client } from "@/lib/api";

it("asks commerce what the account owns, for this app", async () => {
  const fetch = jest.spyOn(globalThis, "fetch").mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ ok: true, data: { entitlements: [], paidTrips: 1 } }),
  } as Response);

  expect(await client.entitlements!.list()).toEqual({ entitlements: [], paidTrips: 1 });
  expect(fetch.mock.calls[0][0]).toBe("https://commerce.blacksands.app/v1/apps/southislandguide/entitlements");
  fetch.mockRestore();
});
