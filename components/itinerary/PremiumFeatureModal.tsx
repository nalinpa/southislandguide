import { useEffect } from "react";
import { View, Text, StyleSheet, Modal, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { X, Sparkles } from "lucide-react-native";

import { CardShell, AppButton } from "@/lib/uiKit";
import { pair, tokens } from "@/lib/ui/tokens";
import { useWideSheet, WIDE_CORNERS } from "@/lib/ui/useWideSheet";
import { PURCHASE_CHECK_MESSAGE, PURCHASE_CHECK_TITLE, PREMIUM_PRODUCT_ID } from "@/lib/constants/commerce";
import { logEvent } from "@/lib/analytics";
import { usePurchaseContext } from "@/lib/iap/PurchaseProvider";
import { PurchasePendingBanner } from "@/components/purchase/PurchasePendingBanner";

type PremiumFeatureModalProps = {
  visible: boolean;
  onClose: () => void;
  onBuy: () => void;
  title?: string;
  message?: string;
  // Entitlements are `unknown`: this user may already own the unlock, so ask for a re-check
  // instead of a second purchase.
  unverified?: boolean;
  onRetry?: () => void;
  // What it sells and which screen asked, for the paywall_shown event (never a place's name or an id of the user's).
  productId?: string;
  from: "place" | "trip" | "new_trip" | "map" | "builder";
  buyLabel?: string;
  // Paid for already (the builder's paid trip not yet used): nothing is sold, so no price and no paywall_shown.
  paid?: boolean;
};

export function PremiumFeatureModal({
  visible,
  onClose,
  onBuy,
  title = "Rearranging is a Premium feature",
  message = "Unlock Premium to drag and reorder your day exactly how you want it.",
  unverified = false,
  onRetry,
  productId = PREMIUM_PRODUCT_ID,
  from,
  buyLabel = "Unlock Trip Planning",
  paid = false,
}: PremiumFeatureModalProps) {
  // The Unlock button used to close this modal and then buy. Two things hid every outcome:
// StoreKit shows no sheet at all when the Apple ID already owns the product — it just
// redelivers the existing transaction — and the register call for a transaction bound to
// another app account comes back 403, whose message only sites/[siteId] ever rendered.
// So the modal closed and nothing else was ever seen. It now stays up and shows the
// purchase state itself; the owner retires it when the entitlement lands.
  // Read the purchase state here rather than making every caller plumb it through.
  const { purchasingProductId, pendingProductId, error: purchaseError, prices } = usePurchaseContext();
  const wide = useWideSheet("dialog");
  const busy = purchasingProductId === productId || pendingProductId === productId;
  // The "can't check" card is no paywall: nothing is offered. Nor is one for what's paid for.
  const paywall = visible && !unverified && !paid;
  useEffect(() => {
    if (paywall) logEvent("paywall_shown", { from, product: productId });
  }, [paywall]); // eslint-disable-line react-hooks/exhaustive-deps
  // The store's own price, when it has answered; the button works without it.
  const price = paid ? undefined : prices[productId];

  return (
    <Modal visible={visible} transparent animationType={wide?.animation ?? "fade"}>
      <SafeAreaView edges={["left", "right"]} style={[styles.overlay, wide?.overlay]}>
        <View testID="paywall" style={[styles.wrapper, wide && { margin: 0 }, wide?.card]}>
          <CardShell status="basic" style={[styles.card, wide && WIDE_CORNERS]}>
            <TouchableOpacity style={styles.closeButton} onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <X color={tokens.colors.text2} size={22} />
            </TouchableOpacity>
            <Sparkles color={tokens.colors.selected} size={28} style={styles.icon} />
            <Text style={styles.title}>{unverified ? PURCHASE_CHECK_TITLE : title}</Text>
            <Text style={styles.message}>{unverified ? PURCHASE_CHECK_MESSAGE : message}</Text>
            {purchaseError?.productId === productId && (
              <Text style={styles.error}>{purchaseError.message}</Text>
            )}
            {busy ? (
              <PurchasePendingBanner />
            ) : (
              <AppButton variant="primary" onPress={unverified ? onRetry : onBuy} fullWidth>
                {unverified ? "Try Again" : price ? `${buyLabel} · ${price}` : buyLabel}
              </AppButton>
            )}
          </CardShell>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: pair("rgba(36,26,18,0.75)", "rgba(0,0,0,0.8)"), justifyContent: "flex-end" },
  wrapper: { margin: tokens.space.md, marginBottom: 40 },
  card: { alignItems: "center", padding: tokens.space.lg, paddingTop: tokens.space.xl },
  closeButton: { position: "absolute", top: 12, right: 12, padding: 6 },
  icon: { marginBottom: tokens.space.sm },
  title: { fontSize: 18, fontWeight: "800", color: tokens.colors.text, textAlign: "center", marginBottom: tokens.space.xs },
  error: { fontSize: 13, color: tokens.colors.danger, textAlign: "center", marginBottom: tokens.space.md },
  message: { fontSize: 14, color: tokens.colors.text2, textAlign: "center", marginBottom: tokens.space.lg },
});
