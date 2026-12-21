import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAppSelector } from '@/app/hooks';
import { appPathFromUrl, isNativeApp } from './platform';
import { Modal } from 'antd';
import { pushChoice, pushEnabled, registerForPush, turnOffPush, turnOnPush } from './push';

/**
 * Everything that only matters inside the iPhone / Android app:
 * status bar, splash screen, Android back button, links that open the app,
 * Google/Facebook sign-in coming back, the "no internet" bar and push sign-up.
 * In a normal browser it renders nothing and does nothing.
 */
export default function NativeAppBridge() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const token = useAppSelector((state) => state.auth.token);
  const [offline, setOffline] = useState(false);
  const pathRef = useRef(location.pathname);
  useEffect(() => {
    pathRef.current = location.pathname;
  }, [location.pathname]);

  // Status bar, splash, back button, deep links, network.
  useEffect(() => {
    if (!isNativeApp()) return;
    let cancelled = false;
    const cleanups: Array<() => void> = [];

    void (async () => {
      const [{ App }, { SplashScreen }, { StatusBar, Style }, { Network }, { Browser }] = await Promise.all([
        import('@capacitor/app'),
        import('@capacitor/splash-screen'),
        import('@capacitor/status-bar'),
        import('@capacitor/network'),
        import('@capacitor/browser'),
      ]);
      if (cancelled) return;

      StatusBar.setStyle({ style: Style.Light }).catch(() => undefined);
      StatusBar.setBackgroundColor({ color: '#ffffff' }).catch(() => undefined); // Android only
      SplashScreen.hide({ fadeOutDuration: 0 }).catch(() => undefined); // index.html usually did already
      // The waving TESSA logo from index.html stays until the shop's first page is drawn and at least
      // one wave has played (about 1.2 s from start, at most 5 s), then fades into the shop.
      const boot = document.getElementById('app-boot-logo');
      if (boot) {
        await new Promise<void>((resolve) => {
          const check = () => {
            const t = performance.now();
            if ((t > 1200 && !document.getElementById('loading-screen')) || t > 5000) { resolve(); return; }
            window.setTimeout(check, 60);
          };
          check();
        });
        boot.classList.add('out');
        window.setTimeout(() => boot.remove(), 350);
      }

      const back = await App.addListener('backButton', ({ canGoBack }) => {
        if (canGoBack && pathRef.current !== '/') {
          window.history.back();
        } else {
          void App.exitApp();
        }
      });
      cleanups.push(() => void back.remove());

      const openUrl = await App.addListener('appUrlOpen', ({ url }) => {
        const path = appPathFromUrl(url);
        if (!path) return;
        if (path.startsWith('/auth/social/callback')) {
          // Sign-in finished in the in-app browser window: close it and finish here.
          Browser.close().catch(() => undefined);
        }
        navigate(path);
      });
      cleanups.push(() => void openUrl.remove());

      const status = await Network.getStatus();
      if (!cancelled) setOffline(!status.connected);
      const net = await Network.addListener('networkStatusChange', (s) => setOffline(!s.connected));
      cleanups.push(() => void net.remove());
    })();

    return () => {
      cancelled = true;
      cleanups.forEach((fn) => fn());
    };
  }, [navigate]);

  // After sign-in: re-register if the customer said yes before; ask once if they never answered.
  const [pushAnswered, setPushAnswered] = useState(false);
  const askPush = !!token && !pushAnswered && pushEnabled() && pushChoice() === null;
  useEffect(() => {
    if (!isNativeApp() || !token) return;
    void registerForPush(token, (path) => navigate(path)).catch(() => undefined);
  }, [token, navigate]);

  if (!isNativeApp()) return null;

  const pushQuestion = (
    <Modal
      open={askPush}
      title={t('app.pushAskTitle', 'Notifications from Tessa?')}
      okText={t('app.pushAskYes', 'Yes, notify me')}
      cancelText={t('app.pushAskNo', 'Not now')}
      closable={false}
      maskClosable={false}
      centered
      onOk={() => {
        setPushAnswered(true);
        if (token) void turnOnPush(token, (path) => navigate(path)).catch(() => undefined);
      }}
      onCancel={() => {
        setPushAnswered(true);
        void turnOffPush(token).catch(() => undefined);
      }}
    >
      {t('app.pushAskText', "We'll tell you when your order is on its way, and about offers and new products. You can turn this off at any time in My account.")}
    </Modal>
  );

  if (!offline) return pushQuestion;

  return (
    <>
    {pushQuestion}
    <div
      role="status"
      style={{
        position: 'fixed',
        left: 0,
        right: 0,
        top: 0,
        zIndex: 2000,
        padding: 'calc(env(safe-area-inset-top, 0px) + 8px) 16px 8px',
        background: '#8a2c2c',
        color: '#fff',
        textAlign: 'center',
        fontSize: 14,
        fontWeight: 600,
      }}
    >
      {t('app.offline', 'No internet connection. Check your connection and try again.')}
    </div>
    </>
  );
}
