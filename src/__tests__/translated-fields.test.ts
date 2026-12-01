import { describe, expect, it } from 'vitest';
import { fallbackText, translationsFormValue } from '@/features/admin/TranslatedFields';

describe('admin text in MK, SQ and EN', () => {
  it('uses English for the plain text, else the first written language', () => {
    expect(fallbackText({ mk: { title: 'Наслов' }, en: { title: 'Title' } }, 'title')).toBe('Title');
    expect(fallbackText({ mk: { title: 'Наслов' }, en: { title: '  ' } }, 'title')).toBe('Наслов');
    expect(fallbackText({}, 'title')).toBeNull();
  });

  it('opens text written before translations in the English tab', () => {
    expect(translationsFormValue(null, { name: 'Deal', description: null })).toEqual({ en: { name: 'Deal' } });
    expect(translationsFormValue({ mk: { name: 'Попуст' } }, { name: 'Deal' })).toEqual({ mk: { name: 'Попуст' } });
  });
});
