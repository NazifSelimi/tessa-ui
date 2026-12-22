import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SaveButton from '@/components/storefront/SaveButton';
import type { Product } from '@/types';

vi.mock('react-i18next', async (original) => ({ ...(await original<typeof import('react-i18next')>()), useTranslation: () => ({ t: (_key: string, params: { name?: string } = {}) => `Save ${params.name}` }) }));
const product = { id: 5, name: 'Mask', shadeCount: 3, shadePreview: ['a.jpg'] } as unknown as Product;
const stored = () => JSON.parse(localStorage.getItem('tessa_saved') ?? '[]');

describe('Saved products', () => {
  beforeEach(() => localStorage.removeItem('tessa_saved'));
  it('the heart saves a product, shows it everywhere, and removes it again', async () => {
    render(<><SaveButton product={product} /><SaveButton product={product} /></>);
    const [first, second] = screen.getAllByRole('button', { name: 'Save Mask' });
    await userEvent.click(first);
    expect(second).toHaveAttribute('aria-pressed', 'true');
    expect(stored()).toEqual([{ id: '5', shadeCount: 3, shadePreview: ['a.jpg'] }]);
    await userEvent.click(second);
    expect(first).toHaveAttribute('aria-pressed', 'false');
    expect(stored()).toEqual([]);
  });
});
