/** Shoppers reported "no products": a failed request must never look like an empty shop. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { App } from 'antd';
import i18n from '@/i18n';
import { store } from '@/store';
import { baseApi, RETRY_DELAYS_MS } from '@/api/baseApi';
import SearchSuggest from '@/components/storefront/SearchSuggest';
import ShopPage from '@/pages/ShopPage';
import { visibleCategories } from '@/shared/utils/storefrontCatalog';
import type { Category } from '@/types';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const page = (data: unknown[]) => json({ success: true, data, meta: { current_page: 1, per_page: 12, total: data.length, last_page: 1 } });
const shampoo = { id: '1', name: 'QA Shampoo', price: 100, images: [], quantity: 5, inStock: true };
const urlOf = (input: unknown) => (typeof input === 'string' ? input : (input as Request).url);
const show = (ui: React.ReactElement, path = '/shop') => render(<Provider store={store}><App><MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter></App></Provider>);
const waits = [...RETRY_DELAYS_MS];

function serve(products: () => Response, categories: unknown[] = []) {
  const fetchMock = vi.fn(async (input: unknown) => {
    const url = urlOf(input);
    if (url.includes('/v1/products?')) return products();
    return json({ success: true, data: url.includes('/v1/categories') ? categories : [] });
  });
  vi.stubGlobal('fetch', fetchMock);
  return () => fetchMock.mock.calls.filter(([input]) => urlOf(input).includes('/v1/products?')).length;
}

describe('No products', () => {
  afterEach(() => {
    cleanup(); // a mounted page would refetch into the next test
    vi.unstubAllGlobals();
    RETRY_DELAYS_MS.splice(0, RETRY_DELAYS_MS.length, ...waits);
    act(() => { store.dispatch(baseApi.util.resetApiState()); });
  });

  it('asks a busy server again by itself and shows the products', async () => {
    RETRY_DELAYS_MS.splice(0, 2, 5, 5);
    let left = 1;
    const calls = serve(() => (left-- > 0 ? json({}, 429) : page([shampoo])));
    const { findAllByText } = show(<ShopPage />);
    expect((await findAllByText('QA Shampoo')).length).toBeGreaterThan(0);
    expect(calls()).toBe(2);
  });

  it('says the shop is busy, not "0 products", when it stays busy', async () => {
    RETRY_DELAYS_MS.splice(0, 2, 5, 5);
    const calls = serve(() => json({}, 429));
    const { findByRole, container } = show(<ShopPage />);
    expect(await findByRole('alert')).toHaveTextContent(i18n.t('shop.loadErrorBusy'));
    expect(container.querySelector('.nl-catalog-meta [role=status]')).toHaveTextContent(i18n.t('shop.loadErrorTitle'));
    expect(calls()).toBe(3);
  });

  it('blames the connection only when the connection failed', async () => {
    RETRY_DELAYS_MS.splice(0, 2, 5, 5);
    serve(() => { throw new TypeError('Failed to fetch'); });
    expect(await show(<ShopPage />).findByRole('alert')).toHaveTextContent(i18n.t('shop.loadErrorDescription'));
  });

  it('search box: a failure is an error, an empty answer is "no results"', async () => {
    RETRY_DELAYS_MS.splice(0, 2, 5, 5);
    let status = 500;
    serve(() => (status === 500 ? json({}, 500) : page([])));
    const { container } = show(<SearchSuggest />);
    const input = container.querySelector('input')!;
    fireEvent.change(input, { target: { value: 'shampoo' } });
    await waitFor(() => expect(container.querySelector('.nl-suggest__empty')).toHaveTextContent(i18n.t('shop.loadErrorServer')));
    status = 200;
    fireEvent.change(input, { target: { value: 'xyzq' } });
    await waitFor(() => expect(container.querySelector('.nl-suggest__empty')).toHaveTextContent(i18n.t('common.noResults')));
  });

  it('an empty search offers the way back to all products', async () => {
    serve(() => page([]));
    const { findByRole } = show(<ShopPage />, '/shop?search=xyzq');
    expect(await findByRole('button', { name: i18n.t('newLook.showAllProducts') })).toBeInTheDocument();
  });

  const answer = (data: unknown[], search: object) => json({ success: true, data, meta: { current_page: 1, per_page: 12, total: data.length, last_page: 1, search: { correctedTo: null, salonOnly: false, categories: [], ...search } } });

  it('says which word it searched for instead of the mistyped one', async () => {
    serve(() => answer([shampoo], { correctedTo: 'шампон' }));
    const { findByText } = show(<ShopPage />, '/shop?search=' + encodeURIComponent('шмпон'));
    expect(await findByText(i18n.t('shop.searchCorrected', { typed: 'шмпон', corrected: 'шампон' }))).toBeInTheDocument();
  });

  it('explains salon-only products instead of "no products"', async () => {
    serve(() => answer([], { salonOnly: true }));
    const { findByText, queryByText } = show(<ShopPage />, '/shop?search=hidrogen');
    expect(await findByText(i18n.t('shop.searchSalonOnly'))).toBeInTheDocument();
    expect(queryByText(i18n.t('newLook.noProducts'))).toBeNull();
  });

  it('suggests the category while typing', async () => {
    serve(() => answer([shampoo], { categories: [{ id: '3', name: 'Mask' }] }));
    const { container } = show(<SearchSuggest />);
    fireEvent.change(container.querySelector('input')!, { target: { value: 'мас' } });
    await waitFor(() => expect(container.querySelector('.nl-suggest__categories a')).toHaveTextContent(i18n.t('categoryNames.Mask')));
    expect(container.querySelector('.nl-suggest__categories a')).toHaveAttribute('href', expect.stringContaining('/shop?category=3'));
  });

  it('suggests the category on the shop page too, where guests search', async () => {
    serve(() => answer([shampoo], { categories: [{ id: '3', name: 'Mask' }] }), [{ id: '3', name: 'Mask', productCount: 5 }]);
    const { container } = show(<ShopPage />, '/shop?search=' + encodeURIComponent('мас'));
    await waitFor(() => expect(container.querySelector('.nl-suggest__categories a')).toHaveTextContent(i18n.t('categoryNames.Mask')));
    fireEvent.click(container.querySelector('.nl-suggest__categories a')!);
    await waitFor(() => expect(container.querySelector('.nl-filter-pills [aria-pressed=true]')).toHaveTextContent(i18n.t('categoryNames.Mask')));
    expect(container.querySelector<HTMLInputElement>('.nl-shop-toolbar input')).toHaveValue('');
  });

  it('leaves out categories this shopper can buy nothing from, except the open one', () => {
    const list = [{ id: '2', name: 'Shampoo', productCount: 39 }, { id: '8', name: 'Bleach and De Color', productCount: 0 }, { id: '3', name: 'Mask' }] as Category[];
    expect(visibleCategories(list).map((c) => c.name)).toEqual(['Shampoo', 'Mask']);
    expect(visibleCategories(list, '8').map((c) => c.id)).toEqual(['2', '8', '3']);
  });
});
