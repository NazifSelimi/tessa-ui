import { describe, expect, it } from 'vitest';
import { configureStore } from '@reduxjs/toolkit';
import { logoutCleanupMiddleware } from '@/store/logoutCleanupMiddleware';
import { loadCheckoutDraft, saveCheckoutDraft } from '@/features/checkout/checkoutDraft';
import { createCampaign, loadCampaign, saveCampaign } from '@/features/messaging/campaign';
import { rememberReferralCode, storedReferralCode } from '@/shared/utils/referral';

describe('signing out (#23)', () => {
  it('forgets the half-filled checkout, the referral code and the customer list', () => {
    const store = configureStore({
      reducer: (state = {}) => state,
      middleware: (getDefault) => getDefault().concat(logoutCleanupMiddleware),
    });
    saveCheckoutDraft({ values: { firstName: 'Ana', phone: '070111222' }, step: 1 });
    rememberReferralCode('ANA10');
    saveCampaign(createCampaign({
      groupLabel: 'Customers', templateKey: 'offer', language: 'auto', code: '',
      rows: [{ phone: '38970111222', name: 'Ana', type: 'customer', lastOrderAt: null, orders: 1, locale: null, userId: 1 }],
    }));
    expect(loadCampaign()).not.toBeNull();
    expect(loadCheckoutDraft()).not.toBeNull();
    expect(storedReferralCode()).toBe('ANA10');

    store.dispatch({ type: 'auth/logout' });

    expect(loadCheckoutDraft()).toBeNull();
    expect(storedReferralCode()).toBeNull();
    expect(loadCampaign()).toBeNull();
    expect(JSON.stringify(localStorage)).not.toContain('38970111222');
  });
});
