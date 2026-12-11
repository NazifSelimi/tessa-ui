import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Gift, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { holidaySeasonYear } from '@/shared/holiday';
import './holiday.css';

const ribbonKey = () => `tessa-holiday-ribbon-${holidaySeasonYear()}`;

function wasDismissed(): boolean {
  try { return window.localStorage.getItem(ribbonKey()) === 'closed'; } catch { return false; }
}

/** Slim greeting above the top bar. Closing it hides it until next season. */
export function HolidayRibbon({ offersTo = '/shop' }: { offersTo?: string }) {
  const { t } = useTranslation();
  const [closed, setClosed] = useState(wasDismissed);
  if (closed) return null;
  const close = () => {
    try { window.localStorage.setItem(ribbonKey(), 'closed'); } catch { /* private mode */ }
    setClosed(true);
  };
  return <div className="nl-holiday-ribbon" role="region" aria-label={t('holiday.greeting')}>
    <span className="nl-holiday-ribbon__twinkle" aria-hidden="true">✦</span>
    <Link to={offersTo} className="nl-holiday-ribbon__text">
      <Gift size={15} aria-hidden="true" />
      <strong>{t('holiday.greeting')}</strong>
      <span className="nl-holiday-ribbon__sub">{t('holiday.subline')}</span>
    </Link>
    <span className="nl-holiday-ribbon__twinkle" aria-hidden="true">✦</span>
    <button type="button" className="nl-holiday-ribbon__close" onClick={close} aria-label={t('holiday.close')}><X size={15} /></button>
  </div>;
}

// Fixed positions so the snow looks the same on every render (no layout jumps).
const FLAKES = [
  [6, 0, 9, 7], [14, 3.2, 11, 10], [23, 1.4, 8, 6], [31, 5.1, 12, 9], [40, 2.3, 10, 7], [48, 6.4, 9, 5],
  [56, .8, 13, 11], [63, 4.2, 10, 7], [71, 2.9, 11, 9], [79, 5.8, 9, 6], [86, 1.1, 12, 8], [93, 3.7, 10, 10],
] as const;

/** Soft snow for the home hero picture. Hidden when the shopper asks for less motion. */
export function HolidaySnow() {
  return <div className="nl-holiday-snow" aria-hidden="true">
    {FLAKES.map(([left, delay, duration, size], i) => <span key={i} style={{ left: `${left}%`, animationDelay: `-${delay}s`, animationDuration: `${duration}s`, width: size, height: size }} />)}
  </div>;
}

/** Small tag on the home hero picture. */
export function HolidayHeroTag() {
  const { t } = useTranslation();
  return <span className="nl-holiday-tag"><Gift size={14} aria-hidden="true" />{t('holiday.heroTag')}</span>;
}
