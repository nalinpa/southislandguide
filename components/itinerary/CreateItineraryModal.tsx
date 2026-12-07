import { useEffect, useRef, useState } from "react";
import { Alert, View, StyleSheet, Modal, TouchableOpacity, TextInput, ScrollView, useWindowDimensions, useColorScheme } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import { ApiError } from "@blacksands/client";
import { useNetInfo } from "@react-native-community/netinfo";
import { X, Minus, Plus, ChevronDown, Check, CalendarDays, Lock } from "lucide-react-native";
import DateTimePicker from "react-native-ui-datepicker";
import dayjs from "dayjs";
import { randomUUID } from "expo-crypto";

import { CardShell, AppButton, AppText, Row } from "@/lib/uiKit";
import { CARD_SIDES, tokens } from "@/lib/ui/tokens";
import { useWideSheet, WIDE_CORNERS } from "@/lib/ui/useWideSheet";
import { useItineraries } from "@/lib/hooks/useItineraries";
import { useEntitlementGate } from "@/lib/hooks/useEntitlementGate";
import { useCantCheck } from "@/lib/hooks/useCantCheck";
import { useSession } from "@/lib/providers/SessionProvider";
import { usePurchaseContext } from "@/lib/iap/PurchaseProvider";
import { PREMIUM_PRODUCT_ID, PURCHASE_CHECK_MESSAGE_SHORT } from "@/lib/constants/commerce";
import { PremiumFeatureModal } from "@/components/itinerary/PremiumFeatureModal";
import { ITINERARY_TEMPLATES, TRIP_STARTS, defaultTemplateKey, type TripStart } from "@/lib/itineraryTemplates";
import { areaName } from "@/lib/areas";
import { logEvent } from "@/lib/analytics";
import { markReplaced } from "@/lib/tripReplaced";
import { redateTrip, slotIndexToTimeLabel, slotsToDurationLabel } from "@/lib/utils/itineraryPhysics";
import type { Itinerary } from "@/lib/models";
import { PLANNER } from "@/lib/constants/gameplay";

type CreateItineraryModalProps = {
  visible: boolean;
  locked?: boolean;
  onClose: () => void;
  onCreated: (id: string) => void;
  showTemplateOption?: boolean;
  /** Set: edits this trip (name, start date, length) instead of creating one. */
  trip?: Itinerary;
  /** Set: the new trip is saved over this one (the trip menu's Start a New Trip). One write
   *  under the same id, so its dates can't clash with themselves and a cancel loses nothing. */
  replaceId?: string;
};

function tomorrow(): Date {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d;
}

function formatDate(d: Date): string {
  return d.toLocaleDateString("en-NZ", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function isoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// react-native-ui-datepicker needs an explicit IANA timeZone to compute its
// calendar grid correctly — derived from the device rather than hardcoded,
// so it's correct for any user, not just NZ testers.
const DEVICE_TIME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;

// Editing without premium: the banner over the form, and the save's line if the days changed before the lock came on.
const LOCKED_DAYS = "Unlock Premium to change the number of days";

export function CreateItineraryModal({
  visible,
  locked = false,
  onClose,
  onCreated,
  showTemplateOption = false,
  trip,
  replaceId,
}: CreateItineraryModalProps) {
  const { itineraries, saveItinerary, isSaving } = useItineraries();
  const { session } = useSession();
  const uid = session.status === "authed" ? session.uid : null;
  const { premium, loading: gateLoading, unknown, fetching, failed, recheck } = useEntitlementGate(uid);
  // "Can't check", kept through a reload of the same account's answer (useCantCheck): the paywall's Try Again, or Edit
  // Trip's Retry. The card, the banner and the save's words all read it, so none of them blink to the Premium ones.
  const cantCheck = useCantCheck({ loading: gateLoading, unknown }, uid);
  const { requestBuy } = usePurchaseContext();
  // A locked trip was tapped. Shown inside this sheet: iOS drops a Modal presented while another dismisses.
  const [paywall, setPaywall] = useState(false);
  useEffect(() => {
    if (premium || !visible) setPaywall(false);
  }, [premium, visible]);
  const netInfo = useNetInfo();
  const wide = useWideSheet("list", { centred: true });
  // The sheet is the card colour (CardShell basic), so the fades end in it, not the page's.
  const page = CARD_SIDES[useColorScheme() === "dark" ? "dark" : "light"];
  const isOffline = netInfo.isConnected === false || netInfo.isInternetReachable === false;

  const [title, setTitle] = useState("");
  const [startDate, setStartDate] = useState(tomorrow());
  const [numDays, setNumDays] = useState(3);
  const [selectedTemplate, setSelectedTemplate] = useState<string | null>(null);
  const [start, setStart] = useState<TripStart>(TRIP_STARTS[0]);
  const [templateOpen, setTemplateOpen] = useState(false);
  // Queenstown has 14 options: show about 7 on an iPhone SE and 9 on a 6.1", then scroll.
  const { height: windowHeight } = useWindowDimensions();
  const [showCalendar, setShowCalendar] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  // Wide only: the fade shows while there is more list under the foot of the scroll region,
  // so it never lies over the button once the form is scrolled to its end (or fits).
  const [more, setMore] = useState(false);
  // The sizes live in a ref: only `more` changing re-renders, not every scroll frame.
  const scrollDims = useRef({ layout: 0, content: 0, y: 0 });
  const updateScroll = (next: Partial<typeof scrollDims.current>) => {
    const n = (scrollDims.current = { ...scrollDims.current, ...next });
    setMore(n.content - n.layout - n.y > 4);
  };

  // Editing starts from the trip as it is; a template only makes sense for a new one.
  const templatesEnabled = showTemplateOption && !trip;

  // Fresh as it opens, and for the trip it edits, by the lock it opens with. Not when the lock changes while it's open:
  // what the account owns can be asked again with the sheet up (the card's Try again, Premium bought in it), and that
  // would wipe what was typed and picked. A lock that comes on meanwhile still holds at the save (handleCreate).
  useEffect(() => {
    if (visible) {
      setTitle(trip ? trip.title : "");
      setStartDate(trip ? new Date(trip.startDate + "T00:00:00") : tomorrow());
      setNumDays(trip ? trip.days.length : locked ? 1 : 3);
      const key = trip ? null : defaultTemplateKey(locked);
      setSelectedTemplate(key);
      setStart(ITINERARY_TEMPLATES.find((t) => t.key === key)?.start ?? TRIP_STARTS[0]);
      setTemplateOpen(false);
      setShowCalendar(false);
      setErrorMsg(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, trip]);

  // The picker's second step: the trips from the chosen town, shortest first.
  const startTemplates = ITINERARY_TEMPLATES.filter((t) => t.start === start).sort((a, b) => a.days.length - b.days.length);
  const chosenTemplate = ITINERARY_TEMPLATES.find((t) => t.key === selectedTemplate);

  // A new town goes back to Blank, or, for a locked user (who can't start blank), to that
  // town's first free trip.
  const chooseStart = (s: TripStart) => {
    if (s === start) return;
    setStart(s);
    setTemplateOpen(false);
    setSelectedTemplate(locked ? (ITINERARY_TEMPLATES.find((t) => t.start === s && t.free)?.key ?? null) : null);
  };

  // Every day moves with a new start and keeps its places; a longer trip gets empty days
  // at the end, a shorter one loses its last days, after asking if they hold places.
  const handleSave = async (editing: Itinerary) => {
    // The form is kept if the lock comes on while it's open (a refund landing on a refetch), with the days changed
    // before it: those aren't saved. Locked from the start, the stepper never moves. Why it's locked, in the banner's
    // words: purchases that can't be checked may be theirs, so that never offers to unlock.
    if (locked && numDays !== editing.days.length) {
      setErrorMsg(cantCheck ? PURCHASE_CHECK_MESSAGE_SHORT : LOCKED_DAYS);
      return;
    }
    const newStart = isoDate(startDate);
    const days = redateTrip(editing.days, newStart, numDays, () => `day_${randomUUID()}`);
    const newEnd = days[days.length - 1].date;
    const conflict = itineraries.find(
      (itin) => itin.id !== editing.id && newStart <= itin.endDate && newEnd >= itin.startDate,
    );
    if (conflict) {
      setErrorMsg(`Dates overlap with "${conflict.title}". Choose different dates.`);
      return;
    }

    const save = async () => {
      try {
        await saveItinerary({
          id: editing.id,
          title: title.trim() || "South Island Trip",
          startDate: newStart,
          endDate: newEnd,
          days,
          // The town it starts from, said again: the api takes a save with a name and days but none to mean none.
          startArea: editing.startArea ?? null,
        });
        onCreated(editing.id);
        onClose();
      } catch (err) {
        setErrorMsg(
          err instanceof ApiError && err.status === 409
            ? "Those dates overlap another trip. Pick different dates."
            : "Couldn’t save the trip. Try again.",
        );
      }
    };

    // Only the dropped days that hold places are named: "Day 6 has 1 place", not "Day 4
    // and Day 5 and Day 6 have 1 place".
    const losing = editing.days
      .map((d, i) => ({ name: `Day ${i + 1}`, places: d.items?.length ?? 0 }))
      .slice(numDays)
      .filter((d) => d.places > 0);
    const droppedPlaces = losing.reduce((n, d) => n + d.places, 0);
    if (droppedPlaces === 0) return save();
    const names = losing.map((d) => d.name);
    const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0];
    Alert.alert(
      "Shorten the Trip?",
      `${list} ${names.length === 1 ? "has" : "have"} ${droppedPlaces} ${droppedPlaces === 1 ? "place" : "places"}. Shorten the trip and remove ${droppedPlaces === 1 ? "it" : "them"}?`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Remove Places", style: "destructive", onPress: () => void save() },
      ],
    );
  };

  const handleCreate = async () => {
    setErrorMsg(null);
    if (trip) return handleSave(trip);

    const resolvedTitle = title.trim() || "South Island Trip";
    const template = templatesEnabled
      ? ITINERARY_TEMPLATES.find((t) => t.key === selectedTemplate && (!locked || t.free))
      : undefined;
    if (locked && !template) {
      setErrorMsg("Unlock Premium to start a blank trip");
      return;
    }
    const dayCount = template ? template.days.length : numDays;
    const endDate = new Date(startDate);
    endDate.setDate(endDate.getDate() + dayCount - 1);

    const newStart = isoDate(startDate);
    const newEnd = isoDate(endDate);
    const conflict = itineraries.find(
      (itin) => itin.id !== replaceId && newStart <= itin.endDate && newEnd >= itin.startDate,
    );
    if (conflict) {
      setErrorMsg(`Dates overlap with "${conflict.title}". Choose different dates.`);
      return;
    }

    const days = Array.from({ length: dayCount }, (_, i) => {
      const d = new Date(startDate);
      d.setDate(d.getDate() + i);
      const items = (template?.days[i]?.items ?? []).map((item) => ({
        id: `item_${randomUUID()}`,
        siteId: item.siteId,
        siteName: item.siteName,
        slotIndex: item.slotIndex,
        durationSlots: item.durationSlots,
        timeLabel: slotIndexToTimeLabel(item.slotIndex),
        durationLabel: slotsToDurationLabel(item.durationSlots),
      }));
      return { id: `day_${i + 1}`, date: isoDate(d), items };
    });

    try {
      const savedId = await saveItinerary({
        // Over another trip: its start town goes with it (a trip quiz trip's day 1 is timed from it; this one isn't).
        ...(replaceId ? { id: replaceId, startArea: null } : {}),
        title: resolvedTitle,
        startDate: isoDate(startDate),
        endDate: isoDate(endDate),
        days,
      });
      // Saved over as a whole: the trip's screen drops an edit it still held of the trip replaced (lib/tripReplaced).
      if (replaceId) markReplaced(replaceId);
      if (template) logEvent("suggested_trip_picked", { start_town: template.start, days: dayCount });
      else logEvent("trip_created");
      onCreated(replaceId ?? savedId ?? "");
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setErrorMsg("Those dates overlap another trip. Pick different dates.");
      } else {
        setErrorMsg("Failed to create trip. Try again.");
      }
    }
  };

  // Saves queue while offline, and a new trip needs its server id before onCreated. Inside the
  // scroll on a phone; pinned to the card's foot, outside it, on the Duo.
  const createButton = (
              <AppButton
                variant="primary"
                onPress={handleCreate}
                loading={isSaving}
                loadingLabel={trip ? "Saving..." : "Creating..."}
                disabled={isOffline}
                fullWidth
                style={styles.createBtn}
              >
                {trip
                  ? isOffline ? "Reconnect to Save" : "Save Changes"
                  : isOffline ? "Reconnect to Create Trip" : "Create Trip"}
              </AppButton>
  );

  return (
    <Modal visible={visible} transparent animationType={wide?.animation ?? "slide"}>
      <SafeAreaView edges={["left", "right"]} style={[styles.overlay, wide?.overlay]}>
        <View testID="create-sheet" style={[styles.wrapper, wide?.card]}>
          <CardShell status="basic" shrink style={[styles.card, wide && WIDE_CORNERS]}>
            <View style={styles.header}>
              <AppText style={styles.title}>{trip ? "Edit Trip" : "New Trip"}</AppText>
              <TouchableOpacity
                onPress={onClose}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Close"
                style={styles.closeChip}
              >
                <X color={tokens.colors.text} size={16} strokeWidth={2.25} />
              </TouchableOpacity>
            </View>

            <ScrollView
              testID="create-scroll"
              showsVerticalScrollIndicator={false}
              bounces={false}
              keyboardShouldPersistTaps="handled"
              {...(wide
                ? {
                    scrollEventThrottle: 16,
                    onLayout: (e) => updateScroll({ layout: e.nativeEvent.layout.height }),
                    onContentSizeChange: (_w, h) => updateScroll({ content: h }),
                    onScroll: (e) => updateScroll({ y: e.nativeEvent.contentOffset.y }),
                  }
                : null)}
            >
              {locked &&
                // Editing, with purchases that can't be checked: they may own it, so no "unlock", a retry.
                (trip && cantCheck ? (
                  <TouchableOpacity style={styles.lockBanner} onPress={recheck} accessibilityRole="button">
                    <Lock size={14} color={tokens.colors.textMuted} />
                    <AppText style={styles.lockBannerText}>{PURCHASE_CHECK_MESSAGE_SHORT}</AppText>
                    <AppText style={styles.lockBannerText}>Try Again</AppText>
                  </TouchableOpacity>
                ) : (
                  <View style={styles.lockBanner}>
                    <Lock size={14} color={tokens.colors.textMuted} />
                    <AppText style={styles.lockBannerText}>
                      {trip ? LOCKED_DAYS : "Unlock Premium to customise your trip"}
                    </AppText>
                  </View>
                ))}

              <AppText style={styles.label}>Trip Name</AppText>
              <TextInput
                style={styles.input}
                placeholder="Optional. Defaults to South Island Trip"
                placeholderTextColor={tokens.colors.textMuted}
                value={title}
                onChangeText={setTitle}
                autoCapitalize="words"
                returnKeyType="done"
              />

              <AppText style={styles.label}>Start Date</AppText>
              <TouchableOpacity
                style={styles.dateInput}
                onPress={() => setShowCalendar((o) => !o)}
                activeOpacity={0.7}
              >
                <CalendarDays size={16} color={tokens.colors.text2} />
                <AppText style={styles.dateInputText}>{formatDate(startDate)}</AppText>
                <ChevronDown
                  size={16}
                  color={tokens.colors.text2}
                  style={{ transform: [{ rotate: showCalendar ? "180deg" : "0deg" }] }}
                />
              </TouchableOpacity>
              {/* Always mounted (visibility toggled via style), not conditionally
                  rendered — react-native-ui-datepicker treats a fresh mount with
                  a defined timeZone as "the timezone just changed" (it compares
                  against its own usePrevious, which starts undefined) and fires
                  a synthetic onChange to report the resolved date. Conditionally
                  rendering this on showCalendar meant every single open was a
                  fresh mount, so that synthetic onChange fired every time and
                  immediately closed the sheet we'd just opened. Mounting once
                  and toggling display keeps its internal state alive across
                  opens, so the synthetic-change guard only trips on the app's
                  first render (while this is still hidden, so it's harmless). */}
              <View style={[styles.calendarWrapper, !showCalendar && styles.hidden]}>
                <DateTimePicker
                  mode="single"
                  timeZone={DEVICE_TIME_ZONE}
                  date={startDate}
                  onChange={() => {
                    // Real selection now happens in the components.Day
                    // override below — this stays as a no-op fallback for
                    // any other internal path that might still call it
                    // (e.g. month/year navigation), so it's never left
                    // undefined.
                  }}
                  components={{
                    // react-native-ui-datepicker's own onChange/onSelectDate
                    // pipeline (getStartOfDay -> dayjs.tz(...) -> onChange)
                    // consistently resolved to the day *after* whatever was
                    // actually tapped once timeZone was set to Pacific/Auckland
                    // (confirmed: a tapped cell producing a raw UTC instant
                    // that, correctly converted to NZ time, was already
                    // midnight the next day — the bug is in the library's own
                    // date construction, not in how we read its result).
                    // day.date here is the plain dayjs instance the library
                    // builds the cell's *label* from too (both come from the
                    // same loop variable in generateCalendarDay, utils.js),
                    // so reading year/month/date straight off it is
                    // guaranteed to match what's on screen — no further
                    // timezone reprocessing to go wrong. The Pressable here
                    // is nested inside the library's own cell Pressable, but
                    // RN's touch responder system awards the tap to the
                    // innermost one, so the library's own (buggy) onPress
                    // never fires.
                    Day: (day: any) => {
                      // day.isSelected/isToday (library-computed) go through
                      // areDatesOnSameDay -> plain dayjs(startDate).format(...),
                      // the same broken re-interpretation that caused the date
                      // value bug — comparing our own known-good startDate
                      // fields directly against day.date's own fields sidesteps
                      // it the same way the tap handler below does.
                      const d = day.date;
                      const isSelected =
                        d.year() === startDate.getFullYear() &&
                        d.month() === startDate.getMonth() &&
                        d.date() === startDate.getDate();
                      const now = new Date();
                      const isToday =
                        d.year() === now.getFullYear() && d.month() === now.getMonth() && d.date() === now.getDate();
                      return (
                        <TouchableOpacity
                          disabled={day.isDisabled}
                          activeOpacity={0.7}
                          style={[calendarDayStyles.cell, isSelected && calendarDayStyles.cellSelected]}
                          onPress={() => {
                            setStartDate(new Date(d.year(), d.month(), d.date()));
                            setShowCalendar(false);
                          }}
                        >
                          <AppText
                            style={[
                              calendarDayStyles.label,
                              !day.isCurrentMonth && calendarDayStyles.labelOutside,
                              isToday && !isSelected && calendarDayStyles.labelToday,
                              isSelected && calendarDayStyles.labelSelected,
                              day.isDisabled && calendarDayStyles.labelDisabled,
                            ]}
                          >
                            {day.text}
                          </AppText>
                        </TouchableOpacity>
                      );
                    },
                  }}
                  minDate={new Date()}
                  styles={{
                    // day/selected/today_label are unused now — the
                    // components.Day override above fully replaces day-cell
                    // rendering (calendarDayStyles handles that look).
                    month_selector_label: { color: tokens.colors.text },
                    year_selector_label: { color: tokens.colors.text },
                    weekday_label: { color: tokens.colors.text2 },
                  }}
                />
              </View>

              {templatesEnabled && (
                <>
                  <AppText style={styles.label}>Suggested Trip</AppText>
                  <AppText style={styles.subLabel}>Starting from</AppText>
                  <View style={styles.startRow}>
                    {TRIP_STARTS.map((s) => {
                      const active = s === start;
                      return (
                        <TouchableOpacity
                          key={s}
                          style={[styles.startChip, active && styles.startChipActive]}
                          onPress={() => chooseStart(s)}
                          activeOpacity={0.7}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                        >
                          <AppText style={[styles.startChipText, active && styles.startChipTextActive]}>{areaName(s)}</AppText>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                  <TouchableOpacity
                    style={styles.dropdownTrigger}
                    onPress={() => setTemplateOpen((o) => !o)}
                    activeOpacity={0.7}
                  >
                    <AppText style={styles.dropdownValue}>{chosenTemplate?.label ?? "Blank"}</AppText>
                    <ChevronDown
                      size={16}
                      color={tokens.colors.text2}
                      style={{ transform: [{ rotate: templateOpen ? "180deg" : "0deg" }] }}
                    />
                  </TouchableOpacity>
                  {!templateOpen && chosenTemplate && (
                    <AppText style={styles.templateDescription}>{chosenTemplate.description}</AppText>
                  )}
                  {templateOpen && (
                    <ScrollView style={[styles.dropdownMenu, { maxHeight: windowHeight * 0.5 }]} bounces={false} nestedScrollEnabled>
                      {(
                        [
                          { key: null, label: "Blank", dayCount: null, free: !locked },
                          ...startTemplates.map((t) => ({ key: t.key, label: t.label, dayCount: t.days.length, free: t.free })),
                        ]
                      ).map((opt) => {
                        const active = selectedTemplate === opt.key;
                        const isLockedOut = locked && !opt.free;
                        return (
                          <TouchableOpacity
                            key={String(opt.key)}
                            style={styles.dropdownOption}
                            onPress={() => {
                              // Still checking: neither a lock's paywall nor a "can't check" yet.
                              if (isLockedOut) return gateLoading ? undefined : setPaywall(true);
                              setSelectedTemplate(opt.key);
                              setTemplateOpen(false);
                            }}
                            activeOpacity={0.7}
                          >
                            <View style={styles.dropdownOptionText}>
                              <AppText
                                style={[
                                  styles.dropdownOptionLabel,
                                  active && styles.dropdownOptionLabelActive,
                                  isLockedOut && styles.dropdownOptionLabelLocked,
                                ]}
                              >
                                {opt.label}
                              </AppText>
                            </View>
                            {opt.dayCount !== null && (
                              <AppText style={[styles.dropdownOptionDays, isLockedOut && styles.dropdownOptionLabelLocked]}>
                                {opt.dayCount} {opt.dayCount === 1 ? "day" : "days"}
                              </AppText>
                            )}
                            {isLockedOut ? (
                              <View style={styles.premiumBadge}>
                                <Lock size={11} color={tokens.colors.textMuted} />
                                <AppText style={styles.premiumBadgeText}>Premium</AppText>
                              </View>
                            ) : (
                              active && <Check size={16} color={tokens.colors.selected} strokeWidth={2.5} />
                            )}
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                  )}
                </>
              )}

              {selectedTemplate === null && (
                <>
                  <Row gap="xs" align="center">
                    <AppText style={styles.label}>Trip Length</AppText>
                    {locked && <Lock size={12} color={tokens.colors.textMuted} />}
                  </Row>
                  <View style={[styles.stepperRow, locked && styles.inputLocked]}>
                    <TouchableOpacity
                      style={styles.stepBtn}
                      onPress={() => setNumDays((n) => Math.max(1, n - 1))}
                      disabled={locked}
                      accessibilityRole="button"
                      accessibilityLabel="Fewer days"
                    >
                      <Minus color={locked ? tokens.colors.textMuted : tokens.colors.text} size={20} />
                    </TouchableOpacity>
                    <View style={styles.stepCenter}>
                      <AppText style={[styles.daysText, locked && styles.daysTextLocked]}>
                        {numDays} {numDays === 1 ? "day" : "days"}
                      </AppText>
                    </View>
                    <TouchableOpacity
                      style={styles.stepBtn}
                      onPress={() => setNumDays((n) => Math.min(PLANNER.MAX_TRIP_DAYS, n + 1))}
                      disabled={locked}
                      accessibilityRole="button"
                      accessibilityLabel="More days"
                    >
                      <Plus color={locked ? tokens.colors.textMuted : tokens.colors.text} size={20} />
                    </TouchableOpacity>
                  </View>
                </>
              )}

              {errorMsg && <AppText style={styles.errorText}>{errorMsg}</AppText>}

              {wide ? null : createButton}
            </ScrollView>
            {/* Wide: the button is pinned to the card's foot, outside the scroll, with the fade at
                the foot of the scroll area just above it, so the button is never under it. */}
            {wide ? (
              <>
                {more ? (
                  <View pointerEvents="none" style={styles.fadeSlot}>
                    <LinearGradient testID="create-sheet-fade" colors={[page + "00", page]} style={styles.fade} />
                  </View>
                ) : null}
                {createButton}
              </>
            ) : null}
          </CardShell>
        </View>
        {/* Never the page while what the account owns loads. Through Try Again's reload after a "can't check" it stays
            up as that card, not shut and opened again when that fails again (VoiceOver would lose its place). */}
        <PremiumFeatureModal
          visible={paywall && (!gateLoading || cantCheck) && !premium}
          from="new_trip"
          onClose={() => setPaywall(false)}
          title="This is a Premium trip"
          message="Unlock Premium to use every suggested trip and plan your own."
          unverified={cantCheck || failed}
          onRetry={recheck}
          checking={gateLoading || fetching}
          onBuy={() => requestBuy(PREMIUM_PRODUCT_ID)}
        />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: tokens.colors.dim, justifyContent: "flex-end" },
  // A sheet on the bottom edge with 20pt top corners, not a floating card (the design
  // sweep's look: docs/plans/design-sweep.md). No grab handle: it doesn't drag.
  // ponytail: 34 is the home indicator's space on a Face ID iPhone, as a fixed number. On
  // a phone with none (an SE) it is spare padding. Read the real inset if that matters.
  wrapper: { maxHeight: "90%" },
  card: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    paddingBottom: 34,
  },
  // The close button: an x in a pale circle, the same on every sheet.
  // A zero-height slot at the scroll area's foot; the fade hangs up from it over the list.
  fadeSlot: { height: 0, zIndex: 1 },
  fade: { position: "absolute", left: 0, right: 0, bottom: 0, height: 56 },
  closeChip: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: tokens.colors.bgSurface,
    alignItems: "center",
    justifyContent: "center",
  },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: tokens.space.sm },
  title: { fontSize: 20, fontWeight: "700", letterSpacing: -0.2, color: tokens.colors.text },
  lockBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: tokens.colors.bgElevated,
    borderRadius: tokens.radius.md,
    paddingHorizontal: tokens.space.md,
    paddingVertical: tokens.space.sm,
    marginBottom: tokens.space.xs,
  },
  lockBannerText: { fontSize: 12, fontWeight: "600", color: tokens.colors.textMuted },
  // Sentence case: the small spaced capitals it was read as form furniture.
  label: { fontSize: 14, fontWeight: "600", color: tokens.colors.text2, marginTop: 18, marginBottom: tokens.space.xs },
  inputLocked: { opacity: 0.5 },
  input: {
    borderWidth: 1,
    borderColor: tokens.colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 50,
    fontSize: 16,
    color: tokens.colors.text,
    backgroundColor: tokens.colors.page,
  },
  // Minus and plus are round and sit close either side of the value: as squares at the
  // far ends of a box they read as two more choices (design sweep, sheets round 2).
  stepperRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: tokens.space.md },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: tokens.colors.border,
    backgroundColor: tokens.colors.page,
  },
  stepCenter: { minWidth: 104, flexDirection: "row", alignItems: "center", justifyContent: "center" },
  dateInput: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: tokens.colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 50,
    backgroundColor: tokens.colors.page,
  },
  dateInputText: { fontSize: 16, color: tokens.colors.text, flex: 1 },
  calendarWrapper: {
    borderWidth: 1,
    borderColor: tokens.colors.border,
    borderRadius: 12,
    backgroundColor: tokens.colors.page,
    overflow: "hidden",
    marginTop: 4,
  },
  hidden: { display: "none" },
  daysText: { fontSize: 17, fontWeight: "600", color: tokens.colors.text },
  daysTextLocked: { color: tokens.colors.textMuted },
  dropdownTrigger: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: tokens.colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 50,
    backgroundColor: tokens.colors.page,
  },
  dropdownValue: { fontSize: 16, color: tokens.colors.text },
  dropdownMenu: {
    borderWidth: 1,
    borderColor: tokens.colors.border,
    borderRadius: 12,
    overflow: "hidden",
    marginTop: 4,
  },
  dropdownOption: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 13,
    backgroundColor: tokens.colors.page,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: tokens.colors.line,
  },
  dropdownOptionText: { flex: 1 },
  dropdownOptionLabel: { fontSize: 16, fontWeight: "400", color: tokens.colors.text },
  dropdownOptionLabelActive: { color: tokens.colors.selected, fontWeight: "600" },
  dropdownOptionDays: { fontSize: 15, color: tokens.colors.textMuted, marginLeft: tokens.space.sm },
  subLabel: { fontSize: 14, color: tokens.colors.textMuted, marginTop: -6, marginBottom: tokens.space.xs },
  startRow: { flexDirection: "row", gap: tokens.space.xs, marginBottom: tokens.space.sm },
  startChip: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
    borderWidth: 1,
    borderColor: tokens.colors.border,
    borderRadius: 12,
    backgroundColor: tokens.colors.page,
  },
  // The chosen one is solid teal, as a chosen day is on Add to Trip.
  startChipActive: { borderColor: tokens.colors.accent, backgroundColor: tokens.colors.accent },
  startChipText: { fontSize: 15, fontWeight: "500", color: tokens.colors.text },
  startChipTextActive: { color: "#FFFFFF", fontWeight: "600" },
  templateDescription: { fontSize: 13, color: tokens.colors.text2, marginTop: tokens.space.xs, lineHeight: 18 },
  dropdownOptionLabelLocked: { color: tokens.colors.textMuted },
  premiumBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: tokens.colors.bgElevated,
    borderRadius: 99,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  premiumBadgeText: { fontSize: 10, fontWeight: "700", color: tokens.colors.textMuted, letterSpacing: 0.3 },
  errorText: { fontSize: 13, color: tokens.colors.danger, marginTop: tokens.space.sm },
  createBtn: { marginTop: 18 },
});

const calendarDayStyles = StyleSheet.create({
  cell: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  cellSelected: { backgroundColor: tokens.colors.accent },
  label: { fontSize: 14, color: tokens.colors.text },
  labelOutside: { color: tokens.colors.textMuted },
  labelToday: { color: tokens.colors.selected, fontWeight: "700" },
  labelSelected: { color: "#FFFFFF", fontWeight: "700" },
  labelDisabled: { color: tokens.colors.textMuted, opacity: 0.5 },
});