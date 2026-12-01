/**
 * useCart Hook
 * 
 * Bridge hook that provides the same API as the old CartContext
 * but uses Redux under the hood.
 */

import { useCallback, useMemo } from 'react';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import {
  addItem,
  addGift,
  removeGifts,
  removeItem,
  updateQuantity,
  clearCart,
  applyBundle,
  removeBundle,
  declineBundle,
  selectDeclinedBundleIds,
  openDrawer,
  closeDrawer,
  toggleDrawer,
  selectCartItems,
  selectCartDrawerOpen,
  selectCartItemCount,
  selectCartBundleIds,
} from '@/features/cart/slice';
import { selectIsStylist } from '@/features/auth/slice';
import { cartPriceForRole } from '@/shared/utils/checkoutPricing';
import type { CartItem, Product } from '@/types';

/** Convert any price-like value to a safe finite number (≥ 0). */
function toSafePrice(value: string | number | null | undefined): number {
  if (value == null) return 0;
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

export function useCart() {
  const dispatch = useAppDispatch();
  
  // Selectors
  const items = useAppSelector(selectCartItems);
  const isDrawerOpen = useAppSelector(selectCartDrawerOpen);
  const itemCount = useAppSelector(selectCartItemCount);
  const bundleIds = useAppSelector(selectCartBundleIds);
  const declinedBundleIds = useAppSelector(selectDeclinedBundleIds);
  const isProfessional = useAppSelector(selectIsStylist);

  // Add item with both retail and role price snapshots so it can be repriced if the role changes
  const handleAddItem = useCallback((product: Product, quantity = 1) => {
    const retailPrice = toSafePrice(product.price);
    const rolePrice = toSafePrice(product.stylistPrice);
    const unitPrice = isProfessional ? rolePrice : retailPrice;

    if (import.meta.env.DEV && unitPrice === 0 && retailPrice === 0) {
      console.warn('[useCart] Product added with 0 price:', product.id, product.name);
    }

    dispatch(addItem({ product, quantity, unitPrice, retailPrice, rolePrice }));
  }, [dispatch, isProfessional]);

  // A picked offer's gift: one piece, added once
  const handleAddGift = useCallback((product: Product, bundleId: string) => {
    const retailPrice = toSafePrice(product.price);
    const rolePrice = toSafePrice(product.stylistPrice);
    dispatch(addGift({ product, bundleId, unitPrice: isProfessional ? rolePrice : retailPrice, retailPrice, rolePrice }));
  }, [dispatch, isProfessional]);

  const handleRemoveGifts = useCallback((bundleId: string, keep: string[] = []) => {
    dispatch(removeGifts({ bundleId, keep }));
  }, [dispatch]);

  // Remove item from cart
  const handleRemoveItem = useCallback((productId: string | number) => {
    dispatch(removeItem({ productId }));
  }, [dispatch]);

  // Update item quantity
  const handleUpdateQuantity = useCallback((productId: string | number, quantity: number) => {
    dispatch(updateQuantity({ productId, quantity }));
  }, [dispatch]);

  // Clear entire cart
  const handleClearCart = useCallback(() => {
    dispatch(clearCart());
  }, [dispatch]);

  const handleApplyBundle = useCallback((bundleId: string) => {
    dispatch(applyBundle({ bundleId }));
  }, [dispatch]);

  const handleRemoveBundle = useCallback((bundleId: string) => {
    dispatch(removeBundle({ bundleId }));
  }, [dispatch]);

  const handleDeclineBundle = useCallback((bundleId: string) => {
    dispatch(declineBundle({ bundleId }));
  }, [dispatch]);

  // Drawer controls
  const handleOpenDrawer = useCallback(() => {
    dispatch(openDrawer());
  }, [dispatch]);

  const handleCloseDrawer = useCallback(() => {
    dispatch(closeDrawer());
  }, [dispatch]);

  const handleToggleDrawer = useCallback(() => {
    dispatch(toggleDrawer());
  }, [dispatch]);

  // Price for the current role from the item's saved snapshots (not a live server quote)
  const getItemPrice = useCallback((item: CartItem): number => {
    return cartPriceForRole(item, isProfessional);
  }, [isProfessional]);

  // Get total for an item
  const getItemTotal = useCallback((item: CartItem): number => {
    return getItemPrice(item) * item.quantity;
  }, [getItemPrice]);

  // Calculate subtotal
  const subtotal = useMemo(() => {
    return items.reduce((sum, item) => sum + getItemTotal(item), 0);
  }, [items, getItemTotal]);

  // Check if item is in cart
  const isInCart = useCallback((productId: string | number): boolean => {
    return items.some(
      item => item.productId === productId
    );
  }, [items]);

  // Get cart item
  const getCartItem = useCallback((productId: string | number): CartItem | undefined => {
    return items.find(
      item => item.productId === productId
    );
  }, [items]);

  return {
    // State
    items,
    bundleIds,
    declinedBundleIds,
    isLoading: false, // Cart operations are synchronous with redux-persist
    isDrawerOpen,
    
    // Operations
    addItem: handleAddItem,
    addGift: handleAddGift,
    removeGifts: handleRemoveGifts,
    removeItem: handleRemoveItem,
    updateQuantity: handleUpdateQuantity,
    clearCart: handleClearCart,
    applyBundle: handleApplyBundle,
    removeBundle: handleRemoveBundle,
    declineBundle: handleDeclineBundle,
    
    // Drawer controls
    openDrawer: handleOpenDrawer,
    closeDrawer: handleCloseDrawer,
    toggleDrawer: handleToggleDrawer,
    
    // Calculations
    itemCount,
    subtotal,
    getItemPrice,
    getItemTotal,
    
    // Helpers
    isInCart,
    getCartItem,
  };
}

export default useCart;
