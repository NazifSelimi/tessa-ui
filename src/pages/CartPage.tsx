/**
 * Cart Page Component
 * 
 * Displays cart items with quantity controls and checkout summary.
 * Mobile-responsive with card-based layout on small screens.
 */

import React, { useEffect, useState } from 'react';
import { cartLimit } from '@/shared/utils/stockLimit';
import { Link, useNavigate } from 'react-router-dom';
import {
  Typography,
  Button,
  Card,
  Empty,
  Input,
  Space,
  Divider,
  Row,
  Col,
  Image,
  Popconfirm,
  message,
  Tag,
} from 'antd';
import {
  DeleteOutlined,
  ShoppingOutlined,
  ArrowLeftOutlined,
  SafetyCertificateOutlined,
  TruckOutlined,
  SearchOutlined,
  GiftOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useCart } from '@/hooks/useCart';
import { formatPrice } from '@/shared/utils/formatPrice';
import ShippingProgress from '@/components/ShippingProgress';
import { shippingForSubtotal } from '@/shared/constants/shipping';
import { useShippingSettings } from '@/features/shop/shopSettingsApi';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { useGetQuickOrderProductsQuery } from '@/features/quickorder/api';
import { Check, Plus } from 'lucide-react';
import { storefrontBrandName, storefrontImageUrl } from '@/shared/utils/storefrontCatalog';
import QuantityStepper from '@/components/QuantityStepper';
import { useGetCartQuoteQuery } from '@/features/orders/api';
import { useDealCount, useTierReward } from '@/components/ColourDealPicker';
import CartOffers, { OfferPriceRows } from '@/components/CartOffers';
import { useOfferGiftSync } from '@/hooks/useOfferGiftSync';
import { isNativeApp } from '@/shared/native/platform';

const { Title, Text, Paragraph } = Typography;

const CartPage: React.FC = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { isStylist, isStylistPreview } = useAuth();
  const tierReward = useTierReward();
  const dealCount = useDealCount();
  const { items, bundleIds, addItem, updateQuantity, removeItem, clearCart, getItemPrice, getItemTotal, subtotal, itemCount } = useCart();
  // Same server pricing as checkout, so set discounts show here too (not only at checkout).
  const { currentData: quote } = useGetCartQuoteQuery(
    {
      items: items.map((item) => ({ product_id: Number(item.productId), qty: item.quantity })),
      bundle_ids: bundleIds,
      view_as: isStylistPreview ? 'stylist' : undefined,
    },
    // Always priced on the server: it also says which offers the cart matches ("Use offer X?").
    { skip: items.length === 0 },
  );
  // Gifts the cart no longer earns leave it.
  useOfferGiftSync(quote);
  // The server's line: earned gift pieces are 0 (giftQty) and left out of lineTotal.
  const quotedLine = (item: (typeof items)[number]) => quote?.lines?.find((line) => String(line.productId) === String(item.productId));
  const lineTotal = (item: (typeof items)[number]) => quotedLine(item)?.lineTotal ?? getItemTotal(item);
  const freeGifts = (item: (typeof items)[number]) => quotedLine(item)?.giftQty ?? 0;
  const [quickSearch, setQuickSearch] = useState('');
  const [quickAdded, setQuickAdded] = useState<string | null>(null);
  const debouncedQuickSearch = useDebounce(quickSearch.trim(), 250);
  const { data: quickProducts, isFetching: isSearchingQuickProducts } = useGetQuickOrderProductsQuery(
    { search: debouncedQuickSearch, perPage: 8 },
    { skip: !isStylist || debouncedQuickSearch.length < 2 },
  );

  useEffect(() => {
    if (!quickAdded) return;
    const timer = window.setTimeout(() => setQuickAdded(null), 1800);
    return () => window.clearTimeout(timer);
  }, [quickAdded]);

  const handleQuantityChange = (productId: string | number, quantity: number | null) => {
    if (quantity && quantity > 0) {
      updateQuantity(productId, quantity);
    }
  };

  const handleRemoveItem = (productId: string | number) => {
    removeItem(productId);
    message.success(t('cart.itemRemoved'));
  };

  const handleClearCart = () => {
    clearCart();
    message.success(t('cart.cartCleared'));
  };

  const handleCheckout = () => {
    navigate('/checkout');
  };

  const priced = Boolean(quote);
  const savings = priced ? Number(quote?.bundleDiscount ?? 0) : 0;
  // The server's subtotal leaves out earned gifts, so it matches the lines.
  const totals = { subtotal: priced ? Number(quote?.subtotal ?? subtotal) : subtotal, itemCount, savings };
  const shippingSettings = useShippingSettings();
  const shipping = priced
    ? Number(quote?.shipping ?? 0)
    : shippingForSubtotal(subtotal, shippingSettings.freeShippingFrom, shippingSettings.shippingCost);

  if (items.length === 0) {
    return (
      <div className="empty-state" style={{ padding: 'var(--spacing-3xl) var(--spacing-xl)' }}>
        <Empty
          image={<ShoppingOutlined style={{ fontSize: 80, color: 'var(--color-text-muted)' }} />}
          description={
            <Space direction="vertical" size={8}>
              <Title level={4} style={{ margin: 0 }}>{t('cart.yourCartIsEmpty')}</Title>
              <Paragraph type="secondary">
                {t('cart.emptyCartMessage')}
              </Paragraph>
            </Space>
          }
        >
          <Link to="/shop">
            <Button type="primary" size="large" icon={<ShoppingOutlined />}>
              {t('cart.startShopping')}
            </Button>
          </Link>
        </Empty>
      </div>
    );
  }

  // In the app the tabs replace "Continue shopping", and checkout stays in reach just above the tab bar.
  const inApp = isNativeApp();

  return (
    <div className={`cart-page${inApp ? ' cart-page--app' : ''}`}>
      {inApp && <div className="app-checkout-bar">
        <div><span>{t('checkout.total')}</span><strong>{formatPrice(totals.subtotal - totals.savings + shipping)}</strong></div>
        <Button type="primary" size="large" onClick={handleCheckout}>{t('cart.checkout')}</Button>
      </div>}
      {/* Header */}
      <div className="cart-page__header">
        {!inApp && <Link to="/shop" className="back-link">
          <ArrowLeftOutlined />
          <span>{t('cart.continueShopping')}</span>
        </Link>}
        <div className="cart-page__title-row">
          <Title level={1} style={{ margin: 0, fontSize: 30 }}>{t('cart.shoppingCart')}</Title>
          <Text type="secondary">{t('newLook.productCount', { count: itemCount })}</Text>
        </div>
      </div>

      {isStylist && <Card size="small" title={t('cart.addMoreProducts')} style={{ marginBottom: 20 }} extra={<Link to="/stylist/quick-order">{t('cart.openQuickOrder')}</Link>}>
        <Input prefix={<SearchOutlined />} allowClear value={quickSearch} onChange={(event) => setQuickSearch(event.target.value)} placeholder={t('newLook.searchPlaceholder')} />
        {debouncedQuickSearch.length >= 2 && <div style={{ marginTop: 12, display: 'grid', gap: 8 }}>
          {isSearchingQuickProducts ? <Text type="secondary">{t('cart.searchingCatalogue')}</Text> : !quickProducts?.data.length ? <Text type="secondary">{t('cart.noMatches')}</Text> : quickProducts.data.map((product) => <div key={product.id} style={{ display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'space-between', borderTop: '1px solid #f0f0f0', paddingTop: 8 }}>
            <Space><Image src={product.thumbnail || '/placeholder.svg'} preview={false} width={38} height={38} style={{ objectFit: 'contain' }} fallback="/placeholder.svg" /><span><Text strong>{product.name}</Text><br /><Text type="secondary">{formatPrice(product.stylistPrice)} · {t('cart.stockCount', { count: product.stock })}</Text></span></Space>
            <button className="nl-quick-add" disabled={product.stock < 1} aria-label={`${t('product.addToCart')}: ${product.name}`} onClick={() => {
              const existingItem = items.find((item) => String(item.productId) === product.id);
              if (existingItem) updateQuantity(product.id, existingItem.quantity + 1);
              else addItem({ id: product.id, name: product.name, brand: null, category: null, description: '', price: product.price, stylistPrice: product.stylistPrice, image: product.thumbnail, inStock: product.stock > 0, quantity: product.stock });
              setQuickAdded(product.id);
            }}>{quickAdded === product.id ? <Check size={16} /> : <Plus size={16} />}{quickAdded === product.id ? t('newLook.added') : t('newLook.add')}</button>
          </div>)}
        </div>}
      </Card>}

      <Row gutter={[24, 24]}>
        {/* Cart Items - Mobile Card Layout */}
        <Col xs={24} lg={16}>
          <Card className="cart-items-card">
            <div className="cart-items">
              {items.map((item, index) => (
                <React.Fragment key={`${item.productId}`}>
                  <div className="cart-item">
                    <Image
                      src={storefrontImageUrl(item.product) || '/placeholder.svg'}
                      alt={item.product.name}
                      width={80}
                      height={80}
                      style={{ 
                        objectFit: 'cover', 
                        borderRadius: 'var(--radius-md)',
                        flexShrink: 0,
                      }}
                      preview={false}
                      fallback="/placeholder.svg"
                    />
                    <div className="cart-item__details">
                      <div className="cart-item__info">
                        <Link to={`/product/${item.product.id}`}>
                          <Text strong className="cart-item__name">{item.product.name}</Text>
                        </Link>
                        <Text type="secondary" className="cart-item__meta">
                          {storefrontBrandName(item.product)}
                        </Text>
                        {freeGifts(item) >= item.quantity ? (
                          <Text className="cart-item__unit-price">
                            <Tag color="green" icon={<GiftOutlined />}>{t('cart.gift')}</Tag>
                            <Text delete type="secondary">{formatPrice(getItemPrice(item))}</Text> {formatPrice(0)}
                          </Text>
                        ) : (
                          <Text className="cart-item__unit-price">
                            {formatPrice(getItemPrice(item))} {t('cart.each')}
                            {freeGifts(item) > 0 && <> · <Tag color="green" icon={<GiftOutlined />}>{t('cart.giftPieces', { count: freeGifts(item) })}</Tag></>}
                          </Text>
                        )}
                      </div>
                      
                      <div className="cart-item__actions">
                        {item.giftOf ? (
                          <Text type="secondary">1 ×</Text>
                        ) : (
                          <QuantityStepper
                            max={cartLimit(item.product.quantity)}
                            value={item.quantity}
                            onChange={(val) => handleQuantityChange(item.productId, val)}
                            name={item.product.name}
                          />
                        )}
                        <Text strong className="cart-item__total">
                          {formatPrice(lineTotal(item))}
                        </Text>
                        <Popconfirm
                          title={t('cart.removeItem')}
                          description={t('cart.removeConfirm')}
                          onConfirm={() => handleRemoveItem(item.productId)}
                          okText={t('common.yes')}
                          cancelText={t('common.no')}
                        >
                          <Button
                            type="text"
                            danger
                            icon={<DeleteOutlined />}
                            aria-label={t('cart.removeFromCart', { name: item.product.name })}
                            size="small"
                          />
                        </Popconfirm>
                      </div>
                    </div>
                  </div>
                  {index < items.length - 1 && <Divider style={{ margin: 'var(--spacing-lg) 0' }} />}
                </React.Fragment>
              ))}
            </div>
            
            {/* Clear Cart */}
            <Divider />
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Popconfirm
                title={t('cart.clearCart')}
                description={t('cart.clearCartConfirm')}
                onConfirm={handleClearCart}
                okText={t('common.yes')}
                cancelText={t('common.no')}
              >
                <Button type="text" danger>
                  {t('cart.clearCart')}
                </Button>
              </Popconfirm>
            </div>
          </Card>
        </Col>

        {/* Order Summary */}
        <Col xs={24} lg={8}>
          <Card className="order-summary" style={{ position: 'sticky', top: 'calc(var(--header-height) + var(--spacing-lg))' }}>
            <Title level={5} style={{ marginBottom: 'var(--spacing-lg)' }}>{t('checkout.orderSummary')}</Title>

            {/* Free-shipping progress */}
            <div style={{ marginBottom: 'var(--spacing-lg)' }}>
              <ShippingProgress subtotal={totals.subtotal} remaining={priced ? quote?.amountToFreeShipping : undefined} />
            </div>

            {(quote?.colourDeals ?? []).map((deal) => {
              const context = { isColour: deal.isColour ?? true, giftNames: deal.giftNames ?? {} };
              return (
              <div key={deal.bundleId} className="cart-colour-deal">
                <Text strong><GiftOutlined /> {deal.name}</Text>
                <Text>{dealCount(deal.count, context.isColour)}{deal.reached ? ` · ${t('bundles.reachedNow', { reward: tierReward(deal.reached, context) })}` : ''}</Text>
                {deal.next && <Text type="secondary">{t('bundles.moreFor', { count: deal.next.need, reward: tierReward(deal.next, context) })}</Text>}
                {deal.giftMissing && <Text type="warning">{context.isColour && !deal.reached?.gift_ids?.length ? t('bundles.addGift') : t('bundles.addGiftGeneric')}</Text>}
              </div>
              );
            })}

            <CartOffers quote={quote} />

            <Space direction="vertical" size={12} style={{ width: '100%' }}>
              <OfferPriceRows quote={quote} subtotal={totals.subtotal} subtotalLabel={`${t('cart.subtotal')} (${t('newLook.productCount', { count: totals.itemCount })})`} />

              {/* With offer rows the saving is already in them. */}
              {totals.savings > 0 && !quote?.offersUsed?.length && (
                <div className="price-row">
                  <Text type="secondary">{t('cart.savings')}</Text>
                  <Text style={{ color: 'var(--color-success)' }}>-{formatPrice(totals.savings)}</Text>
                </div>
              )}

              {priced && quote?.discountCapped && (
                <Text type="secondary" style={{ fontSize: 'var(--font-size-sm)' }}>{t('cart.maxDiscountReached')}</Text>
              )}

              <div className="price-row">
                <Text type="secondary">{t('checkout.shippingCost')}</Text>
                <Text>{shipping === 0 ? t('checkout.free') : formatPrice(shipping)}</Text>
              </div>

              <Divider style={{ margin: 'var(--spacing-sm) 0' }} />

              <div className="price-row">
                <Text strong style={{ fontSize: 'var(--font-size-lg)' }}>{t('checkout.total')}</Text>
                <Text strong style={{ fontSize: 'var(--font-size-xl)', color: 'var(--color-text-primary)' }}>
                  {formatPrice(totals.subtotal - totals.savings + shipping)}
                </Text>
              </div>

              <Button
                type="primary"
                size="large"
                block
                onClick={handleCheckout}
                style={{ marginTop: 'var(--spacing-sm)', height: 48 }}
              >
                {t('cart.checkout')}
              </Button>

              {/* Trust Badges */}
              <Divider style={{ margin: 'var(--spacing-lg) 0 var(--spacing-sm)' }} />
              <Space direction="vertical" size={8} style={{ width: '100%' }}>
                <div className="trust-badge">
                  <SafetyCertificateOutlined style={{ color: 'var(--color-success)' }} />
                  <Text type="secondary" style={{ fontSize: 'var(--font-size-xs)' }}>{t('product.authenticProducts')}</Text>
                </div>
                <div className="trust-badge">
                  <TruckOutlined style={{ color: 'var(--color-primary)' }} />
                  <Text type="secondary" style={{ fontSize: 'var(--font-size-xs)' }}>{t('product.freeShipping')}</Text>
                </div>
              </Space>
            </Space>
          </Card>
        </Col>
      </Row>
    </div>
  );
};

export default CartPage;
