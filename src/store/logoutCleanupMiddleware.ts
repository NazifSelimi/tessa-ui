import type { Middleware } from '@reduxjs/toolkit';
import { clearCheckoutDraft } from '@/features/checkout/checkoutDraft';
import { saveCampaign } from '@/features/messaging/campaign';
import { clearHairProfile } from '@/shared/utils/hairProfile';
import { forgetReferralCode } from '@/shared/utils/referral';
import { forgetPushDevice } from '@/shared/native/push';

/**
 * Personal data kept outside the store goes when the person signs out: the quiz
 * answers, the half-filled checkout (name, phone, address), a stylist's
 * referral code and an admin's list of customers to message, so the next person on this browser does not get them (#23).
 */
export const logoutCleanupMiddleware: Middleware = (api) => (next) => (action) => {
  if ((action as { type?: string }).type === 'auth/logout') {
    // Mobile app: stop notifications for this account on this phone (token still known here).
    forgetPushDevice((api.getState() as { auth?: { token?: string | null } }).auth?.token);
    clearHairProfile();
    clearCheckoutDraft();
    forgetReferralCode();
    // Admin "Send to a list": customers' names and phone numbers.
    saveCampaign(null);
  }
  return next(action);
};
