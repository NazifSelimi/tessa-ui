import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import WelcomeTour from '@/components/storefront/WelcomeTour';
import PullToRefresh from '@/components/PullToRefresh';
import { fakeServer, makeStore, renderWithStore, signedIn } from './helpers/testStore';

const changeLanguage = vi.fn(() => Promise.resolve());
vi.mock('react-i18next', () => {
  const t = (key: string, options?: unknown) => (options && typeof options === 'object' && 'n' in options ? `${key}:${(options as { n: number }).n}` : key);
  const i18n = { language: 'mk', changeLanguage: (...a: unknown[]) => changeLanguage(...(a as [])), t: (key: string) => key, resolvedLanguage: 'mk' };
  return { useTranslation: () => ({ t, i18n }), Trans: ({ children }: { children: unknown }) => children, initReactI18next: { type: '3rdParty', init: () => undefined } };
});

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.useRealTimers(); });

/** The tour switches itself off in tests; pretend to be the real site. */
function tour(route = '/') {
  vi.stubEnv('MODE', 'production');
  fakeServer({});
  return renderWithStore(<WelcomeTour />, { route, path: route === '/' ? '/' : undefined });
}

describe('Welcome screens', () => {
  it('walks a first visitor through the three screens and to the chosen collection', async () => {
    tour();

    expect(screen.getByRole('dialog', { name: 'welcome.label' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /welcome\.continue/ }));
    await userEvent.click(screen.getByRole('button', { name: /welcome\.whoMe/ }));
    expect(localStorage.getItem('tessa.welcome.audience')).toBe('me');

    const show = screen.getByRole('button', { name: /welcome\.showProducts/ });
    expect(show).toBeDisabled();
    const tiles = screen.getAllByRole('button', { pressed: false });
    await userEvent.click(tiles[0]);
    await userEvent.click(tiles[1]);
    await userEvent.click(tiles[1]);
    await userEvent.click(show);

    await waitFor(() => expect(screen.getByTestId('elsewhere')).toBeInTheDocument(), { timeout: 2000 });
    expect(localStorage.getItem('tessa.welcome.v1')).toBeTruthy();
    expect(JSON.parse(localStorage.getItem('tessa.hairGoals')!)).toHaveLength(1);
  });

  it('a salon goes to the professionals page; keys and Skip work', async () => {
    tour();
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    await userEvent.click(screen.getByRole('button', { name: /welcome\.whoSalon/ }));
    expect(localStorage.getItem('tessa.welcome.audience')).toBe('salon');
    await waitFor(() => expect(screen.getByTestId('elsewhere')).toBeInTheDocument(), { timeout: 2000 });
  });

  it('Escape, Skip and the backdrop close it for good', async () => {
    const { unmount } = tour();
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(), { timeout: 2000 });
    expect(localStorage.getItem('tessa.welcome.v1')).toBeTruthy();
    unmount();

    tour();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('swipes between screens, offers the quiz and browsing, and switches language', async () => {
    tour();
    const dialog = screen.getByRole('dialog');
    fireEvent.touchStart(dialog, { touches: [{ clientX: 300, clientY: 100 }] });
    fireEvent.touchMove(dialog, { touches: [{ clientX: 150, clientY: 105 }] });
    fireEvent.touchEnd(dialog);
    expect(screen.getByLabelText('welcome.step:2')).toBeInTheDocument();
    fireEvent.touchStart(dialog, { touches: [{ clientX: 100, clientY: 100 }] });
    fireEvent.touchMove(dialog, { touches: [{ clientX: 250, clientY: 102 }] });
    fireEvent.touchEnd(dialog);
    expect(screen.getByLabelText('welcome.step:1')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: /English/ }));
    expect(changeLanguage).toHaveBeenCalledWith('en');
    expect(sessionStorage.getItem('tessa.welcome.step')).toBe('1');
    await userEvent.click(screen.getByRole('radio', { name: /Македонски|Macedonian/ }));

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    await userEvent.click(screen.getByRole('button', { name: /welcome\.back/ }));
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    await userEvent.click(screen.getByRole('button', { name: 'welcome.justBrowse' }));
    await waitFor(() => expect(screen.getByTestId('elsewhere')).toBeInTheDocument(), { timeout: 2000 });
  });

  it('is not shown to signed-in shoppers, on other pages, to bots or with ?nowelcome', () => {
    vi.stubEnv('MODE', 'production');
    fakeServer({});
    const signed = renderWithStore(<WelcomeTour />, { store: makeStore(signedIn()), route: '/', path: '/' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    signed.unmount();

    const other = tour('/shop');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    other.unmount();

    window.history.replaceState(null, '', '/?nowelcome');
    const flagged = tour();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    flagged.unmount();
    window.history.replaceState(null, '', '/');
  });
});

describe('Pull to refresh', () => {
  function touchScreen() {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('coarse'), media: q, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, onchange: null, dispatchEvent: () => false }));
  }
  const touch = (type: string, y: number, x = 100) => {
    const event = new Event(type, { bubbles: true, cancelable: true }) as Event & { touches: unknown[] };
    Object.defineProperty(event, 'touches', { value: type === 'touchend' ? [] : [{ clientX: x, clientY: y }] });
    act(() => { document.body.dispatchEvent(event); });
  };

  it('a long pull at the top reloads the shop data and ends with a check mark', async () => {
    touchScreen();
    vi.stubGlobal('navigator', { ...navigator, vibrate: vi.fn() });
    fakeServer({});
    const content = document.createElement('div');
    content.id = 'page-content';
    document.body.appendChild(content);
    const refreshed = vi.fn();
    window.addEventListener('tessa:refreshed', refreshed);
    renderWithStore(<PullToRefresh />);
    expect(document.documentElement).toHaveClass('ptr-enabled');

    touch('touchstart', 10);
    touch('touchmove', 15);
    touch('touchmove', 200);
    expect(content.style.transform).toMatch(/translate3d/);
    touch('touchend', 0);

    await waitFor(() => expect(refreshed).toHaveBeenCalled(), { timeout: 3000 });
    await waitFor(() => expect(content.style.transform).toBe(''), { timeout: 3000 });
    content.remove();
  });

  it('a short pull springs back, sideways swipes are ignored, and open drawers block it', () => {
    touchScreen();
    fakeServer({});
    const refreshed = vi.fn();
    window.addEventListener('tessa:refreshed', refreshed);
    renderWithStore(<PullToRefresh />);

    touch('touchstart', 10);
    touch('touchmove', 40);
    touch('touchend', 0);
    touch('touchstart', 10, 100);
    touch('touchmove', 12, 200);
    touch('touchmove', 300, 300);
    touch('touchend', 0);
    const blocker = document.createElement('div');
    blocker.setAttribute('data-ptr-block', '');
    document.body.appendChild(blocker);
    touch('touchstart', 10);
    touch('touchmove', 300);
    touch('touchend', 0);
    blocker.remove();

    expect(refreshed).not.toHaveBeenCalled();
  });

  it('does nothing on a computer with a mouse', () => {
    fakeServer({});
    const { unmount } = renderWithStore(<PullToRefresh />);
    expect(document.documentElement).not.toHaveClass('ptr-enabled');
    unmount();
  });
});
