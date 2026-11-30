import type { CapacitorConfig } from '@capacitor/cli';

/*
 * Tessa mobile app (iPhone + Android). The app ships the built shop (dist/)
 * inside it and talks to the same API as the website.
 * Build:  npm run mobile:staging  (test app, staging.tessa.mk)
 *         npm run mobile:prod     (store app, tessa.mk — only after the OK)
 */
const config: CapacitorConfig = {
  appId: 'mk.tessa.app',
  appName: 'Tessa',
  webDir: 'dist',
  backgroundColor: '#20312b',
  ios: {
    contentInset: 'never',
    scheme: 'Tessa',
  },
  android: {
    allowMixedContent: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 3000,
      launchAutoHide: false, // the app hides it once the shop has loaded
      backgroundColor: '#20312b',
      showSpinner: false,
      androidScaleType: 'CENTER_CROP',
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#20312b',
      overlaysWebView: false,
    },
    Keyboard: {
      // The whole app shrinks above the keyboard, so nothing hides behind it.
      resize: 'native',
      resizeOnFullScreen: true,
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
};

export default config;
