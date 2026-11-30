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

/** Asks once for permission after sign-in and saves this phone's token on the server. */
export async function registerForPush(authToken: string, onOpen: (path: string) => void): Promise<void> {
  if (!pushEnabled()) return;
  const { PushNotifications } = await import('@capacitor/push-notifications');

  let status = await PushNotifications.checkPermissions();
  if (status.receive === 'prompt' || status.receive === 'prompt-with-rationale') {
    status = await PushNotifications.requestPermissions();
  }
  if (status.receive !== 'granted') return;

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

/** On sign-out: stop sending this account's notifications to this phone. */
export function forgetPushDevice(authToken: string | null | undefined): void {
  const pushToken = savedPushToken();
  if (!pushEnabled() || !authToken || !pushToken) return;
  void sendToken('DELETE', authToken, pushToken).catch(() => undefined);
}
