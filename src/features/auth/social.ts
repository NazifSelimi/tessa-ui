import { isNativeApp } from '@/shared/native/platform';

const API_BASE_URL = import.meta.env.VITE_API_URL as string;

export type SocialProvider = 'google' | 'facebook';

interface SocialAuthUrlOptions {
  intent: 'login' | 'register';
  redirect?: string;
  accountType?: 'customer' | 'stylist';
}

export function buildSocialAuthUrl(
  provider: SocialProvider,
  options: SocialAuthUrlOptions,
): string {
  const url = new URL(`${API_BASE_URL}/v1/auth/oauth/${provider}/redirect`);

  url.searchParams.set('intent', options.intent);

  if (options.redirect) {
    url.searchParams.set('redirect', options.redirect);
  }

  if (options.accountType) {
    url.searchParams.set('account_type', options.accountType);
  }

  // Google blocks sign-in inside app web views, so the app signs in in a
  // browser sheet and the server sends the result back to the app.
  if (isNativeApp()) {
    url.searchParams.set('client', 'app');
  }

  return url.toString();
}

export function startSocialAuth(
  provider: SocialProvider,
  options: SocialAuthUrlOptions,
): void {
  const url = buildSocialAuthUrl(provider, options);
  if (isNativeApp()) {
    void import('@capacitor/browser').then(({ Browser }) => Browser.open({ url }));
    return;
  }
  window.location.assign(url);
}
