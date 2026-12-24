/**
 * Checkout Page
 * 
 * Multi-step checkout process:
 * 1. Shipping information
 * 2. Payment details
 * 3. Order review
 * 
 * Includes discount code application with role-based validation.
 */

import CartOffers, { OfferPriceRows } from '@/components/CartOffers';
import { useState, useEffect, useMemo } from 'react';
import { amountToFreeShipping, shippingForSubtotal } from '@/shared/constants/shipping';
import { useShippingSettings } from '@/features/shop/shopSettingsApi';
import { clearCheckoutDraft, loadCheckoutDraft, saveCheckoutDraft } from '@/features/checkout/checkoutDraft';
import { useNavigate } from 'react-router-dom';
import { ArrowLeftOutlined } from '@ant-design/icons';
import {
  Row, Col, Typography, Steps, Form, Input, Button, Card, Select,
  Divider, Space, Image, message, Alert, Tag, Result, Checkbox,
} from 'antd';
import {
  ShoppingOutlined, CheckCircleOutlined,
  TagOutlined, DeleteOutlined,
} from '@ant-design/icons';
import { useCart } from '@/hooks/useCart';
import { useAuth } from '@/hooks/useAuth';
import { useDiscounts } from '@/hooks/useDiscounts';
import { useTranslation } from 'react-i18next';
import { useOfferGiftSync } from '@/hooks/useOfferGiftSync';
import { useCreateOrderMutation, useGetCartQuoteQuery } from '@/features/orders/api';
import { useGetBundlesQuery } from '@/features/products/api';
import { isProfileComplete } from '@/features/auth/profile';
import {
  MACEDONIA_CITY_OPTIONS,
  MACEDONIA_POSTCODE_OPTIONS,
  getCityForPostcode,
  getPostcodeForCity,
  filterLocationOption,
} from '@/shared/data/macedoniaLocations';
import { extractErrorMessage } from '@/shared/utils/error';
import { notifyError } from '@/shared/utils/notify';
import { formatPrice } from '@/shared/utils/formatPrice';
import { storefrontImageUrl } from '@/shared/utils/storefrontCatalog';
import { forgetReferralCode, rememberReferralCode, storedReferralCode } from '@/shared/utils/referral';

const { Title, Text, Paragraph } = Typography;

interface ShippingFormData {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  zip: string;
}

export default function CheckoutPage() {
  const navigate = useNavigate();
  const { items, bundleIds, subtotal, clearCart, getItemTotal } = useCart();
  const { user, token, isAuthenticated, isProfessional, isStylistPreview } = useAuth();
  const { appliedCode, applyCode, removeCode, getDiscountForSubtotal, discountPercent, error: discountError, loginRequiredCode, isValidating, clearError } = useDiscounts();
  const [createOrder] = useCreateOrderMutation();
  const { data: activeBundles = [] } = useGetBundlesQuery();
  const { t } = useTranslation();

  // A refresh mid-checkout keeps what was typed and the step (this tab only).
  const [draft] = useState(() => loadCheckoutDraft<ShippingFormData>());
  const [shippingData, setShippingData] = useState<ShippingFormData | null>(
    () => (draft?.step === 1 ? draft.values as ShippingFormData : null),
  );
  const [currentStep, setCurrentStep] = useState(() => (draft?.step === 1 ? 1 : 0));
  const [discountInput, setDiscountInput] = useState('');
  const [placingOrder, setPlacingOrder] = useState(false);
  const [orderComplete, setOrderComplete] = useState(false);
  const [orderNumber, setOrderNumber] = useState<string | null>(null);
  const [useStoreCredit, setUseStoreCredit] = useState(true);
  const [referralTried, setReferralTried] = useState(false);

  const [shippingForm] = Form.useForm();

  // Auto-fill shipping form for authenticated users
  useEffect(() => {
    if (user && !shippingData && !draft) {
      shippingForm.setFieldsValue({
        firstName: user.firstName || '',
        lastName: user.lastName || '',
        email: user.email || '',
        phone: user.phone || '',
        address: user.address || '',
        city: user.city || '',
        zip: user.postcode || '',
      });
    }
  }, [user, shippingForm, shippingData, draft]);

  useEffect(() => {
    if (token && user && !isProfileComplete(user)) {
      navigate('/complete-profile?continue=%2Fcheckout', { replace: true });
    }
  }, [navigate, token, user]);

  // Shipping until the server's price check is in: the amounts set in Admin (Q6).
  const shippingSettings = useShippingSettings();
  const shippingCost = shippingForSubtotal(subtotal, shippingSettings.freeShippingFrom, shippingSettings.shippingCost);
  const bundleDiscount = useMemo(() => {
    const quantities = new Map(items.map((item) => [String(item.productId), item.quantity]));

    return bundleIds.reduce((discount, bundleId) => {
      const bundle = activeBundles.find((candidate) => candidate.id === bundleId);
      if (!bundle) return discount;

      const qualifies = bundle.products.every((product) => (quantities.get(product.id) ?? 0) >= product.quantity);
      if (!qualifies) return discount;

      bundle.products.forEach((product) => quantities.set(product.id, (quantities.get(product.id) ?? 0) - product.quantity));
      const productPrice = (id: string) => getItemTotal(items.find((item) => String(item.productId) === id)! ) / (items.find((item) => String(item.productId) === id)?.quantity ?? 1);
      const regular = bundle.products.reduce((sum, product) => sum + productPrice(product.id) * product.quantity, 0);
      const saving = bundle.promotionType === 'fixed_price'
        ? Math.max(0, regular - Number(bundle.bundlePrice ?? regular))
        : bundle.promotionType === 'bonus_items'
          ? bundle.products.reduce((sum, product) => sum + productPrice(product.id) * (product.bonusQuantity ?? (product.isBonus ? product.quantity : 0)), 0)
          : regular * (Number(bundle.discountPercentage ?? 0) / 100);
      return discount + Math.min(regular, saving);
    }, 0);
  }, [activeBundles, bundleIds, getItemTotal, items]);
  const localCouponDiscount = getDiscountForSubtotal(Math.max(0, subtotal - bundleDiscount));

  // The server prices the cart exactly as checkout will (offers, coupon, profit
  // limit, shipping); the local figures above only fill in while it loads.
  const { currentData: quote } = useGetCartQuoteQuery(
    {
      items: items.map((item) => ({ product_id: Number(item.productId), qty: item.quantity })),
      bundle_ids: bundleIds,
      coupon_code: appliedCode ?? undefined,
      use_store_credit: isAuthenticated && useStoreCredit,
      view_as: isStylistPreview ? 'stylist' : undefined,
    },
    { skip: items.length === 0 || orderComplete },
  );
  // Once the server's prices are in, every figure shown comes from them, so the
  // lines and the subtotal add up to the total the customer pays (#12).
  const shownSubtotal = quote ? quote.subtotal : subtotal;
  // Gifts the cart no longer earns leave it (before the order is sent).
  useOfferGiftSync(orderComplete ? undefined : quote);
  const giftText = (item: (typeof items)[number]) => {
    const free = quote?.lines?.find((quoted) => String(quoted.productId) === String(item.productId))?.giftQty ?? 0;
    return free > 0 ? ` · ${free >= item.quantity ? t('cart.gift') : t('cart.giftPieces', { count: free })}` : '';
  };
  const lineTotal = (item: (typeof items)[number]) => {
    const line = quote?.lines?.find((quoted) => String(quoted.productId) === String(item.productId));
    return line ? line.lineTotal : getItemTotal(item);
  };
  const discountAmount = quote ? quote.couponDiscount : localCouponDiscount;
  const offerDiscount = quote ? quote.bundleDiscount : bundleDiscount;
  const shippingTotal = quote ? quote.shipping : shippingCost;
  const storeCreditUsed = quote?.storeCreditUsed ?? 0;
  const total = quote ? (quote.totalToPay ?? quote.total) : subtotal - localCouponDiscount - bundleDiscount + shippingCost;

  // A client who came through a stylist's link (?ref=CODE) gets that code applied
  // once. Salon accounts never use referral codes, so it is not tried for them.
  // Stylist codes need an account: a guest keeps the code and is asked to sign
  // in or register, and it applies when they come back here signed in.
  useEffect(() => {
    const referral = storedReferralCode();
    if (referralTried || appliedCode || isProfessional || !referral || items.length === 0) return;
    setReferralTried(true);
    void applyCode(referral, Math.max(0, subtotal - bundleDiscount)).then((applied) => {
      if (!applied && isAuthenticated) {
        forgetReferralCode();
        clearError();
      }
    });
  }, [appliedCode, applyCode, bundleDiscount, clearError, isAuthenticated, isProfessional, items.length, referralTried, subtotal]);

  // Remember a stylist code a guest typed, so it is waiting after sign in.
  useEffect(() => {
    if (loginRequiredCode && !isAuthenticated) rememberReferralCode(loginRequiredCode);
  }, [isAuthenticated, loginRequiredCode]);

  const accountPrompt = !isAuthenticated && (loginRequiredCode || (appliedCode && quote?.couponRequiresLogin))
    ? (loginRequiredCode ?? appliedCode)
    : null;
  const continueToCheckout = `?continue=${encodeURIComponent('/checkout')}`;

  // Empty cart check
  if (items.length === 0 && !orderComplete) {
    return (
      <div className="empty-state">
        <Title level={4}>{t('cart.yourCartIsEmpty')}</Title>
        <Text type="secondary" className="empty-state__description">
          {t('checkout.emptyCartCheckout')}
        </Text>
        <Button type="primary" onClick={() => navigate('/')}>
          {t('cart.continueShopping')}
        </Button>
      </div>
    );
  }

  // Order complete state
  if (orderComplete) {
    const actions = [
      <Button type="primary" key="home" onClick={() => navigate('/')}>
        {t('cart.continueShopping')}
      </Button>,
    ];

    if (isAuthenticated) {
      actions.push(
        <Button key="orders" onClick={() => navigate('/account/orders')}>
          {t('auth.myOrders')}
        </Button>
      );
    }

    return (
      <Result
        status="success"
        title={t('checkout.orderSuccess')}
        subTitle={(
          <>
            {orderNumber && (
              <Paragraph strong style={{ fontSize: 18, marginBottom: 8 }} data-testid="order-number">
                {t('checkout.orderNumber')}: #{orderNumber}
              </Paragraph>
            )}
            {t('checkout.orderSuccessMessage')}
          </>
        )}
        extra={actions}
      />
    );
  }

  // Handle shipping form submit
  const handleShippingSubmit = (values: ShippingFormData) => {
    setShippingData(values);
    setCurrentStep(1);
    saveCheckoutDraft({ values, step: 1 });
  };

  // Handle discount code application
  const handleApplyDiscount = async () => {
    if (!discountInput.trim()) return;
    
    clearError();
    
    const success = await applyCode(discountInput.trim(), Math.max(0, subtotal - bundleDiscount));
    
    if (success) {
      message.success(t('checkout.discountApplied'));
      setDiscountInput('');
    }
  };

  // Place order
  const handlePlaceOrder = async () => {
    setPlacingOrder(true);
    try {
      if (!shippingData) {
        message.error(t('checkout.shippingRequired'));
        return;
      }

      const payload = {
        items: items.map((item) => ({
          product_id: Number(item.productId),
          qty: item.quantity,
        })),
        shipping_address: {
          firstName: shippingData.firstName,
          lastName: shippingData.lastName,
          email: shippingData.email,
          phone: shippingData.phone,
          address: shippingData.address,
          city: shippingData.city,
          zip: shippingData.zip,
        },
        payment_method: 'cod' as const,
        custom_message: undefined,
        coupon_code: appliedCode || undefined,
        // Only the offers the priced cart really uses, so the order costs what was shown.
        bundle_ids: quote ? quote.appliedBundleIds : bundleIds,
        use_store_credit: isAuthenticated && useStoreCredit && (quote?.storeCreditAvailable ?? 0) > 0,
      };

      const created = await createOrder(payload).unwrap();
      setOrderNumber(created?.id != null ? String(created.id) : null);
      if (appliedCode && appliedCode === storedReferralCode()) forgetReferralCode();
      clearCheckoutDraft();
      clearCart();
      setOrderComplete(true);
    } catch (error: unknown) {
      // The server names a product that was hidden meanwhile only by number ("#12"); the cart knows its name.
      notifyError(extractErrorMessage(error).replace(/#(\d+)/, (number, id) => items.find((item) => String(item.productId) === id)?.product?.name ?? number));
    } finally {
      setPlacingOrder(false);
    }
  };

  // Step items
  const steps = [
    { title: t('checkout.shipping'), icon: <ShoppingOutlined /> },
    { title: t('checkout.review'), icon: <CheckCircleOutlined /> },
  ];

  return (
    <div className="checkout-page">
      <Button
        type="text"
        icon={<ArrowLeftOutlined />}
        onClick={() => navigate(-1)}
        style={{ marginBottom: 8, padding: '4px 0' }}
      >
        {t('common.back')}
      </Button>
      <Title level={1} style={{ marginBottom: 'var(--spacing-xl)', fontSize: 30 }}>{t('checkout.title')}</Title>

      <Steps 
        current={currentStep} 
        items={steps}
        style={{ marginBottom: 'var(--spacing-2xl)' }}
        size="small"
      />

      <Row gutter={[{ xs: 16, lg: 32 }, 24]}>
        {/* Form Section */}
        <Col xs={24} lg={14}>
          {/* Step 1: Shipping */}
          {currentStep === 0 && (
            <Card title={t('checkout.shippingInfo')} className="checkout-card">
              <Form
                form={shippingForm}
                layout="vertical"
                onFinish={handleShippingSubmit}
                onValuesChange={(_, all: ShippingFormData) => saveCheckoutDraft({ values: all, step: 0 })}
                initialValues={shippingData || draft?.values || undefined}
              >
                <Row gutter={16}>
                  <Col xs={24} sm={12}>
                    <Form.Item
                      name="firstName"
                      label={t('checkout.firstName')}
                      rules={[{ required: true, message: t('common.required') }]}
                    >
                      <Input size="large" autoComplete="given-name" />
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={12}>
                    <Form.Item
                      name="lastName"
                      label={t('checkout.lastName')}
                      rules={[{ required: true, message: t('common.required') }]}
                    >
                      <Input size="large" autoComplete="family-name" />
                    </Form.Item>
                  </Col>
                </Row>

                <Row gutter={16}>
                  <Col xs={24} sm={12}>
                    <Form.Item
                      name="email"
                      label={t('checkout.email')}
                      rules={[
                        { required: true, message: t('common.required') },
                        { type: 'email', message: t('auth.invalidEmail') },
                      ]}
                    >
                      <Input size="large" type="email" autoComplete="email" inputMode="email" />
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={12}>
                    <Form.Item
                      name="phone"
                      label={t('checkout.phone')}
                      rules={[{ required: true, message: t('common.required') }]}
                    >
                      <Input size="large" type="tel" autoComplete="tel" inputMode="tel" />
                    </Form.Item>
                  </Col>
                </Row>

                <Form.Item
                  name="address"
                  label={t('checkout.address')}
                  rules={[{ required: true, message: t('common.required') }]}
                >
                  <Input size="large" autoComplete="street-address" />
                </Form.Item>

                <Row gutter={16}>
                  <Col xs={24} sm={8}>
                    <Form.Item
                      name="city"
                      label={t('checkout.municipality')}
                      rules={[{ required: true, message: t('common.required') }]}
                    >
                      <Select
                        size="large"
                        showSearch
                        options={MACEDONIA_CITY_OPTIONS}
                        placeholder={t('account.selectMunicipality')}
                        filterOption={filterLocationOption}
                        onChange={(city) => {
                          const postcode = getPostcodeForCity(city);
                          if (postcode) {
                            shippingForm.setFieldValue('zip', postcode);
                          }
                        }}
                      />
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={8}>
                    <Form.Item
                      name="zip"
                      label={t('checkout.zip')}
                      rules={[{ required: true, message: t('common.required') }]}
                    >
                      <Select
                        size="large"
                        showSearch
                        options={MACEDONIA_POSTCODE_OPTIONS}
                        placeholder={t('account.selectPostcode')}
                        filterOption={filterLocationOption}
                        onChange={(postcode) => {
                          const city = getCityForPostcode(postcode);
                          if (city) {
                            shippingForm.setFieldValue('city', city);
                          }
                        }}
                      />
                    </Form.Item>
                  </Col>
                </Row>

                <Form.Item style={{ marginBottom: 0, marginTop: 'var(--spacing-lg)' }}>
                  <Button type="primary" htmlType="submit" size="large" block>
                    {t('checkout.continueToReview')}
                  </Button>
                </Form.Item>
              </Form>
            </Card>
          )}

          {/* Step 2: Review */}
          {currentStep === 1 && (
            <Card title={t('checkout.orderReview')} className="checkout-card">
              {/* Shipping Address */}
              <div style={{ marginBottom: 'var(--spacing-xl)' }}>
                <Text strong style={{ display: 'block', marginBottom: 'var(--spacing-sm)' }}>
                  {t('checkout.shippingAddress')}
                </Text>
                <Paragraph type="secondary" style={{ margin: 0 }}>
                  {shippingData?.firstName} {shippingData?.lastName}<br />
                  {shippingData?.address}<br />
                  {shippingData?.city} {shippingData?.zip}<br />
                  {shippingData?.email} • {shippingData?.phone}
                </Paragraph>
              </div>

              <Divider />

              {/* Payment Method */}
              <div style={{ marginBottom: 'var(--spacing-xl)' }}>
                <Text strong style={{ display: 'block', marginBottom: 'var(--spacing-sm)' }}>
                  {t('checkout.paymentMethod')}
                </Text>
                <Text type="secondary">
                  {t('checkout.cod')}
                </Text>
              </div>

              <Divider />

              {/* Items */}
              <div>
                <Text strong style={{ display: 'block', marginBottom: 'var(--spacing-md)' }}>
                  {t('checkout.items')} ({items.length})
                </Text>
                <Space direction="vertical" style={{ width: '100%' }}>
                  {items.map(item => (
                    <div 
                      key={`${item.productId}`}
                      className="checkout-item"
                    >
                      <Image
                        src={storefrontImageUrl(item.product) || '/placeholder.svg'}
                        alt={item.product.name}
                        width={60}
                        height={60}
                        style={{ 
                          objectFit: 'cover', 
                          borderRadius: 'var(--radius-md)',
                          flexShrink: 0,
                        }}
                        preview={false}
                      />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <Text strong ellipsis style={{ display: 'block' }}>{item.product.name}</Text>
                        <Text type="secondary" style={{ fontSize: 'var(--font-size-xs)' }}>
                          {item.quantity} × {item.product.name}{giftText(item)}
                        </Text>
                      </div>
                      <Text strong>{formatPrice(lineTotal(item))}</Text>
                    </div>
                  ))}
                </Space>
              </div>

              <Divider />

              <div style={{ display: 'flex', gap: 12, marginTop: 'var(--spacing-lg)' }}>
                <Button onClick={() => { setCurrentStep(0); if (shippingData) saveCheckoutDraft({ values: shippingData, step: 0 }); }} size="large">
                  {t('common.back')}
                </Button>
                <Button 
                  type="primary" 
                  size="large" 
                  onClick={handlePlaceOrder}
                  loading={placingOrder}
                  style={{ flex: 1 }}
                >
                  {placingOrder ? t('checkout.processing') : `${t('checkout.placeOrder')} • ${formatPrice(total)}`}
                </Button>
              </div>
            </Card>
          )}
        </Col>

        {/* Order Summary Sidebar */}
        <Col xs={24} lg={10}>
          <Card className="order-summary">
            <Title level={5} style={{ marginBottom: 'var(--spacing-lg)' }}>{t('checkout.orderSummary')}</Title>

            {/* Items Preview */}
            <div className="order-summary__items">
              {items.slice(0, 3).map(item => (
                <div 
                  key={`${item.productId}`}
                  className="order-summary__item"
                >
                  <Image
                    src={storefrontImageUrl(item.product) || '/placeholder.svg'}
                    alt={item.product.name}
                    width={48}
                    height={48}
                    style={{ 
                      objectFit: 'cover', 
                      borderRadius: 'var(--radius-sm)',
                      flexShrink: 0,
                    }}
                    preview={false}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <Text ellipsis style={{ fontSize: 'var(--font-size-sm)' }}>{item.product.name}</Text>
                    <Text type="secondary" style={{ fontSize: 'var(--font-size-xs)', display: 'block' }}>
                      {item.quantity} × {item.product.name}{giftText(item)}
                    </Text>
                  </div>
                  <Text style={{ fontSize: 'var(--font-size-sm)' }}>{formatPrice(lineTotal(item))}</Text>
                </div>
              ))}
              {items.length > 3 && (
                <Text type="secondary" style={{ fontSize: 'var(--font-size-xs)' }}>
                  +{items.length - 3} {t('checkout.moreItems')}
                </Text>
              )}
            </div>

            <Divider />

            {/* Discount Code */}
            <div style={{ marginBottom: 'var(--spacing-lg)' }}>
              <Text strong style={{ display: 'block', marginBottom: 'var(--spacing-sm)' }}>
                {t('checkout.discountCode')}
              </Text>
              
              {appliedCode ? (
                <div className="applied-discount">
                  <Space>
                    <TagOutlined style={{ color: 'var(--color-success)' }} />
                    <Text strong style={{ color: 'var(--color-success)' }}>
                      {appliedCode}
                    </Text>
                    <Tag color="green">-{discountPercent}%</Tag>
                  </Space>
                  <Button 
                    type="text" 
                    danger 
                    size="small"
                    icon={<DeleteOutlined />}
                    onClick={removeCode}
                    aria-label={t('checkout.removeDiscount')}
                  />
                </div>
              ) : (
                <Space.Compact style={{ width: '100%' }}>
                  <Input
                    placeholder={t('checkout.enterCode')}
                    aria-label={t('checkout.enterCode')}
                    autoComplete="off"
                    value={discountInput}
                    onChange={(e) => setDiscountInput(e.target.value.toUpperCase())}
                    onPressEnter={handleApplyDiscount}
                    prefix={<TagOutlined style={{ color: 'var(--color-text-muted)' }} />}
                  />
                  <Button 
                    onClick={handleApplyDiscount}
                    loading={isValidating}
                  >
                    {t('checkout.apply')}
                  </Button>
                </Space.Compact>
              )}

              {quote?.couponError && appliedCode && !discountError && !accountPrompt && (
                <Text type="danger" style={{ fontSize: 'var(--font-size-xs)', display: 'block', marginTop: 'var(--spacing-sm)' }}>
                  {quote.couponError}
                </Text>
              )}

              {appliedCode && quote?.isReferralCode && !quote.couponError && (
                <Text type="secondary" style={{ fontSize: 'var(--font-size-xs)', display: 'block', marginTop: 'var(--spacing-sm)' }}>
                  {t('referral.checkoutThanks')}
                </Text>
              )}

              {accountPrompt && (
                <Alert
                  type="info"
                  showIcon
                  style={{ marginTop: 'var(--spacing-sm)' }}
                  message={t('referral.signInTitle', { code: accountPrompt })}
                  description={
                    <Space direction="vertical" size="small" style={{ width: '100%' }}>
                      <Text type="secondary" style={{ fontSize: 'var(--font-size-xs)' }}>
                        {t('referral.signInCopy')}
                      </Text>
                      <Space wrap>
                        <Button type="primary" size="small" onClick={() => navigate(`/login${continueToCheckout}`)}>
                          {t('referral.signIn')}
                        </Button>
                        <Button size="small" onClick={() => navigate(`/register${continueToCheckout}`)}>
                          {t('referral.createAccount')}
                        </Button>
                      </Space>
                    </Space>
                  }
                />
              )}

              {discountError && !accountPrompt && (
                <Text type="danger" style={{ fontSize: 'var(--font-size-xs)', display: 'block', marginTop: 'var(--spacing-sm)' }}>
                  {discountError}
                </Text>
              )}

              {/* Role hint */}
              {!appliedCode && isProfessional && (
                <Text type="secondary" style={{ fontSize: 'var(--font-size-xs)', display: 'block', marginTop: 'var(--spacing-sm)' }}>
                  {t('checkout.professionalHint')}
                </Text>
              )}
            </div>

            <Divider />

            <CartOffers quote={quote} />

            {/* Price Breakdown */}
            <Space direction="vertical" style={{ width: '100%' }}>
              <OfferPriceRows quote={quote} subtotal={shownSubtotal} subtotalLabel={t('cart.subtotal')} />
              
              {discountAmount > 0 && (
                <div className="price-row">
                  <Text type="secondary">{t('checkout.discount')} ({discountPercent}%)</Text>
                  <Text style={{ color: 'var(--color-success)' }}>-{formatPrice(discountAmount)}</Text>
                </div>
              )}

              {/* With offer rows the saving is already in them. */}
              {offerDiscount > 0 && !quote?.offersUsed?.length && (
                <div className="price-row">
                  <Text type="secondary">{t('checkout.offerSavings')}</Text>
                  <Text style={{ color: 'var(--color-success)' }}>-{formatPrice(offerDiscount)}</Text>
                </div>
              )}

              {quote?.discountLimited && (
                <Text type="secondary" style={{ fontSize: 'var(--font-size-sm)' }}>{t('checkout.discountLimited')}</Text>
              )}
              {quote?.discountCapped && (
                <Text type="secondary" style={{ fontSize: 'var(--font-size-sm)' }}>{t('cart.maxDiscountReached')}</Text>
              )}
              
              <div className="price-row">
                <Text type="secondary">{t('checkout.shippingCost')}</Text>
                <Text>{shippingTotal === 0 ? t('checkout.free') : formatPrice(shippingTotal)}</Text>
              </div>

              {(quote?.storeCreditAvailable ?? 0) > 0 && (
                <Checkbox checked={useStoreCredit} onChange={(e) => setUseStoreCredit(e.target.checked)}>
                  {t('referral.useCredit', { amount: formatPrice(quote!.storeCreditAvailable) })}
                </Checkbox>
              )}

              {storeCreditUsed > 0 && (
                <div className="price-row">
                  <Text type="secondary">{t('referral.storeCredit')}</Text>
                  <Text style={{ color: 'var(--color-success)' }}>-{formatPrice(storeCreditUsed)}</Text>
                </div>
              )}
            </Space>

            <Divider />

            <div className="price-row" style={{ fontSize: 'var(--font-size-lg)' }}>
              <Text strong>{t('checkout.total')}</Text>
              <Text strong style={{ fontSize: 'var(--font-size-xl)' }}>{formatPrice(total)}</Text>
            </div>

            {/* Free Shipping Progress */}
            {shippingTotal > 0 && (
              <Alert
                message={`${t('checkout.addMoreForFreeShipping', { amount: formatPrice(quote ? quote.amountToFreeShipping : amountToFreeShipping(subtotal, shippingSettings.freeShippingFrom)) })}`}
                type="info"
                showIcon
                style={{ marginTop: 'var(--spacing-lg)' }}
              />
            )}
          </Card>
        </Col>
      </Row>
    </div>
  );
}
