import { useRef } from "react";

// Whether what the account owns can't be checked, kept through a reload of that same account's answer. Try again asks
// again, and with no answer saved react-query clears the error and goes pending: the gate (useEntitlementGate) then says
// loading, not unknown, until the answer comes or fails again. Read as it is, an open "can't check" card would shut, or
// turn into the sale page with its Buy button, for that reload. So it is kept as of the last settled answer, and whose:
// while the same account's answer loads after a "can't check" it still can't check. A first load is not, nor another
// account's (a guest's before a sign-in, a switch): they never had that answer. An answer that comes clears it.
export function useCantCheck(gate: { loading: boolean; unknown: boolean }, uid: string | null) {
  const lastSettled = useRef<{ uid: string | null; unknown: boolean } | null>(null);
  if (!gate.loading) lastSettled.current = { uid, unknown: gate.unknown };
  return gate.unknown || (gate.loading && !!lastSettled.current?.unknown && lastSettled.current.uid === uid);
}
