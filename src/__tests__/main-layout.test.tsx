import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Modal } from 'antd';
import { Route, Routes } from 'react-router-dom';
import MainLayout from '@/components/MainLayout';
import { addItem } from '@/features/cart/slice';
import { storedReferralCode } from '@/shared/utils/referral';
import type { Product } from '@/types';
import { customer, fakeServer, makeStore, ok, renderWithStore, signedIn } from './helpers/testStore';

vi.mock('react-i18next', () => {
  const t = (key: string, options?: unknown) => (options && typeof options === 'object' && 'count' in options ? `${key}:${(options as { count: unknown }).count}` : key);
  const i18n = { language: 'en', changeLanguage: () => Promise.resolve(), t: (key: string) => key, resolvedLanguage: 'en' };
  return { useTranslation: () => ({ t, i18n }), Trans: ({ children }: { children: unknown }) => children, initReactI18next: { type: '3rdParty', init: () => undefined } };
});

beforeEach(() => localStorage.clear());
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

/** Signing out with items asks "keep the cart?": answer keep. */
const keepCartOnSignOut = () => vi.spyOn(Modal, 'confirm').mockImplementation((config) => { config.onOk?.(); return { destroy: vi.fn(), update: vi.fn(), then: vi.fn() } as never; });

const page = (route = '/', store = makeStore()) => renderWithStore(
  <Routes><Route element={<MainLayout />}><Route path="*" element={<p>page body</p>} /></Route></Routes>,
  { store, route, path: '*' },
);

const shampoo = { id: '11', name: 'Shampoo', price: 900, stylistPrice: 0, quantity: 5 } as unknown as Product;

describe('Shop layout', () => {
  it('a guest sees the shop menu, a sign-in link and the footer, and a ?ref code is kept', async () => {
    fakeServer({});
    page('/?ref=ana-salon');

    expect(screen.getByText('page body')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'newLook.profile' })[0]).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: /nav\.forProfessionals/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'footer.chatViber' })).toBeInTheDocument();
    expect(storedReferralCode()).toBe('ANA-SALON');

    await userEvent.click(screen.getByRole('button', { name: 'auth.account' }));
    await userEvent.click(await screen.findByText('auth.createAccount'));
    expect(screen.getByText('page body')).toBeInTheDocument();
  });

  it('a signed-in customer sees the cart count and can sign out from the account menu', async () => {
    fakeServer({ 'POST /auth/logout': ok(null) });
    keepCartOnSignOut();
    const store = makeStore(signedIn());
    store.dispatch(addItem({ product: shampoo, quantity: 2, unitPrice: 900, retailPrice: 900, rolePrice: 0 }));
    page('/shop', store);

    expect(screen.getByRole('link', { name: 'cart.shoppingCart (2)' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'auth.account' }));
    await userEvent.click(await screen.findByText('auth.myOrders'));
    await userEvent.click(screen.getByRole('button', { name: 'auth.account' }));
    await userEvent.click(await screen.findByText('auth.logout'));
    await waitFor(() => expect(store.getState().auth.token).toBeFalsy());
  });

  it('an admin gets a link to the admin area', async () => {
    fakeServer({});
    page('/', makeStore(signedIn({ ...customer, role: 'admin' })));

    await userEvent.click(screen.getByRole('button', { name: 'auth.account' }));
    expect(await screen.findByText('nav.adminDashboard')).toBeInTheDocument();
  });

  it('a salon gets the professional sidebar, its cart total, and missing salon prices are filled in', async () => {
    fakeServer({ 'GET /products/11': ok({ ...shampoo, stylistPrice: 640 }), 'POST /auth/logout': ok(null) });
    keepCartOnSignOut();
    const store = makeStore(signedIn({ ...customer, role: 'stylist', name: 'Ana Salon' }));
    store.dispatch(addItem({ product: shampoo, quantity: 1, unitPrice: 900, retailPrice: 900, rolePrice: 0 }));
    page('/stylist/workspace', store);

    await waitFor(() => expect(store.getState().cart.items[0].rolePrice).toBe(640));
    expect(screen.getAllByText('newLook.professionalAccount').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: 'nav.quickOrder' }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('link', { name: /nav\.forProfessionals/ })).not.toBeInTheDocument();
    expect(screen.getAllByText('Ana Salon').length).toBeGreaterThan(0);

    await userEvent.click(screen.getByRole('button', { name: 'nav.openMenu' }));
    const drawer = (await screen.findAllByRole('dialog')).find((d) => within(d).queryByRole('button', { name: /auth\.logout/ }))!;
    await userEvent.click(within(drawer).getByRole('button', { name: /auth\.logout/ }));
    await waitFor(() => expect(store.getState().auth.token).toBeFalsy());
  });

  it('a salon looking at the shop as a customer gets the customer layout; scrolling marks the bar', () => {
    fakeServer({});
    page('/shop?view=consumer', makeStore(signedIn({ ...customer, role: 'stylist' })));

    expect(screen.getByRole('button', { name: 'auth.account' })).toBeInTheDocument();
    Object.defineProperty(window, 'scrollY', { value: 40, configurable: true });
    fireEvent.scroll(window);
    expect(document.querySelector('.is-scrolled, [class*="scrolled"]')).not.toBeNull();
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
  });
});
