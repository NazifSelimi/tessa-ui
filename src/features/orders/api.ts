/**
 * Orders API Service (RTK Query — injected into baseApi)
 *
 * Handles all order-related API calls:
 * - Create order
 * - Get user orders
 * - Get order details
 */

import { baseApi, API_TAGS } from '@/api/baseApi';
import type { BundleTier, Order, PaymentMethod, PaginatedResponse } from '@/types';

// Request types
interface CreateOrderRequest {
  items: Array<{
    product_id: number | string;
    qty: number;
  }>;
  shipping_address: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    address: string;
    city: string;
    state?: string;
    zip: string;
  };
  payment_method: PaymentMethod;
  custom_message?: string;
  coupon_code?: string;
  bundle_ids?: string[];
  use_store_credit?: boolean;
}

// Query params
interface OrdersQueryParams {
  page?: number;
  perPage?: number;
  status?: string;
}

export interface CartQuoteRequest {
  items: Array<{ product_id: number; qty: number }>;
  bundle_ids?: string[];
  coupon_code?: string;
  use_store_credit?: boolean;
  /** Admin "view as salon": price the cart with salon prices, as the shop shows them. */
  view_as?: 'stylist';
}

/** The server's price for a cart: the same numbers checkout will charge. */
export interface CartQuote {
  /** One per cart line, priced by the server (salon price, sale, …). */
  /** giftQty: pieces of this line that are an earned gift, at 0 (lineTotal leaves them out). */
  lines?: Array<{ productId: string | number; qty: number; unitPrice: number; lineTotal: number; giftQty?: number }>;
  /** What the earned gifts are worth; not in subtotal or bundleDiscount (they are lines at 0). */
  giftDiscount?: number;
  subtotal: number;
  bundleDiscount: number;
  couponDiscount: number;
  discount: number;
  discountLimited: boolean;
  /** The discount cap set in Admin cut the discount ("Maximum discount reached", Q1). */
  discountCapped?: boolean;
  maxDiscountPercentage?: number;
  freeShippingFrom?: number;
  freeShippingAfterDiscounts?: boolean;
  appliedBundleIds: string[];
  /** Picked offers that give nothing yet; `missing` = what to add ("Add X to use Y"). */
  skippedBundles: Array<{ bundleId: string; reason: string; name?: string; missing?: Array<{ productId: string; name: string; qty: number }>; replacedBy?: string | null }>;
  /** Picked offers a later pick took the products of: the cart removes them. */
  replacedBundles?: Array<{ bundleId: string; name: string; byBundleId: string | null; byName: string | null }>;
  /** "Offer used: <name> −<saving>", one per picked offer that gives a discount. */
  offersUsed?: Array<{ bundleId: string; name: string; saving: number; regular?: number; price?: number; gifts?: number }>;
  /** Offers the cart matches that were not picked: "Use offer X and save Y?". */
  suggestedOffers?: Array<{ bundleId: string; name: string; saving: number; replaces: string[] }>;
  /** "Pick any colours" offers the cart counts towards. */
  colourDeals?: Array<{
    bundleId: string; name: string; familyName: string | null; count: number;
    reached: BundleTier | null;
    next: (BundleTier & { need: number }) | null;
    saving: number; giftProductId: string | null; giftProductIds?: string[]; giftOptions: string[]; giftMissing: boolean;
    isColour?: boolean; giftNames?: Record<string, string>;
  }>;
  couponCode: string | null;
  couponError: string | null;
  isReferralCode: boolean;
  /** A stylist's code, refused only because the buyer is not signed in. */
  couponRequiresLogin?: boolean;
  shipping: number;
  amountToFreeShipping: number;
  total: number;
  storeCreditAvailable: number;
  storeCreditUsed: number;
  totalToPay: number;
}

export const ordersApi = baseApi.injectEndpoints({
  overrideExisting: false,
  endpoints: (builder) => ({
    getOrders: builder.query<PaginatedResponse<Order>, OrdersQueryParams | void>({
      query: (params) => ({
        url: '/v1/orders',
        params: params || undefined,
      }),
      transformResponse: (response: any) => ({
        data: response.data || [],
        meta: response.meta || { current_page: 1, per_page: 10, total: 0, last_page: 1, from: 0, to: 0 },
      }),
      providesTags: [{ type: API_TAGS.Orders, id: 'LIST' }],
    }),

    getOrder: builder.query<Order, string>({
      query: (id) => ({
        url: `/v1/orders/${id}`,
      }),
      transformResponse: (response: any) => response.data,
      providesTags: (result, error, id) => [{ type: API_TAGS.Order, id }],
    }),

    createOrder: builder.mutation<Order, CreateOrderRequest>({
      query: (body) => ({
        url: '/v1/checkout',
        method: 'POST',
        body,
      }),
      transformResponse: (response: any) => response.data,
      invalidatesTags: [{ type: API_TAGS.Orders, id: 'LIST' }],
    }),

    getCartQuote: builder.query<CartQuote, CartQuoteRequest>({
      query: (body) => ({
        url: '/v1/cart/quote',
        method: 'POST',
        body,
      }),
      transformResponse: (response: any) => response.data,
    }),

    cancelOrder: builder.mutation<Order, string>({
      query: (id) => ({
        url: `/v1/orders/${id}/cancel`,
        method: 'POST',
      }),
      transformResponse: (response: any) => response.data,
      invalidatesTags: (result, error, id) => [
        { type: API_TAGS.Order, id },
        { type: API_TAGS.Orders, id: 'LIST' },
      ],
    }),
  }),
});

// Export hooks
export const {
  useGetOrdersQuery,
  useLazyGetOrdersQuery,
  useGetOrderQuery,
  useCreateOrderMutation,
  useCancelOrderMutation,
  useGetCartQuoteQuery,
} = ordersApi;
