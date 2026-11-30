import { useEffect } from "react";
import { Alert } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQueryClient } from "@tanstack/react-query";

import { QUERY_KEY_PREFIX } from "@/lib/hooksBag";
import { useEntitlementGate } from "@/lib/hooks/useEntitlementGate";
import { useSession } from "@/lib/providers/SessionProvider";
import { useTourIfAny } from "@/lib/tour/TourContext";
import { TOUR_SEEN_KEY } from "@/lib/tour/TourAutoStart";

// Set when the message is shown, not when it is dismissed: shown once per install.
export const EARLY_ADOPTER_SHOWN_KEY = "earlyAdopterNotice.shown";
// The id the engine gives a premium it granted to an account made before 1.7; a bought one carries the store's.
const GIFT_PURCHASE_ID = "gift_early_adopter";

// Tells an account given premium as an early adopter, once, that it was a gift.
// The answer is the entitlements query's own cache (the gate keeps it fresh): no second request.
export function useEarlyAdopterNotice(): void {
  const { session } = useSession();
  const uid = session.status === "authed" ? session.uid : null;
  const { loading, unknown } = useEntitlementGate(uid);
  const tourActive = !!useTourIfAny()?.active;
  const queryClient = useQueryClient();
  const answer = uid
    ? queryClient.getQueryData<{ entitlements: { purchaseId: string }[] }>([...QUERY_KEY_PREFIX, "entitlements", uid])
    : undefined;
  const gifted = !!answer?.entitlements.some((e) => e.purchaseId === GIFT_PURCHASE_ID);

  useEffect(() => {
    // Not while the answer is unsettled or can't be had, and not over the opening tour. The tour
    // marks itself seen as it starts, so a first launch (not yet seen) waits for it to start and end.
    if (!gifted || loading || unknown || tourActive) return;
    let cancelled = false;
    (async () => {
      const [shown, tourSeen] = await Promise.all([
        AsyncStorage.getItem(EARLY_ADOPTER_SHOWN_KEY),
        AsyncStorage.getItem(TOUR_SEEN_KEY),
      ]);
      if (cancelled || shown || tourSeen !== "1") return;
      await AsyncStorage.setItem(EARLY_ADOPTER_SHOWN_KEY, "1");
      Alert.alert(
        "Premium Is Yours",
        "Thanks for using Kiwi Guide early. Every place and every trip feature is unlocked on your account, free.",
        [{ text: "OK" }],
      );
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [gifted, loading, unknown, tourActive]);
}
