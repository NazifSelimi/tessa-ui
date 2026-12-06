/**
 * Test helpers: a real Redux store (auth, cart, ui and the API cache) and a fake
 * server that answers fetch() by method and path, so pages and hooks run their
 * real logic without the network.
 */
import { configureStore, combineReducers } from '@reduxjs/toolkit';
import { render, renderHook } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import { App as AntApp } from 'antd';
import type { ReactElement, ReactNode } from 'react';
import authReducer from '@/features/auth/slice';
import cartReducer from '@/features/cart/slice';
import uiReducer from '@/features/ui/slice';
import { baseApi } from '@/api/baseApi';
import '@/features/auth/api';
import '@/features/products/api';
import '@/features/orders/api';
import '@/features/coupons/api';
import '@/features/stylist/api';
import '@/features/recommendations/api';
import '@/features/quickorder/api';

const rootReducer = combineReducers({
  auth: authReducer,
  cart: cartReducer,
  ui: uiReducer,
  [baseApi.reducerPath]: baseApi.reducer,
});

export type TestState = ReturnType<typeof rootReducer>;

export function makeStore(preloaded: Partial<TestState> = {}) {
  return configureStore({
    reducer: rootReducer,
    preloadedState: preloaded as TestState,
    middleware: (getDefault) => getDefault({ serializableCheck: false, immutableCheck: false }).concat(baseApi.middleware),
  });
}

export type TestStore = ReturnType<typeof makeStore>;

export const customer = {
  id: '7', firstName: 'Ana', lastName: 'Petrova', email: 'ana@example.com', phone: '070 111 222',
  address: 'Street 1', city: 'Skopje', postcode: '1000', role: 'customer',
} as const;

export function signedIn(user: Record<string, unknown> = customer, token = 'test-token'): Partial<TestState> {
  return { auth: { user, token, isLoading: false, error: null } as unknown as TestState['auth'] };
}

type Reply = { status?: number; body?: unknown } | ((request: { body: unknown; url: URL }) => { status?: number; body?: unknown });

/** Answers fetch by "METHOD /path" (path after /v1, query ignored). Unknown calls answer 404. */
export function fakeServer(routes: Record<string, Reply>) {
  const calls: Array<{ method: string; path: string; body: unknown; headers: Headers }> = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(String(input), init);
    const url = new URL(request.url, 'http://localhost');
    const path = url.pathname.replace(/^.*\/v1/, '');
    const text = request.method === 'GET' ? '' : await request.clone().text();
    let body: unknown = text;
    try { body = text ? JSON.parse(text) : undefined; } catch { /* form data or text */ }
    calls.push({ method: request.method, path, body, headers: request.headers });
    const key = `${request.method} ${path}`;
    const reply = routes[key] ?? Object.entries(routes).find(([pattern]) => {
      const [m, p] = pattern.split(' ');
      return m === request.method && new RegExp('^' + p.replace(/:[a-z]+/gi, '[^/]+') + '$').test(path);
    })?.[1];
    const resolved = typeof reply === 'function' ? reply({ body, url }) : reply ?? { status: 404, body: { success: false, message: 'Not found' } };
    return new Response(JSON.stringify(resolved.body ?? {}), {
      status: resolved.status ?? 200,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fetchMock);

  return { calls, fetchMock };
}

/** The page renders at `route` (or at `path` when given); any other address shows "elsewhere". */
export function withStore(store: TestStore, route = '/', path?: string) {
  const at = path ?? new URL(route, 'http://localhost').pathname;
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <Provider store={store}>
        <AntApp>
          <MemoryRouter initialEntries={[route]}>
            <Routes>
              <Route path={at} element={children} />
              <Route path="*" element={<div data-testid="elsewhere" />} />
            </Routes>
          </MemoryRouter>
        </AntApp>
      </Provider>
    );
  };
}

export function renderWithStore(ui: ReactElement, { store = makeStore(), route = '/', path }: { store?: TestStore; route?: string; path?: string } = {}) {
  return { store, ...render(ui, { wrapper: withStore(store, route, path) }) };
}

export function renderHookWithStore<T>(hook: () => T, store: TestStore = makeStore()) {
  return { store, ...renderHook(hook, { wrapper: withStore(store) }) };
}

export const ok = (data: unknown, extra: Record<string, unknown> = {}) => ({ body: { success: true, data, ...extra } });
