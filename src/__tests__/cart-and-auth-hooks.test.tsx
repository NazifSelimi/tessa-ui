import { act, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Modal } from 'antd';
import { useCart } from '@/hooks/useCart';
import { useAuth } from '@/hooks/useAuth';
import type { Product } from '@/types';
import { customer, fakeServer, makeStore, ok, renderHookWithStore, signedIn } from './helpers/testStore';

const shampoo = { id: '11', name: 'Shampoo', price: 900, stylistPrice: 600, quantity: 5 } as unknown as Product;
const mask = { id: '12', name: 'Mask', price: '450', stylistPrice: null, quantity: 100 } as unknown as Product;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('useCart', () => {
  it('adds, counts, totals and finds items at the shop price', () => {
    const { result } = renderHookWithStore(() => useCart());

    act(() => result.current.addItem(shampoo, 2));
    act(() => result.current.addItem(mask));

    expect(result.current.items).toHaveLength(2);
    expect(result.current.subtotal).toBe(2 * 900 + 450);
    expect(result.current.isInCart('11')).toBe(true);
    expect(result.current.isInCart('99')).toBe(false);
    expect(result.current.getCartItem('12')?.quantity).toBe(1);
    expect(result.current.getItemTotal(result.current.items[0])).toBe(1800);
  });

  it('never adds more than the stock and drops a line set to zero', () => {
    const { result } = renderHookWithStore(() => useCart());

    act(() => result.current.addItem(shampoo, 3));
    act(() => result.current.addItem(shampoo, 10));
    expect(result.current.getCartItem('11')?.quantity).toBe(5);

    act(() => result.current.updateQuantity('11', 0));
    expect(result.current.items).toHaveLength(0);
  });

  it('a salon account pays the salon price', () => {
    const store = makeStore(signedIn({ ...customer, role: 'stylist' }));
    const { result } = renderHookWithStore(() => useCart(), store);

    act(() => result.current.addItem(shampoo, 1));

    expect(result.current.subtotal).toBe(600);
  });

  it('a nonsense price counts as zero, never NaN', () => {
    const { result } = renderHookWithStore(() => useCart());

    act(() => result.current.addItem({ ...shampoo, id: '13', price: 'abc', stylistPrice: -5 } as unknown as Product));

    expect(result.current.subtotal).toBe(0);
  });

  it('picks, removes and declines offers and keeps gifts with their offer', () => {
    const { result } = renderHookWithStore(() => useCart());

    act(() => result.current.applyBundle('5'));
    act(() => result.current.addGift(mask, '5'));
    act(() => result.current.addGift(mask, '5'));
    expect(result.current.items).toHaveLength(1);
    expect(result.current.bundleIds).toEqual(['5']);

    act(() => result.current.removeGifts('5', ['12']));
    expect(result.current.items).toHaveLength(1);
    act(() => result.current.removeBundle('5'));
    expect(result.current.items).toHaveLength(0);
    expect(result.current.bundleIds).toEqual([]);

    act(() => result.current.declineBundle('6'));
    expect(result.current.declinedBundleIds).toEqual(['6']);
    act(() => result.current.applyBundle('6'));
    expect(result.current.declinedBundleIds).toEqual([]);
  });

  it('opens, closes and toggles the drawer and empties the cart', () => {
    const { result } = renderHookWithStore(() => useCart());

    act(() => result.current.openDrawer());
    expect(result.current.isDrawerOpen).toBe(true);
    act(() => result.current.toggleDrawer());
    expect(result.current.isDrawerOpen).toBe(false);
    act(() => result.current.toggleDrawer());
    act(() => result.current.closeDrawer());
    expect(result.current.isDrawerOpen).toBe(false);

    act(() => result.current.addItem(shampoo));
    act(() => result.current.removeItem('11'));
    act(() => result.current.addItem(mask));
    act(() => result.current.clearCart());
    expect(result.current.items).toEqual([]);
  });
});

describe('useAuth', () => {
  it('signs in and stores the user and token', async () => {
    fakeServer({ 'POST /auth/login': ok({ token: 'new-token', user: customer }) });
    const { result, store } = renderHookWithStore(() => useAuth());

    let user: unknown;
    await act(async () => { user = await result.current.login('ana@example.com', 'secret-pass'); });

    expect(user).toMatchObject({ email: 'ana@example.com' });
    expect(store.getState().auth.token).toBe('new-token');
    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.hasRole('customer')).toBe(true);
    expect(result.current.hasRole(['admin', 'stylist'])).toBe(false);
  });

  it('a failed sign-in throws and keeps the shopper signed out', async () => {
    fakeServer({ 'POST /auth/login': { status: 422, body: { success: false, message: 'Wrong password' } } });
    const { result, store } = renderHookWithStore(() => useAuth());

    await act(async () => {
      await expect(result.current.login('ana@example.com', 'wrong')).rejects.toBeTruthy();
    });

    expect(store.getState().auth.token).toBeFalsy();
    act(() => result.current.clearError());
    expect(result.current.error).toBeNull();
  });

  it('registers, updates the profile, changes the password and asks for a reset link', async () => {
    const server = fakeServer({
      'POST /auth/register': ok({ token: 't2', user: customer }),
      'PUT /auth/profile': ok({ ...customer, city: 'Tetovo' }),
      'PUT /auth/password': ok(null),
      'POST /auth/forgot-password': { body: { success: true, message: 'Sent' } },
    });
    const { result } = renderHookWithStore(() => useAuth());

    await act(async () => {
      await result.current.register({ first_name: 'Ana', last_name: 'P', email: 'a@example.com', phone: '070', address: 'S', city: 'C', postcode: '1', password: 'secret-pass' });
      await result.current.updateProfile({ city: 'Tetovo' });
      await result.current.changePassword({ currentPassword: 'a', password: 'b', passwordConfirmation: 'b' });
      await result.current.forgotPassword('a@example.com');
    });

    expect(server.calls.map((c) => `${c.method} ${c.path}`)).toEqual([
      'POST /auth/register', 'PUT /auth/profile', 'PUT /auth/password', 'POST /auth/forgot-password',
    ]);
  });

  it('signing out with an empty cart just signs out, even if the server fails', async () => {
    fakeServer({ 'POST /auth/logout': { status: 500 } });
    const { result, store } = renderHookWithStore(() => useAuth(), makeStore(signedIn()));

    await act(async () => { await result.current.logout(); });

    expect(store.getState().auth.token).toBeFalsy();
  });

  it('signing out with items lets the shopper keep or empty the cart', async () => {
    fakeServer({ 'POST /auth/logout': ok(null) });
    const confirm = vi.spyOn(Modal, 'confirm');

    for (const keep of [true, false]) {
      confirm.mockImplementationOnce((config) => {
        (keep ? config.onOk : config.onCancel)?.();
        return { destroy: vi.fn(), update: vi.fn(), then: vi.fn() } as never;
      });
      const store = makeStore(signedIn());
      const cart = renderHookWithStore(() => useCart(), store);
      act(() => cart.result.current.addItem(shampoo));
      const { result } = renderHookWithStore(() => useAuth(), store);

      await act(async () => { await result.current.logout(); });

      await waitFor(() => expect(store.getState().auth.token).toBeFalsy());
      expect(store.getState().cart.items).toHaveLength(keep ? 1 : 0);
    }
  });

  it('an admin can preview the shop as a salon', () => {
    const { result, store } = renderHookWithStore(() => useAuth(), makeStore(signedIn({ ...customer, role: 'admin' })));

    expect(result.current.isAdmin).toBe(true);
    act(() => result.current.switchView('stylist'));

    expect(store.getState().auth.viewAs).toBe('stylist');
    expect(result.current.isStylistPreview).toBe(true);
  });
});
