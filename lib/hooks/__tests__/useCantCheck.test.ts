// "Can't check", kept through Try again's reload of the same account's answer (the paywall cards and the builder's
// useUnlock read it). The real hook, given the gate's loading and unknown as useEntitlementGate gives them for a reload
// with no answer saved: loading, and not unknown.
import { renderHook } from "@testing-library/react-native";

import { useCantCheck } from "@/lib/hooks/useCantCheck";

type Props = { loading: boolean; unknown: boolean; uid: string | null };
const CANT_CHECK = { loading: false, unknown: true };
const LOADING = { loading: true, unknown: false };
const KNOWN = { loading: false, unknown: false };

const start = (props: Props) => renderHook((p: Props) => useCantCheck(p, p.uid), { initialProps: props });

describe("useCantCheck", () => {
  it("can't check while the gate says so", async () => {
    const { result } = await start({ ...CANT_CHECK, uid: "uid-1" });
    expect(result.current).toBe(true);
  });

  it("keeps can't check through a reload of the same account's answer, and after it fails again", async () => {
    const { result, rerender } = await start({ ...CANT_CHECK, uid: "uid-1" });

    await rerender({ ...LOADING, uid: "uid-1" });
    expect(result.current).toBe(true);
    await rerender({ ...LOADING, uid: "uid-1" });
    expect(result.current).toBe(true);

    await rerender({ ...CANT_CHECK, uid: "uid-1" });
    expect(result.current).toBe(true);
    await rerender({ ...LOADING, uid: "uid-1" });
    expect(result.current).toBe(true);
  });

  it("is not can't check on a first load", async () => {
    const { result } = await start({ ...LOADING, uid: "uid-1" });
    expect(result.current).toBe(false);
  });

  it("clears once an answer comes, and the next reload is a plain load", async () => {
    const { result, rerender } = await start({ ...CANT_CHECK, uid: "uid-1" });
    await rerender({ ...LOADING, uid: "uid-1" });

    await rerender({ ...KNOWN, uid: "uid-1" });
    expect(result.current).toBe(false);
    await rerender({ ...LOADING, uid: "uid-1" });
    expect(result.current).toBe(false);
  });

  it.each([
    ["another account", "uid-2"],
    ["a guest", null],
  ])("never hands can't check to %s", async (_who, uid) => {
    const { result, rerender } = await start({ ...CANT_CHECK, uid: "uid-1" });

    await rerender({ ...LOADING, uid });
    expect(result.current).toBe(false);
  });
});
