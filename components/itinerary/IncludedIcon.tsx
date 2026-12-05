import type { ReactElement } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";

import { tokens } from "@/lib/ui/tokens";
import { ON_PHOTO } from "@/components/tripBuilder/quizParts";

// The paywall's "What's included" pictures, from the website's (kiwiguide-site public/plan/quiz.js INC_ICON), by the
// item's name. In the app's colours (owner, "stick w current colours"): white on the teal tile; the website's yellow and
// white parts white, its red and teal details the tile's teal, so they read as cut out of the white.
const W = ON_PHOTO;
const T = tokens.colors.accent;

const PICTURES: Record<string, ReactElement> = {
  "Your custom trip": (
    <>
      <Path d="M5 19c3-6 9 1 12-6" fill="none" stroke={W} strokeWidth={1.8} strokeLinecap="round" strokeDasharray="0.1 3.2" />
      <Circle cx={5} cy={19} r={2.4} fill={W} />
      <Path d="M17 2.5A4.5 4.5 0 0 0 12.5 7c0 3.2 4.5 7.5 4.5 7.5s4.5-4.3 4.5-7.5A4.5 4.5 0 0 0 17 2.5z" fill={W} />
      <Circle cx={17} cy={7} r={1.7} fill={T} />
    </>
  ),
  "Every place in the guide": (
    <>
      <Path d="M2.5 5.2c3-1.2 6.1-.9 8.7.8v13.3c-2.6-1.6-5.7-1.9-8.7-.8z" fill={W} />
      <Path d="M21.5 5.2c-3-1.2-6.1-.9-8.7.8v13.3c2.6-1.6 5.7-1.9 8.7-.8z" fill={W} />
      <Path d="M15.2 9.5h3.8M15.2 12.5h3.8" stroke={T} strokeWidth={1.4} strokeLinecap="round" />
    </>
  ),
  "Every suggested trip": (
    <>
      <Rect x={11} y={2} width={2} height={20} rx={1} fill={W} />
      <Path d="M4 4.5h13.2l3.3 3.25L17.2 11H4z" fill={W} />
      <Path d="M20 12.5H6.8l-3.3 3.25L6.8 19H20z" fill={W} />
    </>
  ),
  "Plan your own trips": (
    <>
      <Rect x={3} y={5} width={18} height={16} rx={3} fill={W} />
      <Rect x={6.5} y={2.5} width={2.2} height={5} rx={1.1} fill={W} />
      <Rect x={15.3} y={2.5} width={2.2} height={5} rx={1.1} fill={W} />
      <Path d="M12 10.5v7M8.5 14h7" stroke={T} strokeWidth={2.2} strokeLinecap="round" />
    </>
  ),
  "Change anything": (
    <>
      <Path d="M8 3 2.5 9h3.8v12h3.4V9h3.8z" fill={W} />
      <Path d="M16 21l5.5-6h-3.8V3h-3.4v12h-3.8z" fill={W} />
    </>
  ),
  "Every place on the map": (
    <>
      <Path d="M2.5 6.5l6-2 7 2 6-2v13l-6 2-7-2-6 2z" fill={W} />
      {/* The middle panel, a shade of the tile on the white (the website's is white over its yellow). */}
      <Path d="M8.5 4.5l7 2v13l-7-2z" fill={T} fillOpacity={0.25} />
      <Path d="M12 6.8a3 3 0 0 0-3 3c0 2.2 3 5.2 3 5.2s3-3 3-5.2a3 3 0 0 0-3-3z" fill={T} />
      <Circle cx={12} cy={9.8} r={1.1} fill={W} />
    </>
  ),
};

/** An item's picture, white on a 40 pt teal tile (the website's .q-inc svg). A name it doesn't know: the tile alone. */
export function IncludedIcon({ name }: { name: string }) {
  return (
    <View testID="included-icon" style={styles.tile}>
      <Svg width={24} height={24} viewBox="0 0 24 24">
        {PICTURES[name] ?? null}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { width: 40, height: 40, borderRadius: 12, backgroundColor: tokens.colors.accent, alignItems: "center", justifyContent: "center" },
});
