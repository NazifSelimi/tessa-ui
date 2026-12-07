import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PriceDisplay from '@/components/PriceDisplay';
import ErrorBoundary from '@/components/ErrorBoundary';
import CartDrawer from '@/components/CartDrawer';
import SearchSuggest from '@/components/storefront/SearchSuggest';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import { addItem, openDrawer } from '@/features/cart/slice';
import type { Product } from '@/types';
import { customer, fakeServer, makeStore, ok, renderWithStore, signedIn } from './helpers/testStore';

const changeLanguage = vi.fn(() => Promise.resolve());
vi.mock('react-i18next', () => {
  const t = (key: string, options?: unknown) => {
    if (options && typeof options === 'object') {
      const o = options as Record<string, unknown>;
      if ('count' in o) return `${key}:${o.count}`;
      if ('price' in o) return `${key}:${o.price}`;
      if ('percent' in o) return `${key}:${o.percent}`;
    }
    return key;
  };
  const i18n = { language: 'mk', changeLanguage: (...a: unknown[]) => changeLanguage(...(a as [])), t: (key: string) => key, resolvedLanguage: 'mk' };
  return { useTranslation: () => ({ t, i18n }), Trans: ({ children }: { children: unknown }) => children, initReactI18next: { type: '3rdParty', init: () => undefined } };
});

afterEach(() => { vi.unstubAllGlobals(); changeLanguage.mockClear(); });

const product = { id: '11', name: 'Repair Shampoo', price: 1000, stylistPrice: 750, quantity: 10, inStock: true, brand: { id: '1', name: 'Fanola' } } as unknown as Product;

describe('PriceDisplay', () => {
  it('a guest sees the shop price only', () => {
    renderWithStore(<PriceDisplay product={product} />);
    expect(screen.getByText(/1[.,]000/)).toBeInTheDocument();
    expect(screen.queryByText(/750/)).not.toBeInTheDocument();
  });

  it('a salon sees its price, the crossed shop price and the saving', () => {
    renderWithStore(<PriceDisplay product={product} showSavings large />, { store: makeStore(signedIn({ ...customer, role: 'stylist' })) });
    expect(screen.getByText(/750/)).toBeInTheDocument();
    expect(screen.getByText('-25%')).toBeInTheDocument();
  });

  it('an admin and a distributor see both prices, translated', () => {
    for (const role of ['admin', 'distributor']) {
      const { unmount } = renderWithStore(<PriceDisplay product={product} showSavings />, { store: makeStore(signedIn({ ...customer, role })) });
      expect(screen.getByText(/^product\.retailPrice:/)).toBeInTheDocument();
      expect(screen.getByText('product.salonPrice')).toBeInTheDocument();
      expect(screen.getByText('recommendations.save:25')).toBeInTheDocument();
      unmount();
    }
    renderWithStore(<PriceDisplay product={{ ...product, price: 0 } as Product} showBothPrices showSavings />);
    expect(screen.queryByText(/recommendations\.save/)).not.toBeInTheDocument();
  });
});

describe('ErrorBoundary', () => {
  function Boom({ error }: { error: Error }): never { throw error; }

  it('shows a friendly screen, copies the details and can try again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    let broken = true;
    function Maybe() { if (broken) throw new Error('kaput'); return <p>fine again</p>; }
    render(<ErrorBoundary><Maybe /></ErrorBoundary>);

    expect(screen.getAllByText(/kaput/).length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole('button', { name: /Copy details|Копирај/ }));
    expect(writeText).toHaveBeenCalled();
    broken = false;
    await userEvent.click(screen.getByRole('button', { name: /Try again|tryAgain|Обиди/ }));
    expect(screen.getByText('fine again')).toBeInTheDocument();
  });

  it('an old page file after an update only offers a reload; a custom fallback replaces the screen', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const chunk = new Error('Failed to fetch dynamically imported module: /assets/Page-abc.js');
    const { unmount } = render(<ErrorBoundary><Boom error={chunk} /></ErrorBoundary>);
    expect(screen.queryByRole('button', { name: /Try again|tryAgain/ })).not.toBeInTheDocument();
    unmount();

    render(<ErrorBoundary fallback={<p>custom fallback</p>}><Boom error={new Error('x')} /></ErrorBoundary>);
    expect(screen.getByText('custom fallback')).toBeInTheDocument();
  });
});

describe('CartDrawer', () => {
  it('lists the cart, changes quantities, removes lines and goes to the cart or checkout', async () => {
    fakeServer({});
    const store = makeStore();
    store.dispatch(addItem({ product, quantity: 2, unitPrice: 1000, retailPrice: 1000, rolePrice: 750 }));
    store.dispatch(addItem({ product: { ...product, id: '12', name: 'Mask' } as Product, quantity: 1, unitPrice: 1000, retailPrice: 1000, rolePrice: 750 }));
    store.dispatch(openDrawer());
    renderWithStore(<CartDrawer />, { store });

    expect(await screen.findByText('Repair Shampoo')).toBeInTheDocument();
    const boxes = screen.getAllByRole('spinbutton');
    fireEvent.change(boxes[0], { target: { value: '3' } });
    fireEvent.blur(boxes[0]);
    await waitFor(() => expect(store.getState().cart.items[0].quantity).toBe(3));

    const removes = screen.getAllByRole('button', { name: /remove|delete|cart\.remove/i });
    await userEvent.click(removes[removes.length - 1]);
    await waitFor(() => expect(store.getState().cart.items).toHaveLength(1));

    await userEvent.click(screen.getByRole('button', { name: /cart\.checkout|checkout/i }));
    expect(store.getState().cart.isDrawerOpen).toBe(false);
    expect(screen.getByTestId('elsewhere')).toBeInTheDocument();
  });

  it('an empty drawer invites to keep shopping', async () => {
    fakeServer({});
    const store = makeStore();
    store.dispatch(openDrawer());
    renderWithStore(<CartDrawer />, { store });

    expect(await screen.findByText(/cart\.yourCartIsEmpty|cart\.empty/)).toBeInTheDocument();
  });
});

describe('Header search', () => {
  const results = ok([
    { ...product },
    { id: '13', name: 'Sold Out Mask', price: 500, stylistPrice: 0, quantity: 0, brand: 'Fanola', swatch: 'https://cdn.example/s.png' },
  ], { meta: { current_page: 1, per_page: 8, total: 2, last_page: 1 } });

  it('finds products while typing, adds one to the cart and opens the full search', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fakeServer({ 'GET /products': results });
    const { store } = renderWithStore(<SearchSuggest />);

    await userEvent.type(screen.getByRole('textbox', { name: 'home.searchProducts' }), 'repair');
    act(() => { vi.advanceTimersByTime(300); });

    expect(await screen.findByText('Repair Shampoo')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'product.addToCart: Sold Out Mask' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'product.addToCart: Repair Shampoo' }));
    expect(store.getState().cart.items).toHaveLength(1);

    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    fireEvent.focus(screen.getByRole('textbox'));
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    await userEvent.type(screen.getByRole('textbox'), '{enter}');
    expect(screen.getByTestId('elsewhere')).toBeInTheDocument();
    vi.useRealTimers();
  });

  it('says when nothing matches and can be cleared', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fakeServer({ 'GET /products': ok([], { meta: { current_page: 1, per_page: 8, total: 0, last_page: 1 } }) });
    renderWithStore(<SearchSuggest />, { store: makeStore(signedIn({ ...customer, role: 'stylist' })) });

    await userEvent.type(screen.getByRole('textbox', { name: 'home.searchProducts' }), 'zzz');
    act(() => { vi.advanceTimersByTime(300); });
    expect(await screen.findByText('common.noResults')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'common.clear' }));
    expect(screen.getByRole('textbox')).toHaveValue('');
    vi.useRealTimers();
  });
});

describe('LanguageSwitcher', () => {
  it('changes the language and saves it on the account', async () => {
    const server = fakeServer({ 'PUT /auth/profile': ok(customer) });
    renderWithStore(<LanguageSwitcher />, { store: makeStore(signedIn()) });

    await userEvent.click(screen.getByRole('button', { name: 'common.changeLanguage' }));
    await userEvent.click(await screen.findByText(/English/));

    await waitFor(() => expect(server.calls.find((c) => c.path === '/auth/profile')?.body).toEqual({ preferred_locale: 'en' }));
    expect(changeLanguage).toHaveBeenCalledWith('en');
  });

  it('a guest just switches, and a failed save is reported', async () => {
    fakeServer({ 'PUT /auth/profile': { status: 500, body: { message: 'Could not save' } } });
    const guest = renderWithStore(<LanguageSwitcher />);
    await userEvent.click(screen.getByRole('button', { name: 'common.changeLanguage' }));
    await userEvent.click(await screen.findByText(/Shqip|Albanian/));
    await waitFor(() => expect(changeLanguage).toHaveBeenCalled());
    guest.unmount();

    renderWithStore(<LanguageSwitcher />, { store: makeStore(signedIn()) });
    await userEvent.click(screen.getByRole('button', { name: 'common.changeLanguage' }));
    await userEvent.click((await screen.findAllByText(/English/)).pop()!);
    expect(await screen.findByText(/Could not save/)).toBeInTheDocument();
  });
});
