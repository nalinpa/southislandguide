import { useCallback, useEffect, useMemo } from "react";
import { AppState } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { createHooks } from "@blacksands/hooks";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import * as StoreReview from "expo-store-review";
import NetInfo from "@react-native-community/netinfo";
import { client } from "@/lib/api";
import { normalizeSite, type Site } from "@/lib/models";

export const QUERY_KEY_PREFIX = ["southislandguide"];

export const hooksBag = createHooks(client, {
  appId: "southislandguide",
  queryKeyPrefix: QUERY_KEY_PREFIX,
  storage: AsyncStorage,
  // Fixed identity: the shared default is an inline arrow, new on every render,
  // which defeats the memo in useLocations and hands back a fresh array each time.
  // Pinning it here stabilises the list for consumers that memo on it. normalizeSite
  // returns the same object unless live data is missing a field a screen relies on.
  normalizeLocation: normalizeSite,
  locationSource: {
    requestPermission: async () => {
      const perm = await Location.requestForegroundPermissionsAsync();
      return perm.status === "granted";
    },
    getCurrent: async () => {
      const cur = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest });
      return { coords: cur.coords };
    },
    watchPosition: async (onUpdate) => {
      const sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: 1000, distanceInterval: 1 },
        (loc) => onUpdate({ coords: loc.coords }),
      );
      return () => sub.remove();
    },
  },
  netInfo: {
    fetch: async () => {
      const state = await NetInfo.fetch();
      return { isConnected: state.isConnected, isInternetReachable: state.isInternetReachable };
    },
    addEventListener: (cb) =>
      NetInfo.addEventListener((state) =>
        cb({ isConnected: state.isConnected, isInternetReachable: state.isInternetReachable }),
      ),
  },
  storeReview: {
    isAvailable: () => StoreReview.isAvailableAsync(),
    requestReview: () => StoreReview.requestReview(),
  },
});

// Only active sites should ever be listed. The api's list route already leaves
// inactive ones out (the client never asks for them), so useAllLocations holds
// the same places today; an inactive place is only reachable by direct id
// (useLocation). The filter stays as the guard on this side.
export const useAllLocations = hooksBag.useLocations;
hooksBag.useLocations = () => {
  const result = useAllLocations();
  const locations = useMemo(() => result.locations.filter((l) => l.active), [result.locations]);
  return { ...result, locations };
};

// For pull to refresh. The shared useLocations doesn't hand back a refetch, so
// this invalidates its query (key: the prefix above plus "locations") and
// resolves when the refetch has finished, with the list as it then is (active places
// only, as useAllLocations has it): for a caller that checks against it at once (the
// trip quiz, before it saves a trip). A refetch that failed leaves the copy it had.
export function useRefreshLocations() {
  const queryClient = useQueryClient();
  return useCallback(async () => {
    const queryKey = ["southislandguide", "locations"];
    await queryClient.invalidateQueries({ queryKey });
    return (queryClient.getQueryData<Site[]>(queryKey) ?? []).filter((l) => l.active);
  }, [queryClient]);
}

// The shared hook only asks for permission once, on mount, so a user who enables
// location in Settings stayed "denied" until an app restart. Re-check silently on
// return to the foreground — getForegroundPermissionsAsync never prompts, and
// request() only runs once it's already granted (so no re-prompt on Android).
const baseUseUserLocation = hooksBag.useUserLocation;
hooksBag.useUserLocation = (...args: Parameters<typeof baseUseUserLocation>) => {
  const result = baseUseUserLocation(...args);
  const { status, request } = result;
  useEffect(() => {
    if (status !== "denied") return;
    const sub = AppState.addEventListener("change", async (next) => {
      if (next !== "active") return;
      const perm = await Location.getForegroundPermissionsAsync();
      if (perm.granted) void request();
    });
    return () => sub.remove();
  }, [status, request]);
  return result;
};

export const {
  useMyCompletions,
  useCheckIn,
  useOfflineQueue,
  useMyReviews,
  useSubmitReview,
  useGPSGate,
  useDraftsStore,
  useTrackingStore,
  useGuestStore,
  useMapStore,
  useAppSettingsStore,
  useLocation,
  useLocations,
  usePublicReviews,
  useReportContent,
  useBlockUser,
  useBlockedUsers,
  useNearestUnvisited,
  useSortedRows,
  useNearestCheckpoint,
  useUserLocation,
  useLocationStore,
  useSyncManager,
  useMyReview,
  useLocationReviewsSummary,
  useReviewPrompt,
} = hooksBag;
