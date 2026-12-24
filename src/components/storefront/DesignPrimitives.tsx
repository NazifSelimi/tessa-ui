import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ChevronRight, Package } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Product } from '@/types';
import { loadErrorKey } from '@/shared/utils/loadErrorKey';
import { storefrontImageUrl, storefrontPhotos } from '@/shared/utils/storefrontCatalog';

export function PageHeading({ eyebrow, title, description, action }: { eyebrow: string; title: string; description?: string; action?: ReactNode }) {
  return <div className="nl-page-heading"><div><span className="nl-eyebrow nl-page-path">TESSA / {eyebrow}</span><h1>{title}</h1>{description && <p>{description}</p>}</div>{action}</div>;
}

export function SectionHeading({ eyebrow, title, to, action }: { eyebrow?: string; title: string; to?: string; action?: string }) {
  return <div className="nl-section-heading"><div>{eyebrow && <span className="nl-eyebrow">{eyebrow}</span>}<h2>{title}</h2></div>{to && <Link to={to}>{action}<ChevronRight size={16} /></Link>}</div>;
}

export function ProductImage({ product, priority = false, hoverAngle = false }: { product: Product; priority?: boolean; hoverAngle?: boolean }) {
  const photos = storefrontPhotos(product.media);
  // On product cards a second angle, if the product has one, fades in on hover (loaded on first hover).
  const [hoverUrl, setHoverUrl] = useState<string | null>(null);
  const second = hoverAngle && photos.length > 1 ? photos[1].url : null;
  if (second) {
    return <span className="nl-product-photos" onMouseEnter={() => setHoverUrl(second)}>
      <ProductMainImage product={product} priority={priority} />
      {hoverUrl && <img className="nl-product-photo-alt" src={hoverUrl} alt="" aria-hidden="true" loading="lazy" decoding="async" />}
    </span>;
  }
  return <ProductMainImage product={product} priority={priority} />;
}

function ProductMainImage({ product, priority }: { product: Product; priority: boolean }) {
  return <img src={storefrontImageUrl(product) || '/placeholder.svg'} alt={product.name} loading={priority ? 'eager' : 'lazy'} decoding="async" fetchPriority={priority ? 'high' : undefined} onError={e => { if (!e.currentTarget.src.endsWith('/placeholder.svg')) e.currentTarget.src = '/placeholder.svg'; }} />;
}

export function CatalogState({ loading, error, retry, action }: { loading?: boolean; error?: unknown; retry?: () => void; action?: ReactNode }) {
  const { t } = useTranslation();
  return <div className="nl-catalog-state" role={error ? 'alert' : 'status'}>
    <Package size={28} /><p>{loading ? t('common.loading') : error ? t(loadErrorKey(error)) : t('newLook.noProducts')}</p>
    {Boolean(error) && retry && <button className="nl-button nl-button-secondary" onClick={retry}>{t('newLook.retry')}<ArrowUpRight size={16} /></button>}
    {!loading && !error && action}
  </div>;
}
