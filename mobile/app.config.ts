import type { ExpoConfig } from 'expo/config';

// All values that you must change before publishing live in ONE place (env vars, see .env.example).
const isProd = process.env.APP_ENV === 'production';
const BUNDLE_ID = process.env.APP_BUNDLE_ID ?? 'com.yourcompany.lexi'; // <- change: used for iOS bundle id AND Android package
const APP_NAME = process.env.APP_NAME ?? 'NoRot';

// Google's public TEST AdMob app ids. Replace with YOUR AdMob app ids for production.
const ADMOB_ANDROID_APP_ID = process.env.ADMOB_ANDROID_APP_ID ?? 'ca-app-pub-3940256099942544~3347511713';
const ADMOB_IOS_APP_ID = process.env.ADMOB_IOS_APP_ID ?? 'ca-app-pub-3940256099942544~1458002511';

const TRACKING_TEXT =
  'Your data is used to show you ads that are more relevant to you. You can still use the app if you choose not to allow this.';

const config: ExpoConfig = {
  name: APP_NAME,
  slug: 'norot',
  version: '1.0.0',
  orientation: 'default', // the app locks itself to portrait; only the video player rotates (expo-screen-orientation)
  icon: './assets/icon.png',
  scheme: 'norot',
  userInterfaceStyle: 'dark', // the app has one dark design
  ios: {
    bundleIdentifier: BUNDLE_ID,
    supportsTablet: false, // phone-only for v1 (no iPad screenshots / tablet layouts needed). Set true after testing on iPad.
    buildNumber: '1',
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false, // app only uses HTTPS (exempt) -> skips export-compliance questions
      CFBundleAllowMixedLocalizations: true,
      // dev only: allow plain http to a LAN dev server
      ...(isProd ? {} : { NSAppTransportSecurity: { NSAllowsLocalNetworking: true } }),
    },
    privacyManifests: {
      // Apple "privacy manifest" declarations for APIs used by the app itself (SDKs ship their own).
      NSPrivacyAccessedAPITypes: [
        { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults', NSPrivacyAccessedAPITypeReasons: ['CA92.1'] },
      ],
    },
  },
  android: {
    package: BUNDLE_ID,
    versionCode: 1,
    adaptiveIcon: {
      backgroundColor: '#E0680F',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    // we never need these; keep the manifest minimal (Play review looks at permissions)
    blockedPermissions: ['android.permission.CAMERA', 'android.permission.RECORD_AUDIO', 'android.permission.READ_EXTERNAL_STORAGE', 'android.permission.WRITE_EXTERNAL_STORAGE'],
  },
  plugins: [
    './plugins/with-cmake-version', // optional: newer CMake for local Windows builds (see ANDROID_CMAKE_VERSION)
    'expo-router',
    'expo-sqlite',
    'expo-localization',
    'expo-secure-store',
    ['expo-screen-orientation', { initialOrientation: 'PORTRAIT' }],
    // pictures for the user's own cards: the system photo picker needs no permission; camera/microphone are not used
    ['expo-image-picker', { photosPermission: 'Choose a picture for your own cards.', cameraPermission: false, microphonePermission: false }],
    ['expo-splash-screen', { backgroundColor: '#0E0C0A', image: './assets/splash-icon.png', imageWidth: 160 }],
    [
      'expo-build-properties',
      {
        android: {
          usesCleartextTraffic: !isProd,
          // R8 removes unused code and pictures (much smaller app). Google's ads library creates its Room / WorkManager database
          // by name, which R8 cannot see: without the keep rule the app crashes at start-up.
          enableMinifyInReleaseBuilds: true,
          enableShrinkResourcesInReleaseBuilds: true,
          extraProguardRules: '-keep class * extends androidx.room.RoomDatabase { <init>(); }',
        },
      },
    ],
    ['expo-notifications', { color: '#F59E0B' }],
    ['expo-tracking-transparency', { userTrackingPermission: TRACKING_TEXT }],
    [
      'react-native-google-mobile-ads',
      {
        androidAppId: ADMOB_ANDROID_APP_ID,
        iosAppId: ADMOB_IOS_APP_ID,
        userTrackingUsageDescription: TRACKING_TEXT,
        // Add Google's full SKAdNetwork list before release: https://developers.google.com/admob/ios/choose-networks#skadnetwork
        skAdNetworkItems: ['cstr6suwn9.skadnetwork'],
      },
    ],
  ],
  experiments: { typedRoutes: false },
  extra: {
    eas: { projectId: process.env.EAS_PROJECT_ID }, // filled by `eas init`
  },
};

export default config;
