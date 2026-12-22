/**
 * Products API Service (RTK Query — injected into baseApi)
 *
 * Handles all product-related API calls:
 * - List products with filtering/pagination
 * - Get single product
 * - Categories and brands
 *
 * All Laravel responses are wrapped: { success, data, meta, message }
 * We must unwrap with transformResponse to get the actual data
 */

import { baseApi, API_TAGS } from '@/api/baseApi';
import type { Product, Category, Brand, HairProfileOption, PaginatedResponse, ProductCollection, StoreBundle } from '@/types';

// Query params for products list
export type VisibilityFilter = 'hidden' | 'limited' | 'everyone' | 'guests' | 'customers' | 'stylists';

export interface ProductsQueryParams {
  page?: number;
  perPage?: number;
  category?: string;
  brand?: string;
  collection?: string;
  /** Comma-separated category ids. */
  category_ids?: string;
  search?: string;
  featured?: boolean;
  sort?: string;
  min_price?: number;
  max_price?: number;
  in_stock?: number;
  review?: 'in_review' | 'ready';
  /** Admin work queues. */
  price_status?: 'missing';
  stock?: 'low' | 'out';
  /** Admin: who the product is shown to. */
  visibility?: VisibilityFilter;
  sortBy?: 'name' | 'price' | 'createdAt';
  sortOrder?: 'asc' | 'desc';
}

export const productsApi = baseApi.injectEndpoints({
  overrideExisting: false,
  endpoints: (builder) => ({
    getProducts: builder.query<PaginatedResponse<Product>, ProductsQueryParams | undefined>({
      query: (params) => {
        const { category, brand, perPage, ...rest } = params ?? {};
        return {
          url: '/v1/products',
          params: {
            ...rest,
            perPage,
            category_id: category,
            brand_id: brand,
          },
        };
      },
      transformResponse: (response: PaginatedResponse<Product>) => response,
      providesTags: (result) =>
        result?.data
          ? [
              ...result.data.map(({ id }) => ({
                type: API_TAGS.Product,
                id,
              })),
              { type: API_TAGS.Products, id: 'LIST' },
            ]
          : [{ type: API_TAGS.Products, id: 'LIST' }],
    }),

    /** Every product, A to Z (colour lines as one product each). Two requests today; one per category would hit the server's rate limit. */
    getAllProducts: builder.query<Product[], void>({
      queryFn: async (_arg, _api, _options, fetchPage) => {
        const products: Product[] = [];
        for (let page = 1, last = 1; page <= last; page += 1) {
          const result = await fetchPage({ url: '/v1/products', params: { page, perPage: 100, sort: 'name_asc' } });
          if (result.error) return { error: result.error };
          const response = result.data as PaginatedResponse<Product>;
          products.push(...response.data);
          last = response.meta.last_page;
        }
        return { data: products };
      },
      providesTags: [{ type: API_TAGS.Products, id: 'LIST' }],
    }),

    getFeaturedProducts: builder.query<Product[], number | void>({
      query: (limit = 8) => ({
        url: '/v1/products/featured',
        params: { limit },
      }),
      transformResponse: (response: any) => response.data || [],
      providesTags: [{ type: API_TAGS.Products, id: 'FEATURED' }],
    }),

    getProductCollections: builder.query<ProductCollection[], void>({
      query: () => '/v1/product-collections',
      transformResponse: (response: any) => response.data || [],
      providesTags: [{ type: API_TAGS.Products, id: 'COLLECTIONS' }],
    }),

    getBundles: builder.query<StoreBundle[], void>({
      query: () => '/v1/bundles',
      transformResponse: (response: any) => response.data || [],
      providesTags: [API_TAGS.Bundles],
    }),

    getCategories: builder.query<Category[], void>({
      query: () => '/v1/categories',
      transformResponse: (response: any) => response.data || [],
      providesTags: [API_TAGS.Categories],
    }),

    getBrands: builder.query<Brand[], void>({
      query: () => '/v1/brands',
      transformResponse: (response: any) => response.data || [],
      providesTags: [API_TAGS.Brands],
    }),

    getHairProfileOptions: builder.query<{ hairTypes: HairProfileOption[]; hairConcerns: HairProfileOption[] }, void>({
      query: () => '/v1/hair-profile-options',
      transformResponse: (response: any) => response.data || { hairTypes: [], hairConcerns: [] },
    }),

    getProductById: builder.query<Product, string>({
      query: (id) => `/v1/products/${id}`,
      transformResponse: (response: any) => response.data,
      providesTags: (_result, _error, id) => [{ type: API_TAGS.Product, id }],
    }),

    searchProducts: builder.query<Product[], string>({
      query: (query) => ({
        url: '/v1/products/search',
        params: { q: query },
      }),
      transformResponse: (response: any) => response.data || [],
    }),

    getRelatedProducts: builder.query<Product[], string | number>({
      query: (id) => `/v1/products/${id}/related`,
      transformResponse: (response: any) => response.data || [],
    }),
  }),
});

// Export hooks
export const {
  useGetProductsQuery,
  useGetAllProductsQuery,
  useLazyGetProductsQuery,
  useGetProductByIdQuery,
  useLazyGetProductByIdQuery,
  useGetFeaturedProductsQuery,
  useGetProductCollectionsQuery,
  useGetBundlesQuery,
  useGetCategoriesQuery,
  useGetBrandsQuery,
  useGetHairProfileOptionsQuery,
  useSearchProductsQuery,
  useLazySearchProductsQuery,
  useGetRelatedProductsQuery,
} = productsApi;
