import { describe, expect, it } from 'vitest';
import { holidaySeasonYear, isHolidaySeason } from '@/shared/holiday';

describe('holiday season window', () => {
  it('is on from 1 December to 7 January', () => {
    expect(isHolidaySeason(new Date(2026, 11, 1))).toBe(true);
    expect(isHolidaySeason(new Date(2026, 11, 25))).toBe(true);
    expect(isHolidaySeason(new Date(2027, 0, 1))).toBe(true);
    expect(isHolidaySeason(new Date(2027, 0, 7, 23, 59))).toBe(true);
  });

  it('is off outside the window', () => {
    expect(isHolidaySeason(new Date(2026, 10, 30, 23, 59))).toBe(false);
    expect(isHolidaySeason(new Date(2027, 0, 8))).toBe(false);
    expect(isHolidaySeason(new Date(2027, 6, 15))).toBe(false);
  });

  it('counts January as the season that started the December before', () => {
    expect(holidaySeasonYear(new Date(2027, 0, 3))).toBe(2026);
    expect(holidaySeasonYear(new Date(2026, 11, 20))).toBe(2026);
  });
});
