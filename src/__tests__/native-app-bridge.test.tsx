import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import NativeAppBridge from '@/shared/native/NativeAppBridge';
import { setupNativeKeyboard } from '@/shared/native/keyboard';
import { fakeServer, makeStore, renderWithStore, signedIn } from './helpers/testStore';

vi.mock('react-i18next', () => {
  const t = (key: string) => key;
  const i18n = { language: 'en', changeLanguage: () => Promise.resolve(), t, resolvedLanguage: 'en' };
  return { useTranslation: () => ({ t, i18n }), Trans: ({ children }: { children: unknown }) => children, initReactI18next: { type: '3rdParty', init: () => undefined } };
});

const native = { on: true };
vi.mock('@/shared/native/platform', async (original) => ({
  ...(await original<typeof import('@/shared/native/platform')>()),
  isNativeApp: () => native.on,
}));

const push = { choice: null as string | null, register: vi.fn(() => Promise.resolve()), on: vi.fn(() => Promise.resolve('on')), off: vi.fn(() => Promise.resolve()) };
vi.mock('@/shared/native/push', () => ({
  pushChoice: () => push.choice, pushEnabled: () => true,
  registerForPush: (...a: unknown[]) => push.register(...(a as [])),
  turnOnPush: (...a: unknown[]) => push.on(...(a as [])),
  turnOffPush: (...a: unknown[]) => push.off(...(a as [])),
}));

type Listener = (payload: never) => void;
const listeners: Record<string, Listener> = {};
const cap = {
  exitApp: vi.fn(), browserClose: vi.fn(() => Promise.resolve()), connected: true,
  statusStyle: vi.fn(() => Promise.resolve()), hideSplash: vi.fn(() => Promise.resolve()),
  accessory: vi.fn(() => Promise.resolve()),
};
const listen = (name: string, fn: Listener) => { listeners[name] = fn; return Promise.resolve({ remove: vi.fn() }); };
vi.mock('@capacitor/app', () => ({ App: { addListener: listen, exitApp: () => cap.exitApp() } }));
vi.mock('@capacitor/splash-screen', () => ({ SplashScreen: { hide: () => cap.hideSplash() } }));
vi.mock('@capacitor/status-bar', () => ({ StatusBar: { setStyle: () => cap.statusStyle(), setBackgroundColor: () => Promise.resolve() }, Style: { Dark: 'DARK' } }));
vi.mock('@capacitor/network', () => ({ Network: { getStatus: () => Promise.resolve({ connected: cap.connected }), addListener: listen } }));
vi.mock('@capacitor/browser', () => ({ Browser: { close: () => cap.browserClose() } }));
vi.mock('@capacitor/keyboard', () => ({ Keyboard: { setAccessoryBarVisible: () => cap.accessory(), addListener: listen } }));

beforeEach(() => { native.on = true; push.choice = null; cap.connected = true; vi.clearAllMocks(); });
afterEach(() => vi.unstubAllGlobals());

describe('Phone app bridge', () => {
  it('sets up the app, follows app links and the back button, and shows offline', async () => {
    fakeServer({});
    cap.connected = false;
    renderWithStore(<NativeAppBridge />, { route: '/shop', path: '*' });

    await waitFor(() => expect(cap.hideSplash).toHaveBeenCalled());
    expect(cap.statusStyle).toHaveBeenCalled();
    expect(await screen.findByText('app.offline')).toBeInTheDocument();
    act(() => listeners.networkStatusChange({ connected: true } as never));
    await waitFor(() => expect(screen.queryByText('app.offline')).not.toBeInTheDocument());

    const back = vi.spyOn(window.history, 'back').mockImplementation(() => undefined);
    act(() => listeners.backButton({ canGoBack: true } as never));
    expect(back).toHaveBeenCalled();
    act(() => listeners.backButton({ canGoBack: false } as never));
    expect(cap.exitApp).toHaveBeenCalled();

    act(() => listeners.appUrlOpen({ url: 'mk.tessa.app://auth/social/callback#token=x' } as never));
    expect(cap.browserClose).toHaveBeenCalled();
    act(() => listeners.appUrlOpen({ url: 'https://evil.example/whatever' } as never));
  });

  it('asks a signed-in customer once about notifications and remembers the answer', async () => {
    fakeServer({});
    const { unmount } = renderWithStore(<NativeAppBridge />, { store: makeStore(signedIn()) });
    await waitFor(() => expect(push.register).toHaveBeenCalled());
    await userEvent.click(await screen.findByRole('button', { name: /app\.pushAskYes/ }));
    expect(push.on).toHaveBeenCalled();
    unmount();

    renderWithStore(<NativeAppBridge />, { store: makeStore(signedIn()) });
    await userEvent.click(await screen.findByRole('button', { name: /app\.pushAskNo/ }));
    expect(push.off).toHaveBeenCalled();
  });

  it('does nothing in a normal browser', () => {
    native.on = false;
    fakeServer({});
    renderWithStore(<NativeAppBridge />, { store: makeStore(signedIn()) });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(push.register).not.toHaveBeenCalled();
  });
});

describe('Phone keyboard', () => {
  it('stops zooming, shows the Done bar and moves to the next field on Return', async () => {
    document.head.innerHTML = '<meta name="viewport" content="width=device-width">';
    document.body.innerHTML = '<form><input id="a"><div class="ant-select"><input id="s"></div><input id="b"><textarea id="c"></textarea></form><input id="loose">';
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('input, textarea'))) {
      Object.defineProperty(el, 'offsetParent', { get: () => document.body });
    }
    setupNativeKeyboard();

    expect(document.documentElement).toHaveClass('native-app');
    expect(document.querySelector('meta[name="viewport"]')!.getAttribute('content')).toContain('maximum-scale=1');
    await waitFor(() => expect(cap.accessory).toHaveBeenCalled());

    const a = document.getElementById('a') as HTMLInputElement;
    a.focus();
    fireEvent.keyDown(a, { key: 'Enter' });
    expect(document.activeElement?.id).toBe('s');
    fireEvent.keyDown(document.getElementById('s')!, { key: 'Enter' });
    expect(document.activeElement?.id).toBe('s');
    const b = document.getElementById('b') as HTMLInputElement;
    b.focus();
    fireEvent.keyDown(b, { key: 'Enter' });
    expect(document.activeElement?.id).toBe('c');
    fireEvent.keyDown(document.getElementById('c')!, { key: 'Enter' });
    fireEvent.keyDown(document.getElementById('loose')!, { key: 'Enter' });
    fireEvent.keyDown(b, { key: 'a' });

    const scroll = vi.fn();
    b.scrollIntoView = scroll;
    b.focus();
    act(() => listeners.keyboardDidShow({} as never));
    expect(scroll).toHaveBeenCalled();
  });

  it('does nothing in a normal browser', () => {
    native.on = false;
    document.documentElement.classList.remove('native-app');
    setupNativeKeyboard();
    expect(document.documentElement).not.toHaveClass('native-app');
  });
});
