import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import RegisterPage from '@/pages/auth/RegisterPage';
import ForgotPasswordPage from '@/pages/auth/ForgotPasswordPage';
import ResetPasswordPage from '@/pages/auth/ResetPasswordPage';
import SocialAuthCallbackPage from '@/pages/auth/SocialAuthCallbackPage';
import CompleteProfilePage from '@/pages/auth/CompleteProfilePage';
import { customer, fakeServer, makeStore, ok, renderWithStore, signedIn } from './helpers/testStore';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: unknown) => (options && typeof options === 'object' && 'count' in options ? `${key}:${(options as { count: unknown }).count}` : key),
    i18n: { language: 'en', changeLanguage: vi.fn(), t: (key: string) => key, resolvedLanguage: 'en' },
  }),
  Trans: ({ children }: { children: unknown }) => children,
  initReactI18next: { type: '3rdParty', init: vi.fn() },
}));

const startSocialAuth = vi.fn();
vi.mock('@/features/auth/social', () => ({ startSocialAuth: (...args: unknown[]) => startSocialAuth(...args) }));
vi.mock('@/features/auth/AppleSignInButton', () => ({ default: () => null }));

beforeEach(() => { sessionStorage.clear(); localStorage.clear(); startSocialAuth.mockClear(); });
afterEach(() => vi.unstubAllGlobals());

async function pick(combobox: HTMLElement, text: string, label: RegExp) {
  await userEvent.type(combobox, text);
  await userEvent.click((await screen.findAllByText(label, { selector: '.ant-select-item-option-content' })).pop()!);
}

async function fillRegister(password = 'Secret-pass-1') {
  await userEvent.type(screen.getByLabelText('auth.firstName'), 'Ana');
  await userEvent.type(screen.getByLabelText('auth.lastName'), 'Petrova');
  await userEvent.type(screen.getByLabelText('auth.email'), 'ana@example.com');
  await userEvent.type(screen.getByLabelText('auth.phone'), '070111222');
  await userEvent.type(screen.getByLabelText('checkout.address'), 'Street 1');
  const [city] = screen.getAllByRole('combobox');
  await pick(city, 'Bitola', /^Bitola/);
  await userEvent.type(screen.getByLabelText('auth.password'), password);
  await userEvent.type(screen.getByLabelText('auth.confirmPassword'), password);
  await userEvent.click(screen.getByRole('checkbox'));
}

describe('Register', () => {
  it('creates a customer account and returns to where the shopper came from', async () => {
    const server = fakeServer({ 'POST /auth/register': ok({ token: 't', user: customer }) });
    const { store } = renderWithStore(<RegisterPage />, { route: '/register?continue=%2Fcheckout', path: '/register' });

    await fillRegister();
    await userEvent.click(screen.getByRole('button', { name: 'auth.createAccount' }));

    await waitFor(() => expect(screen.getByTestId('elsewhere')).toBeInTheDocument());
    expect(store.getState().auth.token).toBe('t');
    expect(server.calls[0].body).toMatchObject({ first_name: 'Ana', city: 'Bitola', postcode: '7000' });
  });

  it('shows the server reason under the field it belongs to', async () => {
    fakeServer({ 'POST /auth/register': { status: 422, body: { success: false, message: 'The email has already been taken.', errors: { email: ['The email has already been taken.'], first_name: ['Too short'] } } } });
    renderWithStore(<RegisterPage />, { route: '/register', path: '/register' });

    await fillRegister();
    await userEvent.click(screen.getByRole('button', { name: 'auth.createAccount' }));

    expect((await screen.findAllByText('The email has already been taken.')).length).toBeGreaterThan(0);
    expect(screen.getByText('Too short')).toBeInTheDocument();
  });

  it('refuses mismatched passwords and a missing terms tick', async () => {
    const server = fakeServer({});
    renderWithStore(<RegisterPage />, { route: '/register', path: '/register' });

    await userEvent.type(screen.getByLabelText('auth.password'), 'Secret-pass-1');
    await userEvent.type(screen.getByLabelText('auth.confirmPassword'), 'Other-pass-2');
    await userEvent.click(screen.getByRole('button', { name: 'auth.createAccount' }));

    expect(await screen.findByText('auth.passwordsNoMatch')).toBeInTheDocument();
    expect(await screen.findByText('auth.mustAgreeTerms')).toBeInTheDocument();
    expect(server.calls).toHaveLength(0);
  });

  it('starts as a salon from the salon path and sends salons on to their request', async () => {
    localStorage.setItem('tessa.welcome.audience', 'salon');
    fakeServer({ 'POST /auth/register': ok({ token: 't', user: customer }) });
    renderWithStore(<RegisterPage />, { route: '/register', path: '/register' });

    expect(screen.getByText('auth.stylistProfessional')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /auth\.continueWithGoogle/ }));
    expect(startSocialAuth).toHaveBeenCalledWith('google', expect.objectContaining({ intent: 'register', accountType: 'stylist', redirect: '/stylist/request' }));
  });
});

describe('Forgot and reset password', () => {
  it('sends a reset link and says to check the inbox', async () => {
    fakeServer({ 'POST /auth/forgot-password': { body: { success: true, message: 'sent' } } });
    renderWithStore(<ForgotPasswordPage />);

    await userEvent.type(screen.getByLabelText('auth.email'), 'ana@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'auth.sendResetLink' }));

    expect(await screen.findByText('auth.checkYourEmail')).toBeInTheDocument();
  });

  it('a failed request shows an error and stays on the form', async () => {
    fakeServer({ 'POST /auth/forgot-password': { status: 500 } });
    renderWithStore(<ForgotPasswordPage />);

    await userEvent.type(screen.getByLabelText('auth.email'), 'ana@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'auth.sendResetLink' }));

    expect(await screen.findByText('auth.failedResetEmail')).toBeInTheDocument();
  });

  it('a link without token or email is invalid', () => {
    fakeServer({});
    renderWithStore(<ResetPasswordPage />, { route: '/reset-password?token=abc', path: '/reset-password' });

    expect(screen.getByText('auth.invalidResetLink')).toBeInTheDocument();
  });

  it('sets the new password, or explains an expired link', async () => {
    let fail = true;
    fakeServer({ 'POST /auth/reset-password': () => (fail ? { status: 422, body: { success: false, message: 'expired' } } : { body: { success: true } }) });
    renderWithStore(<ResetPasswordPage />, { route: '/reset-password?token=abc&email=ana%40example.com', path: '/reset-password' });

    await userEvent.type(screen.getByLabelText('account.newPassword'), 'New-secret-1');
    await userEvent.type(screen.getByLabelText('account.confirmNewPassword'), 'New-secret-1');
    await userEvent.click(screen.getByRole('button', { name: 'auth.resetPassword' }));
    expect(await screen.findByText('auth.invalidResetLinkDescription')).toBeInTheDocument();

    fail = false;
    await userEvent.click(screen.getByRole('button', { name: 'auth.resetPassword' }));
    expect(await screen.findByText('auth.passwordResetSuccess')).toBeInTheDocument();
  });
});

describe('Returning from Google or Facebook', () => {
  const encode = (user: object) => btoa(JSON.stringify(user)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  function arrive(hash: string) {
    window.history.replaceState(null, '', `/auth/social/callback${hash}`);
    fakeServer({});
    return renderWithStore(<SocialAuthCallbackPage />, { route: '/auth/social/callback', path: '/auth/social/callback' });
  }

  it('signs in and continues when the profile is complete', async () => {
    const { store } = arrive(`#token=tok&user=${encode(customer)}&redirect=%2Fcart`);

    await waitFor(() => expect(screen.getByTestId('elsewhere')).toBeInTheDocument());
    expect(store.getState().auth.token).toBe('tok');
  });

  it('asks a new account to complete its profile', async () => {
    const { store } = arrive(`#token=tok&user=${encode({ ...customer, phone: '', address: '' })}&account_type=stylist`);

    await waitFor(() => expect(store.getState().auth.token).toBe('tok'));
  });

  it('goes back to sign-in on an error, missing details or an unreadable user', async () => {
    for (const hash of ['#error=access_denied', '#token=tok', '#token=tok&user=%%%not-base64']) {
      const { store, unmount } = arrive(hash);
      await waitFor(() => expect(screen.getByTestId('elsewhere')).toBeInTheDocument());
      expect(store.getState().auth.token).toBeFalsy();
      unmount();
    }
  });
});

describe('Complete profile', () => {
  const half = { ...customer, phone: '', address: '', city: '', postcode: '' };

  it('a complete account goes straight on', async () => {
    fakeServer({});
    renderWithStore(<CompleteProfilePage />, { store: makeStore(signedIn()), route: '/complete-profile?continue=%2Fcart', path: '/complete-profile' });

    await waitFor(() => expect(screen.getByTestId('elsewhere')).toBeInTheDocument());
  });

  it('saves the missing details and continues', async () => {
    const server = fakeServer({ 'PUT /auth/profile': ok(customer) });
    renderWithStore(<CompleteProfilePage />, { store: makeStore(signedIn(half)), route: '/complete-profile?continue=%2Fcheckout', path: '/complete-profile' });

    await userEvent.type(screen.getByLabelText(/auth\.phone|account\.phone|checkout\.phone/), '070111222');
    await userEvent.type(screen.getByLabelText(/checkout\.address|account\.address/), 'Street 1');
    const [city] = screen.getAllByRole('combobox');
    await pick(city, 'Bitola', /^Bitola/);
    sessionStorage.setItem('tessa.completeProfileDraft', 'garbage');
    await userEvent.click(screen.getByRole('button', { name: /account\.|auth\.|common\.save|continue/i }));

    await waitFor(() => expect(server.calls.some((c) => c.path === '/auth/profile')).toBe(true));
  });
});
