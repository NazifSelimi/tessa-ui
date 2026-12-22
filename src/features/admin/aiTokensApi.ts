/** Keys that connect an AI assistant to the shop. Website only: the phone app is built without it. */
import { baseApi, API_TAGS } from '@/api/baseApi';

export interface AiToken { id: string; name: string; lastUsedAt: string | null; createdAt: string | null }

export const aiTokensApi = baseApi.injectEndpoints({
  overrideExisting: false,
  endpoints: (builder) => ({
    getAiTokens: builder.query<{ endpoint: string; tokens: AiToken[] }, void>({
      query: () => '/v1/admin/ai-tokens',
      transformResponse: (response: any) => response.data,
      providesTags: [API_TAGS.AiTokens],
    }),
    createAiToken: builder.mutation<{ id: string; token: string; endpoint: string; expiresAt: string | null }, { name: string }>({
      query: (body) => ({ url: '/v1/admin/ai-tokens', method: 'POST', body }),
      transformResponse: (response: any) => response.data,
      invalidatesTags: [API_TAGS.AiTokens],
    }),
    revokeAiToken: builder.mutation<void, string>({
      query: (id) => ({ url: `/v1/admin/ai-tokens/${id}`, method: 'DELETE' }),
      invalidatesTags: [API_TAGS.AiTokens],
    }),
  }),
});

export const { useGetAiTokensQuery, useCreateAiTokenMutation, useRevokeAiTokenMutation } = aiTokensApi;
