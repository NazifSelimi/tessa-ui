import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BundleDealRail from '@/components/BundleDealRail';
import BundleStories from '@/components/BundleStories';
import { customer, fakeServer, makeStore, ok, renderWithStore, signedIn } from './helpers/testStore';

vi.mock('react-i18next', () => {
  const t = (key: string, options?: unknown) => {
    if (!options || typeof options !== 'object') return key;
    const o = options as Record<string, unknown>;
    const v = o.count ?? o.percent ?? o.amount ?? o.name ?? o.reward;
    return v === undefined ? key : `${key}:${v}`;
  };
  const i18n = { language: 'en', changeLanguage: () => Promise.resolve(), t: (key: string) => key, resolvedLanguage: 'en' };
  return { useTranslation: () => ({ t, i18n }), Trans: ({ children }: { children: unknown }) => children, initReactI18next: { type: '3rdParty', init: () => undefined } };
});

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

const p = (id: string, price: number, extra: Record<string, unknown> = {}) => ({ id, name: `Product ${id}`, price, stylistPrice: price - 100, quantity: 1, image: `https://cdn.example/${id}.jpg`, ...extra });
const offers = [
  { id: '1', name: 'Repair duo', promotionType: 'percentage', discountPercentage: 20, audience: 'all', updatedAt: '2026-12-01', products: [p('11', 1000), p('12', 500)] },
  { id: '2', name: 'Free mask', promotionType: 'bonus_items', audience: 'stylist', image: 'https://cdn.example/post.png', updatedAt: '2026-12-02', products: [p('13', 900), p('14', 400, { isBonus: true, bonusQuantity: 1 })] },
  { id: '3', name: 'Pick colours', promotionType: 'mix_match', audience: 'stylist', familyProductId: '100', familyName: 'Fanola Color', tiers: [{ min: 7, free: 1 }], updatedAt: '2026-12-03', products: [] },
];

describe('Offer rail', () => {
  it('shows each offer with its saving and adds an offer with the offer picked', async () => {
    fakeServer({ 'GET /bundles': ok(offers), 'GET /products/100': ok({ id: '100', shades: [] }) });
    const { store } = renderWithStore(<BundleDealRail />);

    expect(await screen.findByRole('region', { name: 'bundles.title' })).toBeInTheDocument();
    expect(screen.getByText('-20%')).toBeInTheDocument();
    expect(screen.getAllByText('bundles.salonOffer').length).toBe(2);
    await userEvent.click(screen.getAllByRole('button', { name: /bundles\.add$/ })[0]);

    expect(store.getState().cart.items.map((i) => [i.productId, i.quantity])).toEqual([['11', 1], ['12', 1]]);
    expect(store.getState().cart.bundleIds).toEqual(['1']);

    await userEvent.click(screen.getByRole('button', { name: /bundles\.pickColours/ }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('can show only chosen offers, and says when there are none or they failed to load', async () => {
    fakeServer({ 'GET /bundles': ok(offers) });
    const only = renderWithStore(<BundleDealRail bundleIds={['2']} />);
    expect(await screen.findByText('Free mask')).toBeInTheDocument();
    expect(screen.queryByText('Repair duo')).not.toBeInTheDocument();
    only.unmount();

    fakeServer({ 'GET /bundles': ok([]) });
    renderWithStore(<BundleDealRail showEmpty />);
    expect(await screen.findByText('newLook.noOffers')).toBeInTheDocument();
  });
});

describe('Offer stories (salons)', () => {
  const salon = () => makeStore(signedIn({ ...customer, role: 'stylist' }));

  it('only salons see the circles, unseen offers first', async () => {
    fakeServer({ 'GET /bundles': ok(offers) });
    const guest = renderWithStore(<BundleStories />);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    guest.unmount();

    localStorage.setItem('tessa.seenOfferStories', JSON.stringify(['1:2026-12-01']));
    renderWithStore(<BundleStories />, { store: salon() });
    const circles = await screen.findAllByRole('button', { name: /bundles\.storyOpen/ });
    expect(circles[0]).toHaveAccessibleName('bundles.storyOpen:Free mask');
    expect(circles[2]).toHaveAccessibleName('bundles.storyOpen:Repair duo');
  });

  it('opens a story, moves through offers, pauses, adds one and closes', async () => {
    fakeServer({ 'GET /bundles': ok(offers), 'GET /products/100': ok({ id: '100', shades: [] }) });
    const store = salon();
    renderWithStore(<BundleStories />, { store });

    await userEvent.click((await screen.findAllByRole('button', { name: /bundles\.storyOpen/ }))[0]);
    expect(screen.getByRole('dialog', { name: 'Repair duo' })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('tessa.seenOfferStories')!)).toContain('1:2026-12-01');

    await userEvent.click(screen.getByRole('button', { name: 'bundles.storyPause' }));
    await userEvent.click(screen.getByRole('button', { name: 'bundles.storyPlay' }));
    fireEvent.keyDown(window, { key: ' ' });
    fireEvent.keyDown(window, { key: ' ' });

    await userEvent.click(screen.getByRole('button', { name: 'bundles.storyNext' }));
    expect(screen.getByRole('dialog', { name: 'Free mask' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(screen.getByRole('dialog', { name: 'Repair duo' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'ArrowRight' });

    await userEvent.click(screen.getByRole('button', { name: /bundles\.add$/ }));
    expect(store.getState().cart.bundleIds).toEqual(['2']);
    expect(screen.getByRole('dialog', { name: 'Pick colours' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /bundles\.pickColours/ }));
    expect(await screen.findByText('Pick colours', { selector: '.ant-modal-title span' })).toBeInTheDocument();
  });

  it('next on the last story closes it; swipe down and Escape close', async () => {
    fakeServer({ 'GET /bundles': ok(offers.slice(0, 2)) });
    renderWithStore(<BundleStories />, { store: salon() });

    await userEvent.click((await screen.findAllByRole('button', { name: /bundles\.storyOpen/ }))[1]);
    await userEvent.click(screen.getByRole('button', { name: 'bundles.storyNext' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await userEvent.click(screen.getAllByRole('button', { name: /bundles\.storyOpen/ })[0]);
    const dialog = screen.getByRole('dialog');
    fireEvent.touchStart(dialog, { touches: [{ clientY: 100 }] });
    fireEvent.touchEnd(dialog, { changedTouches: [{ clientY: 300 }] });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await userEvent.click(screen.getAllByRole('button', { name: /bundles\.storyOpen/ })[0]);
    fireEvent.pointerDown(document.querySelector('.story-viewer__tap') ?? screen.getByRole('dialog'));
    fireEvent.pointerUp(document.querySelector('.story-viewer__tap') ?? screen.getByRole('dialog'));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
