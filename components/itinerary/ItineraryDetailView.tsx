// components/itinerary/ItineraryDetailView.tsx
//
// Extracted from app/(app)/(tabs)/itinerary/[itineraryId].tsx so it can be
// rendered two ways: as the routed detail screen (tripId from the URL), or
// rendered directly inline by itinerary/index.tsx for a non-premium user's
// single trip — no cross-route navigation, so the Tabs navigator never loses
// track of which tab it's on. See TASKS.md for the bug this fixed: the old
// router.push/replace-based auto-redirect could leave the tab stuck showing
// a permanent loading state after navigating away and back.
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, AppState, Alert, Modal, PanResponder, type ScrollViewInstance } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import { randomUUID } from "expo-crypto";
import { Car, Plus, MoreHorizontal, X, Navigation } from "lucide-react-native";
import * as Sentry from "@sentry/react-native";
import * as Haptics from "expo-haptics";
import { useHalves, useWide } from "@blacksands/ui";

import { Screen, LoadingState, ErrorCard, AppText, AppButton, AppIconButton, components } from "@/lib/uiKit";
import { TopBar } from "@/components/layout/TopBar";
import { EditItemModal } from "@/components/itinerary/EditItemModal";
import { PremiumFeatureModal } from "@/components/itinerary/PremiumFeatureModal";
import { DeleteTripModal } from "@/components/itinerary/DeleteTripModal";
import { CreateItineraryModal } from "@/components/itinerary/CreateItineraryModal";
import { NoteCard } from "@/components/itinerary/NoteCard";
import { DriveBlock } from "@/components/itinerary/DriveBlock";
import { TripOverview, dateParts, routeLine } from "@/components/itinerary/TripOverview";
import { TripViewSwitch, type TripView } from "@/components/itinerary/TripViewSwitch";
import { daySwipeHandlers } from "@/components/itinerary/daySwipe";
import { cardLift, darkEdge, pair, tokens } from "@/lib/ui/tokens";
import { useWideSheet } from "@/lib/ui/useWideSheet";
import { wideTop } from "@/lib/ui/wideTop";
import { CATEGORY_CONFIG } from "@/components/map/SiteMarker";
import { slotRangeLabel, tripSummary } from "@/lib/utils/itineraryPhysics";
import { useSession } from "@/lib/providers/SessionProvider";
import { useItineraries } from "@/lib/hooks/useItineraries";
import { useEntitlementGate } from "@/lib/hooks/useEntitlementGate";
import { useCantCheck } from "@/lib/hooks/useCantCheck";
import { usePlaceLookup } from "@/lib/hooks/usePlaceLookup";
import { usePurchaseContext } from "@/lib/iap/PurchaseProvider";
import {
  dayLegs,
  dayStartSiteId,
  moveItemToDay,
  packTrip,
  redateTrip,
  timelineOffsetForMinutes,
  tryEdit,
  type DayLeg,
} from "@/lib/utils/itineraryPhysics";
import { areaName } from "@/lib/areas";
import { areaHub } from "@/lib/utils/transitMatrix";
import { dayRouteUrl } from "@/lib/utils/dayRoute";
import { openMaps, phoneIsOutsideNZ } from "@/lib/utils/directions";
import { addTripToCalendar } from "@/lib/tripCalendar";
import { useReplaced } from "@/lib/tripReplaced";
import { setPendingSlot } from "@/lib/pendingSlot";
import { areaImage } from "@/lib/areaImages";
import { PLANNER } from "@/lib/constants/gameplay";
import { PREMIUM_PRODUCT_ID } from "@/lib/constants/commerce";
import type { Itinerary, ItineraryDay, ItineraryItem } from "@/lib/models";

const { SLOT_HEIGHT, MAX_GRID_SLOTS, HOLD_TO_DRAG_MS } = PLANNER;
// The buzz when a held place or drive picks up: the sign that it will now move.
const liftBuzz = () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

const generateTimeSlots = () => {
  const slots = [];
  for (let i = 0; i <= MAX_GRID_SLOTS; i++) {
    const totalMinutes = 8 * 60 + i * 30;
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    const ampm = hours >= 12 ? "PM" : "AM";
    const displayHour = hours > 12 ? hours - 12 : hours === 0 ? 12 : hours;
    slots.push({
      id: `${hours}:${minutes.toString().padStart(2, "0")}`,
      // "11 AM": the short form hands its width to the blocks (design sweep, the Days view).
      label: minutes === 0 ? `${displayHour} ${ampm}` : "",
    });
  }
  return slots;
};
const TIME_SLOTS = generateTimeSlots();
// Where every block starts, from the screen's left edge: the place blocks, the drives and
// the short drives between two stops. The hour lines start here too.
const BLOCK_LEFT = 64;
const shortDrive = (minutes: number) => `${minutes} min drive`;

function localIsoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatDayDate(iso: string): string {
  return new Date(iso + "T00:00:00").toLocaleDateString("en-NZ", { day: "numeric", month: "short" });
}

const bySlot = (a: ItineraryItem, b: ItineraryItem) => (a.slotIndex || 0) - (b.slotIndex || 0);

export type ItineraryDetailViewProps = {
  tripId: string;
  jumpToDay?: string;
  jumpToSlot?: string;
  /** Above the trip's name in the trip view (the Trips tab's Build My Trip). */
  header?: ReactNode;
};

export function ItineraryDetailView({ tripId, jumpToDay, jumpToSlot, header }: ItineraryDetailViewProps) {
  const { itineraries, loading, error, refetch, saveItinerary, deleteItinerary } = useItineraries();
  const { session } = useSession();
  const uid = session.status === "authed" ? session.uid : null;
  const {
    premium: isEntitled,
    loading: entitlementsLoading,
    unknown: entitlementsUnknown,
    fetching: entitlementsFetching,
    failed: entitlementsFailed,
    recheck: recheckEntitlements,
  } = useEntitlementGate(uid);
  // The paywall's and the stop editor's "can't check", kept through Try Again's reload (useCantCheck): never the page.
  const cantCheck = useCantCheck({ loading: entitlementsLoading, unknown: entitlementsUnknown }, uid);
  const { requestBuy } = usePurchaseContext();
  // The planner needs each place's area to know the drive between two of them. Nothing
  // below packs, draws or edits a day until the list is in (placesReady): against an
  // empty one every drive would be the flat half hour.
  const {
    places,
    list: placeList,
    ready: placesReady,
    count: placeCount,
    err: placesErr,
    refresh: refreshPlaces,
  } = usePlaceLookup();
  // A place's kind, as its map pin draws it, for the icon on its block.
  const iconFor = useMemo(
    () => new Map(placeList.map((p) => [p.id, (CATEGORY_CONFIG[p.category?.[0]] ?? CATEGORY_CONFIG.other).Icon])),
    [placeList],
  );
  const imageForArea = useCallback((areaId: string) => areaImage(areaId, placeList), [placeList]);
  const sourceTrip = itineraries.find((i) => i.id === tripId) ?? null;

  // The open Duo (docs/plans/design-sweep.md, "The trip, picked: round 7"): the trip list and
  // the open day side by side, half each upright and 40/60 sideways, with no Trip | Days
  // switch. One tree on every width: the list and the day sit in the same two slots, and
  // only styles change and a slot fills or empties (`null`), so folding keeps the open day
  // and the scroll positions. The phone keeps its own Trip | Days mode through a fold.
  const wide = useWide();
  const { upright } = useHalves();
  const insets = useSafeAreaInsets();
  // The ⋯ menu: a popover under the button on a phone, a centred 400 card on the Duo.
  const menuSheet = useWideSheet("dialog", { centred: true });

  const [localTrip, setLocalTrip] = useState<Itinerary | null>(sourceTrip);
  // Where day 1 sets off, for a trip that records its start town (one from the trip quiz): every packing, drive and
  // town of the trip below counts from it, as a later day counts from the stop before it. None: as it always was.
  const startFrom = areaHub(localTrip?.startArea);
  const [activeDayId, setActiveDayId] = useState<string | null>(null);
  const activeDay = localTrip?.days.find((d) => d.id === activeDayId) || localTrip?.days[0];
  // A trip opens on its trip view (every day on one page); the day timeline is the other
  // half of the switch. Opened to show a particular day (after adding a place), it starts
  // on that day. Kept apart from the open day on purpose: saving is keyed on the open
  // day through the refs below, so a day stays open while the trip view is up.
  const [view, setView] = useState<TripView>(jumpToDay ? "days" : "trip");

  // The "now" line: only on today's day, and only between 8 AM and 10 PM.
  // Re-read once a minute while the screen is open.
  const [nowMinutes, setNowMinutes] = useState(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });
  useEffect(() => {
    const interval = setInterval(() => {
      const d = new Date();
      setNowMinutes(d.getHours() * 60 + d.getMinutes());
    }, 60_000);
    return () => clearInterval(interval);
  }, []);
  const isToday = activeDay?.date === localIsoDate(new Date());
  const nowTop = isToday ? timelineOffsetForMinutes(nowMinutes) : null;

  // Opening today's day, start with "now" in the upper part of the screen
  // rather than at 8 AM. Keyed on the day and the view only (the timeline is drawn
  // afresh each time it is swapped to): it must not re-scroll each minute as the line moves.
  const timelineScrollRef = useRef<ScrollViewInstance>(null);
  useEffect(() => {
    if (nowTop != null) timelineScrollRef.current?.scrollTo({ y: Math.max(0, nowTop - 120), animated: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripId, activeDay?.id, view]);
  // Each day's towns, for the right side's heading (the phone doesn't show it).
  const daySummary = useMemo(
    () => (localTrip && wide ? tripSummary(localTrip.days, places, startFrom) : []),
    [localTrip, wide, places, startFrom],
  );
  // On the Duo the timeline is one ScrollView for every day, so a day would open wherever the
  // last one was scrolled to. Each opens at its start: its first stop (the top for an empty
  // day), or at "now" when it is today. Read from the day's own items, which are there on the
  // render the day changes; the phone remounts its timeline and is left as it was.
  useEffect(() => {
    if (!wide) return;
    const first = Math.min(...(activeDay?.items ?? []).map((i) => i.slotIndex ?? 0));
    const y = nowTop != null ? nowTop - 120 : Number.isFinite(first) ? first * SLOT_HEIGHT : 0;
    timelineScrollRef.current?.scrollTo({ y: Math.max(0, y), animated: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripId, activeDay?.id, wide]);
  const [localItems, setLocalItems] = useState<ItineraryItem[]>([]);
  const [editingItem, setEditingItem] = useState<ItineraryItem | null>(null);
  const [viewingNote, setViewingNote] = useState<ItineraryItem | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showPremiumMove, setShowPremiumMove] = useState(false);

  // The paywall modals stay up through the purchase so it has somewhere to report progress
  // and failure. Nothing else dismisses this one, so retire it once the unlock lands.
  // (EditItemModal retires its own page the same way.)
  useEffect(() => {
    if (isEntitled) setShowPremiumMove(false);
  }, [isEntitled]);

  // The travel on the open day: the hop or drive into each place, and the drive the day
  // opens with when the day before ended in another area. Drawn below, and kept clear
  // of the free-gap cards, from this one list, so a card can never sit on a drive.
  const legs = useMemo(() => {
    if (!localTrip) return [];
    const dayIndex = localTrip.days.findIndex((d) => d.id === activeDay?.id);
    return dayLegs(localItems, places, dayStartSiteId(localTrip.days, dayIndex, startFrom));
  }, [localItems, localTrip, activeDay?.id, places, startFrom]);
  // The open day as one Google Maps drive (tester, 2026-11-09).
  const routeUrl = useMemo(() => dayRouteUrl(localItems, places), [localItems, places]);
  const legAfter = useMemo(() => new Map(legs.map((leg) => [leg.key, leg])), [legs]);

  const freeGaps = useMemo(() => {
    // An empty day: the "Nothing here yet" row takes the first hour, and the rest of the
    // day is two gaps with a prompt each, so a reminder shows wherever the day is
    // scrolled to (owner, 2026-11-14).
    if (localItems.length === 0) {
      const mid = Math.round((2 + MAX_GRID_SLOTS) / 2);
      return [
        { start: 2, end: mid },
        { start: mid, end: MAX_GRID_SLOTS },
      ];
    }
    const occupied = new Set<number>();
    for (const item of localItems) {
      const start = item.slotIndex ?? 0;
      for (let s = start; s < start + (item.durationSlots ?? 2); s++) occupied.add(s);
    }
    for (const leg of legs) {
      for (let s = Math.max(0, leg.startSlot); s < leg.startSlot + leg.slots; s++) occupied.add(s);
    }
    const gaps: { start: number; end: number }[] = [];
    let gs = -1;
    for (let s = 0; s < MAX_GRID_SLOTS; s++) {
      if (!occupied.has(s)) {
        if (gs === -1) gs = s;
      } else if (gs !== -1) {
        gaps.push({ start: gs, end: s });
        gs = -1;
      }
    }
    if (gs !== -1) gaps.push({ start: gs, end: MAX_GRID_SLOTS });
    return gaps.filter((g) => g.end - g.start >= 5);
  }, [localItems, legs]);

  const latestItemsRef = useRef(localItems);
  const tripRef = useRef(localTrip);
  const activeDayIdRef = useRef(activeDay?.id);
  const hasUnsavedChanges = useRef(false);
  const saveItineraryRef = useRef(saveItinerary);
  const jumpAppliedRef = useRef<string | null>(null);
  const correctedTripIdRef = useRef<string | null>(null);

  // The server's trip, taken unless the screen holds an edit still to send. Unless the trip was saved over as a whole
  // from inside the app since the screen took it (the trip quiz, or Start a New Trip: lib/tripReplaced): the edit held
  // was of the trip replaced, and is dropped, or sent later it would put the old days back over the new trip.
  const replaced = useReplaced(tripId);
  const takenAt = useRef(replaced);
  useEffect(() => {
    if (replaced !== takenAt.current) hasUnsavedChanges.current = false;
    if (hasUnsavedChanges.current) return;
    takenAt.current = replaced;
    setLocalTrip(sourceTrip);
  }, [sourceTrip, replaced]);
  useEffect(() => {
    if (!loading && !entitlementsLoading && !error && !localTrip) {
      router.replace("/(app)/(tabs)/itinerary");
    }
  }, [loading, entitlementsLoading, error, localTrip]);
  useEffect(() => {
    saveItineraryRef.current = saveItinerary;
  }, [saveItinerary]);

  // Every save on this screen goes through here. Offline the mutation pauses and
  // resolves on reconnect, so this only fires on a real failure — which used to
  // reject unhandled, leaving the edit on screen looking saved and reaching Sentry
  // as a stack with no app frames. Keep the change dirty so the next save attempt
  // (leaving the screen, backgrounding, switching day) retries it.
  const saveFailedRef = useRef(false);
  const saveTrip = useCallback(async (data: Partial<Itinerary>) => {
    try {
      await saveItineraryRef.current(data);
      saveFailedRef.current = false;
      return true;
    } catch (e) {
      hasUnsavedChanges.current = true;
      Sentry.captureException(e);
      // One alert at a time: a retry that fails again shouldn't stack another.
      if (!saveFailedRef.current) {
        saveFailedRef.current = true;
        Alert.alert(
          "Couldn't Save Changes",
          "Your changes are still here and we'll try again when you leave this screen. Check your connection if this keeps happening.",
        );
      }
      return false;
    }
  }, []);
  useEffect(() => {
    latestItemsRef.current = localItems;
  }, [localItems]);
  useEffect(() => {
    tripRef.current = localTrip;
  }, [localTrip]);
  useEffect(() => {
    activeDayIdRef.current = activeDay?.id;
  }, [activeDay?.id]);
  // The day Days opens on: today's, when the trip is under way (a trip can run three
  // weeks or more, and on the road today is the one that matters), otherwise the first.
  useEffect(() => {
    if (!localTrip?.days[0]?.id || activeDayId) return;
    const today = localIsoDate(new Date());
    setActiveDayId((localTrip.days.find((d) => d.date === today) ?? localTrip.days[0]).id);
  }, [localTrip, activeDayId]);

  // The day strip keeps the open day's tab in the middle, wherever it is along the strip:
  // a long trip has far more days than fit across the screen. Positions come from layout,
  // so a tab that hasn't been laid out yet is scrolled to when it is.
  const dayStripRef = useRef<ScrollViewInstance>(null);
  const dayStripWidth = useRef(0);
  const dayTabFrames = useRef<Record<string, { x: number; width: number }>>({});
  const scrollStripTo = (dayId: string | undefined, animated: boolean) => {
    const tab = dayId ? dayTabFrames.current[dayId] : undefined;
    if (!tab || !dayStripWidth.current) return;
    dayStripRef.current?.scrollTo({ x: Math.max(0, tab.x + tab.width / 2 - dayStripWidth.current / 2), animated });
  };
  useEffect(() => {
    if (view === "days") scrollStripTo(activeDay?.id, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDay?.id, view]);

  // On trip load, run physics across every day and save once if any overlaps were found.
  // Once per trip and per place list (placeCount): a trip stored before a place's drive
  // was known is re-timed the first time it opens with the list in.
  // ponytail: a stored day with more in it than fits (saved before drive times, or before
  // a time in lib/areas.ts was raised) comes back ending past 10 PM and is saved that way,
  // with nothing on screen to say so. Add a notice on the day if times change after release.
  useEffect(() => {
    if (!localTrip || !placesReady || hasUnsavedChanges.current) return;
    const key = `${localTrip.id}|${placeCount}`;
    if (correctedTripIdRef.current === key) return;
    correctedTripIdRef.current = key;

    const sortedDays = localTrip.days.map((day) => ({ ...day, items: [...(day.items ?? [])].sort(bySlot) }));
    const packedDays = packTrip(sortedDays, places, startFrom);
    const anyFixed = packedDays.some((day, d) =>
      day.items.some((item, i) => item.slotIndex !== sortedDays[d].items[i].slotIndex),
    );

    if (anyFixed) {
      const fixedTrip = { ...localTrip, days: packedDays };
      setLocalTrip(fixedTrip);
      saveTrip({ id: fixedTrip.id, days: fixedTrip.days });
    }
  }, [localTrip?.id, placesReady, placeCount]);

  useEffect(() => {
    if (localTrip && activeDay?.items && placesReady && !hasUnsavedChanges.current) {
      const sorted = [...activeDay.items].sort(bySlot);
      const dayIndex = localTrip.days.findIndex((d) => d.id === activeDay.id);
      const packed = packTrip(
        localTrip.days.map((d) => (d.id === activeDay.id ? { ...d, items: sorted } : d)),
        places,
        startFrom,
      )[dayIndex].items;
      const needsCorrection = sorted.some((item, i) => item.slotIndex !== packed[i].slotIndex);
      setLocalItems(packed);
      latestItemsRef.current = packed;
      if (needsCorrection) hasUnsavedChanges.current = true;
    }
  }, [activeDay?.id, activeDay?.items, placesReady, placeCount]);

  const flushSave = useCallback(() => {
    if (hasUnsavedChanges.current && tripRef.current && activeDayIdRef.current) {
      const currentTrip = tripRef.current;
      const updatedDays = currentTrip.days.map((day) =>
        day.id === activeDayIdRef.current ? { ...day, items: latestItemsRef.current } : day,
      );
      saveTrip({ id: currentTrip.id, days: updatedDays });
      hasUnsavedChanges.current = false;
    }
  }, []);

  useFocusEffect(useCallback(() => () => flushSave(), [flushSave]));

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "background" || next === "inactive") flushSave();
    });
    return () => subscription.remove();
  }, [flushSave]);

  useEffect(() => {
    // Each jump once, not the first jump only: this screen stays mounted between visits,
    // so the second place added to the trip arrives here as new params.
    // ponytail: a jump to the same day and slot as the last one is taken for the same jump.
    const jump = `${jumpToDay}|${jumpToSlot ?? ""}`;
    if (!jumpToDay || jumpAppliedRef.current === jump || !localTrip) return;
    jumpAppliedRef.current = jump;
    setView("days");
    const dayExists = localTrip.days.some((d) => d.id === jumpToDay);
    if (dayExists && jumpToDay !== activeDayId) {
      flushSave();
      hasUnsavedChanges.current = false;
      setActiveDayId(jumpToDay);
    }
  }, [jumpToDay, jumpToSlot, localTrip, activeDayId, flushSave]);

  // The trip as it stands on screen: the stored days, with the open day's items as
  // edited. From the refs, not state: handlers called back to back in one tick (see
  // handleMoveDay) must each see what the one before did.
  const currentDays = (): ItineraryDay[] =>
    (tripRef.current?.days ?? []).map((d) =>
      d.id === activeDayIdRef.current ? { ...d, items: latestItemsRef.current } : d,
    );
  const withOpenDayItems = (items: ItineraryItem[]): ItineraryDay[] =>
    currentDays().map((d) => (d.id === activeDayIdRef.current ? { ...d, items } : d));

  // Every edit goes through here, and so through the planner's gate (tryEdit): given
  // the trip as the edit would leave it, hands back every day packed, or null after
  // telling the user why it can't be done. The whole trip, because changing one day's
  // last place changes the drive the next day opens with.
  const applyEdit = (nextDays: ItineraryDay[], editedDayId: string): ItineraryDay[] | null => {
    const result = tryEdit(currentDays(), nextDays, editedDayId, places, startFrom);
    if (result.ok) return result.days;
    Alert.alert("Not Enough Time", result.reason);
    return null;
  };

  // Puts an applied edit on screen and marks it for saving. All the days, not just the
  // open one: the edit may have re-timed the day after, and flushSave sends the lot.
  const showDays = (days: ItineraryDay[]) => {
    const trip = tripRef.current;
    if (!trip) return;
    const nextTrip = { ...trip, days };
    const items = days.find((d) => d.id === activeDayIdRef.current)?.items ?? [];
    hasUnsavedChanges.current = true;
    tripRef.current = nextTrip;
    latestItemsRef.current = items;
    setLocalTrip(nextTrip);
    setLocalItems(items);
  };

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showTripMenu, setShowTripMenu] = useState(false);
  // The trip being edited (name, start date, length), as it stood on screen when the
  // editor opened.
  const [editingTrip, setEditingTrip] = useState<Itinerary | null>(null);
  // Start a New Trip: one trip each (PLANNER.MAX_ITINERARIES), so a new one, suggested or
  // blank, is saved over this one.
  const [startingNew, setStartingNew] = useState(false);

  const handleConfirmDeleteItinerary = async () => {
    if (!localTrip) return;
    setShowDeleteConfirm(false);
    hasUnsavedChanges.current = false;
    // A failure puts the trip back in the list (useItineraries), so say it's still there.
    // Offline the delete pauses rather than fails, and resolves on reconnect.
    try {
      await deleteItinerary(localTrip.id);
    } catch (e) {
      Sentry.captureException(e);
      Alert.alert("Couldn't Delete Trip", "Please try again.");
      return;
    }
    router.replace("/(app)/(tabs)/itinerary");
  };

  const handleDeleteDay = (dayId: string) => {
    Alert.alert("Delete Day", "Remove this day? Any items on it will be lost.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          if (!localTrip) return;
          // Without this day, the one after it follows a different place, and may now
          // open with a drive it has no room for.
          const remainingDays = applyEdit(
            currentDays().filter((d) => d.id !== dayId),
            dayId,
          );
          if (!remainingDays) return;

          // Re-date sequentially so the trip's date range never has a gap where a
          // deleted middle day used to be — a 3-day trip loses a day and becomes a
          // 2-day trip, it doesn't keep spanning 3 calendar days with only 2 day
          // entries. Deleting the first day starts the trip a day later instead: the
          // rest keep their dates.
          // (An old day may have no date: then the trip keeps its start.)
          const startDate =
            (dayId === localTrip.days[0].id ? remainingDays[0]?.date : undefined) || localTrip.startDate;
          const updatedDays = redateTrip(remainingDays, startDate, remainingDays.length, () => `day_${randomUUID()}`);
          const newEndDate = updatedDays[updatedDays.length - 1]?.date ?? localTrip.startDate;
          const nextTrip = { ...localTrip, days: updatedDays, startDate, endDate: newEndDate };
          setLocalTrip(nextTrip);
          if (dayId === activeDayId) setActiveDayId(updatedDays[0]?.id ?? null);
          hasUnsavedChanges.current = false;
          saveTrip({ id: nextTrip.id, days: nextTrip.days, startDate: nextTrip.startDate, endDate: nextTrip.endDate });
        },
      },
    ]);
  };

  const handleSwitchDay = (dayId: string) => {
    if (dayId === activeDayId) return;
    flushSave();
    hasUnsavedChanges.current = false;
    setActiveDayId(dayId);
  };

  // A sideways swipe on the timeline: the next day or the one before, nothing past either
  // end. Made once; it reads the day it's on through this ref.
  const swipeDayRef = useRef<(step: 1 | -1) => void>(() => {});
  swipeDayRef.current = (step) => {
    const days = tripRef.current?.days ?? [];
    const next = days[days.findIndex((d) => d.id === activeDayIdRef.current) + step];
    if (next) handleSwitchDay(next.id);
  };
  const daySwipe = useRef(PanResponder.create(daySwipeHandlers((step) => swipeDayRef.current(step)))).current;

  // Swapping to the trip view saves first, as switching day does, so the trip view never
  // sits over an edit that hasn't been sent.
  const handleChangeView = (next: TripView) => {
    if (next === "trip") flushSave();
    setView(next);
  };

  // A row on the trip view. The view is set before the day: handleSwitchDay does nothing
  // for the day that is already open, and that day's row still has to open its timeline.
  const handleOpenDay = (dayId: string) => {
    setView("days");
    handleSwitchDay(dayId);
  };

  const handleAddDay = async () => {
    if (!localTrip) return;

    const validDates = localTrip.days.map((d) => d.date).filter((date) => !!date).sort();
    let nextDate = localIsoDate(new Date());
    if (validDates.length > 0) {
      const last = new Date(validDates[validDates.length - 1] + "T00:00:00");
      last.setDate(last.getDate() + 1);
      nextDate = localIsoDate(last);
    }

    // Creating a trip already checks for date overlap against other trips
    // (CreateItineraryModal) — extending one via Add Day grows its endDate
    // the same way and needs the same check, or it can silently grow into
    // another trip's dates.
    const conflict = itineraries.find(
      (itin) => itin.id !== localTrip.id && localTrip.startDate <= itin.endDate && nextDate >= itin.startDate,
    );
    if (conflict) {
      Alert.alert(
        "Dates overlap",
        `Adding this day would overlap with "${conflict.title}". Shorten that trip first, or pick different dates.`,
      );
      return;
    }

    flushSave();

    const newDayId = `day_${randomUUID()}`;
    const newDay = { id: newDayId, date: nextDate, items: [] };
    const updatedDays = [...localTrip.days, newDay];
    const nextTrip = { ...localTrip, days: updatedDays, endDate: nextDate };

    setLocalTrip(nextTrip);
    setActiveDayId(newDayId);
    await saveTrip({ id: nextTrip.id, days: nextTrip.days, endDate: nextTrip.endDate });
  };

  const handleDrop = (itemId: string, requestedSlotIndex: number): number => {
    if (!localTrip || !activeDay) return requestedSlotIndex;

    const otherItems = localItems.filter((item) => item.id !== itemId);
    const movedItem = localItems.find((item) => item.id === itemId);
    if (!movedItem) return requestedSlotIndex;

    if (!isEntitled) {
      setShowPremiumMove(true);
      return movedItem.slotIndex;
    }

    const itemSize = movedItem.durationSlots || 2;
    const targetSlot = Math.max(0, Math.min(requestedSlotIndex, MAX_GRID_SLOTS - itemSize));

    const getCenter = (item: ItineraryItem, isMovedItem: boolean) => {
      const start = isMovedItem ? targetSlot : item.slotIndex || 0;
      const duration = item.durationSlots || 2;
      return start + duration / 2;
    };

    const updatedItems = [...otherItems, { ...movedItem, slotIndex: targetSlot }];
    updatedItems.sort((a, b) => getCenter(a, a.id === itemId) - getCenter(b, b.id === itemId));

    // Refused (a new order can add a drive the day has no room for): the block springs
    // back to where it was, as it does for a user who can't reorder.
    const days = applyEdit(withOpenDayItems(updatedItems), activeDay.id);
    if (!days) return movedItem.slotIndex;
    showDays(days);

    const finalizedMovedItem = latestItemsRef.current.find((item) => item.id === itemId);
    return finalizedMovedItem?.slotIndex ?? targetSlot;
  };

  // A drive moved within its gap: where it now starts is kept on the place it leads to.
  // It changes no time a place starts, so nothing can stop fitting and the gate has
  // nothing to check. Moving is for an entitled user, as reordering places is.
  const handleMoveDrive = (intoId: string, startSlot: number): number => {
    const was = legs.find((leg) => leg.move?.intoId === intoId)?.startSlot ?? startSlot;
    if (!isEntitled) {
      setShowPremiumMove(true);
      return was;
    }
    showDays(
      withOpenDayItems(
        latestItemsRef.current.map((item) => (item.id === intoId ? { ...item, driveStartSlot: startSlot } : item)),
      ),
    );
    return startSlot;
  };

  const handleSaveEdit = (itemId: string, newDurationSlots: number, note: string) => {
    const dayId = activeDayIdRef.current;
    const current = latestItemsRef.current.find((item) => item.id === itemId);
    if (!dayId || !current) return;

    const withDuration = (durationSlots: number) =>
      withOpenDayItems(
        latestItemsRef.current.map((item) =>
          item.id === itemId
            ? { ...item, durationSlots, note: note || undefined }
            : item,
        ),
      );
    // A longer visit the day has no room for is refused, but the note that came with
    // it is kept, at the length the visit already had.
    const days = applyEdit(withDuration(newDurationSlots), dayId) ?? packTrip(withDuration(current.durationSlots || 2), places, startFrom);
    showDays(days);
    setEditingItem(null);
  };

  const handleRemoveItem = (itemId: string) => {
    const dayId = activeDayIdRef.current;
    if (!dayId) return;
    // Taking away a day's last place can leave the next day opening with a drive it
    // has no room for. Refused then, and the editor stays up.
    const days = applyEdit(withOpenDayItems(latestItemsRef.current.filter((item) => item.id !== itemId)), dayId);
    if (!days) return;
    showDays(days);
    setEditingItem(null);
  };

  const handleMoveDay = async (itemId: string, newDayId: string) => {
    const currentTrip = tripRef.current;
    const currentActiveDayId = activeDayIdRef.current;
    if (!currentTrip || !currentActiveDayId) return;

    // Read from the ref, not the `localItems` state: EditItemModal's handleMove calls
    // handleSaveEdit (which updates this ref synchronously) immediately before onMoveDay,
    // in the same event-handler tick. React batches the setLocalItems from that save, so
    // `localItems` here would still be the pre-save value; the ref is not batched.
    if (!latestItemsRef.current.some((i) => i.id === itemId)) return;

    // The same move the editor's day list was built from (moveItemToDay), so a day
    // that was offered is one this fits on.
    const updatedDays = applyEdit(moveItemToDay(currentDays(), itemId, newDayId), newDayId);
    setEditingItem(null);
    if (!updatedDays) return;

    const nextTrip = { ...currentTrip, days: updatedDays };
    const newDayItems = updatedDays.find((d) => d.id === newDayId)?.items ?? [];

    // The refs too, now rather than after the next render: a save in between would
    // otherwise write the new day's places into the old day.
    tripRef.current = nextTrip;
    activeDayIdRef.current = newDayId;
    setLocalTrip(nextTrip);
    setActiveDayId(newDayId);
    setLocalItems(newDayItems);
    latestItemsRef.current = newDayItems;

    hasUnsavedChanges.current = true;
    // Only clear the flag if it actually saved — saveTrip leaves it set on failure
    // so the retry on leaving the screen still has the move to send.
    const saved = await saveTrip({ id: nextTrip.id, days: nextTrip.days });
    if (saved) hasUnsavedChanges.current = false;
  };

  // For the stop editor's "move to" list: a day is offered only if this very move
  // (moveItemToDay, the one handleMoveDay makes) passes the gate.
  const daysNow = editingItem ? currentDays() : [];
  const cannotMoveTo = (dayId: string) =>
    !!editingItem && !tryEdit(daysNow, moveItemToDay(daysNow, editingItem.id, dayId), dayId, places, startFrom).ok;

  // The stop editor and the paywall, kept up through the loading screen while what the account owns reloads (the
  // editor's Retry or Try Again on "can't check", or after a purchase): keyed, in a View root as the trip's own is, so
  // neither is shut and opened afresh, and the editor keeps its edits and its own page (Task 11 and 12, open point 2).
  const editor = (
    <EditItemModal
      key="editor"
      item={editingItem}
      currentDayId={activeDay?.id ?? ""}
      availableDays={(localTrip?.days ?? []).map((d, idx) => ({
        id: d.id,
        label: `Day ${idx + 1}`,
        full: d.id !== activeDay?.id && cannotMoveTo(d.id),
      }))}
      onClose={() => setEditingItem(null)}
      onSave={handleSaveEdit}
      onRemove={handleRemoveItem}
      onMoveDay={handleMoveDay}
      moveLocked={!isEntitled}
      moveUnverified={cantCheck || entitlementsFailed}
      onRecheck={recheckEntitlements}
      moveChecking={entitlementsLoading || entitlementsFetching}
    />
  );
  const paywall = (
    <PremiumFeatureModal
      key="paywall"
      // Not once it's theirs: the effect above shuts it a draw later, and that draw would be the page (a Buy button,
      // and paywall_shown) for someone who owns Premium.
      visible={showPremiumMove && !isEntitled}
      from="trip"
      onClose={() => setShowPremiumMove(false)}
      unverified={cantCheck || entitlementsFailed}
      onRetry={recheckEntitlements}
      checking={entitlementsLoading || entitlementsFetching}
      onBuy={() => requestBuy(PREMIUM_PRODUCT_ID)}
    />
  );
  // Edit Trip and Start a New Trip, kept up the same way: their "can't check" card's Try Again, or Edit Trip's Retry,
  // is such a reload, and what was typed and picked in them stays. The saved trip arrives through useItineraries'
  // refetch, like any other save. Only while editing: kept mounted, it flipped to "New Trip" as it slid closed, and its
  // hooks ran on every redraw of this screen.
  const editSheet = editingTrip && (
    <CreateItineraryModal
      key="editTrip"
      visible
      // Name and start date change for everyone; the day stepper is premium's.
      locked={!isEntitled}
      trip={editingTrip}
      onClose={() => setEditingTrip(null)}
      onCreated={() => setEditingTrip(null)}
    />
  );
  const newSheet = startingNew && localTrip && (
    <CreateItineraryModal
      key="newTrip"
      visible
      showTemplateOption
      locked={!isEntitled}
      replaceId={localTrip.id}
      onClose={() => setStartingNew(false)}
      onCreated={() => setStartingNew(false)}
    />
  );

  if (loading || entitlementsLoading) {
    return (
      <View style={styles.safeArea}>
        <SafeAreaView style={styles.safeArea}>
          <LoadingState label="Loading your trip…" />
        </SafeAreaView>
        {editor}
        {paywall}
        {editSheet}
        {newSheet}
      </View>
    );
  }

  if (error && !localTrip) {
    return (
      <Screen>
        <ErrorCard title="Couldn't load your trip" message={error} action={{ label: "Try Again", onPress: () => refetch() }} />
      </Screen>
    );
  }

  if (!localTrip) {
    // Deleting this trip invalidates the shared itineraries query, so this
    // screen briefly re-renders with the trip already gone from the list
    // before router.replace in handleConfirmDeleteItinerary swaps it out —
    // a loading state here instead of a blank screen covers that gap.
    return (
      <SafeAreaView style={styles.safeArea}>
        <LoadingState label="Loading your trip…" />
      </SafeAreaView>
    );
  }

  if (!placesReady) {
    return placesErr ? (
      <Screen>
        <ErrorCard
          title="Couldn't load your trip"
          message="We couldn't load the places on it. Check your connection and try again."
          action={{ label: "Try Again", onPress: () => void refreshPlaces() }}
        />
      </Screen>
    ) : (
      <SafeAreaView style={styles.safeArea}>
        <LoadingState label="Loading your trip…" />
      </SafeAreaView>
    );
  }

  // The town someone is in at a slot of the open day: where the last place or drive to
  // start before it left them; with nothing before it, where the day starts from (the day
  // before's last place), else where the day is heading (its first place, on a trip's
  // first day). Explore opens on it from the day's "Find more things to do".
  const townAt = (slot: number): string | undefined => {
    const events = [
      ...localItems.map((item) => ({ start: item.slotIndex ?? 0, area: places(item.siteId)?.area })),
      ...legs.flatMap((leg) => (leg.drive ? [{ start: leg.startSlot, area: leg.drive.toArea }] : [])),
    ]
      .filter((e) => e.area)
      .sort((a, b) => a.start - b.start);
    const before = events.filter((e) => e.start < slot).pop();
    if (before) return before.area;
    const dayIndex = localTrip.days.findIndex((d) => d.id === activeDay?.id);
    const startId = dayStartSiteId(localTrip.days, dayIndex, startFrom);
    return (startId ? places(startId)?.area : undefined) ?? events[0]?.area;
  };
  // `addAt` is the time Add to Trip then opens on: the gap's start, unless the caller's
  // `slot` is only there to work out the town.
  const browseFrom = (slot: number, addAt = slot) => {
    const area = townAt(slot);
    if (activeDay) setPendingSlot({ tripId: localTrip.id, dayId: activeDay.id, slot: addAt });
    router.push(area ? { pathname: "/(app)/(tabs)/sites", params: { area } } : "/(app)/(tabs)/sites");
  };

  const renderLeg = (leg: DayLeg) =>
    leg.drive ? (
      <DriveBlock
        key={`drive_${leg.key}`}
        fromLabel={areaName(leg.drive.fromArea)}
        toLabel={areaName(leg.drive.toArea)}
        startSlot={leg.startSlot}
        slots={leg.slots}
        earliest={leg.move?.earliest}
        latest={leg.move?.latest}
        onMove={leg.move ? (slot) => handleMoveDrive(leg.move!.intoId, slot) : undefined}
        wide={wide}
        holdToDrag={HOLD_TO_DRAG_MS}
        onDragStart={() => {
          liftBuzz();
          setIsDragging(true);
        }}
        onDragEnd={() => setIsDragging(false)}
      />
    ) : (
      <components.TransitBlock
        key={`transit_${leg.key}`}
        transitSize={leg.slots}
        top={leg.startSlot * SLOT_HEIGHT}
        height={leg.slots * SLOT_HEIGHT}
        // A short drive between two stops in the same town: a car and plain words on a
        // dotted line from the place above to the place below. No fill: it can't be dragged.
        variant="column"
        left={BLOCK_LEFT}
        icon={Car}
        formatLabel={shortDrive}
        lineStyle="dotted"
        colors={{
          text: tokens.colors.text2,
          icon: tokens.colors.textMuted,
          line: tokens.colors.border,
          patch: tokens.colors.page,
        }}
      />
    );

  return (
    <View style={styles.safeArea}>
      {/* The brand bar holds the Trip | Days switch. Under Days the day tabs are a strip
          on the white page beneath it, since the design sweep (docs/plans/design-sweep.md).
          They aren't the shared TopBarTabs: each has a date under it and, when open, a
          delete X, and the strip ends in Add Day. Colours match TopBarTabs' page tone. */}
      {/* No title row: on a phone the timeline needs the room. The trip's name heads the
          trip view instead (TripOverview), and the menu sits beside the switch. */}
      {wide ? null : (
        <TopBar>
          <View style={styles.switchRow}>
            <TripViewSwitch view={view} onChange={handleChangeView} style={styles.switch} />
            <AppIconButton
              icon={MoreHorizontal}
              variant="control"
              onPress={() => setShowTripMenu(true)}
              accessibilityLabel="Trip options"
            />
          </View>
        </TopBar>
      )}
      {view === "days" && !wide && (
        <ScrollView
          ref={dayStripRef}
          testID="day-strip"
          onLayout={(e) => {
            dayStripWidth.current = e.nativeEvent.layout.width;
            scrollStripTo(activeDay?.id, false);
          }}
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.tabStrip}
          contentContainerStyle={styles.tabScroll}
        >
          {localTrip.days.map((day, index) => {
            // The day shown, which is the first when the open one has gone (the trip was
            // shortened under it, or a refetch hasn't caught up with a new day yet).
            // activeDayId is kept, so the screen goes back to that day once it's there.
            const isActive = day.id === activeDay?.id;
            const canDelete = isEntitled && isActive && localTrip.days.length > 1;
            return (
              <TouchableOpacity
                key={day.id}
                testID={`day-tab-${day.id}`}
                onPress={() => handleSwitchDay(day.id)}
                accessibilityRole="tab"
                accessibilityState={{ selected: isActive }}
                accessibilityLabel={`Day ${index + 1}, ${formatDayDate(day.date)}`}
                onLayout={(e) => {
                  dayTabFrames.current[day.id] = { x: e.nativeEvent.layout.x, width: e.nativeEvent.layout.width };
                  if (isActive) scrollStripTo(day.id, false);
                }}
                style={styles.dayTab}
              >
                <View style={styles.dayTabContent}>
                  <View>
                    <AppText style={[styles.dayTabText, isActive && styles.dayTabTextActive]}>Day {index + 1}</AppText>
                    <AppText style={[styles.dayTabDate, isActive && styles.dayTabDateActive]}>
                      {formatDayDate(day.date)}
                    </AppText>
                  </View>
                  {canDelete && (
                    <TouchableOpacity
                      onPress={() => handleDeleteDay(day.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`Delete Day ${index + 1}`}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      style={styles.dayDeleteBtn}
                    >
                      <X size={14} color={tokens.colors.text} strokeWidth={2.5} />
                    </TouchableOpacity>
                  )}
                </View>
                <View style={[styles.dayTabIndicator, isActive && styles.dayTabIndicatorActive]} />
              </TouchableOpacity>
            );
          })}
          {isEntitled && localTrip.days.length < PLANNER.MAX_TRIP_DAYS && (
            <TouchableOpacity onPress={handleAddDay} style={styles.addDayBtn} accessibilityRole="button">
              <Plus color={tokens.colors.selected} size={16} strokeWidth={2.5} />
              <AppText style={styles.addDayText}>Add Day</AppText>
            </TouchableOpacity>
          )}
        </ScrollView>
      )}

      <View style={styles.body}>
        {wide || view === "trip" ? (
          <View
            testID="trip-list-pane"
            style={[styles.pane, wide && { flex: upright ? 1 : 2, backgroundColor: tokens.colors.band, paddingTop: wideTop(insets.top, insets.top + 16) - 16 }]}
          >
            <TripOverview
              title={localTrip.title || "My Trip"}
              days={localTrip.days}
              places={places}
              startFrom={startFrom}
              imageFor={imageForArea}
              onOpenDay={handleOpenDay}
              header={header}
              wide={wide}
              selectedDay={localTrip.days.findIndex((d) => d.id === activeDay?.id)}
              onSelectDay={(n) => handleSwitchDay(localTrip.days[n].id)}
              onDeleteDay={isEntitled && localTrip.days.length > 1 ? handleDeleteDay : undefined}
              menu={
                <TouchableOpacity
                  onPress={() => setShowTripMenu(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Trip options"
                  style={styles.wideMenu}
                >
                  <MoreHorizontal size={22} color={tokens.colors.text} />
                </TouchableOpacity>
              }
              footer={
                wide && isEntitled && localTrip.days.length < PLANNER.MAX_TRIP_DAYS ? (
                  <TouchableOpacity onPress={handleAddDay} style={styles.addDayBtn} accessibilityRole="button">
                    <Plus color={tokens.colors.selected} size={16} strokeWidth={2.5} />
                    <AppText style={styles.addDayText}>Add Day</AppText>
                  </TouchableOpacity>
                ) : null
              }
            />
          </View>
        ) : null}
        {wide || view === "days" ? (
          <View testID="trip-day-pane" style={[styles.pane, wide && { flex: upright ? 1 : 3 }]}>
            {wide && activeDay ? (
              // On the left side's top line: the date, then the route.
              <View testID="day-heading" style={[styles.dayHeading, { paddingTop: wideTop(insets.top, insets.top + tokens.space.md) }]}>
                <Text style={styles.dayHeadingDate}>
                  {`Day ${localTrip.days.findIndex((d) => d.id === activeDay.id) + 1}`}
                  {activeDay.date ? ` · ${dateParts(activeDay.date, "short")}` : ""}
                </Text>
                {(daySummary[localTrip.days.findIndex((d) => d.id === activeDay.id)]?.areas.length ?? 0) > 0 ? (
                  <Text style={styles.dayHeadingRoute}>
                    {routeLine(daySummary[localTrip.days.findIndex((d) => d.id === activeDay.id)].areas.map(areaName))}
                  </Text>
                ) : null}
              </View>
            ) : null}
          <ScrollView
            ref={timelineScrollRef}
            showsVerticalScrollIndicator={false}
            style={styles.timelineScroll}
            scrollEnabled={!isDragging}
          >
            {routeUrl && (
              <View style={styles.routeRow}>
                <AppButton
                  variant="secondary"
                  size="sm"
                  icon={Navigation}
                  // From overseas the drive starts at the day's first stop (lib/utils/dayRoute.ts).
                  onPress={() =>
                    void phoneIsOutsideNZ().then((abroad) => openMaps(dayRouteUrl(localItems, places, abroad) ?? routeUrl))
                  }
                >
                  {`Drive Day ${(localTrip?.days.findIndex((d) => d.id === activeDay?.id) ?? 0) + 1} in Google Maps`}
                </AppButton>
              </View>
            )}
            <View testID="timeline" style={styles.timelineContainer} {...daySwipe.panHandlers}>
              {/* tokens.space.md is the container's paddingTop, above the 8 AM row. */}
              {nowTop != null && (
                <View
                  testID="now-line"
                  pointerEvents="none"
                  style={[styles.nowLine, { top: nowTop + tokens.space.md }]}
                />
              )}
              {TIME_SLOTS.map((slot) => {
                const isHour = slot.label !== "";
                return (
                  <View key={slot.id} style={styles.gridRow}>
                    <View style={styles.timeLabelContainer}>
                      {isHour ? <AppText style={styles.timeLabel}>{slot.label}</AppText> : null}
                    </View>
                    <View style={isHour ? styles.hourDivider : styles.halfHourDivider} />
                  </View>
                );
              })}

              {/* In the order of the day (the opening drive, then each place and the leg
                  that leaves it), so a screen reader reads it top to bottom. */}
              {legAfter.has("opening") ? renderLeg(legAfter.get("opening")!) : null}

              {localItems.map((item) => (
                <Fragment key={item.id}>
                  <components.TimelineBlock
                    wide={wide}
                    plainTime
                    // When it starts and ends ("1:00 – 2:00 PM"), not its start and length.
                    item={{
                      ...item,
                      timeLabel: slotRangeLabel(item.slotIndex ?? 0, item.durationSlots || 2),
                      durationLabel: undefined,
                    }}
                    left={BLOCK_LEFT}
                    icon={iconFor.get(item.siteId) ?? CATEGORY_CONFIG.other.Icon}
                    // The note chip is a fill under white words: success, not the engine's surf, which is
                    // the light green for words in dark mode.
                    colors={{ grip: "rgba(255,255,255,0.7)", note: tokens.colors.success }}
                    maxSlots={TIME_SLOTS.length}
                    slotHeight={SLOT_HEIGHT}
                    // Hold to move: a swipe over a place scrolls the day, as other calendars do.
                    holdToDrag={HOLD_TO_DRAG_MS}
                    onDrop={handleDrop}
                    onDragStart={() => {
                      liftBuzz();
                      hasUnsavedChanges.current = true;
                      setIsDragging(true);
                    }}
                    onDragEnd={() => setIsDragging(false)}
                    onEdit={() => setEditingItem(item)}
                    onNotePress={() => setViewingNote(item)}
                  />
                  {legAfter.has(item.id) ? renderLeg(legAfter.get(item.id)!) : null}
                </Fragment>
              ))}

              {localItems.length === 0 && (
                // One row across the first hour (design sweep, the Days view), with a "Find
                // more things to do" further down in each of the day's two gaps (freeGaps).
                <TouchableOpacity
                  style={[styles.emptyDayRow, { height: 2 * SLOT_HEIGHT }]}
                  onPress={() => browseFrom(MAX_GRID_SLOTS, 1)}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel="Nothing here yet. Browse places"
                >
                  <AppText variant="body" style={styles.emptyDayTitle}>
                    Nothing here yet
                  </AppText>
                  {/* What a tap on the row does, said on a button. The whole row is the tap. */}
                  <View style={styles.emptyDayButton}>
                    <AppText style={styles.emptyDayButtonText}>Browse places</AppText>
                  </View>
                </TouchableOpacity>
              )}
              {freeGaps.map((gap) => (
                <View
                  key={`gap_${gap.start}`}
                  testID="free-gap"
                  style={[styles.gapContainer, { top: gap.start * SLOT_HEIGHT, height: (gap.end - gap.start) * SLOT_HEIGHT }]}
                >
                  {/* The outline button, as "Drive Day 1 in Google Maps" above: a second action.
                      Its fill hides the hour lines behind it. */}
                  <AppButton variant="secondary" size="sm" icon={Plus} onPress={() => browseFrom(gap.start)}>
                    Find more things to do
                  </AppButton>
                </View>
              ))}
            </View>
          </ScrollView>
          </View>
        ) : null}
      </View>

      {editor}

      {paywall}

      <NoteCard item={viewingNote} onClose={() => setViewingNote(null)} />

      {editSheet}
      {newSheet}

      <DeleteTripModal
        visible={showDeleteConfirm}
        tripTitle={localTrip.title || "My Trip"}
        onCancel={() => setShowDeleteConfirm(false)}
        onConfirm={() => void handleConfirmDeleteItinerary()}
      />

      <Modal visible={showTripMenu} transparent animationType={menuSheet?.animation ?? "fade"} onRequestClose={() => setShowTripMenu(false)}>
        <TouchableOpacity style={styles.menuOverlay} activeOpacity={1} onPress={() => setShowTripMenu(false)}>
          {/* Sides too, so the card stays under the "..." button, which keeps clear of a
              Duo's rail along with the rest of the screen (app/_layout.tsx). */}
          <SafeAreaView
            edges={menuSheet ? [] : ["top", "left", "right"]}
            style={[styles.menuSafeArea, menuSheet && styles.menuSafeWide, menuSheet?.overlay]}
            pointerEvents="box-none"
          >
            <View testID="trip-menu-card" style={[styles.menuCard, menuSheet?.card]}>
              <TouchableOpacity
                style={[styles.menuRow, styles.menuRowDivider]}
                activeOpacity={0.6}
                accessibilityRole="button"
                onPress={() => {
                  setShowTripMenu(false);
                  // The trip as it stands on screen, with the open day's edits saved first.
                  flushSave();
                  if (tripRef.current) setEditingTrip({ ...tripRef.current, days: currentDays() });
                }}
              >
                <Text style={styles.menuRowText}>Edit Trip</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.menuRow, styles.menuRowDivider]}
                activeOpacity={0.6}
                accessibilityRole="button"
                onPress={() => {
                  setShowTripMenu(false);
                  Alert.alert("Start a New Trip?", `This replaces ${localTrip.title || "My Trip"} and its places.`, [
                    { text: "Cancel", style: "cancel" },
                    {
                      text: "Replace",
                      onPress: () => {
                        flushSave();
                        setStartingNew(true);
                      },
                    },
                  ]);
                }}
              >
                <Text style={styles.menuRowText}>Start a New Trip</Text>
              </TouchableOpacity>
              {/* The trip quiz, for someone who has a trip (owner, 2026-11-28). Nothing is asked here: the quiz asks
                  before the trip it builds replaces this one. The open day's edits are saved first. */}
              <TouchableOpacity
                style={[styles.menuRow, styles.menuRowDivider]}
                activeOpacity={0.6}
                accessibilityRole="button"
                onPress={() => {
                  setShowTripMenu(false);
                  flushSave();
                  // This trip is the one a trip built there replaces (an account from before one trip each has others).
                  router.push({ pathname: "/build-trip", params: { from: "menu", trip: tripId } });
                }}
              >
                <Text style={styles.menuRowText}>Build a New Trip</Text>
              </TouchableOpacity>
              {itineraries.length > 1 && (
                <TouchableOpacity
                  style={[styles.menuRow, styles.menuRowDivider]}
                  activeOpacity={0.6}
                  accessibilityRole="button"
                  onPress={() => {
                    setShowTripMenu(false);
                    router.push("/(app)/(tabs)/itinerary");
                  }}
                >
                  <Text style={styles.menuRowText}>Switch Trip</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={[styles.menuRow, styles.menuRowDivider]}
                activeOpacity={0.6}
                accessibilityRole="button"
                onPress={() => {
                  setShowTripMenu(false);
                  // The trip as it stands on screen, with the open day's edits saved first.
                  flushSave();
                  void addTripToCalendar(
                    { id: localTrip.id, title: localTrip.title, startArea: localTrip.startArea },
                    tripRef.current ? currentDays() : localTrip.days,
                    places,
                  );
                }}
              >
                <Text style={styles.menuRowText}>Add to Calendar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.menuRow}
                activeOpacity={0.6}
                accessibilityRole="button"
                onPress={() => {
                  setShowTripMenu(false);
                  setShowDeleteConfirm(true);
                }}
              >
                <Text style={[styles.menuRowText, styles.menuRowDanger]}>Delete Trip</Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: tokens.colors.page },
  // The sheets' dim, lighter: a menu is a quick choice, not a sheet.
  menuOverlay: { flex: 1, backgroundColor: pair("rgba(3,38,43,0.25)", "rgba(0,0,0,0.45)") },
  // paddingTop approximates the top bar's title row (8 + 44, see TopBar) so the
  // menu lands directly under the "..." button rather than needing a measured anchor.
  menuSafeArea: { alignItems: "flex-end", paddingTop: 60, paddingRight: tokens.space.md },
  // The Duo: the card is centred by the sheet's own overlay styles, so no anchor padding.
  menuSafeWide: { flex: 1, paddingTop: 0, paddingRight: 0 },
  // A card lifted by the shadow in light, with the hairline in dark (darkEdge's colour);
  // rows as Profile's: 48 tall, 16 pt words, a line between.
  menuCard: {
    minWidth: 200,
    backgroundColor: tokens.colors.bgCard,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: darkEdge.borderColor,
    ...cardLift,
  },
  menuRow: { minHeight: 48, justifyContent: "center", paddingHorizontal: 16 },
  menuRowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: tokens.colors.line },
  menuRowText: { fontSize: 16, fontWeight: "500", color: tokens.colors.text },
  menuRowDanger: { color: tokens.colors.danger },
  switchRow: { flexDirection: "row", alignItems: "center", gap: tokens.space.sm, paddingHorizontal: tokens.space.md },
  switch: { flex: 1 },
  // flexGrow 0: a horizontal ScrollView otherwise stretches to fill the screen.
  tabStrip: {
    flexGrow: 0,
    backgroundColor: tokens.colors.page,
    borderBottomWidth: 1,
    borderBottomColor: tokens.colors.line,
  },
  tabScroll: { paddingHorizontal: tokens.space.xs, alignItems: "stretch" },
  dayTab: { paddingHorizontal: 14, paddingVertical: 10, position: "relative", alignItems: "center" },
  dayTabContent: { flexDirection: "row", alignItems: "center", gap: 10 },
  dayDeleteBtn: { padding: 5, borderRadius: 10, backgroundColor: tokens.colors.bgElevated },
  // On the page, same as TopBarTabs' page tone: one grey when idle, the open day teal
  // with a line under it.
  dayTabText: { fontSize: 15, fontWeight: "500", color: tokens.colors.textMuted },
  dayTabTextActive: { color: tokens.colors.selected, fontWeight: "600" },
  dayTabDate: { fontSize: 12, fontWeight: "400", color: tokens.colors.textMuted, marginTop: 1, textAlign: "center" },
  dayTabDateActive: { color: tokens.colors.selected },
  dayTabIndicator: {
    position: "absolute",
    bottom: 0,
    left: 8,
    right: 8,
    height: 2,
    backgroundColor: "transparent",
  },
  dayTabIndicatorActive: { backgroundColor: tokens.colors.selected },
  addDayBtn: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingVertical: 10, gap: 6 },
  addDayText: { fontSize: 14, fontWeight: "600", color: tokens.colors.selected },
  timelineScroll: { flex: 1 },
  // The list and the day: one row on every width, with a slot for each.
  body: { flex: 1, flexDirection: "row" },
  pane: { flex: 1 },
  wideMenu: { width: 44, height: 44, alignItems: "center", justifyContent: "center", marginRight: -10 },
  // The day's heading, on the 16 pt edge the hour labels keep.
  dayHeading: { paddingHorizontal: tokens.space.md, paddingBottom: 4, gap: 2 },
  dayHeadingDate: { fontSize: 14, color: tokens.colors.text2 },
  dayHeadingRoute: { fontSize: 22, fontWeight: "700", color: tokens.colors.text },
  routeRow: { paddingHorizontal: tokens.space.md, paddingTop: tokens.space.md },
  timelineContainer: { position: "relative", paddingTop: tokens.space.md, paddingBottom: 100 },
  gridRow: { flexDirection: "row", height: SLOT_HEIGHT, alignItems: "flex-start" },
  // From the blocks' left edge (BLOCK_LEFT, see timeLabelContainer) across the
  // grid, in the highlight: this app's "you are here" colour.
  nowLine: {
    position: "absolute",
    left: BLOCK_LEFT,
    right: tokens.space.md,
    height: 2,
    borderRadius: 1,
    backgroundColor: tokens.colors.highlight,
    zIndex: 5,
  },
  // The label on the screen's 16pt margin; the hour line runs from the blocks' left edge
  // to their right, and no further either side.
  // `left` on the label itself: an absolute view ignores its parent's padding, so a
  // paddingLeft here left the label on the screen's edge (owner, 2026-11-14).
  timeLabelContainer: { width: BLOCK_LEFT },
  timeLabel: { position: "absolute", left: tokens.space.md, top: -8, fontSize: 11, fontWeight: "500", color: tokens.colors.textMuted },
  hourDivider: { flex: 1, marginRight: tokens.space.md, borderTopWidth: 1, borderTopColor: tokens.colors.line },
  halfHourDivider: { flex: 1, marginRight: tokens.space.md, borderTopWidth: 1, borderTopColor: tokens.colors.borderSubtle },
  gapContainer: { position: "absolute", left: BLOCK_LEFT, right: tokens.space.md, alignItems: "center", justifyContent: "center" },
  // A row on the first hour, the width of the blocks, in the page's colour so the half-hour
  // line doesn't show through, with a line above and below.
  emptyDayRow: {
    position: "absolute",
    top: tokens.space.md,
    left: BLOCK_LEFT,
    right: tokens.space.md,
    backgroundColor: tokens.colors.page,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: tokens.colors.line,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  emptyDayTitle: { flexShrink: 1, fontSize: 16, fontWeight: "600", color: tokens.colors.text },
  // Orange: it is what to tap.
  emptyDayButton: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: tokens.button.primary.bg,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyDayButtonText: { fontSize: 16, fontWeight: "600", color: "#FFFFFF" },
});
