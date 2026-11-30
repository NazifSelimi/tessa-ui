import { Capacitor } from '@capacitor/core';
import { site } from '@/shared/config/site';

/** True inside the Tessa iPhone / Android app, false in a normal browser. */
export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

export function nativePlatform(): 'ios' | 'android' | 'web' {
  const platform = Capacitor.getPlatform();
  return platform === 'ios' || platform === 'android' ? platform : 'web';
}

/**
 * The public website address for links people share (WhatsApp, Viber, copy link).
 * Inside the app the page runs on a local address, so use the real site instead.
 */
export function publicSiteOrigin(): string {
  if (typeof window === 'undefined') return site.url;
  return isNativeApp() ? site.url.replace(/\/+$/, '') : window.location.origin;
}

/** The app's own link scheme; Google/Facebook sign-in comes back through it. */
export const APP_URL_SCHEME = 'mk.tessa.app';

/**
 * Turns a link that opened the app into a path inside the app, or null.
 * Accepts the app scheme (mk.tessa.app://product/12) and links to tessa.mk.
 */
export function appPathFromUrl(rawUrl: string): string | null {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }

  if (url.protocol === `${APP_URL_SCHEME}:`) {
    // mk.tessa.app://auth/social/callback#… → host "auth", pathname "/social/callback"
    const path = `/${url.host}${url.pathname}`.replace(/\/{2,}/g, '/').replace(/\/$/, '') || '/';
    return `${path}${url.search}${url.hash}`;
  }

  const siteHost = new URL(site.url).hostname.replace(/^www\./, '');
  const host = url.hostname.replace(/^www\./, '');
  if ((url.protocol === 'https:') && (host === siteHost || host === `staging.${siteHost}`)) {
    return `${url.pathname || '/'}${url.search}${url.hash}`;
  }

  return null;
}
