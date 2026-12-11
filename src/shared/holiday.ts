/**
 * Holiday theme (greeting ribbon, snow in the home hero, festive offer cards).
 *
 * On only while BOTH hold:
 *   - today is inside the season window (1 Dec – 7 Jan, shopper's local time), and
 *   - Admin -> Features has not switched 'holiday_theme' off.
 * So it switches itself off on 8 January; an admin can end it early on /admin/features.
 * Preview outside the window: add ?holiday=on to any URL (?holiday=off to hide it);
 * the choice lasts for that browser tab.
 */
import { useFeature } from '@/shared/hooks/useFeature';

/** Inclusive window. Months are 1-12. */
export const HOLIDAY_WINDOW = { start: { month: 12, day: 1 }, end: { month: 1, day: 7 } } as const;

export function isHolidaySeason(date: Date = new Date()): boolean {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const { start, end } = HOLIDAY_WINDOW;
  return (month === start.month && day >= start.day) || (month === end.month && day <= end.day);
}

/** The year the season started in, so a dismissed ribbon comes back next December. */
export function holidaySeasonYear(date: Date = new Date()): number {
  return date.getMonth() === 0 ? date.getFullYear() - 1 : date.getFullYear();
}

const OVERRIDE_KEY = 'tessa-holiday-preview';

function previewOverride(): boolean | null {
  if (typeof window === 'undefined') return null;
  try {
    const asked = new URLSearchParams(window.location.search).get('holiday');
    if (asked === 'on' || asked === 'off') window.sessionStorage.setItem(OVERRIDE_KEY, asked);
    const stored = window.sessionStorage.getItem(OVERRIDE_KEY);
    return stored === 'on' ? true : stored === 'off' ? false : null;
  } catch {
    return null;
  }
}

export function useHolidayTheme(): boolean {
  const switchOn = useFeature('holiday_theme');
  const preview = previewOverride();
  if (preview !== null) return preview;
  return switchOn && isHolidaySeason();
}
