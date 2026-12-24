import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { BrowserRouter, Route, Routes } from 'react-router-dom';

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true, getPlatform: () => 'ios' } }));
const opened = vi.hoisted(() => ({ url: '' }));
vi.mock('@capacitor/browser', () => ({ Browser: { open: async ({ url }: { url: string }) => { opened.url = url; } } }));

import { baseApi } from '@/api/baseApi';
import authReducer, { setCredentials } from '@/features/auth/slice';
import { startSocialAuth, takeSocialStart } from '@/features/auth/social';
import SocialAuthCallbackPage from '@/pages/auth/SocialAuthCallbackPage';
import type { User } from '@/types';

const user = { id: '7', firstName: 'Ana', lastName: 'T', email: 'ana@example.com', phone: '070', address: 'A 1', city: 'Skopje', postcode: '1000', role: 'user' } as unknown as User;

async function startedNonce(): Promise<string> {
  opened.url = '';
  startSocialAuth('google', { intent: 'login' });
  await waitFor(() => expect(opened.url).not.toBe(''));
  return new URL(opened.url).searchParams.get('nonce') ?? '';
}

function openCallback(fragment: Record<string, string>, signedIn = false) {
  const store = configureStore({
    reducer: { auth: authReducer, [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefault) => getDefault().concat(baseApi.middleware),
  });
  if (signedIn) store.dispatch(setCredentials({ user, token: 'my-token' }));
  window.history.pushState({}, '', `/auth/social/callback#${new URLSearchParams(fragment)}`);
  render(
    <Provider store={store}>
      <BrowserRouter>
        <Routes>
          <Route path="/auth/social/callback" element={<SocialAuthCallbackPage />} />
          <Route path="*" element={<p>left</p>} />
        </Routes>
      </BrowserRouter>
    </Provider>,
  );
  return store;
}

const signIn = { token: 'their-token', user: btoa(JSON.stringify(user)), redirect: '/shop' };

describe('coming back from Google / Facebook', () => {
  beforeEach(() => localStorage.clear());

  it('signs in when this browser started it', async () => {
    const store = openCallback({ ...signIn, nonce: await startedNonce() });
    await screen.findByText('left');
    expect(store.getState().auth.token).toBe('their-token');
  });

  it('refuses a sign-in link sent by someone else', async () => {
    const store = openCallback(signIn);
    await screen.findByText('left');
    expect(store.getState().auth.token).toBeNull();
    expect(window.location.pathname).toBe('/login');
  });

  it('refuses another nonce, and keeps the account already signed in', async () => {
    await startedNonce();
    const store = openCallback({ ...signIn, nonce: 'f'.repeat(64) }, true);
    await screen.findByText('left');
    expect(store.getState().auth.token).toBe('my-token');
  });

  it('accepts each start once and only for 15 minutes', async () => {
    const nonce = await startedNonce();
    expect(takeSocialStart(nonce)).toBe(true);
    expect(takeSocialStart(nonce)).toBe(false);

    const late = await startedNonce();
    const now = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 16 * 60 * 1000);
    expect(takeSocialStart(late)).toBe(false);
    now.mockRestore();
  });

  it('finishes linking as the signed-in account', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ success: true, data: user }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    const store = openCallback({ link_code: 'one-time', provider: 'google', redirect: '/stylist/workspace' }, true);
    await screen.findByText('left');

    const request = fetchMock.mock.calls[0][0] as Request;
    expect(request.url).toContain('/v1/auth/social/google/link/finish');
    expect(request.headers.get('Authorization')).toBe('Bearer my-token');
    expect(await request.clone().json()).toEqual({ code: 'one-time' });
    expect(store.getState().auth.token).toBe('my-token');
    expect(window.location.pathname).toBe('/stylist/workspace');
    fetchMock.mockRestore();
  });
});
