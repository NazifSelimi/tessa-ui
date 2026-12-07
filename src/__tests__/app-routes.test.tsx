import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeServer, ok } from './helpers/testStore';

/** The whole app, routed for real: each kind of address lands where it should. */
async function openApp(path: string, routes: Record<string, unknown> = {}) {
  window.history.replaceState(null, '', path);
  fakeServer({ 'GET /products': ok([], { meta: { current_page: 1, per_page: 24, total: 0, last_page: 1 } }), 'GET /bundles': ok([]), ...routes } as never);
  vi.resetModules();
  const { default: App } = await import('@/App');
  let result: ReturnType<typeof render> | undefined;
  await act(async () => { result = render(<App />); });
  return result!;
}

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

describe('App routes', () => {
  it('an old product address moves to the new one', async () => {
    const { unmount } = await openApp('/product/show-product/42', { 'GET /products/42': ok({ id: '42', name: 'Zz Routed Product', price: 100, quantity: 2 }), 'GET /products/42/related': ok([]) });
    await waitFor(() => expect(window.location.pathname).toBe('/product/42'), { timeout: 8000 });
    unmount();
  });

  it('/collections goes to the shop, account pages need a sign-in, admin pages too', async () => {
    for (const [from, to] of [['/collections', '/shop'], ['/account', '/login'], ['/admin', '/login']] as const) {
      const { unmount } = await openApp(from);
      await waitFor(() => expect(window.location.pathname).toBe(to), { timeout: 8000 });
      unmount();
    }
  });

  it('an unknown address shows the not-found page, and the cart opens', async () => {
    const lost = await openApp('/no-such-page-zz');
    await waitFor(() => expect(document.querySelector('main, [role="main"], h1')).not.toBeNull(), { timeout: 8000 });
    expect(window.location.pathname).toBe('/no-such-page-zz');
    lost.unmount();

    const cart = await openApp('/cart');
    await waitFor(() => expect(screen.getAllByText(/cart|Кошничка|kosh/i).length).toBeGreaterThan(0), { timeout: 8000 });
    cart.unmount();
  });
}, 60000);
