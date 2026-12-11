import { describe, expect, it } from 'vitest';
import { offersEndLabel } from '@/components/BundleDealRail';

const now = new Date('2026-12-11T12:00:00Z');

describe('offersEndLabel', () => {
  it('shows the earliest future end date in Skopje time', () => {
    const label = offersEndLabel([{ endsAt: '2027-01-11T22:59:59Z' }, { endsAt: '2027-02-01T10:00:00Z' }, { endsAt: null }], 'en', now);
    expect(label).toBe('11 January');
  });
  it('ignores offers that already ended and gives null without dates', () => {
    expect(offersEndLabel([{ endsAt: '2026-12-02T23:59:59Z' }, { endsAt: null }], 'mk', now)).toBeNull();
  });
  it('writes the month in Macedonian', () => {
    expect(offersEndLabel([{ endsAt: '2027-01-11T22:59:59Z' }], 'mk', now)).toMatch(/11.*јануари/);
  });
});
