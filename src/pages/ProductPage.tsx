/**
 * Product Detail Page
 * 
 * Displays full product information including:
 * - Image gallery
 * - Variant/size selector
 * - Price display (role-aware)
 * - Add to cart functionality
 * - Product description
 * - Related products
 */

import { useEffect, useState } from 'react';
import { cartLimit } from '@/shared/utils/stockLimit';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { 
  Row, Col, Typography, Button, Space, 
  Tag, Spin, message, Breadcrumb, Divider, Collapse,
  Alert,
} from 'antd';
import { 
  ShoppingCartOutlined, ArrowLeftOutlined,
  CheckCircleOutlined, TruckOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons';
import PriceDisplay from '@/components/PriceDisplay';
import ProductCard from '@/components/ProductCard';
import ShadePicker from '@/components/ShadePicker';
import CatalogueBook from '@/components/CatalogueBook';
import { AdminPhotoDeleteShortcut, AdminProductShortcuts } from '@/components/storefront/AdminShortcuts';
import VisibilityBadge from '@/components/storefront/VisibilityBadge';
import { useCart } from '@/hooks/useCart';
import { useLocalizedDescription } from '@/hooks/useLocalizedDescription';
import { Trans, useTranslation } from 'react-i18next';
import { useGetProductByIdQuery, useGetRelatedProductsQuery } from '@/features/products/api';
import Seo from '@/shared/components/Seo';
import { site } from '@/shared/config/site';
import { localizedPath, urlLocaleFromApp } from '@/i18n/routing';
import type { ProductMediaAsset } from '@/types';
import { isPendingPlaceholderUrl, storefrontBrandName, storefrontCategoryName, storefrontPhotos } from '@/shared/utils/storefrontCatalog';
import QuantityStepper from '@/components/QuantityStepper';

const { Title, Text, Paragraph } = Typography;

export default function ProductPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { addItem } = useCart();
  const { t, i18n } = useTranslation();
  
  const { data, currentData, isLoading: loading, isFetching } = useGetProductByIdQuery(id!, { skip: !id });
  // While switching shade, `data` is still the previous product: keep the page in place but dim it until the new one arrives.
  const product = currentData ?? data;
  const switching = !currentData && isFetching && Boolean(data);
  const { data: relatedProducts = [] } = useGetRelatedProductsQuery(product?.id as number | string, { skip: !product?.id });
  const [quantity, setQuantity] = useState(1);
  const [selectedImage, setSelectedImage] = useState(0);
  const [isZoomed, setIsZoomed] = useState(false);
  const localizedDescription = useLocalizedDescription(product ?? null);

  // Switching shade keeps this page mounted; start the new product fresh.
  useEffect(() => {
    setSelectedImage(0);
    setQuantity(1);
    setIsZoomed(false);
  }, [id]);

  // Handle add to cart
  const handleAddToCart = () => {
    if (!product) return;
    addItem(product, quantity);
    message.success({
      content: (
        <span>
          <strong>{product.name}</strong> {t('product.addedToCart')}
        </span>
      ),
      icon: <CheckCircleOutlined style={{ color: 'var(--color-success)' }} />,
    });
  };

  // Loading state
  if (loading) {
    return (
      <div className="loading-state" style={{ padding: 100 }}>
        <Spin size="large" />
      </div>
    );
  }

  // Not found state
  if (!product) {
    return (
      <div className="empty-state">
        <Seo
          title={t('product.notFound')}
          description={t('product.notFoundDescription')}
          path={`/product/${id ?? ''}`}
          noIndex
        />
        <Title level={4}>{t('product.notFound')}</Title>
        <Text type="secondary" className="empty-state__description">
          {t('product.notFoundDescription')}
        </Text>
        <Button type="primary" onClick={() => navigate('/shop')}>
          {t('product.backToShop')}
        </Button>
      </div>
    );
  }

  const inStock = product.inStock ?? (product.quantity ?? 0) > 0;
  const lowStock = (product.quantity ?? 0) > 0 && (product.quantity ?? 0) <= 5;

  // Resolve the product image URL
  const NO_IMAGE = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600"><rect width="100%" height="100%" fill="%23f5f5f5"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="%23999" font-family="sans-serif" font-size="18">No image</text></svg>';
  const photos = storefrontPhotos(product.media);
  const legacyMedia = (product.images?.length ? product.images : (product.image ? [product.image] : []))
    .filter((url) => Boolean(url) && !isPendingPlaceholderUrl(url))
    .map((url) => ({ url, alt: product.name, variant: 'legacy' } as Pick<ProductMediaAsset, 'id' | 'url' | 'alt' | 'variant'>));
  const productImages = photos.length ? photos : legacyMedia;
  const selectedAsset = productImages[selectedImage] ?? productImages[0];
  const mainImage = selectedAsset?.url ?? NO_IMAGE;
  const brandName = storefrontBrandName(product);
  const categoryName = storefrontCategoryName(product);
  const rawCategory = typeof product.category === 'object' ? product.category?.name : product.category;
  const description = (localizedDescription || `${product.name}${categoryName ? ` ${categoryName}` : ''}${brandName ? ` from ${brandName}` : ''}`)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);
  const productPrice = Number(product.sale?.price ?? product.price ?? 0);
  const canonicalPath = `/product/${product.id}`;
  const productUrl = new URL(
    localizedPath(canonicalPath, urlLocaleFromApp(i18n.resolvedLanguage ?? i18n.language)),
    `${site.url}/`,
  ).toString();

  return (
    <div>
      <Seo
        title={`${product.name}${brandName ? ` – ${brandName}` : ''}`}
        description={description}
        path={canonicalPath}
        image={productImages[0]?.url}
        type="product"
        structuredData={[
          {
            '@context': 'https://schema.org',
            '@type': 'Product',
            name: product.name,
            description,
            ...(productImages.length > 0 ? { image: productImages.map((asset) => asset.url).filter(Boolean) } : {}),
            ...(brandName ? { brand: { '@type': 'Brand', name: brandName } } : {}),
            ...(categoryName ? { category: categoryName } : {}),
            sku: String(product.id),
            offers: {
              '@type': 'Offer',
              url: productUrl,
              priceCurrency: 'MKD',
              price: productPrice.toFixed(2),
              availability: inStock
                ? 'https://schema.org/InStock'
                : 'https://schema.org/OutOfStock',
              itemCondition: 'https://schema.org/NewCondition',
              seller: { '@type': 'Organization', name: site.legalName ?? site.name },
            },
          },
          {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: t('nav.shop'), item: `${site.url}/shop` },
              ...(brandName ? [{ '@type': 'ListItem', position: 2, name: brandName }] : []),
              { '@type': 'ListItem', position: brandName ? 3 : 2, name: product.name, item: productUrl },
            ],
          },
        ]}
      />
      {/* Back Button */}
      <Button
        type="text"
        icon={<ArrowLeftOutlined />}
        onClick={() => navigate(-1)}
        className="product-back"
        style={{ marginBottom: 8, padding: '4px 0' }}
      >
        {t('product.back')}
      </Button>

      {/* Breadcrumb */}
      <Breadcrumb
        className="product-breadcrumb"
        style={{ marginBottom: 'var(--spacing-xl)' }}
        items={[
          { title: <Link to="/shop">{t('nav.shop')}</Link> },
          ...(brandName ? [{ title: brandName }] : []),
          { title: product.name },
        ]}
      />
      <AdminProductShortcuts product={product} variant="page" onDeleted={() => navigate('/shop')} />

      <div className={`product-detail${switching ? ' product-detail--switching' : ''}`} aria-busy={switching || undefined}>
        {product.inReview && (
          <p className="product-detail__review-note" role="status">{t('product.inReview')}</p>
        )}
        <VisibilityBadge product={product} className="product-detail__visibility-note" />
        {/* Product Images */}
        <div className="product-detail__gallery">
          {/* Main Image */}
          <div className="product-detail__main-image-wrap">
            <button className="product-detail__main-image" type="button" onClick={() => setIsZoomed(Boolean(selectedAsset))} aria-label={`Zoom ${product.name} image`}>
              <img
                // A new element per photo: when switching shade the browser would otherwise keep showing the previous product's photo until the new one loads.
                key={mainImage}
                src={mainImage}
                alt={selectedAsset?.alt || product.name}
                fetchPriority="high"
              />
            </button>
            {typeof selectedAsset?.id === 'number' && (
              <AdminPhotoDeleteShortcut productId={String(product.id)} imageId={selectedAsset.id} productName={product.name} onDeleted={() => setSelectedImage(0)} />
            )}
          </div>
          
          {/* Thumbnail Gallery */}
          {productImages.length > 1 && (
            <div className="product-detail__thumbnails">
              {productImages.map((asset, idx) => (
                <div
                  key={idx}
                  onClick={() => setSelectedImage(idx)}
                  className={`product-detail__thumbnail ${idx === selectedImage ? 'product-detail__thumbnail--active' : ''}`}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => e.key === 'Enter' && setSelectedImage(idx)}
                  aria-label={`View image ${idx + 1}`}
                >
                  <img
                    src={asset.url || NO_IMAGE}
                    alt={asset.alt || `${product.name} ${idx + 1}`}
                    loading="lazy"
                  />
                  {typeof asset.id === 'number' && (
                    <AdminPhotoDeleteShortcut productId={String(product.id)} imageId={asset.id} productName={product.name} className="is-small" onDeleted={() => setSelectedImage(0)} />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Product Info */}
        <div className="product-detail__info">
          {/* Brand */}
          {brandName && <Text className="product-detail__brand">
            {brandName}
          </Text>}
          
          {/* Title */}
          <Title level={1} className="product-detail__title">
            {product.name}
          </Title>
          
          {/* Tags */}
          <Space style={{ marginBottom: 'var(--spacing-lg)' }}>
            {product.featured && <Tag color="gold">Featured</Tag>}
            {categoryName && <Tag>{categoryName.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}</Tag>}
          </Space>

          <Divider style={{ margin: 'var(--spacing-lg) 0' }} />

          {product.shades && product.shades.length > 1 && (
            <ShadePicker currentId={product.id} shades={product.shades} defaultExpanded={rawCategory === 'Hair Color'}
              catalogue={product.shadeFamily?.catalogue
                ? <CatalogueBook catalogue={product.shadeFamily.catalogue} currentId={product.id} />
                : undefined}
            />
          )}

          {/* Price Display */}
          <div style={{ marginBottom: 'var(--spacing-xl)' }}>
            <Text type="secondary" style={{ display: 'block', marginBottom: 'var(--spacing-sm)' }}>
              {t('product.price')}
            </Text>
            <PriceDisplay product={product} large showSavings />
            {/* Shown on every product, in every language. */}
            <Text type="secondary" className="product-price-note" style={{ display: 'block', marginTop: 'var(--spacing-sm)', fontSize: 13 }}>
              <Trans i18nKey="product.priceNote" components={{ strong: <strong /> }} />
            </Text>
          </div>

          {/* Quantity & Add to Cart */}
          <div style={{ 
            display: 'flex', 
            gap: 'var(--spacing-md)', 
            alignItems: 'flex-end',
            marginBottom: 'var(--spacing-xl)',
            flexWrap: 'wrap',
          }}>
            <div>
              <Text type="secondary" style={{ display: 'block', marginBottom: 'var(--spacing-sm)' }}>
                {t('product.quantity')}
              </Text>
              <QuantityStepper
                size="large"
                max={cartLimit(product.quantity)}
                value={quantity}
                onChange={setQuantity}
                name={product.name}
              />
            </div>
            <div style={{ display: 'flex', gap: 'var(--spacing-sm)', flex: 1, minWidth: 0 }}>
              <Button
                type="primary"
                size="large"
                icon={<ShoppingCartOutlined />}
                disabled={!inStock}
                onClick={handleAddToCart}
                style={{ flex: 1, minWidth: 0, height: 48 }}
              >
                {inStock ? t('product.addToCart') : t('product.outOfStock')}
              </Button>
            </div>
          </div>

          {/* Stock Warning */}
          {lowStock && (
            <Alert
              message={t('product.lowStock', { count: product.quantity })}
              type="warning"
              showIcon
              style={{ marginBottom: 'var(--spacing-lg)' }}
            />
          )}

          {/* Trust Badges */}
          <div className="trust-badges" style={{ marginBottom: 'var(--spacing-xl)' }}>
            <div className="trust-badge">
              <TruckOutlined />
              <Text type="secondary" style={{ fontSize: 'var(--font-size-sm)' }}>{t('product.freeShipping')}</Text>
            </div>
            <div className="trust-badge">
              <SafetyCertificateOutlined />
              <Text type="secondary" style={{ fontSize: 'var(--font-size-sm)' }}>{t('product.authenticProducts')}</Text>
            </div>
          </div>

          <Divider />

          {product.catalogGuidance?.professionalOnly && (
            <Alert
              className="product-guidance"
              type="info"
              showIcon
              message={t('product.professionalUse')}
              description={product.catalogGuidance.compatibleWith.length > 0
                ? `${t('product.compatibleWith')}: ${product.catalogGuidance.compatibleWith.join(', ')}`
                : undefined}
            />
          )}

          {/* Description & Details */}
          <Collapse 
            defaultActiveKey={['description']}
            expandIconPosition="end"
            items={[
              {
                key: 'description',
                label: <Text strong style={{ fontSize: 16 }}>{t('product.description')}</Text>,
                children: (
                  <Paragraph style={{ whiteSpace: 'pre-line', lineHeight: 1.8 }}>
                    {localizedDescription}
                  </Paragraph>
                ),
              },
              {
                key: 'details',
                label: <Text strong style={{ fontSize: 16 }}>{t('product.productDetails')}</Text>,
                children: (
                  <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '8px 24px' }}>
                    <Text type="secondary">{t('product.brand')}</Text>
                    <Text strong>{brandName || '—'}</Text>
                    <Text type="secondary">{t('product.category')}</Text>
                    <Text strong>{categoryName || '—'}</Text>
                    <Text type="secondary">{t('product.availability')}</Text>
                    <Text strong style={{ color: inStock ? 'var(--color-success)' : 'var(--color-error)' }}>
                      {inStock ? t('product.inStock') : t('product.outOfStock')}
                    </Text>
                  </div>
                ),
              },
              {
                key: 'shipping',
                label: <Text strong style={{ fontSize: 16 }}>{t('product.shippingReturns')}</Text>,
                children: (
                  <Space direction="vertical" size={8}>
                    <Text><TruckOutlined style={{ marginRight: 8, color: 'var(--color-info)' }} />{t('product.freeStandardShipping')}</Text>
                    <Text><SafetyCertificateOutlined style={{ marginRight: 8, color: 'var(--color-info)' }} />{t('product.expressShipping')}</Text>
                    <Text><CheckCircleOutlined style={{ marginRight: 8, color: 'var(--color-success)' }} />{t('product.returnPolicy')}</Text>
                  </Space>
                ),
              },
            ]}
          />
        </div>
      </div>
      {/* Lines with a shade picker show the book inside it (Colours / PDF switch). */}
      {product.shadeFamily?.catalogue && !(product.shades && product.shades.length > 1) && (
        <CatalogueBook catalogue={product.shadeFamily.catalogue} currentId={product.id} />
      )}

      {isZoomed && selectedAsset && (
        <div className="product-image-lightbox" role="dialog" aria-modal="true" aria-label={`${product.name} enlarged image`} onClick={() => setIsZoomed(false)}>
          <button type="button" className="product-image-lightbox__close" onClick={() => setIsZoomed(false)} aria-label={t('product.closeImage')}>×</button>
          <img src={selectedAsset.url || NO_IMAGE} alt={selectedAsset.alt || product.name} onClick={(event) => event.stopPropagation()} />
        </div>
      )}

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <div style={{ marginTop: 'var(--spacing-3xl)' }}>
          <Divider />
          <Title level={4} style={{ marginBottom: 'var(--spacing-xl)' }}>{t('product.youMayAlsoLike')}</Title>
          <Row gutter={[16, 16]}>
            {relatedProducts.map(p => (
              <Col key={p.id} xs={12} sm={8} md={6}>
                <ProductCard product={p} />
              </Col>
            ))}
          </Row>
        </div>
      )}
    </div>
  );
}
