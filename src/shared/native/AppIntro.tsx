import { useEffect, useState } from 'react';
import LoadingScreen from '@/components/LoadingScreen';
import { isNativeApp } from './platform';

// iPhone / Android app only: the website's animated TESSA logo plays when the app opens
// (the launch screen shows the same logo, still, in the same place), then fades into the shop.
// It stays at least MIN_MS so the animation is seen, and longer only while the shop is still
// loading (its own loader would otherwise flash up right after this one), at most MAX_MS.
const MIN_MS = 1200;
const MAX_MS = 6000;
const FADE_MS = 300;

function shopStillLoading() {
  // Any loader other than this intro means the shop has not drawn its first page yet.
  return document.querySelectorAll('#loading-screen:not(.loading-screen--intro)').length > 0;
}

export default function AppIntro() {
  const [phase, setPhase] = useState<'show' | 'fade' | 'gone'>(() => (isNativeApp() ? 'show' : 'gone'));

  useEffect(() => {
    if (phase !== 'show') return;
    const started = Date.now();
    let goneTimer = 0;
    const tick = window.setInterval(() => {
      const waited = Date.now() - started;
      if (waited < MIN_MS || (shopStillLoading() && waited < MAX_MS)) return;
      window.clearInterval(tick);
      setPhase('fade');
      goneTimer = window.setTimeout(() => setPhase('gone'), FADE_MS);
    }, 100);
    return () => { window.clearInterval(tick); window.clearTimeout(goneTimer); };
    // Runs once, on app start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (phase === 'gone') return null;
  return <LoadingScreen front fading={phase === 'fade'} fadeMs={FADE_MS} />;
}
