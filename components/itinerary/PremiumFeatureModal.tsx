import { useEffect, useRef, type ReactNode } from "react";
import { AccessibilityInfo, AppState, View, Text, StyleSheet, Modal, TouchableOpacity, ScrollView, StatusBar } from "react-native";
import { SafeAreaView, type Edges } from "react-native-safe-area-context";
import { X, Sparkles } from "lucide-react-native";

import { CardShell, AppButton } from "@/lib/uiKit";
import { pair, tokens } from "@/lib/ui/tokens";
import { useWideSheet, WIDE_CORNERS } from "@/lib/ui/useWideSheet";
import { WIDE_TOP_MIN } from "@/lib/ui/wideTop";
import { PURCHASE_CHECK_MESSAGE, PURCHASE_CHECK_TITLE, PREMIUM_PRODUCT_ID } from "@/lib/constants/commerce";
import { INCLUDED_HEADING, ONE_PAYMENT, includedIn, includedNote } from "@/lib/constants/paywall";
import { logEvent } from "@/lib/analytics";
import { usePurchaseContext } from "@/lib/iap/PurchaseProvider";
import { PurchasePendingBanner } from "@/components/purchase/PurchasePendingBanner";
import { IncludedIcon } from "@/components/itinerary/IncludedIcon";
import { QUIZ_BUTTON, QUIZ_COLUMN, QuizHead, RoundButton } from "@/components/tripBuilder/quizParts";

type PremiumFeatureModalProps = {
  visible: boolean;
  onClose: () => void;
  onBuy: () => void;
  title?: string;
  message?: string;
  // Entitlements are `unknown`, or the last check failed: this user may already own the unlock, so ask for a re-check
  // instead of a second purchase.
  unverified?: boolean;
  onRetry?: () => void;
  // What the account owns is being checked (the host's gate loading or fetching): nothing is bought then (owner,
  // 2026-12-06), so the button waits. Required, from the gate the host already reads: one read here would mount later
  // than the host's (an editor's stop, a sheet's opening, the builder's taste) and, with no answer saved, ask for it
  // again each time.
  checking: boolean;
  // What it sells and which screen asked, for the paywall_shown event (never a place's name or an id of the user's).
  productId?: string;
  from: "place" | "trip" | "new_trip" | "map" | "builder";
  buyLabel?: string;
  // Paid for already (the builder's paid trip not yet used): nothing is sold, so no price and no paywall_shown.
  paid?: boolean;
  /** The page's own parts, the builder's (other callers draw nothing here): its trip's card, under the title... */
  trip?: ReactNode;
  /** ...and after the list, its days and the questions. */
  more?: ReactNode;
};

// The bar's words stop growing at this size, so the largest text leaves the list its room (A-4: at least 40% of an
// SE's screen; the numbers are in .superpowers/sdd/1.7-app-flow/task-11-report.md). The title, line and list grow fully.
// ponytail: the brief's floor; a device at the largest text size can say whether it goes higher.
const BAR_TEXT_MAX = 1.35;
// The bar's message box: four lines at the normal size, three at the cap; a longer message scrolls inside it.
const MESSAGE_MAX = 72;
// Clear of the clock and the home indicator, read by the native view itself (it has no provider above it in a Modal);
// sideways on a wide screen, where there's no clock, 32 from the top as every wide screen keeps (lib/ui/wideTop).
const PAGE_EDGES: Edges = { top: "maximum", bottom: "additive", left: "additive", right: "additive" };

export function PremiumFeatureModal({
  visible,
  onClose,
  onBuy,
  title = "Rearranging is a Premium feature",
  message = "Unlock Premium to drag your day into the order you want.",
  unverified = false,
  onRetry,
  checking,
  productId = PREMIUM_PRODUCT_ID,
  from,
  buyLabel = "Unlock Premium",
  paid = false,
  trip,
  more,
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
  // While it's checked, a reload after a known answer (the provider forgets it after a trip's grant or a restore) is no
  // "can't check", so the page would sell through it: its button is held instead, there but taking no tap, as the
  // builder's trip page holds its own. So is the paid card's. The can't-check card's Try Again only looks again.
  const held = checking && !unverified;
  // The "can't check" card is no paywall: nothing is offered. Nor is one for what's paid for. Either way it is the short
  // card; anything sold is the page. One Modal for both, see-through, with the page drawn opaque inside it: iOS doesn't
  // reliably change how a Modal is presented while it's open, and this can go from one to the other while it is.
  const sells = !unverified && !paid;
  // Once each time it opens selling (never for the short card), however often it goes to the card and back while open:
  // paywall_shown, and a fresh look at what the account owns (onRetry, the host's recheck), so Buy waits, on the host's
  // `checking`, for an answer asked for after the page opened. One held from before may miss a purchase made on the
  // website since (final review I1).
  const logged = useRef(false);
  useEffect(() => {
    if (!visible) logged.current = false;
    else if (sells && !logged.current) {
      logged.current = true;
      logEvent("paywall_shown", { from, product: productId });
      onRetry?.();
    }
  }, [visible, sells]); // eslint-disable-line react-hooks/exhaustive-deps
  // And again each time the app comes back from the background while it's up selling: left open while Premium is bought
  // on the website, it would sell on the answer from before (R68). Only "background" counts as away: the App Store's
  // sheet and Face ID make the app "inactive" without leaving it.
  useEffect(() => {
    if (!visible || !sells) return;
    let away = false;
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "background") away = true;
      else if (next === "active" && away) {
        away = false;
        onRetry?.();
      }
    });
    return () => subscription.remove();
  }, [visible, sells, onRetry]);
  // The store's own price, when it has answered; the button works without it. The builder's trip page (the one with a
  // trip) says "Unlock This Trip · $X" (the owner's copy pass, 2026-12-07: the dot, as every other caller has it).
  const price = paid ? undefined : prices[productId];
  const label = !price ? buyLabel : trip ? `Unlock This Trip · ${price}` : `${buyLabel} · ${price}`;
  const said = purchaseError?.productId === productId ? purchaseError.message : null;
  // Said aloud once as it comes (the website's error line is an alert; iOS has no live region): each new message for this
  // product while it's open.
  useEffect(() => {
    if (visible && said) AccessibilityInfo.announceForAccessibility(said);
  }, [visible, said]);

  const card = (
    <SafeAreaView edges={["left", "right"]} style={[styles.overlay, wide?.overlay]}>
      <View testID="paywall" style={[styles.wrapper, wide && { margin: 0 }, wide?.card]}>
        <CardShell status="basic" style={[styles.card, wide && WIDE_CORNERS]}>
          <TouchableOpacity
            style={styles.closeButton}
            onPress={onClose}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel="Close"
          >
            <X color={tokens.colors.text2} size={22} />
          </TouchableOpacity>
          <Sparkles color={tokens.colors.selected} size={28} style={styles.icon} />
          <Text style={styles.title}>{unverified ? PURCHASE_CHECK_TITLE : title}</Text>
          <Text style={styles.message}>{unverified ? PURCHASE_CHECK_MESSAGE : message}</Text>
          {said ? <Text style={styles.error}>{said}</Text> : null}
          {busy ? (
            <PurchasePendingBanner />
          ) : (
            <AppButton variant="primary" onPress={unverified ? onRetry : onBuy} fullWidth disabled={held} loading={held}>
              {unverified ? "Try Again" : buyLabel}
            </AppButton>
          )}
        </CardShell>
      </View>
    </SafeAreaView>
  );

  // The website's paywall page (quiz.js showPrice), in the app's words and colours: the round X fixed at the top; the
  // title, the trip, the line, What's included and the rest scrolling; the bar fixed under them (the provider's message
  // for this product, the button or the purchase under way, One payment, Not now).
  const page = (
    <SafeAreaView testID="paywall-page" edges={PAGE_EDGES} style={[styles.page, { paddingTop: wide ? WIDE_TOP_MIN : 0 }]}>
      {/* The clock in the phone's own colour for the page (the place page's is white); back as it was when it shuts. */}
      <StatusBar barStyle="default" />
      <View testID="paywall" accessibilityViewIsModal style={styles.fill}>
        <View testID="paywall-top" style={[styles.column, styles.top]}>
          <RoundButton icon={X} label="Close" onPress={onClose} />
        </View>
        <ScrollView testID="paywall-scroll" style={styles.fill} contentContainerStyle={[styles.column, styles.scroll]}>
          <QuizHead title={title} />
          {trip ? <View style={styles.trip}>{trip}</View> : null}
          <Text style={styles.line}>{message}</Text>
          <Text accessibilityRole="header" style={styles.heading}>
            {INCLUDED_HEADING}
          </Text>
          {/* Each offer's note leads into the list under a trip only; with none above it there is no lead-in (R32). */}
          {trip ? <Text style={styles.note}>{includedNote(productId)}</Text> : null}
          <View testID="paywall-included" style={styles.panel}>
            {includedIn(productId).map(({ name, line }) => (
              <View key={name} accessible accessibilityLabel={`${name}. ${line}`} style={styles.item}>
                <IncludedIcon name={name} />
                <View style={styles.itemWords}>
                  <Text style={styles.itemName}>{name}</Text>
                  <Text style={styles.itemLine}>{line}</Text>
                </View>
              </View>
            ))}
          </View>
          {more}
        </ScrollView>
        <View testID="paywall-bar" style={styles.bar}>
          <View testID="paywall-column" style={[styles.column, styles.barColumn]}>
            {said ? (
              <ScrollView testID="paywall-message" style={styles.messageBox}>
                <Text style={styles.barError} maxFontSizeMultiplier={BAR_TEXT_MAX}>
                  {said}
                </Text>
              </ScrollView>
            ) : null}
            {busy ? (
              <PurchasePendingBanner maxFontSizeMultiplier={BAR_TEXT_MAX} />
            ) : (
              <AppButton variant="primary" fullWidth shape={QUIZ_BUTTON} disabled={held} loading={held} onPress={onBuy}>
                {/* The kit's own label, drawn here so it can stop growing: its size, weight and colour. Held, the kit's own
                    word for a held button too, which it puts only in place of a string label. */}
                <Text style={styles.buyLabel} maxFontSizeMultiplier={BAR_TEXT_MAX}>
                  {held ? "Loading…" : label}
                </Text>
              </AppButton>
            )}
            <Text style={styles.once} maxFontSizeMultiplier={BAR_TEXT_MAX}>
              {ONE_PAYMENT}
            </Text>
            <TouchableOpacity style={styles.later} onPress={onClose} accessibilityRole="button">
              <Text style={styles.laterWords} maxFontSizeMultiplier={BAR_TEXT_MAX}>
                Not Now
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );

  return (
    <Modal visible={visible} transparent animationType={wide?.animation ?? "fade"}>
      {sells ? page : card}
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

  // The page: the app's page colour over the whole screen.
  page: { flex: 1, backgroundColor: tokens.colors.page },
  fill: { flex: 1 },
  // The website's column (.q-body, .q-top, .q-pay-bar): 20 in from the sides, its words at most 480 wide, centred.
  column: { width: "100%", maxWidth: QUIZ_COLUMN, alignSelf: "center", paddingHorizontal: 20 },
  // .q-top: the round X at the right, 8 under the clock.
  top: { alignItems: "flex-end", paddingTop: tokens.space.xs },
  scroll: { paddingTop: 4, paddingBottom: 24 },
  // .q-paytrip: 4 over the card, room under it before the line.
  trip: { marginTop: 4, marginBottom: 20 },
  // .q-body > p
  line: { fontSize: 17, lineHeight: 25, color: tokens.colors.text },
  // .q-pay h3: a step above an item's name, more room above than below.
  heading: { marginTop: 28, marginBottom: 10, fontSize: 21, lineHeight: 26, fontWeight: "800", color: tokens.colors.text },
  // .q-inc-note
  note: { marginBottom: 10, fontSize: 17, lineHeight: 25, color: tokens.colors.text },
  // .q-inc: the list on the pale surface (the website's warm panel), 14 between its items.
  panel: { gap: 14, paddingTop: 14, paddingHorizontal: 16, paddingBottom: 16, borderRadius: 20, backgroundColor: tokens.colors.bgSurface },
  item: { flexDirection: "row", alignItems: "flex-start", gap: 14 },
  itemWords: { flex: 1 },
  itemName: { fontSize: 16, lineHeight: 22, fontWeight: "700", color: tokens.colors.text },
  itemLine: { fontSize: 15, lineHeight: 22, color: tokens.colors.text2 },
  // .q-pay-bar: fixed under the scroll, on the page with a line over it, as the trip page's bar.
  bar: { backgroundColor: tokens.colors.page, borderTopWidth: 1, borderTopColor: tokens.colors.line },
  barColumn: { gap: tokens.space.xs, paddingTop: tokens.space.sm, paddingBottom: 4 },
  messageBox: { maxHeight: MESSAGE_MAX, flexGrow: 0 },
  barError: { fontSize: 13, lineHeight: 18, color: tokens.colors.danger, textAlign: "center" },
  // AppButton's own label at QUIZ_BUTTON's size (lib/uiKit, the engine's resolveButtonLook): white on the orange.
  buyLabel: { fontSize: QUIZ_BUTTON.labelSize, fontWeight: QUIZ_BUTTON.labelWeight, textAlign: "center", color: tokens.button.primary.text },
  // .q-once: the one-payment line, small and centred.
  once: { fontSize: 13, lineHeight: 18, fontWeight: "600", color: tokens.colors.text, textAlign: "center" },
  // .q-again on the page: quiet, underlined, a full finger tall.
  later: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  laterWords: { fontSize: 15, lineHeight: 20, color: tokens.colors.text2, textDecorationLine: "underline" },
});
