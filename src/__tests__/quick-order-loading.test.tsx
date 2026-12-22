import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { baseApi } from '@/api/baseApi';
import StylistQuickOrderPage from '@/pages/stylist/StylistQuickOrderPage';
import en from '@/i18n/locales/en.json';

const addItem = vi.fn();
const product = { id: '1', name: 'QA shampoo', brand: { id: '9', name: 'QA' }, price: 500, stylistPrice: 350, quantity: 3, image: null };
const shades = [{ id: '70', name: '7.0 - Blonde', shadeCode: '7.0', shadeName: 'Blonde', swatch: null, inStock: true }, { id: '71', name: '7.1 - Ash', shadeCode: '7.1', shadeName: 'Ash', swatch: null, inStock: false }];
const line = { id: '70', name: '7.0 - Blonde', brand: { id: '1', name: 'Fanola' }, price: 540, stylistPrice: 300, quantity: 5, image: null, shadeCount: 2, shadeFamily: { id: '1', name: 'Fanola Colouring Cream' } };
const toner = { id: '80', name: 'Beige toner', brand: { id: '1', name: 'Fanola' }, price: 540, stylistPrice: 300, quantity: 5, image: null };
const page = { current_page: 1, per_page: 25, total: 1, last_page: 1 };
let failRequest = false;
const { transport } = vi.hoisted(() => ({ transport: vi.fn() }));
// Use the real RTK Query lifecycle with a deterministic transport. This avoids
// jsdom's AbortSignal being mixed with Node's native Request implementation.
vi.mock('@/api/baseApi', async () => {
  const { createApi } = await import('@reduxjs/toolkit/query/react');
  return { API_TAGS: { Products: 'Products', Product: 'Product', Categories: 'Categories', Brands: 'Brands', Bundles: 'Bundles' }, baseApi: createApi({ reducerPath: 'api', baseQuery: transport, tagTypes: ['Products', 'Product', 'Categories', 'Brands', 'Bundles'], endpoints: () => ({}) }) };
});
const updateQuantity = vi.fn();
vi.mock('@/hooks/useCart', () => ({ useCart: () => ({ addItem, updateQuantity, items: [{ productId: '1', quantity: 2 }], itemCount: 2, subtotal: 700 }) }));
vi.mock('@/shared/components/Seo', () => ({ default: () => null }));
vi.mock('react-i18next', async original => ({ ...(await original<typeof import('react-i18next')>()), useTranslation: () => ({ t: (key: string, params: Record<string, unknown> = {}) => {
  const text = key.split('.').reduce<unknown>((value, part) => value && typeof value === 'object' ? (value as Record<string, unknown>)[part] : undefined, en) || key;
  return String(text).replace(/{{(\w+)}}/g, (_, name) => String(params[name] ?? ''));
} }) }));

function makeStore() {
  return configureStore({ reducer: { [baseApi.reducerPath]: baseApi.reducer, auth: () => ({ token: null }) }, middleware: getDefault => getDefault().concat(baseApi.middleware) });
}
let store: ReturnType<typeof makeStore>;
function renderPage(path = '/stylist/quick-order') {
  return render(<StrictMode><Provider store={store}><MemoryRouter initialEntries={[path]}><StylistQuickOrderPage /></MemoryRouter></Provider></StrictMode>);
}
describe('Quick-order query lifecycle', () => {
  beforeEach(() => {
    store = makeStore(); failRequest = false; addItem.mockReset(); transport.mockReset();
    transport.mockImplementation(async (request: string | { url: string; params?: Record<string, unknown> }) => {
      await new Promise(resolve => setTimeout(resolve, 15));
      const url = typeof request === 'string' ? request : request.url;
      if (url === '/v1/categories') return { data: { success: true, data: [{ id: 1, name: 'Hair Color' }, { id: 2, name: 'Shampoo' }] } };
      if (url === '/v1/products/70') return { data: { success: true, data: { ...line, shades } } };
      if (typeof request !== 'string' && request.params?.category_id === '1') return { data: { success: true, data: [line, toner], meta: page } };
      return failRequest ? { error: { status: 503, data: { message: 'Unavailable' } } } : { data: { success: true, data: [product], meta: page } };
    });
  });
  afterEach(() => { store.dispatch(baseApi.util.resetApiState());  });
  it('loads in StrictMode and limits additions to the remaining stock', async () => {
    renderPage();
    expect(await screen.findByText('QA shampoo')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Increase quantity of QA shampoo' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Add to Cart: QA shampoo' }));
    expect(addItem).toHaveBeenCalledWith(expect.objectContaining({ id: '1', stylistPrice: 350, quantity: 3 }), 1);
    // Hair colours are left out of the list: they have their own picker.
    const lists = transport.mock.calls.map(([request]) => request).filter((request) => request?.params?.perPage === 25);
    expect(lists).toHaveLength(1);
    expect(lists[0].params.category_ids).toBe('2');
  });
  it('recovers from a failed request through Retry', async () => {
    failRequest = true;
    renderPage();
    const retry = await screen.findByRole('button', { name: 'Try again' });
    failRequest = false;
    await userEvent.click(retry);
    await waitFor(() => expect(screen.getByText('QA shampoo')).toBeInTheDocument());
  });
  it('opens a colour line and adds a shade with one tap', async () => {
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: /Fanola/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Add 7.0 – Blonde' }));
    expect(addItem).toHaveBeenCalledWith(expect.objectContaining({ id: '70', name: '7.0 - Blonde', stylistPrice: 300, quantity: undefined }), 1);
    // Sold-out shades stay visible but cannot be added; colours outside the line are listed below it.
    expect(screen.getByRole('button', { name: /Add 7\.1/ })).toBeDisabled();
    expect(screen.getByText('Beige toner')).toBeInTheDocument();
    expect(screen.queryByText('QA shampoo')).not.toBeInTheDocument();
  });
});
