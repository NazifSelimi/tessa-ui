import { baseApi } from '@/api/baseApi';

export type ActivityUserType = 'admin' | 'stylist' | 'customer';

export interface ActivityRow {
  id: number;
  at: string;
  action: string;
  user: { id: number; name: string; email: string | null; phone: string | null; type: ActivityUserType } | null;
  visitorId: string | null;
  subject: { type: 'product' | 'order' | 'invitation'; id: number; label: string | null } | null;
  meta: Record<string, any> | null;
  ip: string | null;
  device: string | null;
}

export interface ActivityFilters {
  user_id?: number;
  visitor_id?: string;
  action?: string;
  who?: string;
  from?: string;
  to?: string;
  q?: string;
  page?: number;
  per_page?: number;
}

export interface ActivityPage {
  data: ActivityRow[];
  meta: { total: number; page: number; perPage: number; lastPage: number; actions: Record<string, number> };
}

const activityApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getActivity: builder.query<ActivityPage, ActivityFilters>({
      query: (params) => ({ url: '/v1/admin/activity', params }),
      transformResponse: (response: any) => ({
        data: response.data ?? [],
        meta: { total: 0, page: 1, perPage: 50, lastPage: 1, ...(response.meta ?? {}), actions: response.meta?.actions ?? {} },
      }),
      keepUnusedDataFor: 30,
    }),
  }),
});

export const { useGetActivityQuery, useLazyGetActivityQuery } = activityApi;
