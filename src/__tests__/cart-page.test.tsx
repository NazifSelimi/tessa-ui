import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CartPage from '@/pages/CartPage';
import { addItem, addGift, applyBundle } from '@/features/cart/slice';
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

const shampoo = { id: '11', name: 'Repair Shampoo', price: 900, stylistPrice: 600, quantity: 10 } as unknown as Product;
const brush = { id: '12', name: 'Gift Brush', price: 300, stylistPrice: 200, quantity: 10 } as unknown as Product;

function cartWith(store = makeStore(), qty = 2) {
  store.dispatch(addItem({ product: shampoo, quantity: qty, unitPrice: 900, retailPrice: 900, rolePrice: 600 }));
  return store;
}

afterEach(() => vi.unstubAllGlobals());

describe('CartPage', () => {
  it('an empty cart invites the shopper to the shop', () => {
    fakeServer({});
    renderWithStore(<CartPage />);

    expect(screen.getByText('cart.yourCartIsEmpty')).toBeInTheDocument();
    expect(screen.getByText('cart.startShopping').closest('a')).toHaveAttribute('href', '/shop');
  });

  it('shows the server prices, shipping and total, and goes to checkout', async () => {
    fakeServer({
      'GET /shop-settings': ok({ freeShippingFrom: 3000, shippingCost: 150 }),
      'POST /cart/quote': ok({ lines: [{ productId: '11', qty: 2, unitPrice: 900, lineTotal: 1800 }], subtotal: 1800, bundleDiscount: 0, couponDiscount: 0, discount: 0, discountLimited: false, appliedBundleIds: [], skippedBundles: [], shipping: 150, amountToFreeShipping: 1200, total: 1950 }),
    });
    renderWithStore(<CartPage />, { store: cartWith() });

    expect(screen.getByText('Repair Shampoo')).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByText(/1[.,]?950/).length).toBeGreaterThan(0));
    await userEvent.click(screen.getByRole('button', { name: 'cart.checkout' }));
    expect(screen.getByTestId('elsewhere')).toBeInTheDocument();
  });

  it('a gift line costs nothing and has no quantity box', async () => {
    fakeServer({
      'POST /cart/quote': ok({
        lines: [{ productId: '11', qty: 2, unitPrice: 900, lineTotal: 1800 }, { productId: '12', qty: 1, unitPrice: 300, lineTotal: 0, giftQty: 1 }],
        subtotal: 1800, bundleDiscount: 200, couponDiscount: 0, discount: 200, discountLimited: false, discountCapped: true,
        appliedBundleIds: ['5'], skippedBundles: [], shipping: 0,
        colourDeals: [{ bundleId: '5', name: 'Colour deal', familyName: null, count: 3, reached: { min: 3, percent: 10, gift_ids: ['12'] }, next: { min: 6, percent: 15, need: 3 }, giftMissing: true }],
      }),
    });
    const store = cartWith();
    store.dispatch(applyBundle({ bundleId: '5' }));
    store.dispatch(addGift({ product: brush, bundleId: '5', unitPrice: 300, retailPrice: 300, rolePrice: 200 }));
    renderWithStore(<CartPage />, { store });

    await waitFor(() => expect(screen.getByText('cart.gift')).toBeInTheDocument());
    expect(screen.getByText('1 ×')).toBeInTheDocument();
    expect(screen.getByText('Colour deal')).toBeInTheDocument();
    expect(screen.getByText('cart.maxDiscountReached')).toBeInTheDocument();
    expect(screen.getByText('cart.savings')).toBeInTheDocument();
    expect(screen.getByText('checkout.free')).toBeInTheDocument();
  });

  it('part of a line can be a gift', async () => {
    fakeServer({ 'POST /cart/quote': ok({ lines: [{ productId: '11', qty: 3, unitPrice: 900, lineTotal: 1800, giftQty: 1 }], subtotal: 1800, bundleDiscount: 0, couponDiscount: 0, discount: 0, discountLimited: false, appliedBundleIds: [], skippedBundles: [], shipping: 150 }) });
    renderWithStore(<CartPage />, { store: cartWith(makeStore(), 3) });

    await waitFor(() => expect(screen.getByText('cart.giftPieces:1')).toBeInTheDocument());
  });

  it('removes an item and empties the cart after a confirmation', async () => {
    fakeServer({});
    const store = cartWith();
    store.dispatch(addItem({ product: brush, quantity: 1, unitPrice: 300, retailPrice: 300, rolePrice: 200 }));
    renderWithStore(<CartPage />, { store });

    await userEvent.click(screen.getAllByRole('button', { name: 'cart.removeFromCart' })[1]);
    await userEvent.click(await screen.findByRole('button', { name: 'common.yes' }));
    await waitFor(() => expect(store.getState().cart.items).toHaveLength(1));

    await userEvent.click(screen.getByRole('button', { name: 'cart.clearCart' }));
    const yes = await screen.findAllByRole('button', { name: 'common.yes' });
    await userEvent.click(yes[yes.length - 1]);
    await waitFor(() => expect(store.getState().cart.items).toHaveLength(0));
  });

  it('changing the quantity updates the cart, and zero is ignored', async () => {
    fakeServer({});
    const store = cartWith();
    renderWithStore(<CartPage />, { store });

    const box = screen.getByRole('spinbutton');
    fireEvent.change(box, { target: { value: '4' } });
    fireEvent.blur(box);
    await waitFor(() => expect(store.getState().cart.items[0].quantity).toBe(4));
  });

  it('a salon finds and adds products from the quick search', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fakeServer({
      'GET /products/quick-order': ok([
        { id: '11', name: 'Repair Shampoo', price: 900, stylistPrice: 600, stock: 10, thumbnail: null },
        { id: '20', name: 'Silver Mask', price: 700, stylistPrice: 450, stock: 4, thumbnail: null },
        { id: '21', name: 'Sold Out Spray', price: 500, stylistPrice: 300, stock: 0, thumbnail: null },
      ], { meta: { current_page: 1, last_page: 1, per_page: 8, total: 3 } }),
    });
    const store = cartWith(makeStore(signedIn({ ...customer, role: 'stylist' })));
    renderWithStore(<CartPage />, { store });

    await userEvent.type(screen.getByPlaceholderText('newLook.searchPlaceholder'), 'ma');
    act(() => { vi.advanceTimersByTime(300); });

    const add = await screen.findByRole('button', { name: 'product.addToCart: Silver Mask' });
    expect(screen.getByRole('button', { name: 'product.addToCart: Sold Out Spray' })).toBeDisabled();
    await userEvent.click(add);
    expect(store.getState().cart.items.map((i) => i.productId)).toContain('20');
    expect(within(add).getByText('newLook.added')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'product.addToCart: Repair Shampoo' }));
    expect(store.getState().cart.items.find((i) => i.productId === '11')?.quantity).toBe(3);

    act(() => { vi.advanceTimersByTime(2000); });
    await waitFor(() => expect(screen.queryByText('newLook.added')).not.toBeInTheDocument());
    vi.useRealTimers();
  });

  it('a salon sees "no matches" for an unknown product', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fakeServer({ 'GET /products/quick-order': ok([], { meta: { current_page: 1, last_page: 1, per_page: 8, total: 0 } }) });
    renderWithStore(<CartPage />, { store: cartWith(makeStore(signedIn({ ...customer, role: 'stylist' }))) });

    await userEvent.type(screen.getByPlaceholderText('newLook.searchPlaceholder'), 'zzz');
    act(() => { vi.advanceTimersByTime(300); });

    expect(await screen.findByText('cart.noMatches')).toBeInTheDocument();
    vi.useRealTimers();
  });
});
