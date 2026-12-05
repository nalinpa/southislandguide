import { useCallback, useMemo, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHalves, useWide } from "@blacksands/ui";

import { tokens } from "@/lib/ui/tokens";
import { wideTop } from "@/lib/ui/wideTop";
import { usePlaceLookup } from "@/lib/hooks/usePlaceLookup";
import { areaImage } from "@/lib/areaImages";
import { CATEGORY_CONFIG } from "@/components/map/SiteMarker";
import { TripOverview } from "@/components/itinerary/TripOverview";
import { GuestDayView } from "@/components/itinerary/GuestDayView";
import type { ItineraryDay } from "@/lib/models";

type Props = {
  title: string;
  days: ItineraryDay[];
  /** A tap on the trip: a day's row; on a wide screen, unless `browse`, the day beside the list too. */
  onTap: () => void;
  /** Above the trip's name, inside the scroll. */
  header?: ReactNode;
  /** After the last day, inside the scroll (the builder's trip page: where each activity is, the season tip). */
  below?: ReactNode;
  /** In a bar fixed under the trip: the guest's sign-in row, the builder's Unlock button. */
  footer?: ReactNode;
  /** Wide: a tap on a row opens that day beside the list, and a tap on a stop opens its place (the guest's sample).
   *  Left out, day 1 stays beside the list and every tap is onTap's (the builder's taste). */
  browse?: boolean;
};

// A trip shown locked, drawn by the real trip view (owner, 2026-11-10, mockup B): the guest's sample on the Trips tab,
// and the builder's taste of a trip not paid for yet (docs/plans/1.7-design.md, call 1). No dates, as it isn't booked.
// On the open Duo or an iPad the list sits on the list side with a day beside it (the signed-in trip's split,
// ItineraryDetailView). Same tree on every width, so a fold keeps the list's scroll and the open day.
export function LockedTrip({ title, days, onTap, header, below, footer, browse = false }: Props) {
  const { places, list } = usePlaceLookup();
  const imageFor = useCallback((areaId: string) => areaImage(areaId, list), [list]);
  const wide = useWide();
  const { upright } = useHalves();
  const insets = useSafeAreaInsets();
  // Wide: the day shown read-only on the right (the phone's tap is onTap's instead).
  const [selectedDay, setSelectedDay] = useState(0);
  const icons = useMemo(() => new Map(list.map((p) => [p.id, (CATEGORY_CONFIG[p.category?.[0]] ?? CATEGORY_CONFIG.other).Icon])), [list]);
  const day = (
    <GuestDayView
      days={days}
      index={selectedDay}
      places={places}
      iconFor={(id) => icons.get(id) ?? CATEGORY_CONFIG.other.Icon}
      onTap={browse ? undefined : onTap}
    />
  );

  return (
    <>
      <View style={styles.row}>
        <View
          testID="trip-list-pane"
          style={[styles.flex1, wide && { flex: upright ? 1 : 2, backgroundColor: tokens.colors.band, paddingTop: wideTop(insets.top, insets.top + 16) - 16 }]}
        >
          <TripOverview
            wide={wide}
            selectedDay={selectedDay}
            onSelectDay={browse ? setSelectedDay : undefined}
            title={title}
            days={days}
            places={places}
            imageFor={imageFor}
            onOpenDay={onTap}
            locked
            header={header}
            footer={below}
          />
        </View>
        {wide ? (
          <View testID="trip-day-pane" style={{ flex: upright ? 1 : 3 }}>
            {browse ? (
              day
            ) : (
              // Any tap on the day asks too; a scroll is the day's own. Not one element for VoiceOver: its stops are.
              <Pressable accessible={false} onPress={onTap} style={styles.flex1}>
                {day}
              </Pressable>
            )}
          </View>
        ) : null}
      </View>
      {footer ? <View style={styles.bar}>{footer}</View> : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  row: { flex: 1, flexDirection: "row" },
  // Fixed under the trip, on the white page with a line over it (design sweep, round 2 of the Trips tab).
  bar: {
    paddingHorizontal: tokens.space.md,
    paddingVertical: 12,
    backgroundColor: tokens.colors.page,
    borderTopWidth: 1,
    borderTopColor: tokens.colors.line,
  },
});
