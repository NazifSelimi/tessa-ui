import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { Button, Empty, Tag, Typography } from 'antd';
import { ArrowRightOutlined } from '@ant-design/icons';
import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import ProductCard from '@/components/ProductCard';
import { AdminProductShortcuts } from '@/components/storefront/AdminShortcuts';
import { CatalogState, ProductImage, SectionHeading } from '@/components/storefront/DesignPrimitives';
import { useAuth } from '@/hooks/useAuth';
import { useGetCategoriesQuery, useGetProductCollectionsQuery, useGetProductsQuery } from '@/features/products/api';
import { formatPrice } from '@/shared/utils/formatPrice';
import {
  buildStorefrontCollectionDirectory,
  localizeCollection,
  localizeRoutineRoleCopy,
  isStorefrontCollectionSlug,
  type StorefrontCollectionDirectoryItem,
  type StorefrontCollectionSlug,
} from '@/shared/config/storefrontCollections';
import { storefrontCategoryName, storefrontImageUrl } from '@/shared/utils/storefrontCatalog';
import type { Product } from '@/types';
import Seo from '@/shared/components/Seo';
import { site } from '@/shared/config/site';
import { isNativeApp } from '@/shared/native/platform';

const { Title, Paragraph, Text } = Typography;
const MAX_COLLECTION_PRODUCTS = 120;

// Same free-licence photos as the home page's "Your hair, your way" tiles.
const HERO_PHOTOS: Partial<Record<StorefrontCollectionSlug, string>> = {
  repair: '/home/concern-dry.webp',
  'blonde-and-tone': '/home/concern-blonde.webp',
  curls: '/home/concern-curls.webp',
  'smooth-and-anti-frizz': '/home/concern-smooth.webp',
};

interface RoutineGroup {
  role: string;
  products: Product[];
}

function groupProductsByRole(products: Product[], roles: string[]): { grouped: RoutineGroup[]; remaining: Product[] } {
  const assigned = new Set<string>();
  const grouped = roles
    .map((role) => {
      const matching = products.filter((product) => {
        const isMatch = product.catalogGuidance?.consumerRoutineRole === role;
        if (isMatch) {
          assigned.add(String(product.id));
        }
        return isMatch;
      });

      return { role, products: matching };
    })
    .filter((group) => group.products.length > 0);

  const remaining = products.filter((product) => !assigned.has(String(product.id)));

  return { grouped, remaining };
}

function productBrand(product: Product): string {
  return typeof product.brand === 'object' ? product.brand?.name ?? '' : product.brand ?? '';
}

function productCategory(product: Product): string {
  return typeof product.category === 'object' ? product.category?.name ?? '' : product.category ?? '';
}

function productCompatibleSystems(product: Product): string[] {
  return product.catalogGuidance?.professionalGuidance?.compatibleSystems
    ?? product.catalogGuidance?.compatibleWith
    ?? [];
}

function productGuidanceNotes(product: Product): string[] {
  return product.catalogGuidance?.professionalGuidance?.notes ?? [];
}

/** Products a shopper can buy and see come first; the catalogue order is kept otherwise. */
function readyFirst(products: Product[]): Product[] {
  const rank = (product: Product) => {
    const inStock = typeof product.inStock === 'boolean' ? product.inStock : (product.quantity ?? 0) > 0;
    return (inStock ? 0 : 2) + (storefrontImageUrl(product) ? 0 : 1);
  };
  return [...products].sort((a, b) => rank(a) - rank(b));
}

function resolveCollection(
  slug: string | undefined,
  directory: StorefrontCollectionDirectoryItem[],
): StorefrontCollectionDirectoryItem | undefined {
  if (!slug || !isStorefrontCollectionSlug(slug)) {
    return undefined;
  }

  return directory.find((item) => item.slug === slug);
}

export default function CollectionPage() {
  const { slug } = useParams();
  const { isAdmin, isStylist } = useAuth();
  const { data: collectionsData = [] } = useGetProductCollectionsQuery();
  const directory = useMemo(
    () => buildStorefrontCollectionDirectory(collectionsData),
    [collectionsData],
  );
  const { t } = useTranslation();
  const baseCollection = resolveCollection(slug, directory);
  const collection = useMemo(() => (baseCollection ? localizeCollection(baseCollection, t) : baseCollection), [baseCollection, t]);
  const [pickedCategory, setPickedCategory] = useState('');
  const { data: productsData, isLoading, error: productsError, refetch: refetchProducts } = useGetProductsQuery(
    collection
      ? {
          collection: collection.slug,
          perPage: MAX_COLLECTION_PRODUCTS,
          sort: 'name_asc',
        }
      : undefined,
    {
      skip: !collection,
    },
  );

  // Collections with no mapped products yet fall back to their supported categories,
  // so shoppers never land on an empty page.
  const { data: categories = [], isLoading: categoriesLoading, error: categoriesError, refetch: refetchCategories } = useGetCategoriesQuery(undefined, { skip: !collection });
  const fallbackCategoryIds = useMemo(() => {
    const wanted = new Set((collection?.supportedCategoryNames ?? []).map((name) => name.toLowerCase()));
    return categories
      .filter((category) => wanted.has(String(category.name).toLowerCase()))
      .map((category) => category.id)
      .join(',');
  }, [categories, collection?.supportedCategoryNames]);
  const collectionIsEmpty = !isLoading && !productsError && (productsData?.data?.length ?? 0) === 0;
  const { data: fallbackData, isLoading: fallbackLoading, error: fallbackError, refetch: refetchFallback } = useGetProductsQuery(
    { category_ids: fallbackCategoryIds, perPage: MAX_COLLECTION_PRODUCTS, sort: 'name_asc' },
    { skip: !collection || !collectionIsEmpty || !fallbackCategoryIds },
  );

  // A failed fallback is an error to retry, not a collection that is "coming soon".
  const error = productsError || (collectionIsEmpty ? categoriesError || fallbackError : undefined);
  const refetch = () => { if (productsError) void refetchProducts(); else if (categoriesError) void refetchCategories(); else void refetchFallback(); };

  const products = useMemo(
    () => ((productsData?.data?.length ?? 0) > 0 ? productsData?.data ?? [] : fallbackData?.data ?? []),
    [productsData, fallbackData],
  );
  const productsLoading = isLoading || (collectionIsEmpty && (categoriesLoading || fallbackLoading));
  const consumerProducts = useMemo(
    () => products.filter((product) => !product.catalogGuidance?.professionalOnly),
    [products],
  );
  const technicalProducts = useMemo(
    () => products.filter((product) => product.catalogGuidance?.professionalOnly),
    [products],
  );
  // Salon accounts and admins also see professional-only products in the list.
  const isProfessional = isStylist || isAdmin;
  const visibleProducts = useMemo(
    () => readyFirst(isProfessional ? products : consumerProducts),
    [isProfessional, products, consumerProducts],
  );
  const categoryNames = useMemo(
    () => [...new Set(visibleProducts.map(storefrontCategoryName).filter(Boolean))],
    [visibleProducts],
  );
  // A category picked on another collection only counts if this one has it too.
  const category = categoryNames.includes(pickedCategory) ? pickedCategory : '';
  const groupedProducts = useMemo(
    () => groupProductsByRole(
      category ? visibleProducts.filter((product) => storefrontCategoryName(product) === category) : visibleProducts,
      collection?.routineRoles ?? [],
    ),
    [category, collection?.routineRoles, visibleProducts],
  );
  const pairingProducts = technicalProducts.filter((product) => {
    return productCompatibleSystems(product).length > 0 || productGuidanceNotes(product).length > 0;
  });
  const showPairings = isProfessional && pairingProducts.length > 0;

  if (!collection) {
    return (
      <div className="nl-care">
        <Seo
          title={t('collectionPage.notFound')}
          description={t('collectionPage.notFoundText')}
          path={`/collections/${slug ?? ''}`}
          noIndex
        />
        <div>
          <Empty
            description={t('collectionPage.notFoundText')}
            image={Empty.PRESENTED_IMAGE_SIMPLE}
          >
            <Link to="/shop">
              <Button type="primary">{t('collectionPage.backToShop')}</Button>
            </Link>
          </Empty>
        </div>
      </div>
    );
  }

  const heroPhoto = HERO_PHOTOS[collection.slug];
  const heroProduct = visibleProducts.find((product) => storefrontImageUrl(product));

  return (
    <div className="nl-care">
      <Seo
        title={collection.title}
        description={collection.description}
        path={`/collections/${collection.slug}`}
        image={consumerProducts[0]?.image}
        structuredData={[
          {
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            name: collection.title,
            description: collection.description,
            url: `${site.url}/collections/${collection.slug}`,
          },
          {
            '@context': 'https://schema.org',
            '@type': 'ItemList',
            name: collection.title,
            itemListElement: consumerProducts.slice(0, 24).map((product, index) => ({
              '@type': 'ListItem',
              position: index + 1,
              url: `${site.url}/product/${product.id}`,
              name: product.name,
            })),
          },
        ]}
      />
      {!isNativeApp() && (
        <Link to="/shop" className="nl-care-back"><ArrowLeft size={16} />{t('collectionPage.backToShop')}</Link>
      )}

      <section className={`nl-care-hero${heroPhoto ? ' has-photo' : ''}`}>
        {heroPhoto
          ? <div className="nl-care-hero__art"><img src={heroPhoto} alt="" fetchPriority="high" decoding="async" /></div>
          : heroProduct && <div className="nl-care-hero__art"><ProductImage product={heroProduct} priority /></div>}
        <div className="nl-care-hero__copy">
          <span className="nl-eyebrow">{collection.heroEyebrow}</span>
          <h1>{collection.heroTitle}</h1>
          <p>{collection.heroBody}</p>
          <Link className="nl-button nl-button-dark" to="/hair-survey">
            {t('collectionPage.findRoutine')}<ArrowUpRight size={18} />
          </Link>
        </div>
      </section>

      <section className="nl-section nl-care-products">
        <SectionHeading title={collection.title} to="/shop" action={t('newLook.viewAll')} />

        {error ? (
          <CatalogState error={error} retry={refetch} />
        ) : productsLoading ? (
          <div className="nl-product-grid" role="status" aria-label={t('common.loading')}>
            {Array.from({ length: 4 }).map((_, index) => <span key={index} className="nl-care-skeleton" />)}
          </div>
        ) : visibleProducts.length === 0 ? (
          <div className="nl-care-empty">
            <h3>{products.length > 0 ? t('collectionPage.salonOnly') : t('collectionPage.comingSoon')}</h3>
            <div className="nl-button-row">
              {products.length > 0 && <Link className="nl-button" to="/for-professionals">{t('collectionPage.openBusiness')}</Link>}
              <Link className="nl-button nl-button-secondary" to="/shop">{t('collectionPage.browseShop')}</Link>
            </div>
          </div>
        ) : (
          <>
            {categoryNames.length > 1 && (
              <div className="nl-filter-pills" role="group" aria-label={t('newLook.categories')}>
                <button type="button" aria-pressed={!category} onClick={() => setPickedCategory('')}>{t('newLook.all')}</button>
                {categoryNames.map((name) => (
                  <button key={name} type="button" aria-pressed={category === name} onClick={() => setPickedCategory(name)}>{name}</button>
                ))}
              </div>
            )}

            {groupedProducts.grouped.map((group, index) => {
              const roleCopy = localizeRoutineRoleCopy(group.role, collection.slug, t);
              return (
                <div key={group.role} className="nl-care-step">
                  <div className="nl-care-step__head">
                    <span aria-hidden="true">{index + 1}</span>
                    <div><h3>{roleCopy.label}</h3><p>{roleCopy.intro}</p></div>
                  </div>
                  <div className="nl-product-grid">
                    {group.products.map((product) => <ProductCard key={product.id} product={product} />)}
                  </div>
                </div>
              );
            })}

            {groupedProducts.remaining.length > 0 && (
              <div className="nl-care-step">
                {groupedProducts.grouped.length > 0 && (
                  <div className="nl-care-step__head"><div><h3>{t('collectionPage.moreInCollection')}</h3></div></div>
                )}
                <div className="nl-product-grid">
                  {groupedProducts.remaining.map((product) => <ProductCard key={product.id} product={product} />)}
                </div>
              </div>
            )}
          </>
        )}
      </section>

        {showPairings && (
        <section className="collection-section">
          <div className="collection-section__head">
            <span className="collection-section__eyebrow">{t('collectionPage.safePairing')}</span>
            <Title level={2}>{t('collectionPage.verifiedPairings')}</Title>
            <Paragraph>
              {t('collectionPage.pairingHint')}
            </Paragraph>
          </div>

            <div className="pairing-grid">
              {pairingProducts.map((product) => (
                <article key={product.id} className="pairing-card">
                  <div className="pairing-card__top">
                    {product.image ? (
                      <div className="pairing-card__thumb">
                        <img src={product.image} alt={product.name} loading="lazy" />
                      </div>
                    ) : (
                      <div className="pairing-card__thumb pairing-card__thumb--placeholder">
                        {t('collectionPage.technicalProduct')}
                      </div>
                    )}

                    <div className="pairing-card__copy">
                      <div className="pairing-card__meta">
                        <span>{productBrand(product)}</span>
                        <span>{productCategory(product)}</span>
                      </div>
                      <h3>{product.name}</h3>
                      <Text strong>{formatPrice(product.stylistPrice ?? product.price)}</Text>
                    </div>
                  </div>

                  <div className="pairing-card__group">
                    <Text strong>{t('collectionPage.pairOnlyWith')}</Text>
                    <div className="pairing-card__tags">
                      {productCompatibleSystems(product).map((system) => (
                        <Tag key={system}>{system}</Tag>
                      ))}
                    </div>
                  </div>

                  {productGuidanceNotes(product).length > 0 && (
                    <ul className="pairing-card__notes">
                      {productGuidanceNotes(product).map((note) => (
                        <li key={note}>{note}</li>
                      ))}
                    </ul>
                  )}

                  <Link to={`/product/${product.id}`} className="pairing-card__link">
                    {t('collectionPage.viewTechnical')} <ArrowRightOutlined />
                  </Link>
                  <AdminProductShortcuts product={product} />
                </article>
              ))}
            </div>
        </section>
        )}
    </div>
  );
}
