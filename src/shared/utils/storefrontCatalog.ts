/**
 * Storefront-only catalogue display rules.
 *
 * The supplier importer gives unmatched products a fallback brand, an internal
 * review category and a shared "pending review" placeholder image. Admins need
 * to see those values, so the API still returns them; customer-facing views use
 * these helpers to hide them instead.
 */

import { translate } from '@/shared/utils/translate';
import type { Brand, Category, Product, ProductMediaAsset } from '@/types';

const INTERNAL_BRAND_NAMES = ['supplier catalogue'];
const INTERNAL_CATEGORY_NAMES = ['catalogue review'];
const PENDING_PLACEHOLDER_PATH = '/catalog-placeholders/';

const normalize = (name?: string | null) => (name ?? '').trim().toLowerCase();

export const isInternalBrandName = (name?: string | null) => INTERNAL_BRAND_NAMES.includes(normalize(name));
export const isInternalCategoryName = (name?: string | null) => INTERNAL_CATEGORY_NAMES.includes(normalize(name));
export const isPendingPlaceholderUrl = (url?: string | null) => Boolean(url && url.includes(PENDING_PLACEHOLDER_PATH));

/** Brand name to show customers, or '' when the product has no real brand. */
export function storefrontBrandName(product: Pick<Product, 'brand'>): string {
  const name = typeof product.brand === 'object' ? product.brand?.name : product.brand;
  return name && !isInternalBrandName(name) ? name : '';
}

/** Category name in the shopper's language (i18n `categoryNames`); unknown names stay as they are. */
export function categoryLabel(name: string): string {
  return name ? translate(`categoryNames.${name}`, name) : '';
}

/** Category name to show customers (translated), or '' when it is missing or internal. */
export function storefrontCategoryName(product: Pick<Product, 'category'>): string {
  const name = typeof product.category === 'object' ? product.category?.name : product.category;
  return name && !isInternalCategoryName(name) ? categoryLabel(name) : '';
}

/**
 * One entry per photo, in the API's display order. An uploaded photo is stored
 * as an original, a detail and a card copy; only the detail is kept so each
 * angle shows once. tessa.mk photos (legacy) have a single copy.
 */
export function storefrontPhotos(media?: ProductMediaAsset[] | null): ProductMediaAsset[] {
  const real = (media ?? []).filter((asset) => asset.url && !isPendingPlaceholderUrl(asset.url));
  const photos = real.filter((asset) => asset.variant === 'legacy' || asset.variant === 'detail');
  return photos.length ? photos : real.filter((asset) => asset.variant === 'original');
}

/** First real image URL, skipping the supplier "pending review" placeholder. */
export function storefrontImageUrl(product: Pick<Product, 'image' | 'images'>): string | undefined {
  const usable = [product.image, ...(product.images ?? [])].filter((url): url is string => Boolean(url) && !isPendingPlaceholderUrl(url));
  // The API puts the main photo first (admin uploads are served as web-sized WebP copies).
  return usable[0];
}

export const visibleBrands = (brands: Brand[]) => brands.filter((brand) => !isInternalBrandName(brand.name));
/** Categories worth a button: not internal, and with something this shopper can buy. `keepId` stays (it is open now). */
export const visibleCategories = (categories: Category[], keepId = '') => categories.filter((category) => !isInternalCategoryName(category.name)
  && (category.productCount !== 0 || String(category.id) === keepId));
