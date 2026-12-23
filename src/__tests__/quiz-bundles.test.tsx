/** Quiz offers: the button picks the offer (so the cart gives the discount), and switching language loads them again. */
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import i18n from '@/i18n';
import { store } from '@/store';
import { clearCart } from '@/features/cart/slice';
import RecommendationsPage from '@/pages/RecommendationsPage';

vi.mock('@/shared/utils/hairProfile', async (original) => ({
  ...(await original<object>()),
  loadHairProfile: () => ({ answers: { pattern: ['wavy'] }, steps: ['shampoo'], budget: null }),
}));

const result = (name: string) => ({
  products: [], routine: [], steps: [],
  bundles: [{
    id: '8', name, description: null, isDynamic: false, promotionType: 'percentage', discountPercentage: 10, bundlePrice: null,
    audience: 'all', isActive: true, isFeatured: false, startsAt: null, endsAt: null,
    products: [{ id: '291', name: 'Botugen 300ml', price: 1000, quantity: 1, image: null }],
  }],
});
const languages: Array<string | null> = [];
let offline = false;

beforeEach(async () => {
  languages.length = 0;
  offline = false;
  store.dispatch(clearCart());
  await i18n.changeLanguage('en');
  vi.stubGlobal('fetch', vi.fn(async (input: Request) => {
    if (input.url.includes('/recommendations')) languages.push(input.headers.get('Accept-Language'));
    if (offline) throw new TypeError('Failed to fetch');
    return new Response(JSON.stringify({ success: true, data: result('Botugen rindërtim') }), { headers: { 'Content-Type': 'application/json' } });
  }));
});
afterEach(() => vi.unstubAllGlobals());

const open = () => render(
  <Provider store={store}>
    <MemoryRouter initialEntries={[{ pathname: '/recommendations', state: { recommendations: result('Botugen repair duo'), survey: {} } }]}>
      <RecommendationsPage />
    </MemoryRouter>
  </Provider>,
);

it('picks the offer when its products are added', async () => {
  open();
  expect(screen.getByText(/900/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: /Add Full Bundle/i }));

  expect(store.getState().cart.bundleIds).toEqual(['8']);
  expect(store.getState().cart.items.map((item) => item.productId)).toEqual(['291']);
});

it('loads the offers again in the new language', async () => {
  open();
  expect(screen.getByText('Botugen repair duo')).toBeInTheDocument();
  expect(languages).toEqual([]);
  await act(async () => { await i18n.changeLanguage('shq'); });

  await waitFor(() => expect(screen.getByText('Botugen rindërtim')).toBeInTheDocument());
  expect(languages).toEqual(['shq']);
});

it('keeps the results when the new language cannot be loaded', async () => {
  open();
  offline = true;
  await act(async () => { await i18n.changeLanguage('mk'); });

  await waitFor(() => expect(languages).toEqual(['mk']));
  await waitFor(() => expect(screen.getByText('Botugen repair duo')).toBeInTheDocument());
});
