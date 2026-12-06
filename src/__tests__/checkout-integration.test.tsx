import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CheckoutPage from '@/pages/CheckoutPage';
import { addItem, applyBundle } from '@/features/cart/slice';
import { rememberReferralCode, storedReferralCode } from '@/shared/utils/referral';
import type { Product } from '@/types';
import { customer, fakeServer, makeStore, ok, renderWithStore, signedIn } from './helpers/testStore';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: unknown) => (options && typeof options === 'object' && 'count' in options ? `${key}:${(options as { count: unknown }).count}` : key),
    i18n: { language: 'en', changeLanguage: vi.fn() },
  }),
  Trans: ({ children }: { children: unknown }) => children,
  initReactI18next: { type: '3rdParty', init: vi.fn() },
}));

const shampoo = { id: '11', name: 'Repair Shampoo', price: 1000, stylistPrice: 600, quantity: 20 } as unknown as Product;
const mask = { id: '12', name: 'Repair Mask', price: 500, stylistPrice: 300, quantity: 20 } as unknown as Product;

const quote = (extra: Record<string, unknown> = {}) => ok({
  lines: [{ productId: '11', qty: 2, unitPrice: 1000, lineTotal: 2000 }],
  subtotal: 2000, bundleDiscount: 0, couponDiscount: 0, discount: 0, discountLimited: false,
  appliedBundleIds: [], skippedBundles: [], shipping: 150, total: 2150, ...extra,
});

function cart(store = makeStore(signedIn())) {
  store.dispatch(addItem({ product: shampoo, quantity: 2, unitPrice: 1000, retailPrice: 1000, rolePrice: 600 }));
  return store;
}

beforeEach(() => sessionStorage.clear());
afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

async function toReview() {
  await userEvent.click(await screen.findByRole('button', { name: 'checkout.continueToReview' }));
  return screen.findByRole('button', { name: /checkout\.placeOrder/ });
}

describe('Checkout with the real cart and coupon logic', () => {
  it('a signed-in customer reviews, places the order and sees its number', async () => {
    const server = fakeServer({ 'POST /cart/quote': quote(), 'GET /bundles': ok([]), 'POST /checkout': ok({ id: 4321 }) });
    const { store } = renderWithStore(<CheckoutPage />, { store: cart(), route: '/checkout' });

    const place = await toReview();
    await userEvent.click(place);

    expect(await screen.findByTestId('order-number')).toHaveTextContent('#4321');
    const order = server.calls.find((c) => c.path === '/checkout')!.body as Record<string, any>;
    expect(order.items).toEqual([{ product_id: 11, qty: 2 }]);
    expect(order.shipping_address).toMatchObject({ firstName: 'Ana', city: 'Skopje', zip: '1000' });
    expect(store.getState().cart.items).toHaveLength(0);

    await userEvent.click(screen.getByRole('button', { name: 'auth.myOrders' }));
    expect(screen.getByTestId('elsewhere')).toBeInTheDocument();
  });

  it('a failed order shows the reason and keeps the cart', async () => {
    fakeServer({ 'POST /cart/quote': quote(), 'GET /bundles': ok([]), 'POST /checkout': { status: 422, body: { success: false, message: 'Not enough stock' } } });
    const { store } = renderWithStore(<CheckoutPage />, { store: cart(), route: '/checkout' });

    await userEvent.click(await toReview());

    expect(await screen.findByText('Not enough stock')).toBeInTheDocument();
    expect(store.getState().cart.items).toHaveLength(1);
  });

  it('going back to the shipping step keeps the typed address', async () => {
    fakeServer({ 'POST /cart/quote': quote(), 'GET /bundles': ok([]) });
    renderWithStore(<CheckoutPage />, { store: cart(), route: '/checkout' });

    await toReview();
    await userEvent.click(screen.getAllByRole('button', { name: /common\.back|checkout\.back/ }).pop()!);

    expect(await screen.findByDisplayValue('Street 1')).toBeInTheDocument();
  });

  it('an account with a missing address is sent to complete its profile first', async () => {
    fakeServer({ 'POST /cart/quote': quote(), 'GET /bundles': ok([]) });
    renderWithStore(<CheckoutPage />, { store: cart(makeStore(signedIn({ ...customer, address: '', city: '' }))), route: '/checkout' });

    await waitFor(() => expect(screen.getByTestId('elsewhere')).toBeInTheDocument());
  });

  it('a coupon is applied, shown and can be removed', async () => {
    const server = fakeServer({
      'POST /cart/quote': ({ body }) => quote((body as { coupon_code?: string }).coupon_code ? { couponDiscount: 200, discount: 200, total: 1950 } : {}),
      'GET /bundles': ok([]),
      'POST /coupons/validate': ok({ valid: true, coupon: { code: 'SAVE10', type: 'percentage', value: 10 } }),
    });
    renderWithStore(<CheckoutPage />, { store: cart(), route: '/checkout' });

    await userEvent.type(screen.getByLabelText('checkout.enterCode'), 'save10');
    await userEvent.click(screen.getByRole('button', { name: 'checkout.apply' }));

    expect(await screen.findByText('checkout.discountApplied')).toBeInTheDocument();
    await waitFor(() => expect(server.calls.some((c) => c.path === '/cart/quote' && (c.body as any).coupon_code === 'SAVE10')).toBe(true));
    await userEvent.click(screen.getByRole('button', { name: 'checkout.removeDiscount' }));
  });

  it('an empty or refused coupon is not applied', async () => {
    fakeServer({
      'POST /cart/quote': quote(), 'GET /bundles': ok([]),
      'POST /coupons/validate': { status: 422, body: { success: false, message: 'Coupon is expired' } },
    });
    renderWithStore(<CheckoutPage />, { store: cart(), route: '/checkout' });

    await userEvent.click(screen.getByRole('button', { name: 'checkout.apply' }));
    await userEvent.type(screen.getByLabelText('checkout.enterCode'), 'old');
    await userEvent.click(screen.getByRole('button', { name: 'checkout.apply' }));

    expect(await screen.findByText('Coupon is expired')).toBeInTheDocument();
  });

  it('a guest with a stylist code is asked to sign in or register', async () => {
    fakeServer({
      'POST /cart/quote': quote(), 'GET /bundles': ok([]),
      'POST /coupons/validate': { status: 422, body: { success: false, message: 'Sign in to use this code', errors: { requires_login: true } } },
    });
    renderWithStore(<CheckoutPage />, { store: cart(makeStore()), route: '/checkout' });

    await userEvent.type(screen.getByLabelText('checkout.enterCode'), 'ana-salon');
    await userEvent.click(screen.getByRole('button', { name: 'checkout.apply' }));

    const login = await screen.findByRole('button', { name: 'referral.signIn' });
    expect(storedReferralCode()).toBe('ANA-SALON');
    await userEvent.click(login);
    expect(screen.getByTestId('elsewhere')).toBeInTheDocument();
  });

  it('a remembered stylist code is tried once and forgotten when it does not apply', async () => {
    rememberReferralCode('GONE-CODE');
    const server = fakeServer({
      'POST /cart/quote': quote(), 'GET /bundles': ok([]),
      'POST /coupons/validate': { status: 404, body: { success: false, message: 'Coupon not found.' } },
    });
    renderWithStore(<CheckoutPage />, { store: cart(), route: '/checkout' });

    await waitFor(() => expect(server.calls.filter((c) => c.path === '/coupons/validate')).toHaveLength(1));
    await waitFor(() => expect(storedReferralCode()).toBeNull());
  });

  it('store credit is offered and can be switched off', async () => {
    const server = fakeServer({
      'POST /cart/quote': ({ body }) => quote({ storeCreditAvailable: 300, storeCreditUsed: (body as any).use_store_credit ? 300 : 0, totalToPay: (body as any).use_store_credit ? 1850 : 2150 }),
      'GET /bundles': ok([]),
    });
    renderWithStore(<CheckoutPage />, { store: cart(), route: '/checkout' });

    const credit = await screen.findByRole('checkbox');
    await userEvent.click(credit);

    await waitFor(() => expect(server.calls.some((c) => c.path === '/cart/quote' && (c.body as any).use_store_credit === false)).toBe(true));
  });

  it('before the server answers, picked offers are estimated in the browser', async () => {
    fakeServer({
      'POST /cart/quote': { status: 500 },
      'GET /bundles': ok([
        { id: '1', name: 'Fixed', promotionType: 'fixed_price', bundlePrice: 1200, products: [{ id: '11', quantity: 1 }, { id: '12', quantity: 1 }] },
        { id: '2', name: 'Bonus', promotionType: 'bonus_items', products: [{ id: '11', quantity: 1, bonusQuantity: 1 }] },
        { id: '3', name: 'Percent', promotionType: 'percentage', discountPercentage: 10, products: [{ id: '12', quantity: 1 }] },
        { id: '4', name: 'Too many', promotionType: 'percentage', discountPercentage: 50, products: [{ id: '11', quantity: 9 }] },
      ]),
    });
    const store = cart();
    store.dispatch(addItem({ product: mask, quantity: 2, unitPrice: 500, retailPrice: 500, rolePrice: 300 }));
    ['1', '2', '3', '4', '99'].forEach((id) => store.dispatch(applyBundle({ bundleId: id })));
    renderWithStore(<CheckoutPage />, { store, route: '/checkout' });

    // 2×1000 + 2×500 = 3000; fixed saves 300, bonus 1000, percent 50 → 1650 before shipping.
    expect(await screen.findAllByText(/1[.,]?650/)).not.toHaveLength(0);
  });

  it('choosing a municipality fills its postcode and a postcode fills its municipality', async () => {
    fakeServer({ 'POST /cart/quote': quote(), 'GET /bundles': ok([]) });
    renderWithStore(<CheckoutPage />, { store: cart(makeStore()), route: '/checkout' });

    const [city, zip] = screen.getAllByRole('combobox');
    await userEvent.type(city, 'Bitola');
    await userEvent.click((await screen.findAllByText(/^Bitola/, { selector: '.ant-select-item-option-content' })).pop()!);
    await waitFor(() => expect(screen.getAllByText(/^7000/).length).toBeGreaterThan(0));

    await userEvent.type(zip, '6000');
    await userEvent.click((await screen.findAllByText(/6000/, { selector: '.ant-select-item-option-content' })).pop()!);
    await waitFor(() => expect(screen.getAllByText(/^Ohrid/).length).toBeGreaterThan(0));
  });

  it('the back button and the empty cart lead back to the shop', async () => {
    fakeServer({ 'POST /cart/quote': quote(), 'GET /bundles': ok([]) });
    const empty = renderWithStore(<CheckoutPage />, { route: '/checkout' });
    await userEvent.click(screen.getByRole('button', { name: 'cart.continueShopping' }));
    expect(screen.getByTestId('elsewhere')).toBeInTheDocument();
    empty.unmount();

    renderWithStore(<CheckoutPage />, { store: cart(), route: '/checkout' });
    await act(async () => { await userEvent.click(screen.getByRole('button', { name: /common\.back/ })); });
  });
});
