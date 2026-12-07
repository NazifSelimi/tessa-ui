import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ColourDealPicker, { dealContext, useDealCount, useTierReward } from '@/components/ColourDealPicker';
import type { StoreBundle } from '@/types';
import { customer, fakeServer, makeStore, ok, renderWithStore, signedIn } from './helpers/testStore';

vi.mock('react-i18next', () => {
  const t = (key: string, options?: unknown) => {
    if (!options || typeof options !== 'object') return key;
    const o = options as Record<string, unknown>;
    const v = o.count ?? o.percent ?? o.price ?? o.name ?? o.reward ?? o.code;
    return v === undefined ? key : `${key}:${v}${o.reward !== undefined && o.count !== undefined ? `|${o.reward}` : ''}`;
  };
  const i18n = { language: 'en', changeLanguage: () => Promise.resolve(), t: (key: string) => key, resolvedLanguage: 'en' };
  return { useTranslation: () => ({ t, i18n }), Trans: ({ children }: { children: unknown }) => children, initReactI18next: { type: '3rdParty', init: () => undefined } };
});

afterEach(() => vi.unstubAllGlobals());

const deal = {
  id: '7', name: 'Pick any colours', promotionType: 'mix_match', isActive: true,
  familyLines: [{ id: 'f1', name: 'Fanola Color', productId: '100' }, { id: 'f2', name: 'No Yellow Color', productId: '200' }],
  tiers: [{ min: 3, percent: 10, free: 0 }, { min: 6, free: 1, gift: true, gift_qty: 1, gift_ids: ['300'] }],
  products: [
    { id: '50', name: 'Silver Shampoo', price: 800, stylistPrice: 500, quantity: 1, isBonus: false, image: null },
    { id: '60', name: 'Oxidant 20 vol', price: 300, stylistPrice: 200, quantity: 1, isBonus: true, image: null },
    { id: '61', name: 'Oxidant 30 vol', price: 300, stylistPrice: 200, quantity: 1, isBonus: true, image: null },
    { id: '300', name: 'Magic Brush', price: 900, stylistPrice: 600, quantity: 1, isBonus: true, image: null },
  ],
} as unknown as StoreBundle;

const line = (id: string, codes: string[]) => ok({
  id, name: `Line ${id}`, price: 400, stylistPrice: 250, quantity: 50,
  shades: codes.map((code, i) => ({ id: `${id}-${i}`, name: `Shade ${code}`, shadeCode: code, shadeName: null, inStock: code !== 'X', swatch: i === 0 ? `/swatches/silk/${id}${i}.jpg` : null })),
});

describe('Colour deal picker', () => {
  it('counts picked shades and products towards the steps and adds everything with the gifts', async () => {
    fakeServer({ 'GET /products/100': line('100', ['6.0', '7.1', 'X']), 'GET /products/200': line('200', ['9.1']), 'GET /features': ok({}) });
    const onClose = vi.fn();
    const store = makeStore(signedIn({ ...customer, role: 'stylist' }));
    renderWithStore(<ColourDealPicker bundle={deal} open onClose={onClose} />, { store });

    expect(screen.getByText('bundles.moreFor:3|bundles.percentOff:10')).toBeInTheDocument();
    const add60 = await screen.findByRole('button', { name: 'bundles.addShade 6.0' });
    expect(screen.queryByRole('button', { name: 'bundles.addShade X' })).not.toBeInTheDocument();
    await userEvent.click(add60);
    await userEvent.click(add60);
    await userEvent.click(screen.getByRole('button', { name: 'bundles.addShade 7.1' }));
    expect(screen.getByText(/bundles\.moreFor:3\|/)).toBeInTheDocument();

    await userEvent.click(screen.getByText('No Yellow Color'));
    await userEvent.click(await screen.findByRole('button', { name: 'bundles.addShade 9.1' }));

    const shampoo = screen.getByText('Silver Shampoo').closest('div')!.parentElement!;
    await userEvent.click(within(shampoo).getByRole('button', { name: 'bundles.addShade' }));
    await userEvent.click(within(shampoo).getByRole('button', { name: 'bundles.addShade' }));
    expect(screen.getByText(/bundles\.topReached/)).toBeInTheDocument();

    await userEvent.click(screen.getByText('Oxidant 30 vol'));
    await userEvent.click(screen.getByRole('button', { name: /bundles\.addColours|bundles\.addToCart|bundles\.addAll/ }));

    const items = store.getState().cart.items;
    expect(items.find((i) => i.productId === '100-0')?.quantity).toBe(2);
    expect(items.find((i) => i.productId === '50')?.quantity).toBe(2);
    expect(items.find((i) => i.productId === '61')).toBeTruthy();
    expect(items.find((i) => i.productId === '300')?.giftOf).toBe('7');
    expect(store.getState().cart.bundleIds).toEqual(['7']);
    expect(onClose).toHaveBeenCalled();
  });

  it('a picked shade can be lowered, typed or removed, and nothing is added when empty', async () => {
    fakeServer({ 'GET /products/100': line('100', ['6.0']), 'GET /features': ok({}) });
    const { store } = renderWithStore(<ColourDealPicker bundle={{ ...deal, familyLines: [deal.familyLines![0]] } as StoreBundle} open onClose={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: /bundles\.addColours|bundles\.addToCart|bundles\.addAll/ }));
    expect(store.getState().cart.items).toHaveLength(0);

    await userEvent.click(await screen.findByRole('button', { name: 'bundles.addShade 6.0' }));
    const box = screen.getAllByRole('spinbutton')[0];
    fireEvent.change(box, { target: { value: '5' } });
    expect(screen.getByText('5')).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: 'bundles.removeShade' })[0]);
    fireEvent.change(screen.getAllByRole('spinbutton')[0], { target: { value: '0' } });
    await waitFor(() => expect(screen.queryByText('4')).not.toBeInTheDocument());
  });

  it('a deal with one colour line given by its product, and a missing swatch dot falls back', async () => {
    fakeServer({ 'GET /products/100': line('100', ['6.0']), 'GET /features': ok({}) });
    const single = { ...deal, familyLines: undefined, familyProductId: '100', familyId: 'f1', familyName: 'Fanola Color', tiers: [{ min: 1, free: 0, gift: true }] } as unknown as StoreBundle;
    renderWithStore(<ColourDealPicker bundle={single} open onClose={vi.fn()} />);

    const swatch = await screen.findByRole('button', { name: 'bundles.addShade 6.0' });
    const img = swatch.querySelector('img')!;
    expect(img.getAttribute('src')).toContain('-dot.jpg');
    fireEvent.error(img);
    expect(img.getAttribute('src')).toBe('/swatches/silk/1000.jpg');
    expect(screen.getByText('bundles.chooseGift')).toBeInTheDocument();
  });
});

describe('Deal labels', () => {
  function Labels({ tier, isColour }: { tier: Record<string, unknown>; isColour?: boolean }) {
    const reward = useTierReward();
    const count = useDealCount();
    const ctx = isColour === undefined ? undefined : dealContext({ ...deal, familyLines: isColour ? deal.familyLines : [] } as StoreBundle);
    return <p>{reward(tier as never, ctx)} / {count(4, isColour ?? true)}</p>;
  }

  it('describes each kind of step reward', () => {
    const cases: Array<[Record<string, unknown>, boolean | undefined, RegExp]> = [
      [{ min: 3, free: 2 }, true, /bundles\.freeColours:2/],
      [{ min: 3, free: 1 }, false, /bundles\.freeItems:1/],
      [{ min: 3, unit_price: 950 }, true, /bundles\.unitPrice/],
      [{ min: 3, gift: true }, true, /bundles\.freeGiftOxidant/],
      [{ min: 3, gift: true, gift_qty: 2 }, false, /bundles\.freeNamed:2× bundles\.freeGift/],
      [{ min: 3, gift_ids: ['300', '999'] }, true, /bundles\.freeNamed:Magic Brush \+ bundles\.freeGift/],
      [{ min: 3, free: 1 }, undefined, /bundles\.freeColours:1.*bundles\.colourCount:4/],
    ];
    for (const [tier, isColour, expected] of cases) {
      const { unmount } = render(<Labels tier={tier} isColour={isColour} />);
      expect(screen.getByText(expected)).toBeInTheDocument();
      unmount();
    }
    render(<Labels tier={{ min: 3 }} isColour={false} />);
    expect(screen.getByText(/bundles\.itemCount:4/)).toBeInTheDocument();
  });
});
