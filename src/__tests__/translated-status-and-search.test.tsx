import { afterEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import i18n from '@/i18n';
import { OrderStatusBadge, PaymentStatusBadge } from '@/components/StatusBadge';

// Customers read these in My orders, the search box and the shade picker.
describe('texts shown to customers are translated', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  it('order and payment status badges follow the language', async () => {
    await i18n.changeLanguage('mk');
    render(<><OrderStatusBadge status="cancelled" /><PaymentStatusBadge status="pending" /></>);
    expect(screen.getByText('Откажана')).toBeTruthy();
    expect(screen.getByText('Сè уште неплатено')).toBeTruthy();
  });

  it('Albanian badges', async () => {
    await i18n.changeLanguage('shq');
    render(<OrderStatusBadge status="shipped" />);
    expect(screen.getByText('Dërguar')).toBeTruthy();
  });

  it('search and sign-in texts exist in every language', async () => {
    for (const lng of ['mk', 'en', 'shq']) {
      for (const key of ['common.noResults', 'common.clear', 'auth.socialSignedIn', 'auth.socialFinishing']) {
        expect(i18n.exists(key, { lng }), `${lng}: ${key}`).toBe(true);
      }
    }
  });
});
