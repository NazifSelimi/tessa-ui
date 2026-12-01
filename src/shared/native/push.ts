import { isNativeApp, nativePlatform } from './platform';

const API = import.meta.env.VITE_API_URL as string;
const TOKEN_KEY = 'tessa.pushToken';

/**
 * Push notifications are off until Firebase (Android) and an Apple push key
 * are set up; then the app is built with VITE_PUSH_ENABLED=true.
 * Without Firebase the Android app would crash on register, so this guard matters.
 */
export function pushEnabled(): boolean {
  return isNativeApp() && import.meta.env.VITE_PUSH_ENABLED === 'true';
}

function savedPushToken(): string | null {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}

async function sendToken(method: 'POST' | 'DELETE', authToken: string, pushToken: string): Promise<void> {
  await fetch(`${API}/v1/devices`, {
    method,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify(method === 'POST' ? { token: pushToken, platform: nativePlatform() } : { token: pushToken }),
  });
}

/*
 * Apple rule 4.5.4: offers may only be pushed to people who said yes in the app's
 * own screen, and they must be able to turn it off in the app. So nothing is
 * asked or registered until the customer says yes (first-time question after
 * sign-in, or the switch on the Account page); "no" is remembered on this phone.
 */
const OPT_IN_KEY = 'tessa.pushOptIn';
export type PushChoice = 'yes' | 'no' | null;

export function pushChoice(): PushChoice {
  try {
    const v = localStorage.getItem(OPT_IN_KEY);
    return v === 'yes' || v === 'no' ? v : null;
  } catch { return null; }
}

function savePushChoice(choice: 'yes' | 'no'): void {
  try { localStorage.setItem(OPT_IN_KEY, choice); } catch { /* storage unavailable */ }
}

/** 'granted' | 'denied' | 'ask' (the phone has not been asked yet). */
async function systemPermission(ask: boolean): Promise<'granted' | 'denied' | 'ask'> {
  const { PushNotifications } = await import('@capacitor/push-notifications');
  let status = await PushNotifications.checkPermissions();
  if (ask && (status.receive === 'prompt' || status.receive === 'prompt-with-rationale')) {
    status = await PushNotifications.requestPermissions();
  }
  if (status.receive === 'granted') return 'granted';
  if (status.receive === 'denied') return 'denied';
  return 'ask';
}

async function register(authToken: string, onOpen: (path: string) => void): Promise<void> {
  const { PushNotifications } = await import('@capacitor/push-notifications');
  await PushNotifications.removeAllListeners();
  await PushNotifications.addListener('registration', ({ value }) => {
    try { localStorage.setItem(TOKEN_KEY, value); } catch { /* storage unavailable */ }
    void sendToken('POST', authToken, value).catch(() => undefined);
  });
  // A tapped notification can carry { "url": "/account/orders/12" }.
  await PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
    const url = (notification.data as { url?: unknown } | undefined)?.url;
    if (typeof url === 'string' && url.startsWith('/')) onOpen(url);
  });
  await PushNotifications.register();
}

/** After sign-in: re-registers this phone, only if the customer said yes before. */
export async function registerForPush(authToken: string, onOpen: (path: string) => void): Promise<void> {
  if (!pushEnabled() || pushChoice() !== 'yes') return;
  if ((await systemPermission(false)) !== 'granted') return;
  await register(authToken, onOpen);
}

/**
 * The customer said yes in the app. Asks the phone for permission and registers.
 * Returns 'denied' when notifications are blocked in the phone's Settings.
 */
export async function turnOnPush(authToken: string, onOpen: (path: string) => void): Promise<'on' | 'denied'> {
  if (!pushEnabled()) return 'denied';
  savePushChoice('yes');
  if ((await systemPermission(true)) !== 'granted') return 'denied';
  await register(authToken, onOpen);
  return 'on';
}

/** The customer said no / turned it off: this phone gets no more notifications. */
export async function turnOffPush(authToken: string | null | undefined): Promise<void> {
  savePushChoice('no');
  if (!pushEnabled()) return;
  forgetPushDevice(authToken);
  try { localStorage.removeItem(TOKEN_KEY); } catch { /* storage unavailable */ }
  const { PushNotifications } = await import('@capacitor/push-notifications');
  await PushNotifications.removeAllListeners().catch(() => undefined);
  await PushNotifications.unregister().catch(() => undefined);
}

/** On sign-out: stop sending this account's notifications to this phone. */
export function forgetPushDevice(authToken: string | null | undefined): void {
  const pushToken = savedPushToken();
  if (!pushEnabled() || !authToken || !pushToken) return;
  void sendToken('DELETE', authToken, pushToken).catch(() => undefined);
}
