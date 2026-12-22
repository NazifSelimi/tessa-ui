import type { CapacitorConfig } from '@capacitor/cli';

/*
 * Tessa mobile app (iPhone + Android). The app ships the built shop (dist/)
 * inside it and talks to the same API as the website.
 * Build:  npm run mobile:staging  (test app, staging.tessa.mk)
 *         npm run mobile:live     (test app that loads from this Mac: changes show at once)
 *         npm run mobile:prod     (store app, tessa.mk — only after the OK)
 */
// Set only by `npm run mobile:live`. Any other build/sync leaves it out,
// so the app goes back to its own built copy.
const liveUrl = process.env.CAP_LIVE_URL;

const config: CapacitorConfig = {
  appId: 'mk.tessa.app',
  appName: 'Tessa',
  webDir: 'dist',
  ...(liveUrl ? { server: { url: liveUrl, cleartext: true } } : {}),
  backgroundColor: '#ffffff',
  ios: {
    contentInset: 'never',
    scheme: 'Tessa',
  },
  android: {
    allowMixedContent: false,
  },
  plugins: {
    SplashScreen: {
      // iOS: hidden at once; the native TESSA intro (AppDelegate.swift) covers the start instead.
      launchShowDuration: 0,
      launchAutoHide: true,
      launchFadeOutDuration: 0,
      backgroundColor: '#ffffff',
      showSpinner: false,
      androidScaleType: 'CENTER_CROP',
    },
    StatusBar: {
      style: 'LIGHT', // dark time and battery on a white strip, like the white top bar
      backgroundColor: '#ffffff',
      overlaysWebView: true, // the shop fills the screen; its top bar pads itself below the status bar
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
