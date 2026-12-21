import { useEffect, useState } from 'react';
import LoadingScreen from '@/components/LoadingScreen';
import { isNativeApp } from './platform';

// iPhone / Android app only: when the app opens, the TESSA letters light up once (the launch
// screen shows the same logo, still, in the same place), then the shop fades in.
// One pass of the letter wave takes about 1.1 s; the intro never waits for anything else.
const SHOW_MS = 1150;
const FADE_MS = 300;

export default function AppIntro() {
  const [phase, setPhase] = useState<'show' | 'fade' | 'gone'>(() => (isNativeApp() ? 'show' : 'gone'));

  useEffect(() => {
    if (phase !== 'show') return;
    const fade = window.setTimeout(() => setPhase('fade'), SHOW_MS);
    const gone = window.setTimeout(() => setPhase('gone'), SHOW_MS + FADE_MS);
    return () => { window.clearTimeout(fade); window.clearTimeout(gone); };
    // Runs once, on app start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (phase === 'gone') return null;
  return <LoadingScreen front fading={phase === 'fade'} fadeMs={FADE_MS} />;
}
