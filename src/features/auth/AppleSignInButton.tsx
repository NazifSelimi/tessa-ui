import { useState } from 'react';
import { Button, message } from 'antd';
import { AppleFilled } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAppDispatch } from '@/app/hooks';
import { setCredentials } from '@/features/auth/slice';
import { isProfileComplete } from '@/features/auth/profile';
import { nativePlatform } from '@/shared/native/platform';
import { safeContinuePath } from '@/i18n/routing';
import type { User } from '@/types';

const API_BASE_URL = import.meta.env.VITE_API_URL as string;
const APP_BUNDLE_ID = 'mk.tessa.app';

function randomNonce(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function isCancel(error: unknown): boolean {
  const text = String((error as { message?: string; code?: string })?.message ?? error ?? '');
  // ASAuthorizationError.canceled is 1001.
  return /1001|cancel/i.test(text);
}

interface Props {
  /** Where to go after signing in. */
  redirect: string;
  accountType?: 'customer' | 'stylist';
}

/**
 * Sign in with Apple. Shown only in the iPhone app: Apple requires it there
 * because the app also offers Google sign-in.
 */
export default function AppleSignInButton(props: Props) {
  return nativePlatform() === 'ios' ? <AppleSignInButtonInner {...props} /> : null;
}

function AppleSignInButtonInner({ redirect, accountType = 'customer' }: Props) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);

  const handleClick = async () => {
    setLoading(true);
    try {
      const { SignInWithApple } = await import('@capacitor-community/apple-sign-in');
      const nonce = randomNonce();
      const { response } = await SignInWithApple.authorize({
        clientId: APP_BUNDLE_ID,
        redirectURI: '',
        scopes: 'email name',
        nonce: await sha256Hex(nonce),
      });

      const res = await fetch(`${API_BASE_URL}/v1/auth/apple`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          identity_token: response.identityToken,
          nonce,
          first_name: response.givenName ?? '',
          last_name: response.familyName ?? '',
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.data?.token) {
        throw new Error(body?.message || t('auth.appleSignInFailed'));
      }

      const user = body.data.user as User;
      dispatch(setCredentials({ user, token: body.data.token as string }));
      message.success(t('auth.welcomeBack'));

      const target = safeContinuePath(redirect);
      navigate(
        isProfileComplete(user)
          ? target
          : `/complete-profile?continue=${encodeURIComponent(target)}&account_type=${accountType}`,
        { replace: true },
      );
    } catch (error) {
      if (!isCancel(error)) {
        message.error(error instanceof Error && error.message ? error.message : t('auth.appleSignInFailed'));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button
      size="large"
      block
      loading={loading}
      icon={<AppleFilled />}
      onClick={handleClick}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#000',
        borderColor: '#000',
        color: '#fff',
      }}
    >
      {t('auth.continueWithApple')}
    </Button>
  );
}
