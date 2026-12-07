import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetPushDevice, pushChoice, pushEnabled, registerForPush, turnOffPush, turnOnPush } from '@/shared/native/push';
import { fakeServer } from './helpers/testStore';

const native = { on: true };
vi.mock('@/shared/native/platform', async (original) => ({
  ...(await original<typeof import('@/shared/native/platform')>()),
  isNativeApp: () => native.on,
  nativePlatform: () => 'ios',
}));

type Handler = (payload: never) => void;
const phone = vi.hoisted(() => ({
  permission: 'prompt' as string,
  afterAsk: 'granted' as string,
  handlers: {} as Record<string, (payload: never) => void>,
  register: vi.fn(() => Promise.resolve()),
  unregister: vi.fn(() => Promise.resolve()),
  removeAll: vi.fn(() => Promise.resolve()),
}));
vi.mock('@capacitor/push-notifications', () => ({
  PushNotifications: {
    checkPermissions: () => Promise.resolve({ receive: phone.permission }),
    requestPermissions: () => Promise.resolve({ receive: phone.afterAsk }),
    addListener: (name: string, fn: Handler) => { phone.handlers[name] = fn; return Promise.resolve({ remove: vi.fn() }); },
    removeAllListeners: () => phone.removeAll(),
    register: () => phone.register(),
    unregister: () => phone.unregister(),
  },
}));

beforeEach(() => {
  vi.stubEnv('VITE_PUSH_ENABLED', 'true');
  native.on = true;
  phone.permission = 'prompt';
  phone.afterAsk = 'granted';
  phone.handlers = {};
  localStorage.clear();
  vi.clearAllMocks();
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('Push notifications in the app', () => {
  it('only in the app, and only when the build switches it on', () => {
    expect(pushEnabled()).toBe(true);
    vi.stubEnv('VITE_PUSH_ENABLED', 'false');
    expect(pushEnabled()).toBe(false);
    vi.stubEnv('VITE_PUSH_ENABLED', 'true');
    native.on = false;
    expect(pushEnabled()).toBe(false);
  });

  it('a yes asks the phone, registers, saves the device and opens tapped notifications', async () => {
    const server = fakeServer({ 'POST /devices': { body: { saved: true } } });
    const opened = vi.fn();

    expect(await turnOnPush('auth-tok', opened)).toBe('on');
    expect(pushChoice()).toBe('yes');
    expect(phone.register).toHaveBeenCalled();

    phone.handlers.registration({ value: 'apns-123' } as never);
    await vi.waitFor(() => expect(server.calls.find((c) => c.path === '/devices')?.body).toEqual({ token: 'apns-123', platform: 'ios' }));
    expect(server.calls[0].headers.get('Authorization')).toBe('Bearer auth-tok');

    phone.handlers.pushNotificationActionPerformed({ notification: { data: { url: '/account/orders/12' } } } as never);
    phone.handlers.pushNotificationActionPerformed({ notification: { data: { url: 'https://evil.example' } } } as never);
    phone.handlers.pushNotificationActionPerformed({ notification: {} } as never);
    expect(opened).toHaveBeenCalledTimes(1);
    expect(opened).toHaveBeenCalledWith('/account/orders/12');
  });

  it('notifications blocked in the phone settings report denied', async () => {
    phone.afterAsk = 'denied';
    expect(await turnOnPush('auth-tok', vi.fn())).toBe('denied');
    phone.permission = 'something-else';
    expect(await turnOnPush('auth-tok', vi.fn())).toBe('denied');
    vi.stubEnv('VITE_PUSH_ENABLED', 'false');
    expect(await turnOnPush('auth-tok', vi.fn())).toBe('denied');
    expect(phone.register).not.toHaveBeenCalled();
  });

  it('after sign-in it re-registers only when the customer said yes and the phone allows it', async () => {
    await registerForPush('tok', vi.fn());
    expect(phone.register).not.toHaveBeenCalled();

    localStorage.setItem('tessa.pushOptIn', 'yes');
    phone.permission = 'denied';
    await registerForPush('tok', vi.fn());
    expect(phone.register).not.toHaveBeenCalled();

    phone.permission = 'granted';
    await registerForPush('tok', vi.fn());
    expect(phone.register).toHaveBeenCalledTimes(1);
  });

  it('a no stops notifications on this phone and tells the shop to forget it', async () => {
    const server = fakeServer({ 'DELETE /devices': { body: { removed: true } } });
    localStorage.setItem('tessa.pushToken', 'apns-123');

    await turnOffPush('auth-tok');

    expect(pushChoice()).toBe('no');
    expect(localStorage.getItem('tessa.pushToken')).toBeNull();
    expect(phone.unregister).toHaveBeenCalled();
    await vi.waitFor(() => expect(server.calls.find((c) => c.method === 'DELETE')?.body).toEqual({ token: 'apns-123' }));
  });

  it('forgetting the device needs a sign-in and a saved token; off builds only remember the no', async () => {
    const server = fakeServer({});
    forgetPushDevice(null);
    forgetPushDevice('tok');
    expect(server.calls).toHaveLength(0);

    vi.stubEnv('VITE_PUSH_ENABLED', 'false');
    await turnOffPush('tok');
    expect(pushChoice()).toBe('no');
    expect(phone.unregister).not.toHaveBeenCalled();
  });

  it('a phone that blocks storage still works', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('blocked'); });
    const ls = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => { throw new Error('blocked'); } };
    vi.stubGlobal('localStorage', ls);
    fakeServer({});

    expect(pushChoice()).toBeNull();
    expect(await turnOnPush('tok', vi.fn())).toBe('on');
    phone.handlers.registration({ value: 'x' } as never);
    await turnOffPush('tok');
    vi.restoreAllMocks();
  });
});
