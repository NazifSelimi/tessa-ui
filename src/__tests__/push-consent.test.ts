import { beforeEach, describe, expect, it, vi } from 'vitest';

// Pretend to be the iPhone app with push switched on for the build.
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true, getPlatform: () => 'ios' },
}));
const plugin = vi.hoisted(() => ({
  checkPermissions: vi.fn(async () => ({ receive: 'prompt' })),
  requestPermissions: vi.fn(async () => ({ receive: 'granted' })),
  removeAllListeners: vi.fn(async () => undefined),
  addListener: vi.fn(async () => ({ remove: () => undefined })),
  register: vi.fn(async () => undefined),
  unregister: vi.fn(async () => undefined),
}));
vi.mock('@capacitor/push-notifications', () => ({ PushNotifications: plugin }));
vi.stubEnv('VITE_PUSH_ENABLED', 'true');

import { pushChoice, registerForPush, turnOffPush, turnOnPush } from '@/shared/native/push';

describe('push notifications need a yes in the app (App Store 4.5.4)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')));
  });

  it('signing in alone asks nothing and registers nothing', async () => {
    expect(pushChoice()).toBeNull();
    await registerForPush('tok', () => undefined);
    expect(plugin.requestPermissions).not.toHaveBeenCalled();
    expect(plugin.register).not.toHaveBeenCalled();
  });

  it('yes asks the phone and registers; it is remembered', async () => {
    expect(await turnOnPush('tok', () => undefined)).toBe('on');
    expect(plugin.requestPermissions).toHaveBeenCalled();
    expect(plugin.register).toHaveBeenCalled();
    expect(pushChoice()).toBe('yes');
  });

  it('blocked in phone Settings reports denied', async () => {
    plugin.checkPermissions.mockResolvedValueOnce({ receive: 'denied' });
    expect(await turnOnPush('tok', () => undefined)).toBe('denied');
    expect(plugin.register).not.toHaveBeenCalled();
  });

  it('turning off forgets this phone on the server and stops registering', async () => {
    localStorage.setItem('tessa.pushToken', 'phone-1');
    await turnOffPush('tok');
    expect(pushChoice()).toBe('no');
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/v1/devices'), expect.objectContaining({ method: 'DELETE' }));
    expect(plugin.unregister).toHaveBeenCalled();
    await registerForPush('tok', () => undefined);
    expect(plugin.register).not.toHaveBeenCalled();
  });
});
