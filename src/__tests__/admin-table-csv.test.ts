import { describe, expect, it } from 'vitest';
import { buildCsv, csvCell, findContact, uniqueNonEmpty } from '@/components/admin/adminTableCsv';
import { fetchAllPages } from '@/components/admin/fetchAllPages';

describe('admin table CSV', () => {
  it('starts with a BOM so Excel reads Cyrillic, and quotes commas, quotes and new lines', () => {
    const csv = buildCsv([{ title: 'Име', value: (row: { name: string }) => row.name }], [{ name: 'Салон "Ана", Скопје' }]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv.slice(1)).toBe('Име\r\n"Салон ""Ана"", Скопје"\r\n');
  });

  it('turns values into plain text', () => {
    expect(csvCell(null)).toBe('');
    expect(csvCell(true)).toBe('yes');
    expect(csvCell(['a', null, 'b'])).toBe('a; b');
    expect(csvCell({ name: 'Brand' })).toBe('Brand');
  });

  it('finds phone and email on the row or one level down', () => {
    expect(findContact({ shippingAddress: { phone: '070 123 456', email: 'a@b.mk' } })).toEqual({ phone: '070 123 456', email: 'a@b.mk' });
    expect(findContact({ phone: '-', email: 'not an email' })).toEqual({});
    expect(uniqueNonEmpty(['x', ' x ', null, ''])).toEqual(['x']);
  });
});

describe('fetchAllPages', () => {
  it('stops at the total', async () => {
    const pages: number[] = [];
    const rows = await fetchAllPages(async (page, size) => {
      pages.push(page);
      return { rows: Array.from({ length: page < 3 ? size : 1 }, (_, i) => page * 100 + i), total: 2 * size + 1 };
    }, 2);
    expect(pages).toEqual([1, 2, 3]);
    expect(rows).toHaveLength(5);
  });
});
