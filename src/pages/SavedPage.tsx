/** Saved: the products the visitor put a heart on, on this device. */
import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import ProductCard from '@/components/ProductCard';
import { PageHeading } from '@/components/storefront/DesignPrimitives';
import { useGetProductByIdQuery } from '@/features/products/api';
import { useSaved, type SavedItem } from '@/features/saved/saved';
import Seo from '@/shared/components/Seo';

function SavedProduct({ item }: { item: SavedItem }) {
  const { data, isLoading } = useGetProductByIdQuery(item.id);
  if (isLoading) return <div className="nl-product-card nl-saved-loading" aria-hidden="true" />;
  // No longer sold: nothing to show. The heart stays saved in case it comes back.
  if (!data) return null;
  return <ProductCard product={{ ...data, shadeCount: item.shadeCount, shadePreview: item.shadePreview }} />;
}

export default function SavedPage() {
  const { t } = useTranslation();
  const saved = useSaved();
  return <div className="nl-saved-page">
    <Seo title={t('saved.title')} description={t('saved.copy')} noIndex />
    <PageHeading eyebrow={t('newLook.products')} title={t('saved.title')} description={t('saved.copy')} />
    {saved.length > 0
      ? <div className="nl-product-grid">{saved.map((item) => <SavedProduct key={item.id} item={item} />)}</div>
      : <div className="nl-catalog-state"><Heart size={28} /><p>{t('saved.empty')}</p><Link className="nl-button" to="/shop">{t('product.backToShop')}</Link></div>}
  </div>;
}
