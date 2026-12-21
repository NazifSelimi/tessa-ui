import { useEffect, useState } from 'react';
import LoadingScreen from '@/components/LoadingScreen';
import { isNativeApp } from './platform';

// iPhone / Android app only: the website's animated TESSA logo plays for a moment when the app
// opens (the launch screen shows the same logo, still, on white), then fades into the shop.
const SHOW_MS = 1200;
const FADE_MS = 300;

export default function AppIntro() {
  const [phase, setPhase] = useState<'show' | 'fade' | 'gone'>(() => (isNativeApp() ? 'show' : 'gone'));

  useEffect(() => {
    if (phase === 'gone') return;
    const fade = window.setTimeout(() => setPhase('fade'), SHOW_MS);
    const gone = window.setTimeout(() => setPhase('gone'), SHOW_MS + FADE_MS);
    return () => { window.clearTimeout(fade); window.clearTimeout(gone); };
    // Runs once, on app start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (phase === 'gone') return null;
  return (
    <div
      className="app-intro"
      aria-hidden={phase === 'fade'}
      style={{ position: 'fixed', inset: 0, zIndex: 10000, background: '#fff', transition: `opacity ${FADE_MS}ms ease`, opacity: phase === 'fade' ? 0 : 1, pointerEvents: phase === 'fade' ? 'none' : 'auto' }}
    >
      <LoadingScreen />
    </div>
  );
}
