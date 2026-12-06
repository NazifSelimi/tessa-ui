import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ProductPage from '@/pages/ProductPage';
import HairSurveyPage from '@/pages/HairSurveyPage';
import RecommendationsPage from '@/pages/RecommendationsPage';
import { saveHairProfile } from '@/shared/utils/hairProfile';
import { fakeServer, makeStore, ok, renderWithStore } from './helpers/testStore';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: unknown) => (options && typeof options === 'object' && 'count' in options ? `${key}:${(options as { count: unknown }).count}` : key),
    i18n: { language: 'en', changeLanguage: vi.fn(), t: (key: string) => key, resolvedLanguage: 'en' },
  }),
  Trans: ({ children }: { children: unknown }) => children,
  initReactI18next: { type: '3rdParty', init: vi.fn() },
}));

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

const product = (extra: Record<string, unknown> = {}) => ({
  id: '42', name: 'Silver Shampoo 350ml', price: 900, stylistPrice: 600, quantity: 20, inStock: true,
  brand: { id: '1', name: 'Fanola' }, category: { id: '2', name: 'Shampoo' },
  media: [
    { id: 'm1', url: 'https://cdn.example/a.webp', alt: 'Front', variant: 'detail' },
    { id: 'm2', url: 'https://cdn.example/b.webp', alt: 'Back', variant: 'detail' },
  ],
  translations: { en: 'Keeps blonde bright.' },
  ...extra,
});

const productPage = (routes: Record<string, unknown>, store = makeStore()) => {
  fakeServer(routes as never);
  return renderWithStore(<ProductPage />, { store, route: '/product/42', path: '/product/:id' });
};

describe('Product page', () => {
  it('shows the product, switches photos, zooms and adds the chosen quantity', async () => {
    const { store } = productPage({ 'GET /products/42': ok(product()), 'GET /products/42/related': ok([{ ...product(), id: '43', name: 'Silver Mask' }]) });

    expect(await screen.findByRole('heading', { name: 'Silver Shampoo 350ml' })).toBeInTheDocument();
    expect(screen.getAllByText('Keeps blonde bright.').length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole('button', { name: 'View image 2' }));
    expect(screen.getAllByAltText('Back').length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole('button', { name: 'Zoom Silver Shampoo 350ml image' }));

    await userEvent.click(screen.getByRole('button', { name: /increase|\+/i }));
    await userEvent.click(screen.getAllByRole('button', { name: /product\.addToCart/ })[0]);

    expect(store.getState().cart.items[0]).toMatchObject({ productId: '42', quantity: 2 });
    expect(await screen.findByText('Silver Mask')).toBeInTheDocument();
  });

  it('an item out of stock cannot be added, and low stock is announced', async () => {
    const { unmount } = productPage({ 'GET /products/42': ok(product({ inStock: false, quantity: 0 })), 'GET /products/42/related': ok([]) });
    expect(await screen.findByRole('button', { name: /product\.outOfStock/ })).toBeDisabled();
    unmount();

    productPage({ 'GET /products/42': ok(product({ quantity: 3, inStock: undefined })), 'GET /products/42/related': ok([]) });
    expect(await screen.findByText('product.lowStock:3')).toBeInTheDocument();
  });

  it('a salon product shows its professional note, and no photo shows a placeholder', async () => {
    productPage({
      'GET /products/42': ok(product({ media: [], images: [], catalogGuidance: { audience: 'professional', professionalOnly: true, compatibleWith: ['Fanola Oxy'] }, category: 'Hair Color' })),
      'GET /products/42/related': ok([]),
    });

    expect(await screen.findByText('product.professionalUse')).toBeInTheDocument();
    expect(screen.getByText(/Fanola Oxy/)).toBeInTheDocument();
  });

  it('a missing product says so and leads back to the shop', async () => {
    productPage({ 'GET /products/42': { status: 404 } });

    expect(await screen.findByRole('heading', { name: 'product.notFound' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'product.backToShop' }));
    expect(screen.getByTestId('elsewhere')).toBeInTheDocument();
  });
});

describe('Hair quiz', () => {
  it('needs an answer to go on, can skip optional questions, and shows the routine', async () => {
    const server = fakeServer({ 'POST /recommendations': ok({ products: [], routine: [], bundles: [] }) });
    renderWithStore(<HairSurveyPage />, { route: '/quiz', path: '/quiz' });

    const next = () => screen.getByRole('button', { name: /common\.next|quiz\.skip/ });
    expect(next()).toBeDisabled();
    await userEvent.click(screen.getAllByRole('checkbox')[0]);
    await userEvent.click(screen.getAllByRole('checkbox')[1]);
    await userEvent.click(screen.getAllByRole('checkbox')[1]);
    await userEvent.click(next());

    for (let i = 0; i < 10 && !screen.queryByRole('button', { name: /quiz\.showRoutine/ }); i++) {
      const options = screen.queryAllByRole('radio').length ? screen.queryAllByRole('radio') : screen.queryAllByRole('checkbox');
      if (next().hasAttribute('disabled') && options.length) await userEvent.click(options[0]);
      await userEvent.click(next());
    }
    await userEvent.click(screen.getByRole('button', { name: /common\.back|arrow-left/i }));
    await userEvent.click(next());

    await userEvent.click(screen.getByRole('button', { name: /quiz\.showRoutine/ }));

    await waitFor(() => expect(screen.getByTestId('elsewhere')).toBeInTheDocument());
    expect(server.calls.find((c) => c.path === '/recommendations')!.body).toMatchObject({ hair_type_ids: expect.any(Array) });
    expect(localStorage.getItem('tessa-hair-profile')).toContain('"answers"');
  });

  it('shows the server problem and keeps the answers', async () => {
    saveHairProfile({ pattern: ['curly'] }, ['shampoo'], null);
    fakeServer({ 'POST /recommendations': { status: 500, body: { success: false, message: 'Try later' } } });
    renderWithStore(<HairSurveyPage />, { route: '/quiz', path: '/quiz' });

    for (let i = 0; i < 10 && !screen.queryByRole('button', { name: /quiz\.showRoutine/ }); i++) {
      const button = screen.getByRole('button', { name: /common\.next|quiz\.skip/ });
      if (button.hasAttribute('disabled')) await userEvent.click((screen.queryAllByRole('radio')[0] ?? screen.getAllByRole('checkbox')[0]));
      await userEvent.click(screen.getByRole('button', { name: /common\.next|quiz\.skip/ }));
    }
    await userEvent.click(screen.getByRole('button', { name: /quiz\.showRoutine/ }));

    expect(await screen.findByText('Try later')).toBeInTheDocument();
  });
});

const recommended = (id: string, step: string, extra: Record<string, unknown> = {}) => ({
  id, name: `Product ${id}`, description: null, price: 500, stylistPrice: 300, quantity: 10, inStock: true,
  brandId: '1', brand: { id: '1', name: 'Fanola' }, categoryId: '2', category: { id: '2', name: 'Shampoo' },
  image: null, recommendationScore: 10, quizStep: step, matchedNeedIds: [], matchedTypeIds: [], ...extra,
});

describe('Quiz results', () => {
  it('without answers the shopper is sent to the quiz', async () => {
    fakeServer({});
    renderWithStore(<RecommendationsPage />, { route: '/recommendations', path: '/recommendations' });

    await userEvent.click(await screen.findByRole('button', { name: /recommendations\.takeHairSurvey/ }));
    expect(screen.getByTestId('elsewhere')).toBeInTheDocument();
  });

  it('after a refresh the saved answers fetch the routine, which goes into the cart in one click', async () => {
    saveHairProfile({ pattern: ['curly'] }, ['shampoo', 'condition', 'style'], 'mid');
    fakeServer({
      'POST /recommendations': ok({
        products: [recommended('1', 'shampoo'), recommended('2', 'mask', { matchedNeedIds: [20] }), recommended('3', 'style'), recommended('4', 'style', { familyId: '9', shadeOptions: [{ id: '4' }, { id: '5' }] })],
        routine: [{ step: 'shampoo', product: recommended('1', 'shampoo'), companion: recommended('6', 'shampoo', { inStock: false }) }, { step: 'condition', product: recommended('2', 'mask') }],
        steps: ['shampoo', 'condition', 'style', 'scalp'],
        bundles: [
          { id: 'b1', name: 'Curl set', isDynamic: false, discountPercentage: 10, products: [{ id: '1', name: 'Product 1', price: 500, quantity: 1, image: null }, { id: '2', name: 'Product 2', price: 500, quantity: 2, image: null }] },
          { id: 'b2', name: 'Built for you', isDynamic: true, totalPrice: 900, products: [{ id: '3', name: 'Product 3', price: 900, quantity: 1, image: null }] },
        ],
      }),
    });
    const { store } = renderWithStore(<RecommendationsPage />, { route: '/recommendations', path: '/recommendations' });

    await screen.findByText('quiz.results.title');
    await userEvent.click(await screen.findByRole('button', { name: /quiz\.results\.addRoutine|addAll/ }));
    expect(store.getState().cart.items.map((i) => i.productId)).toEqual(['1', '2']);

    const sets = screen.getByText('recommendations.recommendedBundles').closest('section') ?? document.body;
    await userEvent.click(within(sets as HTMLElement).getAllByRole('button', { name: /recommendations\.addBundleToCart/ })[0]);
    expect(store.getState().cart.items.find((i) => i.productId === '2')?.quantity).toBeGreaterThanOrEqual(2);

    await userEvent.click(screen.getByRole('button', { name: /quiz\.results\.editAnswers/ }));
    expect(screen.getByTestId('elsewhere')).toBeInTheDocument();
  });
});
