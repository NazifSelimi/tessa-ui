import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AccountPage from '@/pages/account/AccountPage';
import OrdersPage from '@/pages/account/OrdersPage';
import OrderDetailPage from '@/pages/account/OrderDetailPage';
import { addItem } from '@/features/cart/slice';
import type { Product } from '@/types';
import { customer, fakeServer, makeStore, ok, renderWithStore, signedIn } from './helpers/testStore';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: unknown) => (options && typeof options === 'object' && 'count' in options ? `${key}:${(options as { count: unknown }).count}` : key),
    i18n: { language: 'en', changeLanguage: vi.fn(), t: (key: string) => key, resolvedLanguage: 'en' },
  }),
  Trans: ({ children }: { children: unknown }) => children,
  initReactI18next: { type: '3rdParty', init: vi.fn() },
}));

const push = { choice: 'no', on: vi.fn(), off: vi.fn() };
vi.mock('@/shared/native/push', () => ({
  pushChoice: () => push.choice,
  pushEnabled: () => true,
  turnOnPush: (...args: unknown[]) => push.on(...args),
  turnOffPush: (...args: unknown[]) => push.off(...args),
}));

beforeEach(() => { push.choice = 'no'; push.on.mockReset(); push.off.mockReset(); });
afterEach(() => vi.unstubAllGlobals());

const account = (user: Record<string, unknown> = customer) => renderWithStore(<AccountPage />, { store: makeStore(signedIn(user)) });

describe('Account page', () => {
  it('saves the profile and reports a failure', async () => {
    let fail = false;
    const server = fakeServer({ 'PUT /auth/profile': () => (fail ? { status: 500 } : ok({ ...customer, firstName: 'Anita' })) });
    account();

    const first = screen.getByLabelText('auth.firstName');
    await userEvent.clear(first);
    await userEvent.type(first, 'Anita');
    await userEvent.click(screen.getByRole('button', { name: 'account.saveChanges' }));
    expect(await screen.findByText('account.profileUpdated')).toBeInTheDocument();
    expect(server.calls.find((c) => c.path === '/auth/profile')!.body).toMatchObject({ first_name: 'Anita' });

    fail = true;
    await userEvent.click(screen.getByRole('button', { name: 'account.saveChanges' }));
    expect(await screen.findByText('account.profileUpdateFailed')).toBeInTheDocument();
  });

  it('changes the password, refusing a mismatch and reporting a wrong current password', async () => {
    let fail = false;
    fakeServer({ 'PUT /auth/password': () => (fail ? { status: 422, body: { success: false } } : ok(null)) });
    account();

    await userEvent.type(screen.getByLabelText('account.currentPassword'), 'old-secret-1');
    await userEvent.type(screen.getByLabelText('account.newPassword'), 'New-secret-1');
    await userEvent.type(screen.getByLabelText('account.confirmNewPassword'), 'Different-2');
    await userEvent.click(screen.getByRole('button', { name: 'account.updatePassword' }));
    expect(await screen.findByText('auth.passwordsNoMatch')).toBeInTheDocument();

    await userEvent.clear(screen.getByLabelText('account.confirmNewPassword'));
    await userEvent.type(screen.getByLabelText('account.confirmNewPassword'), 'New-secret-1');
    await userEvent.click(screen.getByRole('button', { name: 'account.updatePassword' }));
    expect(await screen.findByText('account.passwordUpdated')).toBeInTheDocument();

    fail = true;
    await userEvent.type(screen.getByLabelText('account.currentPassword'), 'x');
    await userEvent.type(screen.getByLabelText('account.newPassword'), 'New-secret-1');
    await userEvent.type(screen.getByLabelText('account.confirmNewPassword'), 'New-secret-1');
    await userEvent.click(screen.getByRole('button', { name: 'account.updatePassword' }));
    expect(await screen.findByText('account.passwordUpdateFailed')).toBeInTheDocument();
  });

  it('signs out other devices after a confirmation', async () => {
    const server = fakeServer({ 'POST /auth/logout-others': ok({ signed_out: 2 }) });
    account();

    await userEvent.click(screen.getByRole('button', { name: 'auth.logoutOthers' }));
    await userEvent.click((await screen.findAllByRole('button', { name: /ok|common\.yes|auth\.logoutOthers/i })).pop()!);

    await waitFor(() => expect(server.calls.some((c) => c.path === '/auth/logout-others')).toBe(true));
  });

  it('turns notifications on, explains a refusal, and turns them off', async () => {
    fakeServer({});
    push.on.mockResolvedValueOnce('denied').mockResolvedValueOnce('on');
    account();

    const toggle = screen.getByRole('switch', { name: 'account.notifications' });
    await userEvent.click(toggle);
    expect(await screen.findByText('account.notificationsBlocked')).toBeInTheDocument();
    expect(toggle).not.toBeChecked();

    await userEvent.click(toggle);
    await waitFor(() => expect(toggle).toBeChecked());

    push.off.mockRejectedValueOnce(new Error('no'));
    await userEvent.click(toggle);
    expect(await screen.findByText('common.error')).toBeInTheDocument();
  });

  it('disconnects a linked Google account', async () => {
    const server = fakeServer({ 'DELETE /auth/social/google': ok({ ...customer, linkedAccounts: { google: false } }) });
    account({ ...customer, linkedAccounts: { google: true, apple: true } });

    expect(screen.getByText('Apple')).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: 'account.linkedDisconnect' })[0]);
    await userEvent.click((await screen.findAllByRole('button', { name: 'account.linkedDisconnect' })).pop()!);

    await waitFor(() => expect(server.calls.some((c) => c.method === 'DELETE' && c.path === '/auth/social/google')).toBe(true));
  });

  it('deletes the account, empties the cart and signs out', async () => {
    fakeServer({ 'DELETE /auth/account': ok({ deleted: true }) });
    const store = makeStore(signedIn());
    store.dispatch(addItem({ product: { id: '1', name: 'X', price: 1 } as unknown as Product, quantity: 1, unitPrice: 1, retailPrice: 1, rolePrice: 1 }));
    renderWithStore(<AccountPage />, { store });

    await userEvent.click(screen.getByRole('button', { name: 'account.deleteAccount' }));
    await userEvent.click(await screen.findByRole('button', { name: 'account.deleteAccountConfirm' }));

    await waitFor(() => expect(store.getState().auth.token).toBeFalsy());
    expect(store.getState().cart.items).toHaveLength(0);
  });

  it('a failed deletion keeps the account', async () => {
    fakeServer({ 'DELETE /auth/account': { status: 500 } });
    const { store } = account();

    await userEvent.click(screen.getByRole('button', { name: 'account.deleteAccount' }));
    await userEvent.click(await screen.findByRole('button', { name: 'account.deleteAccountConfirm' }));

    expect(await screen.findByText('common.error')).toBeInTheDocument();
    expect(store.getState().auth.token).toBe('test-token');
  });

  it('a customer is offered the salon request, a salon the quick order', () => {
    fakeServer({});
    const { unmount } = account();
    expect(screen.getByText('account.becomeStylist')).toBeInTheDocument();
    unmount();

    account({ ...customer, role: 'stylist' });
    expect(screen.getByText('account.quickOrder')).toBeInTheDocument();
  });
});

const order = {
  id: '501', status: 'shipped', paymentStatus: 'pending', paymentMethod: 'cod', createdAt: '2026-11-30T10:00:00Z',
  subtotal: 2000, discount: 200, couponCode: 'SAVE10', shipping: 0, storeCreditUsed: 100, total: 1700,
  items: [{ id: 'i1', productId: '11', name: 'Repair Shampoo', quantity: 2, price: 1000, product: { id: '11', name: 'Repair Shampoo' } },
    { id: 'i2', productId: '12', name: 'Old Mask', quantity: 1, price: 0, product: { id: '12', name: 'Old Mask' } }],
};

describe('Orders', () => {
  it('lists orders, pages through them and orders one again', async () => {
    fakeServer({
      'GET /orders': ok([order], { meta: { current_page: 1, per_page: 10, total: 25, last_page: 3 } }),
      'GET /products/11': ok({ id: '11', name: 'Repair Shampoo', price: 1000, quantity: 5 }),
      'GET /products/12': ok({ id: '12', name: 'Old Mask', price: 500, inStock: false }),
    });
    const { store } = renderWithStore(<OrdersPage />, { store: makeStore(signedIn()), route: '/account/orders', path: '/account/orders' });

    expect(await screen.findByText(/501/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /reorder\.orderAgain/ }));
    await waitFor(() => expect(store.getState().cart.items.map((i) => i.productId)).toEqual(['11']));
    expect(await screen.findByText('reorder.added:1')).toBeInTheDocument();
    expect(screen.getByText('reorder.someUnavailable:1')).toBeInTheDocument();

    await userEvent.click(screen.getByTitle('2'));
  });

  it('says when there are no orders yet or they could not load', async () => {
    let fail = true;
    fakeServer({ 'GET /orders': () => (fail ? { status: 500 } : ok([], { meta: { current_page: 1, per_page: 10, total: 0, last_page: 1 } })) });
    renderWithStore(<OrdersPage />, { store: makeStore(signedIn()), route: '/account/orders', path: '/account/orders' });

    const retry = await screen.findByRole('button', { name: /common\.retry|tryAgain|retry/i });
    fail = false;
    await userEvent.click(retry);
    expect(await screen.findByText(/orders\.(noOrders|noOrdersYet)/)).toBeInTheDocument();
  });

  it('shows one order with its discount, credit and free shipping, and orders it again', async () => {
    fakeServer({
      'GET /orders/501': ok(order),
      'GET /products/11': { status: 404 },
      'GET /products/12': ok({ id: '12', name: 'Old Mask', price: 500, quantity: 0 }),
    });
    renderWithStore(<OrderDetailPage />, { store: makeStore(signedIn()), route: '/account/orders/501', path: '/account/orders/:id' });

    expect(await screen.findByText(/SAVE10/)).toBeInTheDocument();
    expect(screen.getByText('orders.free')).toBeInTheDocument();
    expect(screen.getByText('referral.storeCredit')).toBeInTheDocument();
    expect(screen.getByText('orders.cashOnDelivery')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /reorder\.orderAgain/ }));
    expect(await screen.findByText(/reorder\.(noneAvailable|nothingAdded|unavailable)/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /orders\.backToOrders/ }));
    expect(screen.getByTestId('elsewhere')).toBeInTheDocument();
  });

  it('a missing order says so', async () => {
    fakeServer({ 'GET /orders/999': { status: 404 } });
    renderWithStore(<OrderDetailPage />, { store: makeStore(signedIn()), route: '/account/orders/999', path: '/account/orders/:id' });

    expect(await screen.findByText('orders.orderNotFound')).toBeInTheDocument();
  });
});
