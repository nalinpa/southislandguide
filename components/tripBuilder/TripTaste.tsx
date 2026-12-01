import { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppButton } from "@/lib/uiKit";
import { tokens } from "@/lib/ui/tokens";
import { usePurchaseContext } from "@/lib/iap/PurchaseProvider";
import { PurchasePendingBanner } from "@/components/purchase/PurchasePendingBanner";
import { LockedTrip } from "@/components/itinerary/LockedTrip";
import { tripBody, type QuizTrip } from "@/lib/tripBuilder/quizTrips";
import type { TripOffer } from "@/lib/tripBuilder/tripOffer";

type Props = {
  trip: QuizTrip;
  /** What keeping it costs; null while that isn't known (what the account owns is loading, or can't be checked). */
  offer: TripOffer | null;
  /** A tap on the trip, or on the button. */
  onUnlock: () => void;
  /** A purchase under way, or waited on: shown in the purchase's own words, in place of the button. */
  busy?: boolean;
  /** The button waits, and takes no tap (the trip being saved, or what the account owns still loading). */
  held?: boolean;
  /** Over the button: the purchase's message, or why it can't go on. */
  message?: string | null;
  /** In place of Unlock, a Try Again that only checks again. */
  onRetry?: () => void;
};

// A taste of a trip built for the answers, before it's paid for (docs/plans/1.7-design.md, decision 3 and calls 1
// and 2): the guest's locked trip view, the list of days on a phone and day 1 beside it on a wide screen. Scrolling is
// free; any tap on the trip asks to unlock it, and so does the button fixed under it, with the App Store's price.
export function TripTaste({ trip, offer, onUnlock, busy = false, held = false, message, onRetry }: Props) {
  const { prices } = usePurchaseContext();
  const insets = useSafeAreaInsets();
  // The trip as the app draws one, each stop with an id. Dated in the past, as the guest's sample is: the locked view
  // shows no dates, and no row is ever today.
  const days = useMemo(() => {
    let n = 0;
    return tripBody(trip, "2026-02-01", () => `taste_${++n}`).days;
  }, [trip]);
  // Only the store's own price, for what is sold: none for a paid trip, nor before the store answers (B6).
  const price = offer?.kind === "buy" ? prices[offer.productId] : undefined;

  return (
    <LockedTrip
      title={trip.label}
      days={days}
      onTap={onUnlock}
      footer={
        <View testID="taste-foot" style={[styles.foot, { paddingBottom: insets.bottom }]}>
          {message ? <Text style={styles.message}>{message}</Text> : null}
          {busy ? (
            <PurchasePendingBanner />
          ) : (
            <AppButton fullWidth disabled={held} loading={held} onPress={onRetry ?? onUnlock}>
              {onRetry ? "Try Again" : price ? `Unlock This Trip · ${price}` : "Unlock This Trip"}
            </AppButton>
          )}
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  foot: { gap: tokens.space.xs },
  // The paywall's own line for the same (PremiumFeatureModal).
  message: { fontSize: 13, color: tokens.colors.danger, textAlign: "center" },
});
