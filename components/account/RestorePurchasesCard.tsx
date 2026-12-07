// components/account/RestorePurchasesCard.tsx
import React, { useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import * as Sentry from "@sentry/react-native";

import { usePurchaseContext, UID_MISMATCH_MESSAGE } from "@/lib/iap/PurchaseProvider";
import { tokens } from "@/lib/ui/tokens";

export function RestorePurchasesCard() {
  const { restore } = usePurchaseContext();
  const [restoring, setRestoring] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const handleRestore = async () => {
    setRestoring(true);
    setMessage(null);
    try {
      const result = await restore();
      if (result.mismatch) setMessage(UID_MISMATCH_MESSAGE);
      else if (result.restored > 0) setMessage(`Restored ${result.restored} purchase${result.restored === 1 ? "" : "s"}.`);
      else if (result.failed > 0) setMessage("Couldn’t restore your purchases. Try again.");
      // Not "Nothing to restore.": a purchase made on the website may have just come in with this tap (final review M2).
      else setMessage("Your purchases are up to date.");
    } catch (e) {
      Sentry.captureException(e);
      setMessage("Couldn’t restore your purchases. Try again.");
    } finally {
      setRestoring(false);
    }
  };

  return (
    <View style={styles.section}>
      <Text style={styles.sectionLabel}>Purchases</Text>
      <Text style={styles.line}>Already bought Premium? Restore it here.</Text>
      {message && <Text style={styles.line}>{message}</Text>}
      <TouchableOpacity
        style={[styles.button, restoring && styles.buttonDisabled]}
        onPress={handleRestore}
        disabled={restoring}
        activeOpacity={0.6}
        accessibilityRole="button"
      >
        <Text style={styles.buttonText}>{restoring ? "Restoring…" : "Restore Purchases"}</Text>
      </TouchableOpacity>
    </View>
  );
}

// The Account tab's own: DangerZoneCard's section name, over OfflineMapCard's words and
// outlined button.
const styles = StyleSheet.create({
  section: { paddingHorizontal: tokens.space.md, paddingTop: 14, paddingBottom: 16, gap: 4 },
  sectionLabel: { fontSize: 13, fontWeight: "600", color: tokens.colors.textMuted },
  line: { fontSize: 14, color: tokens.colors.text2, lineHeight: 20 },
  button: {
    alignSelf: "stretch",
    height: 44,
    marginTop: 8,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: tokens.colors.selected,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  buttonDisabled: { opacity: 0.4 },
  buttonText: { fontSize: 16, fontWeight: "600", color: tokens.colors.selected },
});
