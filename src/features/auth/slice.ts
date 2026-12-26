/**
 * Auth Slice — features/auth/slice.ts
 *
 * Manages authentication state including:
 * - User data
 * - Token management
 * - Role-based access control
 *
 * Security Notes:
 * - Tokens are stored via redux-persist
 * - Server-side validation should always be the source of truth
 */

import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { User } from '@/types';
import { authApi } from '@/features/auth/api';

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  /** Admin-only: show the shop as a stylist sees it. Real permissions stay admin. */
  viewAs: AdminViewAs;
}

export type AdminViewAs = 'customer' | 'stylist';

const initialState: AuthState = {
  user: null,
  token: null,
  isAuthenticated: false,
  isLoading: false,
  error: null,
  viewAs: 'customer',
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setCredentials: (
      state,
      action: PayloadAction<{
        user: User;
        token: string;
      }>
    ) => {
      state.user = action.payload.user;
      state.token = action.payload.token;
      state.isAuthenticated = true;
      state.isLoading = false;
      state.error = null;
    },

    setUser: (state, action: PayloadAction<User>) => {
      state.user = action.payload;
    },

    setToken: (
      state,
      action: PayloadAction<string>
    ) => {
      state.token = action.payload;
    },

    setLoading: (state, action: PayloadAction<boolean>) => {
      state.isLoading = action.payload;
    },

    setError: (state, action: PayloadAction<string | null>) => {
      state.error = action.payload;
      state.isLoading = false;
    },

    clearError: (state) => {
      state.error = null;
    },

    setViewAs: (state, action: PayloadAction<AdminViewAs>) => {
      state.viewAs = action.payload;
    },

    logout: (state) => {
      state.user = null;
      state.token = null;
      state.isAuthenticated = false;
      state.isLoading = false;
      state.error = null;
      state.viewAs = 'customer';
    },
  },

  // Handle RTK Query actions
  extraReducers: (builder) => {
    // Login
    builder
      .addMatcher(authApi.endpoints.login.matchPending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addMatcher(authApi.endpoints.login.matchFulfilled, (state, action) => {
        state.user = action.payload.user;
        state.token = action.payload.token;
        state.isAuthenticated = true;
        state.isLoading = false;
        state.error = null;
      })
      .addMatcher(authApi.endpoints.login.matchRejected, (state, action) => {
        state.isLoading = false;
        state.error = action.error.message || 'Login failed';
      });

    // Register
    builder
      .addMatcher(authApi.endpoints.register.matchPending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addMatcher(authApi.endpoints.register.matchFulfilled, (state, action) => {
        state.user = action.payload.user;
        state.token = action.payload.token;
        state.isAuthenticated = true;
        state.isLoading = false;
        state.error = null;
      })
      .addMatcher(authApi.endpoints.register.matchRejected, (state, action) => {
        state.isLoading = false;
        state.error = action.error.message || 'Registration failed';
      });

    // Get current user
    builder
      // Refreshing the profile is background work: it must not put login forms or
      // route guards into a loading state while a persisted session is shown.
      .addMatcher(authApi.endpoints.getCurrentUser.matchFulfilled, (state, action) => {
        state.user = action.payload;
        state.isAuthenticated = true;
      });

    // Update profile
    builder
      .addMatcher(authApi.endpoints.updateProfile.matchFulfilled, (state, action) => {
        state.user = action.payload;
      })
      .addMatcher(authApi.endpoints.finishSocialLink.matchFulfilled, (state, action) => {
        state.user = action.payload;
      })
      .addMatcher(authApi.endpoints.unlinkSocial.matchFulfilled, (state, action) => {
        state.user = action.payload;
      });

    // Logout
    builder
      .addMatcher(authApi.endpoints.logout.matchFulfilled, (state) => {
        state.user = null;
        state.token = null;
        state.isAuthenticated = false;
        state.viewAs = 'customer';
      });
  },
});

// Export actions
export const {
  setCredentials,
  setUser,
  setToken,
  setLoading,
  setError,
  clearError,
  setViewAs,
  logout,
} = authSlice.actions;

// Selectors
export const selectUser = (state: { auth: AuthState }) => state.auth.user;
export const selectToken = (state: { auth: AuthState }) => state.auth.token;
// The persisted token is the one signal for "signed in"; isAuthenticated is not persisted.
export const selectIsAuthenticated = (state: { auth: AuthState }) => Boolean(state.auth.token);
export const selectAuthLoading = (state: { auth: AuthState }) => state.auth.isLoading;
export const selectAuthError = (state: { auth: AuthState }) => state.auth.error;
export const selectCurrentRole = (state: { auth: AuthState }) =>
  state.auth.user?.role || 'guest';

// Role helper selectors
export const selectIsAdmin = (state: { auth: AuthState }) => selectCurrentRole(state) === 'admin';
export const selectIsDistributor = (state: { auth: AuthState }) => selectCurrentRole(state) === 'distributor';
/** True when an admin has switched to the stylist view (UI only; the API still sees an admin). */
export const selectIsStylistPreview = (state: { auth: AuthState }) =>
  selectCurrentRole(state) === 'admin' && state.auth.viewAs === 'stylist';
export const selectIsStylist = (state: { auth: AuthState }) =>
  selectCurrentRole(state) === 'stylist' || selectIsStylistPreview(state);
export const selectIsProfessional = (state: { auth: AuthState }) => {
  const role = selectCurrentRole(state);
  return role === 'stylist' || role === 'distributor' || selectIsStylistPreview(state);
};

export default authSlice.reducer;
