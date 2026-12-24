import { isNativeApp } from '@/shared/native/platform';

const API_BASE_URL = import.meta.env.VITE_API_URL as string;

export type SocialProvider = 'google' | 'facebook';

interface SocialAuthUrlOptions {
  intent: 'login' | 'register';
  redirect?: string;
  accountType?: 'customer' | 'stylist';
}

/*
 * Proof that this browser (or app) started the sign-in. Without it anyone could
 * send a link that signs a customer in to someone else's account, and whatever
 * the customer then types would be saved there. The server hands the value back
 * and the callback page accepts a sign-in only when it matches.
 */
const PENDING_KEY = 'tessa.socialSignIn';
const PENDING_MS = 15 * 60 * 1000;

function rememberSocialStart(): string {
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, '0')).join('');
  try { localStorage.setItem(PENDING_KEY, JSON.stringify({ nonce, at: Date.now() })); } catch { /* storage blocked: the callback will ask to try again */ }
  return nonce;
}

/** True once for the sign-in this browser started in the last 15 minutes. */
export function takeSocialStart(nonce: string | null): boolean {
  try {
    const pending = JSON.parse(localStorage.getItem(PENDING_KEY) ?? 'null') as { nonce?: unknown; at?: unknown } | null;
    if (!nonce || pending?.nonce !== nonce) return false;
    localStorage.removeItem(PENDING_KEY);
    return typeof pending.at === 'number' && Date.now() - pending.at < PENDING_MS;
  } catch {
    return false;
  }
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
  const startUrl = new URL(buildSocialAuthUrl(provider, options));
  startUrl.searchParams.set('nonce', rememberSocialStart());
  const url = startUrl.toString();
  if (isNativeApp()) {
    void import('@capacitor/browser').then(({ Browser }) => Browser.open({ url }));
    return;
  }
  window.location.assign(url);
}
