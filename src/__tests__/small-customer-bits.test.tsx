import { act, render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import LegalPage from '@/pages/LegalPage';
import ForProfessionalsPage from '@/pages/ForProfessionalsPage';
import ContentBlocks from '@/components/storefront/ContentBlocks';
import LoadingScreen from '@/components/LoadingScreen';
import RouteTitle, { defaultTitleFor } from '@/shared/components/RouteTitle';
import { formatDate, formatDateTime } from '@/shared/utils/formatDate';
import { extractErrorMessage } from '@/shared/utils/error';
import { buildSocialAuthUrl, startSocialAuth } from '@/features/auth/social';
import { useDiscounts } from '@/hooks/useDiscounts';
import { customer, fakeServer, makeStore, ok, renderWithStore, signedIn, withStore } from './helpers/testStore';

vi.mock('react-i18next', () => {
  const t = (key: string) => key;
  const i18n = { language: 'en', changeLanguage: () => Promise.resolve(), t, resolvedLanguage: 'en' };
  return { useTranslation: () => ({ t, i18n }), Trans: ({ children }: { children: unknown }) => children, initReactI18next: { type: '3rdParty', init: () => undefined } };
});

const native = { on: false };
vi.mock('@/shared/native/platform', async (original) => ({ ...(await original<typeof import('@/shared/native/platform')>()), isNativeApp: () => native.on }));
const browserOpen = vi.fn(() => Promise.resolve());
vi.mock('@capacitor/browser', () => ({ Browser: { open: (...a: unknown[]) => browserOpen(...(a as [])) } }));
const gsapMock = vi.hoisted(() => ({ set: vi.fn(), to: vi.fn(), killTweensOf: vi.fn() }));
vi.mock('gsap', () => ({ default: gsapMock, gsap: gsapMock }));

afterEach(() => { vi.unstubAllGlobals(); native.on = false; });

describe('Legal pages', () => {
  it('shows each page and, on contact, the phones', () => {
    for (const page of ['privacy', 'terms', 'returns', 'delivery', 'contact', 'unknown-page']) {
      fakeServer({});
      const { unmount } = renderWithStore(<LegalPage />, { route: `/${page}`, path: `/${page}` });
      expect(screen.getAllByRole('heading').length).toBeGreaterThan(1);
      if (page === 'contact') expect(screen.getAllByRole('link').some((a) => a.getAttribute('href')?.startsWith('tel:'))).toBe(true);
      unmount();
    }
  });
});

describe('For professionals page', () => {
  it('invites guests to register, salons to the shop and customers to apply; shows admin-written blocks', async () => {
    const blocks = [{ id: 'b1', page: 'professionals', kind: 'hero', title: 'Zz Salon days', body: 'Come', imageUrl: 'https://cdn.example/h.png', items: [], actionUrl: '/shop', actionLabel: 'Go' }];
    for (const [user, expected] of [[null, /register|auth\./], [{ ...customer, role: 'stylist' }, /shop|newLook|forPros/], [customer, /stylist|request|forPros/], [{ ...customer, role: 'admin' }, /./]] as const) {
      fakeServer({ 'GET /content-blocks': ok(blocks) });
      const { unmount } = renderWithStore(<ForProfessionalsPage />, { store: user ? makeStore(signedIn(user)) : makeStore() });
      expect(await screen.findByText('Zz Salon days')).toBeInTheDocument();
      expect(screen.getAllByRole('link').some((a) => expected.test(a.getAttribute('href') ?? '') || expected.test(a.textContent ?? ''))).toBe(true);
      unmount();
    }
  });
});

describe('Content blocks', () => {
  it('shows sections with cards and links inside the shop, outside, or none', () => {
    fakeServer({ 'GET /bundles': ok([]) });
    const Wrapper = withStore(makeStore());
    render(<Wrapper><ContentBlocks blocks={[
      { id: '1', kind: 'section', title: 'Care', body: 'Text', imageUrl: 'https://cdn.example/a.png', items: [
        { title: 'Card in shop', body: 'b', imageUrl: 'https://cdn.example/c.png', actionUrl: '/shop', actionLabel: 'In shop' },
        { title: 'Card outside', actionUrl: 'https://fanola.it', actionLabel: 'Fanola' },
        { title: 'Card unsafe', actionUrl: 'javascript:alert(1)', actionLabel: 'Unsafe' },
        { title: 'Card plain' },
      ] },
      { id: '2', kind: 'bundle_rail', items: [{ bundleId: '5' }, { bundleId: null }] },
    ] as never} /></Wrapper>);

    expect(screen.getByRole('link', { name: 'In shop' })).toHaveAttribute('href', '/shop');
    expect(screen.getByRole('link', { name: 'Fanola' })).toHaveAttribute('target', '_blank');
    expect(screen.queryByRole('link', { name: 'Unsafe' })).not.toBeInTheDocument();
    expect(screen.getByText('Unsafe')).toBeInTheDocument();

    const { container } = render(<ContentBlocks blocks={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('Loading screen, titles and dates', () => {
  it('animates the logo and stops when gone', async () => {
    const { unmount } = render(<LoadingScreen />);
    expect(gsapMock.to).toHaveBeenCalled();
    unmount();
    expect(gsapMock.killTweensOf).toHaveBeenCalled();
  });

  it('every page gets a title, unknown pages the shop name', () => {
    expect(defaultTitleFor('/somewhere-unknown')).toBeTruthy();
    const Wrapper = withStore(makeStore(), '/cart');
    render(<Wrapper><RouteTitle /></Wrapper>);
    expect(document.title).toBe(defaultTitleFor('/cart'));
  });

  it('formats dates with and without the time', () => {
    expect(formatDateTime(null)).toBe('');
    expect(formatDateTime('not a date')).toBe('');
    expect(formatDateTime(new Date(2026, 11, 7, 9, 5))).toMatch(/09:05$/);
    expect(formatDate(new Date(2026, 11, 7))).not.toBe('');
  });
});

describe('Error messages', () => {
  it('explains every kind of failure in plain words', () => {
    expect(extractErrorMessage({ status: 429, data: {} })).toMatch(/Премногу обиди|Too many attempts/);
    expect(extractErrorMessage({ status: 422, data: { message: 'x', errors: { email: ['Email taken'], phone: ['Phone taken'] } } })).toBe('Email taken. Phone taken');
    expect(extractErrorMessage({ status: 400, data: { message: 'Bad thing' } })).toBe('Bad thing');
    expect(extractErrorMessage({ status: 500, data: 'Plain text body' })).toBe('Plain text body');
    expect(extractErrorMessage({ status: 500, data: null })).not.toMatch(/^errors\./);
    expect(extractErrorMessage({ status: 'FETCH_ERROR', error: 'Network down' })).toBe('Network down');
    expect(extractErrorMessage(new Error('Thrown'))).toBe('Thrown');
    expect(extractErrorMessage('Just text')).toBe('Just text');
    expect(extractErrorMessage(undefined)).toMatch(/unexpected/i);
  });
});

describe('Social sign-in links', () => {
  it('builds the address with what to do after, and the app variant', () => {
    const web = new URL(buildSocialAuthUrl('google', { intent: 'login', redirect: '/cart', accountType: 'stylist' }), 'http://localhost');
    expect(web.pathname).toMatch(/\/v1\/auth\/oauth\/google\/redirect$/);
    expect(Object.fromEntries(web.searchParams)).toEqual({ intent: 'login', redirect: '/cart', account_type: 'stylist' });

    native.on = true;
    expect(new URL(buildSocialAuthUrl('facebook', { intent: 'register' }), 'http://localhost').searchParams.get('client')).toBe('app');
  });

  it('opens a browser sheet in the app', async () => {
    native.on = true;
    startSocialAuth('google', { intent: 'login' });
    await vi.waitFor(() => expect(browserOpen).toHaveBeenCalled());
  });
});

describe('Discount codes', () => {
  it('an empty code, an invalid answer and a fixed coupon', async () => {
    let answer: unknown = { valid: false, message: 'Nope' };
    fakeServer({ 'POST /coupons/validate': () => ok(answer) });
    const { result } = renderHook(() => useDiscounts(), { wrapper: withStore(makeStore()) });

    await act(async () => { expect(await result.current.applyCode('   ', 100)).toBe(false); });
    expect(result.current.error).toMatch(/enter a discount code/i);

    await act(async () => { expect(await result.current.applyCode('bad', 100)).toBe(false); });
    expect(result.current.error).toBe('Nope');

    answer = { valid: true, coupon: { code: 'FIX', type: 'fixed', value: 500 } };
    await act(async () => { expect(await result.current.applyCode('fix', 300)).toBe(true); });
    expect(result.current.discountAmount).toBe(300);
  });
});
