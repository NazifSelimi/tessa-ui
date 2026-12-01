import { useEffect, useRef, useState } from 'react';
import { useDispatch, useStore } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { API_TAGS, baseApi } from '@/api/baseApi';
import './pull-to-refresh.css';

/**
 * Phone pull-to-refresh: at the top of the page, pull down and let go.
 * The page follows the finger with rubber-band resistance, a glass circle drops
 * from under the top bar and its ring fills; past the line it ticks (haptic) and
 * on release the shop's data is fetched again in place — cart, sign-in and
 * scroll position stay. Ends with a check mark.
 */

const THRESHOLD = 60;     // px of (damped) pull needed to refresh
const MAX_PULL = 120;      // the page never moves further than this
const REST = 56;           // where the page waits while refreshing
const MIN_SPIN_MS = 650;   // a refresh that is too quick feels like nothing happened
const MAX_WAIT_MS = 8000;

type Phase = 'idle' | 'pulling' | 'armed' | 'refreshing' | 'done';

const damp = (dy: number) => MAX_PULL * (1 - Math.exp(-dy / (MAX_PULL * 1.6)));

function somethingOpen() {
  // Drawers, modals and the bundle stories own their own gestures.
  return !!document.querySelector('.ant-drawer-open, .ant-modal-wrap:not([style*="display: none"]), .ant-image-preview-wrap, [data-ptr-block]');
}

function insideScroller(target: EventTarget | null) {
  let el = target instanceof Element ? target : null;
  while (el && el !== document.body) {
    const style = getComputedStyle(el);
    if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1 && el.scrollTop > 0) return true;
    el = el.parentElement;
  }
  return false;
}

export default function PullToRefresh({ contentId = 'page-content' }: { contentId?: string }) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const store = useStore();
  const [phase, setPhase] = useState<Phase>('idle');
  const [pull, setPull] = useState(0);
  const [top, setTop] = useState(60);
  const phaseRef = useRef<Phase>('idle');
  const gesture = useRef<{ x: number; y: number; decided: boolean; active: boolean } | null>(null);

  const setBoth = (p: Phase) => { phaseRef.current = p; setPhase(p); };

  // Move the page itself, so the pull feels physical.
  useEffect(() => {
    const content = document.getElementById(contentId);
    const footer = document.querySelector<HTMLElement>('.nl-footer');
    const offset = phase === 'refreshing' ? REST : phase === 'done' ? REST : pull;
    for (const el of [content, footer]) {
      if (!el) continue;
      el.style.transition = phase === 'pulling' || phase === 'armed' ? 'none' : 'transform .45s cubic-bezier(.2,.9,.25,1.15)';
      // No transform at rest: a transformed parent would break sticky and fixed children.
      el.style.transform = offset > 0.5 ? `translate3d(0, ${offset}px, 0)` : '';
    }
  }, [phase, pull, contentId]);

  useEffect(() => {
    if (!window.matchMedia('(pointer: coarse)').matches) return;

    const onStart = (e: TouchEvent) => {
      if (phaseRef.current === 'refreshing' || phaseRef.current === 'done') return;
      if (e.touches.length !== 1 || window.scrollY > 0 || somethingOpen() || insideScroller(e.target)) { gesture.current = null; return; }
      const bar = document.querySelector('.nl-topbar');
      setTop(bar ? Math.round(bar.getBoundingClientRect().bottom) : 60);
      gesture.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, decided: false, active: false };
    };

    const onMove = (e: TouchEvent) => {
      const g = gesture.current;
      if (!g) return;
      const dx = e.touches[0].clientX - g.x;
      const dy = e.touches[0].clientY - g.y;
      if (!g.decided) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        g.decided = true;
        // Sideways swipes (carousels, shade rails) and upward scrolls are not ours.
        g.active = dy > 0 && Math.abs(dy) > Math.abs(dx) * 1.2 && window.scrollY <= 0;
        if (!g.active) { gesture.current = null; return; }
      }
      if (e.cancelable) e.preventDefault(); // stop the browser's bounce / own reload
      const d = damp(Math.max(0, dy));
      setPull(d);
      const next: Phase = d >= THRESHOLD ? 'armed' : 'pulling';
      if (next !== phaseRef.current) {
        if (next === 'armed') navigator.vibrate?.(8);
        setBoth(next);
      }
    };

    const onEnd = () => {
      const g = gesture.current;
      gesture.current = null;
      if (!g?.active) return;
      if (phaseRef.current === 'armed') void refresh();
      else { setPull(0); setBoth('idle'); }
    };

    const refresh = async () => {
      setBoth('refreshing');
      const started = Date.now();
      dispatch(baseApi.util.invalidateTags(Object.values(API_TAGS)));
      // Wait for the refetches the page started to settle.
      await new Promise(r => setTimeout(r, 120));
      while (Date.now() - started < MAX_WAIT_MS) {
        const queries = (store.getState() as { api?: { queries?: Record<string, { status?: string } | undefined> } }).api?.queries ?? {};
        if (!Object.values(queries).some(q => q?.status === 'pending')) break;
        await new Promise(r => setTimeout(r, 100));
      }
      const left = MIN_SPIN_MS - (Date.now() - started);
      if (left > 0) await new Promise(r => setTimeout(r, left));
      window.dispatchEvent(new CustomEvent('tessa:refreshed'));
      setBoth('done');
      await new Promise(r => setTimeout(r, 520));
      setPull(0);
      setBoth('idle');
    };

    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend', onEnd, { passive: true });
    document.addEventListener('touchcancel', onEnd, { passive: true });
    document.documentElement.classList.add('ptr-enabled');
    return () => {
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onEnd);
      document.removeEventListener('touchcancel', onEnd);
      document.documentElement.classList.remove('ptr-enabled');
    };
  }, [dispatch, store]);

  const progress = Math.min(1, pull / THRESHOLD);
  const shown = phase !== 'idle';
  const y = phase === 'refreshing' || phase === 'done' ? REST * 0.5 : pull * 0.5;
  const R = 11;
  const C = 2 * Math.PI * R;
  const label = phase === 'armed' ? t('pullRefresh.release') : phase === 'refreshing' ? t('pullRefresh.refreshing') : phase === 'done' ? t('pullRefresh.updated') : t('pullRefresh.pull');

  return <div
    className={`ptr-bubble ptr-${phase}`}
    style={{ top, opacity: shown ? Math.min(1, progress * 1.6) || 1 : 0, transform: `translate3d(-50%, ${y - 20}px, 0) scale(${shown ? 0.6 + 0.4 * progress : 0.6})` }}
    role="status"
    aria-live="polite"
    aria-label={shown ? label : undefined}
  >
    <svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true" style={{ transform: phase === 'refreshing' || phase === 'done' ? undefined : `rotate(${progress * 270 - 90}deg)` }}>
      <circle className="ptr-track" cx="16" cy="16" r={R} />
      <circle className="ptr-arc" cx="16" cy="16" r={R} strokeDasharray={C} strokeDashoffset={phase === 'refreshing' ? C * 0.72 : C * (1 - progress * 0.85)} />
      <path className="ptr-check" d="M10.5 16.5l3.6 3.6 7.4-8" />
    </svg>
  </div>;
}
