import { describe, expect, it } from 'vitest';
import cartReducer, { addItem, updateQuantity } from '@/features/cart/slice';
import { cartLimit } from '@/shared/utils/stockLimit';
import type { Product } from '@/types';

describe('cart quantity limit (#11, owner rule Q4)', () => {
  it('has no 50-piece limit: "50" in stock means "50 or more"', () => {
    const product = { id: '7', name: 'Developer', price: 300, quantity: 50 } as unknown as Product;
    let state = cartReducer(undefined, addItem({ product, quantity: 1, unitPrice: 300, retailPrice: 300, rolePrice: 0 }));
    state = cartReducer(state, updateQuantity({ productId: '7', quantity: 60 }));
    expect(state.items[0].quantity).toBe(60);
  });

  it('still stops at the real stock when fewer than 50 are left', () => {
    const product = { id: '8', name: 'Mask', price: 300, quantity: 7 } as unknown as Product;
    let state = cartReducer(undefined, addItem({ product, quantity: 1, unitPrice: 300, retailPrice: 300, rolePrice: 0 }));
    state = cartReducer(state, updateQuantity({ productId: '8', quantity: 9 }));
    expect(state.items[0].quantity).toBe(7);
  });

  it('adding the same product again stops at the real stock', () => {
    const product = { id: '9', name: 'Toner', price: 300, quantity: 3 } as unknown as Product;
    let state = cartReducer(undefined, addItem({ product, quantity: 2, unitPrice: 300, retailPrice: 300, rolePrice: 0 }));
    state = cartReducer(state, addItem({ product, quantity: 2, unitPrice: 300, retailPrice: 300, rolePrice: 0 }));
    expect(state.items[0].quantity).toBe(3);
  });

  it('an offer product with unknown stock is not limited by the offer amount', () => {
    const product = { id: '10', name: 'Shampoo', price: 300, quantity: undefined } as unknown as Product;
    let state = cartReducer(undefined, addItem({ product, quantity: 2, unitPrice: 300, retailPrice: 300, rolePrice: 0 }));
    state = cartReducer(state, updateQuantity({ productId: '10', quantity: 5 }));
    expect(state.items[0].quantity).toBe(5);
  });

  it('gives the quantity pickers a real maximum', () => {
    expect(cartLimit(7)).toBe(7);
    expect(cartLimit(50)).toBe(999);
    expect(cartLimit(undefined)).toBe(999);
  });
});
