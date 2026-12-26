/**
 * Redux Store Configuration
 * 
 * Centralized store setup with Redux Toolkit and RTK Query.
 * Features:
 * - Single unified baseApi instance (all endpoints share one cache)
 * - Configurable middleware for API calls
 * - Dev tools integration for debugging
 * - Typed hooks for TypeScript support
 * - Persistence ready (localStorage integration)
 */

import { configureStore, combineReducers } from '@reduxjs/toolkit';
import { setupListeners } from '@reduxjs/toolkit/query';
import { 
  persistStore, 
  persistReducer,
  FLUSH,
  REHYDRATE,
  PAUSE,
  PERSIST,
  PURGE,
  REGISTER,
} from 'redux-persist';
import { browserStorage as storage } from './browserStorage';

// Import slices from feature modules
import authReducer from '@/features/auth/slice';
import cartReducer from '@/features/cart/slice';
import uiReducer from '@/features/ui/slice';

// Canonical API instance
import { baseApi } from '@/api/baseApi';
import { createSessionCacheMiddleware } from './sessionCacheMiddleware';
import { createCartPersistConfig } from './cartPersistence';
import { logoutCleanupMiddleware } from './logoutCleanupMiddleware';
import { saveCampaign } from '@/features/messaging/campaign';
import { followAuthAcrossTabs } from './crossTabAuth';
import { followCartAcrossTabs } from './crossTabCart';

// Import feature API files so their injectEndpoints() calls execute at startup.
// The imported modules don't add new reducers; they register endpoints on baseApi.
import '@/features/auth/api';
import '@/features/products/api';
import '@/features/orders/api';
import '@/features/admin/api';
import '@/features/coupons/api';
import '@/features/stylist/api';
import '@/features/recommendations/api';
import '@/features/quickorder/api';

// Persist configuration for cart
const cartPersistConfig = createCartPersistConfig(storage);

// Persist configuration for auth
const authPersistConfig = {
  key: 'tessa_auth',
  storage,
  whitelist: ['token', 'user', 'viewAs'],
};

// Combine all reducers
const rootReducer = combineReducers({
  // Persisted reducers
  auth: persistReducer(authPersistConfig, authReducer),
  cart: persistReducer(cartPersistConfig, cartReducer),
  
  // Non-persisted reducers
  ui: uiReducer,
  
  // Single unified RTK Query API reducer (reducerPath: 'api')
  [baseApi.reducerPath]: baseApi.reducer,
});

// Configure store
export const store = configureStore({
  reducer: rootReducer,
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        // Ignore redux-persist actions
        ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER],
      },
    }).concat(createSessionCacheMiddleware(baseApi.util.resetApiState), logoutCleanupMiddleware, baseApi.middleware),
  devTools: import.meta.env.DEV,
});

// Setup listeners for RTK Query refetch on focus/reconnect
setupListeners(store.dispatch);

// Create persistor
export const persistor = persistStore(store, null, () => {
  // Lists left behind by a sign-out from before sign-out cleared them.
  if (!store.getState().auth.token) saveCampaign(null);
});

// Sign-in, sign-out, token and cart changes in another tab apply here at once.
if (typeof window !== 'undefined') {
  followAuthAcrossTabs(store.dispatch, () => store.getState().auth.token);
  followCartAcrossTabs(store.dispatch);
}

// Infer types from store
export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

// Export store instance for use outside React components
export default store;
