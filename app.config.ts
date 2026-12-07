import "dotenv/config";
import type { ExpoConfig, ConfigContext } from "expo/config";

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: "Kiwi Guide",
  slug: "southislandguide",
  scheme: "southislandguide",
  version: "1.7.0",
  orientation: "portrait",
  icon: "./assets/icon.png",
  userInterfaceStyle: "automatic",

  // Over-the-air JS updates. The fingerprint policy hashes the native project, so an
  // update is only delivered to binaries with identical native code — a JS update can
  // never land on a build missing a native module it needs. Native changes still need
  // a new store build. `eas fingerprint:compare` explains a mismatch.
  runtimeVersion: { policy: "fingerprint" },
  updates: {
    url: "https://u.expo.dev/4fb3f7fc-4db1-4080-ba67-c9614b4b9aa1",
  },

  ios: {
    bundleIdentifier: "app.blacksands.southislandguide",
    supportsTablet: true,
    usesAppleSignIn: true,
    // So iOS offers to save the password at sign-up and fills it at sign-in. kiwiguide.app
    // vouches for the app in /.well-known/apple-app-site-association (kiwiguide-site).
    associatedDomains: ["webcredentials:kiwiguide.app"],
    // Env override exists so CI can point at a secret file instead of the repo copy.
    googleServicesFile: process.env.GOOGLE_SERVICES_FILE ?? "./GoogleService-Info.plist",
    infoPlist: {
      NSLocationWhenInUseUsageDescription: "Kiwi Guide uses your location to show where you are on the map and how far away places are.",
      ITSAppUsesNonExemptEncryption: false,
      // Firebase Analytics for ads attribution only: no personalised-ads signals. No ad id either (see the
      // analytics plugin below), so there is no tracking prompt.
      GOOGLE_ANALYTICS_DEFAULT_ALLOW_AD_PERSONALIZATION_SIGNALS: false,
      // Off until JS says otherwise (lib/analytics.ts turns it on for the production channel), so dev
      // builds, previews and the simulator never send to the live property, first_open included.
      FIREBASE_ANALYTICS_COLLECTION_ENABLED: false,
      // iPad turns freely; the top-level orientation keeps the iPhone portrait.
      "UISupportedInterfaceOrientations~ipad": [
        "UIInterfaceOrientationPortrait",
        "UIInterfaceOrientationPortraitUpsideDown",
        "UIInterfaceOrientationLandscapeLeft",
        "UIInterfaceOrientationLandscapeRight",
      ],
    },
  },

  android: {
    package: "app.blacksands.southislandguide",
    versionCode: 1,
    adaptiveIcon: {
      foregroundImage: "./assets/adaptive-icon.png",
      backgroundColor: "#03262B",
    },
    permissions: ["ACCESS_FINE_LOCATION", "ACCESS_COARSE_LOCATION"],
  },

  plugins: [
    "expo-router",
    "expo-apple-authentication",
    "expo-sharing",
    "expo-iap",
    "@react-native-firebase/app",
    [
      "@react-native-firebase/analytics",
      // withoutAdIdSupport: builds with FirebaseAnalyticsCore, so no IDFA and no AdSupport.
      // On-device conversion: Google Ads conversions measured on the phone, no ad id needed.
      { ios: { withoutAdIdSupport: true, googleAppMeasurementOnDeviceConversion: true } },
    ],
    [
      // RNFB 27 (Firebase iOS SDK 13, SPM only) refuses "static" at pod install.
      "expo-build-properties",
      { ios: { useFrameworks: "dynamic" } },
    ],
    [
      // Add to Calendar on a trip. Full access, not write-only: write-only can't show the
      // calendar list, so nobody could pick their Google calendar. No reminders.
      "expo-calendar",
      {
        calendarPermission: "Kiwi Guide adds your trip's places and drives to the calendar you choose.",
        remindersPermission: false,
      },
    ],
    [
      "expo-image-picker",
      {
        photosPermission: "Kiwi Guide accesses your photos so you can build a share card.",
        cameraPermission: "Kiwi Guide uses your camera so you can take a photo for your share card.",
        microphonePermission: false,
      },
    ],
    [
      "@react-native-google-signin/google-signin",
      {
        iosUrlScheme: process.env.EXPO_PUBLIC_GOOGLE_IOS_REVERSED_CLIENT_ID,
        // RNFB 27 resolves Google libs through SPM; CocoaPods mode here would link them twice.
        iosDependencyManager: "spm",
      },
    ],
    [
      "expo-splash-screen",
      {
        image: "./assets/splash-icon.png",
        // Plugin default is 100pt — far too small for the sign and the name
        // under it on device.
        imageWidth: 300,
        resizeMode: "contain",
        // The icon's tile colour, so the splash carries straight on from it.
        backgroundColor: "#095C65",
      },
    ],
    [
      "expo-location",
      // Foreground only: the app never asks for "Always", so no NSLocationAlways* strings.
      // The When In Use string is ios.infoPlist's.
      {
        locationAlwaysAndWhenInUsePermission: false,
        locationAlwaysPermission: false,
      },
    ],
    [
      "@sentry/react-native/expo",
      {
        url: "https://sentry.io/",
        project: "kiwi-guide",
        organization: "patel-td",
      },
    ],
  ],

  extra: {
    eas: {
      projectId: "4fb3f7fc-4db1-4080-ba67-c9614b4b9aa1",
    },
    google: {
      webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
    },
    firebase: {
      apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
      authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
      projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
      storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
      appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
    },
  },
});
