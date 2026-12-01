import { useEffect } from 'react';
import { App, message as staticMessage } from 'antd';
import { useTranslation } from 'react-i18next';
import { useCart } from '@/hooks/useCart';
import type { CartQuote } from '@/features/orders/api';

/**
 * Gifts the customer no longer earns leave the cart: fewer colours than the
 * step needs, or the offer is not picked any more. Uses the server quote for
 * the cart as it is now, so nothing is free that was not earned.
 */
export function useOfferGiftSync(quote: Pick<CartQuote, 'colourDeals'> | undefined) {
  const { t } = useTranslation();
  const message = App.useApp().message ?? staticMessage;
  const { items, bundleIds, removeGifts } = useCart();

  useEffect(() => {
    if (!quote) return;
    const giftBundles = new Set(items.filter((item) => item.giftOf).map((item) => item.giftOf as string));
    giftBundles.forEach((bundleId) => {
      const deal = bundleIds.includes(bundleId) ? quote.colourDeals?.find((d) => String(d.bundleId) === bundleId) : undefined;
      const reached = deal?.reached;
      const keep = reached ? [...(reached.gift_ids ?? []), ...(reached.gift ? deal?.giftOptions ?? [] : [])].map(String) : [];
      const leaving = items.filter((item) => item.giftOf === bundleId && !keep.includes(String(item.productId)));
      if (!leaving.length) return;
      removeGifts(bundleId, keep);
      leaving.forEach((item) => message.info(t('cart.giftRemoved', { name: item.product.name }), 6));
    });
  }, [bundleIds, items, message, quote, removeGifts, t]);
}
