import { describe, expect, it } from 'vitest';
import cartReducer, { addGift, addItem, applyBundle, removeBundle, removeGifts, updateQuantity } from '@/features/cart/slice';
import type { Product } from '@/types';

const scissors = { id: '1587', name: 'Shotlex Scissors', price: 1089, stylistPrice: 1139, quantity: 31 } as unknown as Product;
const kit = { id: '358', name: 'Fiber Fix kit', price: 5940, stylistPrice: 3790, quantity: 19 } as unknown as Product;
const gift = (product: Product) => addGift({ product, bundleId: '155', unitPrice: 1139, retailPrice: 1089, rolePrice: 1139 });

describe('salon offer gifts in the cart', () => {
  it('adds a gift once, as one piece', () => {
    let state = cartReducer(undefined, gift(scissors));
    state = cartReducer(state, gift(scissors));
    expect(state.items).toHaveLength(1);
    expect(state.items[0]).toMatchObject({ quantity: 1, giftOf: '155' });
  });

  it('keeps a gift at one piece', () => {
    let state = cartReducer(undefined, gift(scissors));
    state = cartReducer(state, updateQuantity({ productId: '1587', quantity: 5 }));
    expect(state.items[0].quantity).toBe(1);
  });

  it('does not turn a product the customer is buying into a gift', () => {
    let state = cartReducer(undefined, addItem({ product: scissors, quantity: 2, unitPrice: 1139, retailPrice: 1089, rolePrice: 1139 }));
    state = cartReducer(state, gift(scissors));
    expect(state.items).toHaveLength(1);
    expect(state.items[0].quantity).toBe(2);
    expect(state.items[0].giftOf).toBeUndefined();
  });

  it('takes out the gifts the offer no longer gives', () => {
    let state = cartReducer(undefined, gift(scissors));
    state = cartReducer(state, gift(kit));
    state = cartReducer(state, removeGifts({ bundleId: '155', keep: ['1587'] }));
    expect(state.items.map((item) => item.productId)).toEqual(['1587']);
  });

  it('takes out the gifts when the offer is removed', () => {
    let state = cartReducer(undefined, applyBundle({ bundleId: '155' }));
    state = cartReducer(state, gift(kit));
    state = cartReducer(state, removeBundle({ bundleId: '155' }));
    expect(state.items).toHaveLength(0);
    expect(state.bundleIds).toEqual([]);
  });
});
