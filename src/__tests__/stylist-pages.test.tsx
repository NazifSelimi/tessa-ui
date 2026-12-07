import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StylistRequestPage from '@/pages/stylist/StylistRequestPage';
import ActivateStylistInvitationPage from '@/pages/auth/ActivateStylistInvitationPage';
import StylistReferralPage from '@/pages/stylist/StylistReferralPage';
import StylistWorkspacePage from '@/pages/stylist/StylistWorkspacePage';
import { store as appStore } from '@/store';
import { setCredentials, logout } from '@/features/auth/slice';
import { customer, fakeServer, makeStore, ok, renderWithStore, signedIn, type TestStore } from './helpers/testStore';

vi.mock('react-i18next', () => {
  // One stable t, like the real one: pages that depend on t must not re-run effects on every render.
  const t = (key: string, options?: unknown) => (options && typeof options === 'object' && 'count' in options ? `${key}:${(options as { count: unknown }).count}` : key);
  const i18n = { language: 'en', changeLanguage: () => Promise.resolve(), t: (key: string) => key, resolvedLanguage: 'en' };
  return {
  useTranslation: () => ({ t, i18n }),
  Trans: ({ children }: { children: unknown }) => children,
  initReactI18next: { type: '3rdParty', init: () => undefined },
  };
});

afterEach(() => { vi.unstubAllGlobals(); appStore.dispatch(logout()); });

/** The salon request page reads the token from the app's own store. */
function requestPage(user: Record<string, unknown> | null = customer) {
  if (user) appStore.dispatch(setCredentials({ user: user as never, token: 'tok' }));
  return renderWithStore(<StylistRequestPage />, { store: appStore as unknown as TestStore });
}

describe('Salon request', () => {
  it('a customer sends the salon details and sees them under review', async () => {
    const server = fakeServer({ 'GET /stylist-requests/status': ok({ hasRequest: false, status: null }), 'POST /stylist-requests': ok({ id: '1', status: 'pending' }) });
    requestPage();

    await userEvent.clear(await screen.findByLabelText('pages.stylistRequest.fullName'));
    await userEvent.type(screen.getByLabelText('pages.stylistRequest.fullName'), 'Ana Petrova');
    await userEvent.clear(screen.getByLabelText('auth.email'));
    await userEvent.type(screen.getByLabelText('auth.email'), 'ana@example.com');
    await userEvent.type(screen.getByLabelText('pages.stylistRequest.salonName'), 'Studio Lux');
    await userEvent.type(screen.getByLabelText('pages.stylistRequest.salonAddress'), 'Partizanska 1');
    const city = screen.getAllByRole('combobox')[0];
    await userEvent.type(city, 'Bitola');
    await userEvent.click((await screen.findAllByText(/^Bitola/, { selector: '.ant-select-item-option-content' })).pop()!);
    await userEvent.type(screen.getByLabelText(/pages\.stylistRequest\.(salonPhone|phone)/), '070123123');
    await userEvent.click(screen.getByRole('button', { name: 'pages.stylistRequest.submit' }));

    expect(await screen.findByText('pages.stylistRequest.reviewTitle')).toBeInTheDocument();
    const sent = server.calls.find((c) => c.method === 'POST')!;
    expect(sent.body).toMatchObject({ saloon_name: 'Studio Lux', saloon_city: 'Bitola' });
    expect(sent.headers.get('Authorization')).toBe('Bearer tok');
  });

  it('a refused request shows the server reason', async () => {
    fakeServer({ 'GET /stylist-requests/status': ok({ hasRequest: false, status: null }), 'POST /stylist-requests': { status: 422, body: { message: 'You already have a stylist request submitted' } } });
    requestPage();

    await userEvent.clear(await screen.findByLabelText('pages.stylistRequest.fullName'));
    await userEvent.type(screen.getByLabelText('pages.stylistRequest.fullName'), 'Ana');
    await userEvent.clear(screen.getByLabelText('auth.email'));
    await userEvent.type(screen.getByLabelText('auth.email'), 'ana@example.com');
    await userEvent.type(screen.getByLabelText('pages.stylistRequest.salonName'), 'S');
    await userEvent.type(screen.getByLabelText('pages.stylistRequest.salonAddress'), 'A');
    await userEvent.type(screen.getAllByRole('combobox')[0], 'Bitola');
    await userEvent.click((await screen.findAllByText(/^Bitola/, { selector: '.ant-select-item-option-content' })).pop()!);
    await userEvent.type(screen.getByLabelText(/pages\.stylistRequest\.(salonPhone|phone)/), '070');
    await userEvent.click(screen.getByRole('button', { name: 'pages.stylistRequest.submit' }));

    expect(await screen.findByText('You already have a stylist request submitted')).toBeInTheDocument();
  });

  it('shows pending, approved and rejected requests, and lets a rejected one try again', async () => {
    for (const [status, text] of [['pending', 'pages.stylistRequest.reviewTitle'], ['approved', 'pages.stylistRequest.approvedTitle']] as const) {
      fakeServer({ 'GET /stylist-requests/status': ok({ hasRequest: true, status }) });
      const { unmount } = requestPage();
      expect(await screen.findByText(text)).toBeInTheDocument();
      unmount();
    }

    fakeServer({ 'GET /stylist-requests/status': ok({ hasRequest: true, status: 'rejected', rejectionReason: 'No salon photo' }) });
    requestPage();
    expect(await screen.findByText('No salon photo')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'pages.stylistRequest.submitNew' }));
    expect(screen.getByLabelText('pages.stylistRequest.salonName')).toBeInTheDocument();
  });

  it('a salon account is told it is already approved; no token skips the status check', async () => {
    const server = fakeServer({});
    const { unmount } = requestPage({ ...customer, role: 'stylist' });
    expect(await screen.findByText('pages.stylistRequest.approvedTitle')).toBeInTheDocument();
    unmount();
    appStore.dispatch(logout());

    requestPage(null);
    expect(await screen.findByLabelText('pages.stylistRequest.salonName')).toBeInTheDocument();
    expect(server.calls.filter((c) => c.path === '/stylist-requests/status')).toHaveLength(1);
  });

  it('a status check that fails just shows the form', async () => {
    fakeServer({ 'GET /stylist-requests/status': () => { throw new Error('offline'); } });
    requestPage();

    expect(await screen.findByLabelText('pages.stylistRequest.salonName')).toBeInTheDocument();
  });
});

describe('Salon activation link', () => {
  const invite = (missing: string[]) => ok({
    display_name: 'Salon Bella', email: 'bella@example.com', phone: null, address: null, city: 'Skopje', postal_code: null,
    business_name: null, business_address: null, business_city: null, business_phone: null, missing_fields: missing,
  });
  const page = () => renderWithStore(<ActivateStylistInvitationPage />, { route: '/stylist/activate/abc', path: '/stylist/activate/:token' });

  it('asks only for what is missing, activates and signs the stylist in', async () => {
    const server = fakeServer({
      'GET /stylist-invitations/abc': invite(['phone', 'business_phone']),
      'POST /stylist-invitations/abc/activate': ok({ token: 'stylist-tok', user: { ...customer, role: 'stylist' } }),
    });
    const { store } = page();

    expect(await screen.findByLabelText('auth.phone')).toBeInTheDocument();
    expect(screen.queryByLabelText('pages.invite.address')).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('auth.phone'), '070111222');
    await userEvent.type(screen.getByLabelText('pages.invite.salonPhone'), '044111222');
    await userEvent.type(screen.getByLabelText('pages.invite.createPassword'), 'Secret-pass-1');
    await userEvent.type(screen.getByLabelText('auth.confirmPassword'), 'Secret-pass-1');
    await userEvent.click(screen.getByRole('button', { name: 'pages.invite.activate' }));

    await waitFor(() => expect(server.calls.some((c) => c.method === 'POST')).toBe(true), { timeout: 3000 });
    await waitFor(() => expect(store.getState().auth.token).toBe('stylist-tok'));
    expect(await screen.findByTestId('elsewhere')).toBeInTheDocument();
    expect(server.calls.find((c) => c.method === 'POST')!.body).toMatchObject({ first_name: 'Salon', last_name: 'Bella', phone: '070111222', business_phone: '044111222', email: 'bella@example.com' });
  });

  it('a used or unknown link explains itself, and a failed activation stays on the page', async () => {
    fakeServer({ 'GET /stylist-invitations/abc': { status: 410, body: { message: 'This activation link has expired or has already been used.' } } });
    const { unmount } = page();
    expect(await screen.findByText('This activation link has expired or has already been used.')).toBeInTheDocument();
    unmount();

    fakeServer({ 'GET /stylist-invitations/abc': invite([]), 'POST /stylist-invitations/abc/activate': { status: 422, body: { message: 'Phone already used' } } });
    page();
    await userEvent.type(await screen.findByLabelText('pages.invite.createPassword'), 'Secret-pass-1');
    await userEvent.type(screen.getByLabelText('auth.confirmPassword'), 'Secret-pass-1');
    await userEvent.click(screen.getByRole('button', { name: 'pages.invite.activate' }));
    expect(await screen.findByText('Phone already used')).toBeInTheDocument();
  });
});

const referral = (extra: Record<string, unknown> = {}) => ok({
  code: { id: '1', code: 'ANA10', discountPercentage: 10, commissionPercentage: 5, firstOrderOnly: true, isActive: true, ...extra },
  stats: { clients: 3, orders: 4, clientSales: 12000, earned: 600, pending: 100, balance: 500 },
  orders: [{ id: '9', client: 'Mila P.', status: 'shipped', goodsTotal: 3000, commission: 150, createdAt: '2026-11-30T10:00:00Z' }],
  transactions: [{ id: 't1', type: 'referral', amount: 150, orderId: '9', note: null, createdAt: '2026-11-30T10:00:00Z' }],
});

describe('Referral code page', () => {
  const stylist = () => makeStore(signedIn({ ...customer, role: 'stylist' }));

  it('shows the code and numbers, copies and shares', async () => {
    fakeServer({ 'GET /stylist/referral': referral() });
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText }, share: undefined });
    renderWithStore(<StylistReferralPage />, { store: stylist() });

    expect(await screen.findByText('ANA10')).toBeInTheDocument();
    expect(screen.getByText('Mila P.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /referral\.copyCode/ }));
    expect(writeText).toHaveBeenCalledWith('ANA10');
    await userEvent.click(screen.getByRole('button', { name: /referral\.copyLink/ }));
    await userEvent.click(screen.getByRole('button', { name: /referral\.share/ }));
    expect(writeText).toHaveBeenCalledTimes(3);
  });

  it('uses the phone share sheet when there is one, and warns about a switched-off code', async () => {
    fakeServer({ 'GET /stylist/referral': referral({ isActive: false }) });
    const share = vi.fn().mockRejectedValue(new Error('cancelled'));
    vi.stubGlobal('navigator', { ...navigator, share });
    renderWithStore(<StylistReferralPage />, { store: stylist() });

    expect(await screen.findByText('referral.inactive')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /referral\.share/ }));
    expect(share).toHaveBeenCalled();
  });

  it('renames the code, shows a refused name, and can cancel', async () => {
    let refuse = true;
    const server = fakeServer({
      'GET /stylist/referral': referral(),
      'PUT /stylist/referral': () => (refuse ? { status: 422, body: { success: false, message: 'Code taken', errors: { code: ['Code taken'] } } } : referral({ code: 'ANA-SALON' })),
    });
    renderWithStore(<StylistReferralPage />, { store: stylist() });

    await userEvent.click(await screen.findByRole('button', { name: 'referral.changeCode' }));
    const input = screen.getByLabelText('referral.newCode');
    await userEvent.clear(input);
    await userEvent.type(input, 'ana-salon');
    await userEvent.click(screen.getByRole('button', { name: /common\.save|referral\.saveCode/ }));
    expect(await screen.findByText('Code taken')).toBeInTheDocument();

    refuse = false;
    await userEvent.click(screen.getByRole('button', { name: /common\.save|referral\.saveCode/ }));
    await waitFor(() => expect(server.calls.filter((c) => c.method === 'PUT').map((c) => (c.body as { code: string }).code)).toContain('ANA-SALON'));

    await userEvent.click(await screen.findByRole('button', { name: 'referral.changeCode' }));
    await userEvent.click(screen.getByRole('button', { name: 'common.cancel' }));
    expect(screen.queryByLabelText('referral.newCode')).not.toBeInTheDocument();
  });

  it('says when the code could not load', async () => {
    fakeServer({ 'GET /stylist/referral': { status: 500 } });
    renderWithStore(<StylistReferralPage />, { store: stylist() });

    expect(await screen.findByRole('button', { name: /retry|tryAgain/i })).toBeInTheDocument();
  });
});

describe('Salon workspace', () => {
  it('shows the last order to buy again, quick actions and products', async () => {
    fakeServer({
      'GET /orders': ok([{ id: '77', status: 'shipped', total: 2500, createdAt: '2026-11-30T10:00:00Z', items: [{ productId: '11', quantity: 2, name: 'Shampoo' }] }], { meta: { current_page: 1, per_page: 1, total: 5, last_page: 5 } }),
      'GET /products': ok([{ id: '11', name: 'Salon Shampoo', price: 900, stylistPrice: 600, quantity: 10, inStock: true }], { meta: { current_page: 1, per_page: 4, total: 1, last_page: 1 } }),
      'GET /brands': ok([]), 'GET /categories': ok([]),
      'GET /products/11': ok({ id: '11', name: 'Salon Shampoo', price: 900, stylistPrice: 600, quantity: 10, inStock: true }),
    });
    const { store } = renderWithStore(<StylistWorkspacePage />, { store: makeStore(signedIn({ ...customer, role: 'stylist' })) });

    expect(await screen.findByText(/77/)).toBeInTheDocument();
    expect(await screen.findByText('Salon Shampoo')).toBeInTheDocument();
    await act(async () => { await userEvent.click(screen.getAllByRole('button', { name: /reorder\.orderAgain|newLook\.buyAgain/ })[0]); });
    await waitFor(() => expect(store.getState().cart.items).toHaveLength(1));
  });

  it('a first-time salon and a failed load are handled', async () => {
    fakeServer({ 'GET /orders': { status: 500 }, 'GET /products': ok([], { meta: { current_page: 1, per_page: 4, total: 0, last_page: 1 } }), 'GET /brands': ok([]), 'GET /categories': ok([]) });
    renderWithStore(<StylistWorkspacePage />, { store: makeStore(signedIn({ ...customer, role: 'stylist' })) });

    expect((await screen.findAllByRole('button', { name: /retry|tryAgain/i })).length).toBeGreaterThan(0);
  });
});
