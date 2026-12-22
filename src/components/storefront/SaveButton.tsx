import { Heart } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toggleSaved, useSaved } from '@/features/saved/saved';
import type { Product } from '@/types';

/** The heart on product cards and on the product page. */
export default function SaveButton({ product, name = product.name, className = '' }: { product: Product; name?: string; className?: string }) {
  const { t } = useTranslation();
  const saved = useSaved().some((item) => item.id === String(product.id));
  return <button type="button" className={`nl-save${saved ? ' is-saved' : ''}${className ? ` ${className}` : ''}`} aria-pressed={saved} aria-label={t('saved.save', { name })} onClick={() => toggleSaved(product)}>
    <Heart size={19} />
  </button>;
}
