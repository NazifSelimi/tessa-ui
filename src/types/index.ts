/**
 * Type Definitions for Tessa Shop
 * 
 * Centralized type definitions that match the expected API responses.
 * These types should be kept in sync with the backend models.
 */

// ==================== USER & AUTH ====================

export type UserRole = 'guest' | 'user' | 'stylist' | 'distributor' | 'admin';

export interface User {
  id: string;
  email: string;
  name: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
  role: UserRole;
  preferredLocale?: 'en' | 'mk' | 'shq' | null;
  avatar?: string;
  emailVerifiedAt?: string;
  address?: string;
  city?: string;
  postcode?: string;
  createdAt: string;
  updatedAt?: string;
  /** Sign-in services linked to the account (Account page offers "Disconnect"). */
  linkedAccounts?: { google: boolean; facebook: boolean; apple: boolean };
}

// ==================== PRODUCTS ====================

export type ProductReviewReason = 'no_photo' | 'no_brand' | 'no_category';

/** Who a product can be shown to; set per product by admins. */
export type ProductAudience = 'guests' | 'customers' | 'stylists';

export interface Product {
  id: string | number;
  name: string;
  brand: string | { id: string; name: string } | null;
  brandId?: string | number;
  category: string | { id: string; name: string } | null;
  categoryId?: string | number;
  description: string;
  translations?: Record<string, string>;
  images?: string[];
  image?: string | null;
  media?: ProductMediaAsset[] | null;
  collections?: ProductCollectionMembership[];
  collectionAssignments?: ProductCollectionAssignment[];
  price?: string | number;
  compareAtPrice?: string | number | null;
  stylistPrice?: string | number;
  /** Admin-only: real purchase cost; null means the estimated cost % is used. */
  costPrice?: number | null;
  stylistOnly?: boolean;
  /** Admin-only: audiences the product is shown to; [] = hidden from everyone but admins. */
  visibleTo?: ProductAudience[];
  /** Admin-only: the product lacks a real photo, brand or category and is hidden from everyone else. */
  inReview?: boolean | null;
  reviewReasons?: ProductReviewReason[] | null;
  catalogGuidance?: {
    audience: 'consumer' | 'professional';
    professionalOnly: boolean;
    consumerRoutineRole: 'cleanse' | 'tone' | 'nourish' | 'protect' | 'repair' | 'define' | 'smooth' | null;
    compatibleWith: string[];
    professionalGuidance: {
      compatibleSystems: string[];
      verificationStatus: 'compatible_system_only';
      notes: string[];
    } | null;
  };
  inStock?: boolean;
  quantity?: number;
  /** Colour lines: this product's shade and the other shades of its line (product page only). */
  shadeCode?: string | null;
  shadeName?: string | null;
  swatch?: string | null;
  shadeSortOrder?: number | null;
  shadeFamilyId?: string | null;
  shadeFamily?: { id: string; name: string; catalogue?: ShadeCatalogue | null } | null;
  shades?: ProductShade[];
  /** Shop cards only: this card stands for a colour line with this many shades. */
  shadeCount?: number;
  shadePreview?: string[];
  featured?: boolean;
  tags?: string[];
  hairTypeIds?: number[];
  hairConcernIds?: number[];
  sale?: any;
  metaTitle?: string;
  metaDescription?: string;
  createdAt?: string;
  updatedAt?: string;
}

/** A colour line's brand catalogue (product page only): page images with clickable shade spots. */
export interface ShadeCatalogue {
  title: string;
  pages: {
    image: string;
    width: number;
    height: number;
    /** Positions are fractions of the page; productId is null when the viewer cannot buy that shade. */
    spots: { code: string; x: number; y: number; w: number; h: number; productId: string | null; name: string | null; inStock: boolean | null }[];
  }[];
}

export interface ProductShade {
  id: string;
  name: string;
  shadeCode: string | null;
  shadeName: string | null;
  swatch: string | null;
  inStock: boolean;
}

export interface ProductMediaAsset {
  /** Only sent to admins (used to delete a photo from the shop pages). */
  id?: number;
  url: string | null;
  alt: string | null;
  variant: 'legacy' | 'original' | 'card' | 'detail' | 'transparent_master';
  background: 'unknown' | 'opaque' | 'transparent';
  reviewStatus: 'legacy' | 'preserved' | 'ready' | 'needs_review';
  sortOrder: number;
  metadata?: Record<string, unknown> | null;
}

export interface ProductCollectionMembership {
  slug: string;
  name: string;
  title: string;
  mappingStatus: 'confirmed';
}

export interface ProductCollectionAssignment {
  slug: string;
  name: string;
  mappingStatus: 'confirmed' | 'uncertain';
  source?: string | null;
  notes?: string | null;
}

export interface ProductCollection {
  slug: string;
  name: string;
  title: string;
  description?: string | null;
  sortPriority: number;
  routineRoles: string[];
  supportedCategoryNames: string[];
  productCount?: number;
}

export interface HairProfileOption {
  id: number;
  name: string;
  slug?: string | null;
  /** hair types: pattern | thickness; needs: lengths | scalp | colour | style */
  group?: string;
  /** Needs only: recommended only to people who chose this need. */
  gated?: boolean;
}

export interface Category {
  id: string;
  name: string;
  /** Admin ticked "Is hair colour" (owner rule Q11): used by Restock colours. */
  isHairColour?: boolean;
  description?: string;
  image?: string;
  productCount?: number;
}

export interface Brand {
  id: string;
  name: string;
  logo?: string;
  description?: string;
  productCount?: number;
}

// ==================== CART ====================

export interface CartItem {
  productId: string | number;
  quantity: number;
  product: Product;
  /** Frozen unit price at time of add (role-aware). Immutable after set. */
  unitPrice?: number;
  /** Retail price snapshot at time of add */
  retailPrice?: number;
  /** Professional/stylist price snapshot at time of add */
  rolePrice?: number;
  /** Added as a gift of this picked offer: always 1, and it leaves the cart when the offer no longer gives it. */
  giftOf?: string;
}

// ==================== ORDERS ====================

export interface ShippingAddress {
  fullName: string;
  phone: string;
  email?: string;
  address: string;
  city: string;
  state: string;
  zipCode: string;
  country?: string;
}

export interface OrderItem {
  productId: string | number;
  productName: string;
  brandName?: string | null;
  categoryName?: string | null;
  quantity: number;
  unitPrice: number;
  total: number;
  image?: string;
}

export type OrderStatus = 
  | 'pending' 
  | 'confirmed' 
  | 'shipped' 
  | 'cancelled';

export type PaymentMethod = 'cod' | 'online' | 'bank_transfer';

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded' | 'partially_refunded';

export interface OrderStatusHistory {
  status: OrderStatus;
  timestamp: string;
  note?: string;
  updatedBy?: string;
}

export interface Order {
  id: string;
  userId: string | null;
  customerRole?: UserRole;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  shipping: number;
  tax?: number;
  /** Paid with the buyer's store credit; total is what is left to pay. */
  storeCreditUsed?: number;
  total: number;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  shippingAddress: ShippingAddress;
  billingAddress?: ShippingAddress;
  customMessage?: string;
  internalNotes?: string;
  couponCode?: string;
  /** Cancelled or trashed order: its normal coupon can be used again (owner rule Q7). */
  couponCanBeUsedAgain?: boolean;
  /** Admin order views only: the stylist whose referral code was used. */
  referral?: { stylistId: string; stylistName: string; commission: number } | null;
  trackingNumber?: string;
  estimatedDelivery?: string;
  statusHistory?: OrderStatusHistory[];
  createdAt: string;
  updatedAt: string;
  /** Admin: set when the order is in the Trash. */
  deletedAt?: string | null;
}

// ==================== STYLIST REQUESTS ====================

export type StylistRequestStatus = 'pending' | 'approved' | 'rejected';

export interface StylistRequest {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  saloonName?: string;
  saloonAddress?: string;
  saloonCity?: string;
  saloonPhone?: string;
  message?: string;
  isApproved?: boolean;
  status: StylistRequestStatus;
  rejectionReason?: string | null;
  createdAt: string;
  updatedAt?: string;
}

// ==================== DISTRIBUTOR ====================

export interface StylistCode {
  id: string;
  code: string;
  distributorId: string;
  usedBy?: string;
  usedAt?: string;
  createdAt: string;
  expiresAt?: string;
  isActive: boolean;
}

export interface DistributorStats {
  totalCodes: number;
  usedCodes: number;
  activeCodes: number;
  totalStylists: number;
  monthlySignups: number;
}

// ==================== COUPONS ====================

export type CouponType = 'percentage' | 'fixed';
export type CouponStatus = 'active' | 'inactive' | 'expired' | 'scheduled';

export interface Coupon {
  id: string;
  code: string;
  type: CouponType;
  value: number;
  minPurchase?: number;
  maxDiscount?: number;
  usageLimit?: number;
  usedCount: number;
  startDate: string;
  endDate: string;
  isActive: boolean;
  description?: string;
  createdAt?: string;
  updatedAt?: string;
  // Deprecated/optional fields for backwards compatibility
  usagePerUser?: number;
  audience?: UserRole[];
  excludedProducts?: string[];
  excludedCategories?: string[];
  validFrom?: string;
  validUntil?: string;
  status?: CouponStatus;
  eligibleRoles?: UserRole[];
  perUserLimit?: number;
}

// ==================== NOTIFICATIONS ====================

export type NotificationType = 
  | 'order_placed' 
  | 'order_shipped' 
  | 'order_delivered'
  | 'stylist_approved'
  | 'stylist_rejected'
  | 'promotion'
  | 'system';

export interface Notification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
  read: boolean;
  createdAt: string;
}

// ==================== REVIEWS ====================

export interface ProductReview {
  id: string;
  productId: string;
  userId: string;
  userName: string;
  rating: number; // 1-5
  title?: string;
  content: string;
  verified: boolean;
  helpful: number;
  images?: string[];
  createdAt: string;
}

// ==================== SETTINGS ====================

export interface ShippingZone {
  id: string;
  name: string;
  countries: string[];
  states?: string[];
  flatRate: number;
  freeShippingThreshold: number;
}

export interface StoreSettings {
  currency: string;
  currencySymbol: string;
  taxRate: number;
  shippingZones: ShippingZone[];
  orderPrefix: string;
  lowStockThreshold: number;
}

// ==================== API RESPONSES ====================

export interface PaginationMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
  from: number;
  to: number;
}

export interface PaginatedResponse<T> {
  success?: boolean;
  data: T[];
  meta: PaginationMeta;
  links?: {
    first: string;
    last: string;
    prev: string | null;
    next: string | null;
  };
}

export interface ApiError {
  message: string;
  errors?: Record<string, string[]>;
  code?: string;
}

// ==================== FORM TYPES ====================



export interface CheckoutFormData {
  shippingAddress: ShippingAddress;
  paymentMethod: PaymentMethod;
  customMessage?: string;
  couponCode?: string;
  sameAsBilling?: boolean;
}

export interface StylistApplicationFormData {
  name: string;
  email: string;
  salonName: string;
  salonAddress: string;
  salonCity: string;
  salonPhone: string;
  about?: string;
}

// ==================== DASHBOARD STATS ====================

export interface AdminTodoCounts {
  inReview: number;
  inReviewInStock: number;
  missingPrice: number;
  lowStock: number;
  outOfStock: number;
  pendingOrders: number;
  pendingStylistRequests: number;
  failedEmails: number;
}

export interface DashboardStats {
  totalRevenue: number;
  totalOrders: number;
  totalUsers: number;
  totalProducts: number;
  pendingStylistRequests: number;
  lowStockProducts: number;
  revenueThisMonth: number;
  pendingOrders: number;
  todo: AdminTodoCounts;
  recentOrders: Order[];
  ordersByStatus: Record<string, number>;
  revenueByMonth: { month: string; revenue: number }[];
  topProducts: { product: Product; sales: number }[];
}

// ==================== RECOMMENDATION PAYLOAD ====================

export interface RecommendationPayload {
  hair_type_ids: number[];
  concerns: number[];
  /** Routine steps wanted: shampoo | condition | leave_in | scalp | style. */
  steps?: string[];
  budget_range?: string; // "min-max"
}

// ==================== RECOMMENDATION RESPONSE ====================

export interface RecommendedProduct {
  id: string;
  name: string;
  description: string | null;
  price: number;
  stylistPrice: number;
  quantity: number;
  inStock: boolean;
  brandId: string;
  brand: { id: string; name: string } | null;
  categoryId: string;
  category: { id: string; name: string } | null;
  image: string | null;
  recommendationScore: number;
  /** shampoo | conditioner | mask | leave_in | scalp | style */
  quizStep?: string | null;
  /** The person's needs this product answers (hair_concerns ids). */
  matchedNeedIds?: number[];
  matchedTypeIds?: number[];
  /** Set for colour lines: the shade is chosen on the product page. */
  familyId?: string | null;
  /** Colour masks: the shades of this line to choose from. */
  shadeOptions?: { id: string; name: string }[];
  /** Set by the app: this colour mask is shown in the person's own hair colour. */
  inHairColour?: boolean;
  sale: { price: number; startDate: string; endDate: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface BundleProduct {
  id: string;
  name: string;
  price: number;
  stylistPrice?: number;
  quantity: number;
  image: string | null;
  isBonus?: boolean;
  bonusQuantity?: number;
}

export type BundlePromotionType = 'percentage' | 'fixed_price' | 'bonus_items' | 'mix_match';

/**
 * A reward step of a "pick any" offer: from `min` items, `free` cheapest items free,
 * `gift` = gift_qty units of a gift the stylist picks (oxidant), gift_ids = this step's own gifts.
 */
export interface BundleTier { min: number; free: number; percent?: number; unit_price?: number; gift: boolean; gift_qty?: number; gift_ids?: string[] }

/** all = everyone, stylist = salons only, customer = shoppers and guests only. */
export type BundleAudience = 'all' | 'stylist' | 'customer';

export interface StoreBundle {
  id: string;
  name: string;
  description: string | null;
  /** Name and description per language as the admin wrote them (mk, shq, en). */
  translations?: Partial<Record<'mk' | 'shq' | 'en', Record<string, string | null | undefined>>> | null;
  /** Picture made in Post Studio → Bundles (null until saved). */
  image?: string | null;
  /** "Pick any colours" offers (mix_match): the colour line, one of its shades, and the reward steps. Products = gift choices. */
  familyId?: string | null;
  familyName?: string | null;
  familyProductId?: string | null;
  /** Every colour line the offer counts (several for the salon colour offer). Products not marked isBonus are counted too. */
  familyLines?: Array<{ id: string; name: string; productId: string }>;
  tiers?: BundleTier[] | null;
  isDynamic: false;
  discountPercentage: number | null;
  promotionType: BundlePromotionType;
  bundlePrice: number | null;
  audience: BundleAudience;
  isActive: boolean;
  isFeatured: boolean;
  startsAt: string | null;
  endsAt: string | null;
  products: BundleProduct[];
  createdAt?: string;
  updatedAt?: string;
}

export interface StaticBundle {
  id: string;
  name: string;
  description: string;
  isDynamic: false;
  discountPercentage: number | null;
  products: BundleProduct[];
  promotionType?: BundlePromotionType;
  bundlePrice?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface DynamicBundle {
  id: null;
  name: string;
  description: string;
  isDynamic: true;
  discountPercentage: null;
  products: BundleProduct[];
  totalPrice: number;
}

export type RecommendedBundle = StaticBundle | DynamicBundle;

export interface RoutineEntry {
  step: string;
  product: RecommendedProduct;
  /** With a toner/colour mask: the regular product for the other washes. */
  companion?: RecommendedProduct | null;
}

export interface RecommendationResult {
  products: RecommendedProduct[];
  /** Best product per routine step (missing in results saved by the old quiz). */
  routine?: RoutineEntry[];
  steps?: string[];
  bundles: RecommendedBundle[];
}

// ==================== QUICK ORDER ====================

export interface QuickOrderItem {
  id: string;
  name: string;
  price: number;
  stylistPrice: number;
  stock: number;
  thumbnail: string | null;
}

export interface QuickOrderQueryParams {
  page?: number;
  perPage?: number;
  search?: string;
  colorRestock?: boolean;
}

export interface QuickOrderResponse {
  success: true;
  data: QuickOrderItem[];
  meta: PaginationMeta;
}
