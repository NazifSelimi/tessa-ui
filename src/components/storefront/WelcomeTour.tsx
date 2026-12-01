import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, Banknote, Check, Gift, Scissors, Sparkles, Truck } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useFeature } from '@/shared/hooks/useFeature';
import { SUPPORTED_LANGUAGES } from '@/i18n';
import { localizedPath, urlLocaleFromApp } from '@/i18n/routing';
import Logo from '../Logo';
import './welcome-tour.css';

/**
 * First visit: three story-style screens over the home page.
 * 1 language + what Tessa is, 2 shopping for me or for a salon, 3 what the hair needs.
 * Shown once to signed-out visitors who land on the home page; Skip at any time.
 */

const SEEN_KEY = 'tessa.welcome.v1';
const STEP_KEY = 'tessa.welcome.step';   // survives the reload a language change needs
const GOALS_KEY = 'tessa.hairGoals';
const AUDIENCE_KEY = 'tessa.welcome.audience'; // 'salon' makes Register start on Stylist
const TOTAL = 3;

const CONCERNS = [
  { slug: 'repair', photo: '/home/concern-dry.webp' },
  { slug: 'blonde-and-tone', photo: '/home/concern-blonde.webp' },
  { slug: 'curls', photo: '/home/concern-curls.webp' },
  { slug: 'smooth-and-anti-frizz', photo: '/home/concern-smooth.webp' },
];

const read = (s: Storage | undefined, k: string) => { try { return s?.getItem(k) ?? null; } catch { return null; } };
const write = (s: Storage | undefined, k: string, v: string | null) => { try { if (v === null) s?.removeItem(k); else s?.setItem(k, v); } catch { /* storage blocked */ } };

function shouldShow(pathname: string) {
  if (typeof window === 'undefined' || import.meta.env.MODE === 'test') return false;
  if (navigator.webdriver || /bot|crawl|spider|lighthouse|headless/i.test(navigator.userAgent)) return false;
  if (new URLSearchParams(window.location.search).has('nowelcome')) return false;
  if (read(window.sessionStorage, STEP_KEY)) return true;
  // Storage blocked: we could never remember it was seen, so never show it.
  try { window.localStorage.setItem('__tw', '1'); window.localStorage.removeItem('__tw'); } catch { return false; }
  return pathname === '/' && !read(window.localStorage, SEEN_KEY);
}

export default function WelcomeTour() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated } = useAuth();
  const quizOn = useFeature('hair_quiz');
  const [open, setOpen] = useState(() => shouldShow(location.pathname));
  const [closing, setClosing] = useState(false);
  const [step, setStep] = useState(() => Math.min(TOTAL - 1, Number(read(window.sessionStorage, STEP_KEY)) || 0));
  const [goals, setGoals] = useState<string[]>([]);
  const dialog = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const [drag, setDrag] = useState(0);

  const visible = open && !isAuthenticated;

  // Lock the page behind and put focus inside.
  useEffect(() => {
    if (!visible) return;
    write(window.sessionStorage, STEP_KEY, null);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.current?.focus();
    return () => { document.body.style.overflow = prev; };
  }, [visible]);

  const finish = (to?: string) => {
    write(window.localStorage, SEEN_KEY, new Date().toISOString());
    if (goals.length) write(window.localStorage, GOALS_KEY, JSON.stringify(goals));
    setClosing(true);
    window.setTimeout(() => { setOpen(false); if (to) navigate(to); }, 380);
  };

  const go = (next: number) => setStep(Math.max(0, Math.min(TOTAL - 1, next)));

  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
      else if (e.key === 'ArrowRight') go(step + 1);
      else if (e.key === 'ArrowLeft') go(step - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!visible) return null;

  const pickLanguage = (code: string) => {
    if (code === i18n.language) return;
    write(window.sessionStorage, STEP_KEY, '1');
    void i18n.changeLanguage(code).then(() => window.location.assign(localizedPath('/', urlLocaleFromApp(code))));
  };

  const toggleGoal = (slug: string) => setGoals(g => g.includes(slug) ? g.filter(s => s !== slug) : [...g, slug]);
  const perks = t('footer.deliveryInfo').split('·').map(s => s.trim()).filter(Boolean);
  const perkIcons = [Truck, Banknote, Gift];

  const onTouchStart = (e: React.TouchEvent) => { swipe.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; };
  const onTouchMove = (e: React.TouchEvent) => {
    if (!swipe.current) return;
    const dx = e.touches[0].clientX - swipe.current.x;
    const dy = e.touches[0].clientY - swipe.current.y;
    if (Math.abs(dx) > Math.abs(dy)) setDrag((step === 0 && dx > 0) || (step === TOTAL - 1 && dx < 0) ? dx / 4 : dx);
  };
  const onTouchEnd = () => {
    if (drag < -60) go(step + 1); else if (drag > 60) go(step - 1);
    swipe.current = null; setDrag(0);
  };

  return <div className={`tw-root${closing ? ' tw-closing' : ''}`} data-ptr-block>
    <div className="tw-backdrop" onClick={() => finish()} />
    <div
      ref={dialog}
      className={`tw-sheet tw-at-${step}`}
      role="dialog"
      aria-modal="true"
      aria-label={t('welcome.label')}
      tabIndex={-1}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
    >
      <div className="tw-top">
        <div className="tw-bars" aria-label={t('welcome.step', { n: step + 1, total: TOTAL })}>
          {Array.from({ length: TOTAL }, (_, i) => <span key={i} className={i < step ? 'is-done' : i === step ? 'is-now' : ''}><i /></span>)}
        </div>
        <div className="tw-top-row">
          {step > 0 ? <button className="tw-ghost" onClick={() => go(step - 1)} aria-label={t('welcome.back')}><ArrowLeft size={18} /></button> : <span />}
          <button className="tw-ghost tw-skip" onClick={() => finish()}>{t('welcome.skip')}</button>
        </div>
      </div>

      <div className="tw-track" style={{ transform: `translate3d(calc(${-step * 100}% + ${drag}px), 0, 0)`, transition: drag ? 'none' : undefined }}>
        {/* 1. Hello */}
        <section className="tw-slide tw-intro" aria-hidden={step !== 0}>
          <img className="tw-photo" src="/home/concern-smooth.webp" alt="" decoding="async" />
          <div className="tw-intro-body">
            <Logo variant="light" height={38} />
            <span className="tw-eyebrow">{t('welcome.introEyebrow')}</span>
            <h2>{t('welcome.introTitle')}</h2>
            <ul className="tw-perks">{perks.map((p, i) => { const Icon = perkIcons[i] ?? Check; return <li key={p}><Icon size={15} />{p}</li>; })}</ul>
            <p className="tw-lang-label">{t('welcome.chooseLanguage')}</p>
            <div className="tw-langs" role="radiogroup" aria-label={t('welcome.chooseLanguage')}>
              {SUPPORTED_LANGUAGES.map(({ code, name }) => <button key={code} role="radio" aria-checked={i18n.language === code} className={i18n.language === code ? 'is-on' : ''} onClick={() => pickLanguage(code)} tabIndex={step === 0 ? 0 : -1}>{name}</button>)}
            </div>
            <button className="tw-cta tw-cta-light" onClick={() => go(1)} tabIndex={step === 0 ? 0 : -1}>{t('welcome.continue')}<ArrowRight size={18} /></button>
          </div>
        </section>

        {/* 2. Who for */}
        <section className="tw-slide tw-who" aria-hidden={step !== 1}>
          <div className="tw-pad">
            <span className="tw-eyebrow tw-dark">{t('welcome.step', { n: 2, total: TOTAL })}</span>
            <h2>{t('welcome.whoTitle')}</h2>
            <button className="tw-choice" onClick={() => { write(window.localStorage, AUDIENCE_KEY, 'me'); go(2); }} tabIndex={step === 1 ? 0 : -1}>
              <span className="tw-choice-icon"><Sparkles size={24} /></span>
              <span><strong>{t('welcome.whoMe')}</strong><small>{t('welcome.whoMeCopy')}</small></span>
              <ArrowRight size={20} />
            </button>
            <button className="tw-choice tw-choice-pro" onClick={() => { write(window.localStorage, AUDIENCE_KEY, 'salon'); finish('/for-professionals'); }} tabIndex={step === 1 ? 0 : -1}>
              <span className="tw-choice-icon"><Scissors size={24} /></span>
              <span><strong>{t('welcome.whoSalon')}</strong><small>{t('welcome.whoSalonCopy')}</small></span>
              <ArrowRight size={20} />
            </button>
            <div className="tw-fan" aria-hidden="true">
              {['/home/concern-curls.webp', '/home/concern-blonde.webp', '/home/concern-dry.webp'].map(src => <img key={src} src={src} alt="" loading="lazy" decoding="async" />)}
            </div>
          </div>
        </section>

        {/* 3. Hair needs */}
        <section className="tw-slide tw-needs" aria-hidden={step !== 2}>
          <div className="tw-pad">
            <span className="tw-eyebrow tw-dark">{t('welcome.step', { n: 3, total: TOTAL })}</span>
            <h2>{t('welcome.needsTitle')}</h2>
            <p className="tw-hint">{t('welcome.needsHint')}</p>
            <div className="tw-grid">
              {CONCERNS.map(({ slug, photo }) => {
                const on = goals.includes(slug);
                return <button key={slug} className={`tw-tile${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => toggleGoal(slug)} tabIndex={step === 2 ? 0 : -1}>
                  <img src={photo} alt="" loading="lazy" decoding="async" />
                  <span className="tw-tile-check"><Check size={16} /></span>
                  <strong>{t(`newLook.concerns.${slug}`)}</strong>
                </button>;
              })}
            </div>
            <button className="tw-cta" disabled={!goals.length} onClick={() => finish(`/collections/${goals[0]}`)} tabIndex={step === 2 ? 0 : -1}>{t('welcome.showProducts')}<ArrowRight size={18} /></button>
            <div className="tw-links">
              {quizOn && <button onClick={() => finish('/quiz')} tabIndex={step === 2 ? 0 : -1}>{t('welcome.takeQuiz')}</button>}
              <button onClick={() => finish('/shop')} tabIndex={step === 2 ? 0 : -1}>{t('welcome.justBrowse')}</button>
            </div>
          </div>
        </section>
      </div>
    </div>
  </div>;
}
