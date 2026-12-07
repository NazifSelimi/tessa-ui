import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AppleSignInButton from '@/features/auth/AppleSignInButton';
import { AUTH_STORAGE_KEY, followAuthAcrossTabs, readPersistedAuth } from '@/store/crossTabAuth';
import { customer, fakeServer, makeStore, ok, renderWithStore, signedIn } from './helpers/testStore';

vi.mock('react-i18next', () => {
  const t = (key: string) => key;
  const i18n = { language: 'en', changeLanguage: () => Promise.resolve(), t, resolvedLanguage: 'en' };
  return { useTranslation: () => ({ t, i18n }), Trans: ({ children }: { children: unknown }) => children, initReactI18next: { type: '3rdParty', init: () => undefined } };
});

const platform = { name: 'ios' };
vi.mock('@/shared/native/platform', async (original) => ({
  ...(await original<typeof import('@/shared/native/platform')>()),
  nativePlatform: () => platform.name,
}));

const authorize = vi.fn();
vi.mock('@capacitor-community/apple-sign-in', () => ({ SignInWithApple: { authorize: (...a: unknown[]) => authorize(...a) } }));

beforeEach(() => { platform.name = 'ios'; authorize.mockReset(); });
afterEach(() => vi.unstubAllGlobals());

const appleSaysYes = () => authorize.mockResolvedValue({ response: { identityToken: 'apple-jwt', givenName: 'Ana', familyName: null } });
const button = () => screen.getByRole('button', { name: /auth\.(continueWithApple|signInWithApple)|Apple/ });

describe('Sign in with Apple', () => {
  it('only shows on the iPhone', () => {
    platform.name = 'android';
    fakeServer({});
    renderWithStore(<AppleSignInButton redirect="/cart" />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('signs in with Apple, sends the name and continues', async () => {
    appleSaysYes();
    const server = fakeServer({ 'POST /auth/apple': ok({ token: 'apple-tok', user: customer, mode: 'login' }) });
    const { store } = renderWithStore(<AppleSignInButton redirect="/cart" />, { route: '/login', path: '/login' });

    await userEvent.click(button());

    await waitFor(() => expect(store.getState().auth.token).toBe('apple-tok'));
    expect(await screen.findByTestId('elsewhere')).toBeInTheDocument();
    const sent = server.calls[0].body as Record<string, string>;
    expect(sent).toMatchObject({ identity_token: 'apple-jwt', first_name: 'Ana', last_name: '' });
    expect(sent.nonce).toMatch(/^[0-9a-f]{64}$/);
    expect(authorize.mock.calls[0][0].nonce).not.toBe(sent.nonce);
  });

  it('a new account goes on to complete its profile', async () => {
    appleSaysYes();
    fakeServer({ 'POST /auth/apple': ok({ token: 'apple-tok', user: { ...customer, phone: '', address: '' }, mode: 'register' }) });
    const { store } = renderWithStore(<AppleSignInButton redirect="/cart" accountType="stylist" />, { route: '/login', path: '/login' });

    await userEvent.click(button());
    await waitFor(() => expect(store.getState().auth.token).toBe('apple-tok'));
  });

  it('a refused sign-in shows the reason; cancelling shows nothing', async () => {
    appleSaysYes();
    fakeServer({ 'POST /auth/apple': { status: 422, body: { message: 'Apple sign-in token is for another app.' } } });
    const { unmount } = renderWithStore(<AppleSignInButton redirect="/" />);
    await userEvent.click(button());
    expect(await screen.findByText('Apple sign-in token is for another app.')).toBeInTheDocument();
    unmount();

    authorize.mockRejectedValue(new Error('The operation couldn’t be completed. (com.apple.AuthenticationServices.AuthorizationError error 1001.)'));
    renderWithStore(<AppleSignInButton redirect="/" />);
    await userEvent.click(button());
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText(/1001|auth\.appleSignInFailed/)).not.toBeInTheDocument();

    authorize.mockRejectedValue('boom');
    await userEvent.click(button());
    expect(await screen.findByText('auth.appleSignInFailed')).toBeInTheDocument();
  });
});

describe('Sign-in follows across tabs', () => {
  const persisted = (token: string | null, user: unknown) => JSON.stringify({ token: JSON.stringify(token), user: JSON.stringify(user) });

  it('reads what another tab saved, and nonsense as signed out', () => {
    expect(readPersistedAuth(persisted('t2', customer))).toEqual({ token: 't2', user: customer });
    expect(readPersistedAuth(null)).toEqual({ token: null, user: null });
    expect(readPersistedAuth('{not json')).toEqual({ token: null, user: null });
    expect(readPersistedAuth(JSON.stringify({ token: 5, user: '{bad' }))).toEqual({ token: null, user: null });
  });

  it('signs this tab in, switches account and signs out with the other tab', () => {
    const store = makeStore();
    const target = new EventTarget();
    const stop = followAuthAcrossTabs(store.dispatch, () => store.getState().auth.token, target as unknown as Window);
    const storage = (key: string | null, newValue: string | null) => {
      const event = new Event('storage') as Event & { key: string | null; newValue: string | null };
      Object.assign(event, { key, newValue });
      target.dispatchEvent(event);
    };

    storage('other-key', persisted('x', customer));
    expect(store.getState().auth.token).toBeFalsy();
    storage(AUTH_STORAGE_KEY, persisted('t1', customer));
    expect(store.getState().auth.token).toBe('t1');
    storage(AUTH_STORAGE_KEY, persisted('t1', customer));
    storage(AUTH_STORAGE_KEY, persisted('t2', { ...customer, id: '8' }));
    expect(store.getState().auth.user?.id).toBe('8');
    storage(null, null);
    expect(store.getState().auth.token).toBeFalsy();

    stop();
    storage(AUTH_STORAGE_KEY, persisted('t3', customer));
    expect(store.getState().auth.token).toBeFalsy();
    expect(makeStore(signedIn()).getState().auth.token).toBe('test-token');
  });
});
