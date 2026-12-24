import { useEffect, useRef } from 'react';
import { Card, Spin, Typography, message } from 'antd';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAppDispatch } from '@/app/hooks';
import { useFinishSocialLinkMutation } from '@/features/auth/api';
import { setCredentials } from '@/features/auth/slice';
import { takeSocialStart } from '@/features/auth/social';
import { safeContinuePath } from '@/i18n/routing';
import type { User } from '@/types';
import { isProfileComplete } from '@/features/auth/profile';
import { extractErrorMessage } from '@/shared/utils/error';

const { Paragraph, Title } = Typography;

function decodeUserPayload(value: string): User | null {
  try {
    const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
    return JSON.parse(window.atob(padded)) as User;
  } catch {
    return null;
  }
}

function parseHashParams(hash: string): URLSearchParams {
  return new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
}

function mergeParams(): URLSearchParams {
  const merged = new URLSearchParams(window.location.search);
  const hashParams = parseHashParams(window.location.hash);

  hashParams.forEach((value, key) => {
    merged.set(key, value);
  });

  return merged;
}

export default function SocialAuthCallbackPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const hasProcessedRef = useRef(false);
  const { t } = useTranslation();
  const [finishSocialLink] = useFinishSocialLinkMutation();

  useEffect(() => {
    if (location.pathname !== '/auth/social/callback') {
      return;
    }

    if (hasProcessedRef.current) {
      return;
    }

    const params = mergeParams();
    const error = params.get('error');
    const token = params.get('token');
    const encodedUser = params.get('user');
    const redirect = safeContinuePath(params.get('redirect'));
    const accountType = params.get('account_type') === 'stylist' ? 'stylist' : 'customer';

    if (error) {
      hasProcessedRef.current = true;
      message.error(error);
      navigate('/login', { replace: true });
      return;
    }

    const linkCode = params.get('link_code');
    if (linkCode) {
      hasProcessedRef.current = true;
      const provider = params.get('provider') === 'facebook' ? 'facebook' : 'google';
      finishSocialLink({ provider, code: linkCode }).unwrap().then(
        () => { message.success(t('auth.socialLinked')); },
        (linkError: unknown) => { message.error(extractErrorMessage(linkError)); },
      ).finally(() => navigate(redirect, { replace: true }));
      return;
    }

    // Not started here: a link someone sent, or a sign-in left open too long.
    if (token && !takeSocialStart(params.get('nonce'))) {
      hasProcessedRef.current = true;
      message.error(t('auth.socialNotStartedHere'));
      navigate('/login', { replace: true });
      return;
    }

    if (!token || !encodedUser) {
      hasProcessedRef.current = true;
      message.error(t('auth.socialFailed'));
      navigate('/login', { replace: true });
      return;
    }

    const user = decodeUserPayload(encodedUser);

    if (!user) {
      hasProcessedRef.current = true;
      message.error(t('auth.socialUnreadable'));
      navigate('/login', { replace: true });
      return;
    }

    hasProcessedRef.current = true;
    dispatch(setCredentials({ user, token }));
    message.success(t('auth.socialSignedIn'));
    navigate(
      isProfileComplete(user)
        ? redirect
        : `/complete-profile?continue=${encodeURIComponent(redirect)}&account_type=${encodeURIComponent(accountType)}`,
      { replace: true }
    );
  }, [dispatch, finishSocialLink, location.pathname, navigate, t]);

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'linear-gradient(135deg, #f5f7fa 0%, #e4e8ec 100%)',
      padding: '24px',
    }}>
      <Card
        style={{
          width: '100%',
          maxWidth: 420,
          boxShadow: '0 8px 24px rgba(0,0,0,0.08)',
          borderRadius: 12,
          textAlign: 'center',
        }}
        styles={{ body: { padding: 32 } }}
      >
        <Spin size="large" />
        <Title level={4} style={{ marginTop: 24, marginBottom: 8 }}>
          {t('auth.socialFinishing')}
        </Title>
        <Paragraph type="secondary" style={{ marginBottom: 0 }}>
          {t('auth.socialConnecting')}
        </Paragraph>
      </Card>
    </div>
  );
}
