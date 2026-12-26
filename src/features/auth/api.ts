/**
 * Auth API Service (RTK Query — injected into baseApi)
 *
 * Handles all authentication-related API calls:
 * - Login/Register
 * - Logout
 * - Profile management
 * - Password reset
 */

import { baseApi, API_TAGS } from '@/api/baseApi';
import type { User } from '@/types';

// Response types
interface LoginResponse {
  user: User;
  token: string;
}

interface RegisterResponse {
  user: User;
  token: string;
}

// Request types
interface LoginRequest {
  identifier: string;
  password: string;
}

interface RegisterRequest {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  postcode: string;
  password: string;
}

interface UpdateProfileRequest {
  first_name?: string;
  last_name?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  postcode?: string;
  preferred_locale?: 'en' | 'mk' | 'shq';
}

interface ChangePasswordRequest {
  currentPassword: string;
  password: string;
  passwordConfirmation: string;
}

interface ForgotPasswordRequest {
  email: string;
}

interface ResetPasswordRequest {
  token: string;
  email: string;
  password: string;
  passwordConfirmation: string;
}

export const authApi = baseApi.injectEndpoints({
  overrideExisting: false,
  endpoints: (builder) => ({
    login: builder.mutation<LoginResponse, LoginRequest>({
      query: (credentials) => ({
        url: '/v1/auth/login',
        method: 'POST',
        body: credentials,
      }),
      transformResponse: (response: any) => response.data,
      invalidatesTags: [API_TAGS.Auth],
    }),

    register: builder.mutation<RegisterResponse, RegisterRequest>({
      query: (payload) => ({
        url: '/v1/auth/register',
        method: 'POST',
        body: payload,
      }),
      transformResponse: (response: any) => response.data,
      invalidatesTags: [API_TAGS.Auth],
    }),

    logout: builder.mutation<void, void>({
      query: () => ({
        url: '/v1/auth/logout',
        method: 'POST',
      }),
      transformResponse: () => undefined,
      invalidatesTags: [API_TAGS.Auth],
    }),

    // The customer deletes their own account (App Store / Google Play rule).
    deleteAccount: builder.mutation<{ deleted: boolean }, void>({
      query: () => ({ url: '/v1/auth/account', method: 'DELETE', body: { confirm: true } }),
      transformResponse: (response: { data: { deleted: boolean } }) => response.data,
    }),

    // Last step of linking Google / Facebook: only the account that started it can finish it.
    finishSocialLink: builder.mutation<User, { provider: 'google' | 'facebook'; code: string }>({
      query: ({ provider, code }) => ({ url: `/v1/auth/social/${provider}/link/finish`, method: 'POST', body: { code } }),
      transformResponse: (response: { data: User }) => response.data,
      invalidatesTags: [API_TAGS.User],
    }),

    // Disconnect Google / Facebook / Apple from the account (App Store rule 5.1.1(v)).
    unlinkSocial: builder.mutation<User, 'google' | 'facebook' | 'apple'>({
      query: (provider) => ({ url: `/v1/auth/social/${provider}`, method: 'DELETE' }),
      transformResponse: (response: { data: User }) => response.data,
      invalidatesTags: [API_TAGS.User],
    }),

    logoutOthers: builder.mutation<{ signed_out: number }, void>({
      query: () => ({ url: '/v1/auth/logout-others', method: 'POST' }),
      transformResponse: (response: any) => response.data,
    }),

    getCurrentUser: builder.query<User, void>({
      query: () => ({
        url: '/v1/auth/me',
        method: 'GET',
      }),
      transformResponse: (response: any) => response.data,
      providesTags: [API_TAGS.User],
    }),

    updateProfile: builder.mutation<User, UpdateProfileRequest>({
      query: (payload) => ({
        url: '/v1/auth/profile',
        method: 'PUT',
        body: payload,
      }),
      transformResponse: (response: any) => response.data,
      invalidatesTags: [API_TAGS.User],
    }),

    changePassword: builder.mutation<void, ChangePasswordRequest>({
      query: (payload) => ({
        url: '/v1/auth/password',
        method: 'PUT',
        body: {
          current_password: payload.currentPassword,
          password: payload.password,
          password_confirmation: payload.passwordConfirmation,
        },
      }),
      transformResponse: () => undefined,
    }),

    forgotPassword: builder.mutation<{ message: string }, ForgotPasswordRequest>({
      query: (payload) => ({
        url: '/v1/auth/forgot-password',
        method: 'POST',
        body: payload,
      }),
      transformResponse: (response: any) => ({
        message: response.message || 'If an account exists with that email, a reset link has been sent.',
      }),
    }),

    resetPassword: builder.mutation<{ message: string }, ResetPasswordRequest>({
      query: (payload) => ({
        url: '/v1/auth/reset-password',
        method: 'POST',
        body: {
          token: payload.token,
          email: payload.email,
          password: payload.password,
          password_confirmation: payload.passwordConfirmation,
        },
      }),
      transformResponse: (response: any) => ({
        message: response.message || 'Password has been reset successfully.',
      }),
    }),
  }),
});

// Export hooks for use in components
export const {
  useLoginMutation,
  useRegisterMutation,
  useLogoutMutation,
  useLogoutOthersMutation,
  useFinishSocialLinkMutation,
  useUnlinkSocialMutation,
  useDeleteAccountMutation,
  useGetCurrentUserQuery,
  useLazyGetCurrentUserQuery,
  useUpdateProfileMutation,
  useChangePasswordMutation,
  useForgotPasswordMutation,
  useResetPasswordMutation,
} = authApi;
