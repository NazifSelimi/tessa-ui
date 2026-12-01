import { describe, expect, it, vi } from 'vitest';

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => false, getPlatform: () => 'web' },
}));

import { appPathFromUrl, isNativeApp, publicSiteOrigin } from '@/shared/native/platform';
import { pushEnabled } from '@/shared/native/push';
import { buildSocialAuthUrl } from '@/features/auth/social';

describe('mobile app helpers', () => {
  it('turns app links into in-app paths', () => {
    expect(appPathFromUrl('mk.tessa.app://auth/social/callback#token=abc')).toBe('/auth/social/callback#token=abc');
    expect(appPathFromUrl('mk.tessa.app://product/12')).toBe('/product/12');
    expect(appPathFromUrl('https://tessa.mk/shop?q=x')).toBe('/shop?q=x');
    expect(appPathFromUrl('https://www.tessa.mk/product/5')).toBe('/product/5');
  });

  it('ignores links to other sites', () => {
    expect(appPathFromUrl('https://evil.example/shop')).toBeNull();
    expect(appPathFromUrl('http://tessa.mk/shop')).toBeNull();
    expect(appPathFromUrl('not a url')).toBeNull();
  });

  it('in a normal browser nothing changes', () => {
    expect(isNativeApp()).toBe(false);
    expect(pushEnabled()).toBe(false);
    expect(publicSiteOrigin()).toBe(window.location.origin);
    expect(buildSocialAuthUrl('google', { intent: 'login' })).not.toContain('client=app');
  });
});
