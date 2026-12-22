import AppInfoLinks from '@/shared/native/AppInfoLinks';
/**
 * Account Page
 * 
 * User profile management page.
 * Shows user info, allows profile updates, and provides quick links.
 *
 * Connected to API for profile updates.
 */

import { Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { Typography, Card, Form, Input, Button, Row, Col, message, Avatar, Divider, Select, Popconfirm, Switch } from 'antd';
import { useDeleteAccountMutation, useLogoutOthersMutation, useUnlinkSocialMutation } from '@/features/auth/api';
import { pushChoice, pushEnabled, turnOffPush, turnOnPush } from '@/shared/native/push';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { logout as logoutAction } from '@/features/auth/slice';
import { clearCart } from '@/features/cart/slice';
import { UserOutlined, MailOutlined, PhoneOutlined, ShoppingOutlined, ScissorOutlined, ThunderboltOutlined, HomeOutlined, PushpinOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/hooks/useAuth';
import { PageHeading } from '@/components/storefront/DesignPrimitives';
import { Headphones, Heart, LogOut, Droplets } from 'lucide-react';
import { useFeature } from '@/shared/hooks/useFeature';
import {
  MACEDONIA_CITY_OPTIONS,
  MACEDONIA_POSTCODE_OPTIONS,
  getCityForPostcode,
  getPostcodeForCity,
} from '@/shared/data/macedoniaLocations';

const { Title, Text } = Typography;

export default function AccountPage() {
  const { t } = useTranslation();
  const quizOn = useFeature('hair_quiz');
  const navigate = useNavigate();
  const { user, currentRole, updateProfile, changePassword, isLoading, logout } = useAuth();
  const [logoutOthers, { isLoading: signingOutOthers }] = useLogoutOthersMutation();
  const [deleteAccount, { isLoading: deletingAccount }] = useDeleteAccountMutation();
  const dispatch = useAppDispatch();
  const authToken = useAppSelector((state) => state.auth.token);
  const [unlinkSocial, { isLoading: unlinking }] = useUnlinkSocialMutation();
  const [pushOn, setPushOn] = useState(() => pushChoice() === 'yes');
  const [pushBusy, setPushBusy] = useState(false);

  // App Store rule 4.5.4: notifications only after a yes here, and can be turned off here.
  const handlePushSwitch = async (on: boolean) => {
    setPushBusy(true);
    try {
      if (on) {
        const result = authToken ? await turnOnPush(authToken, (path) => navigate(path)) : 'denied';
        setPushOn(result === 'on');
        if (result === 'denied') message.warning(t('account.notificationsBlocked'));
      } else {
        await turnOffPush(authToken);
        setPushOn(false);
      }
    } catch {
      message.error(t('common.error'));
    } finally {
      setPushBusy(false);
    }
  };

  const linked = user?.linkedAccounts;
  const linkedProviders = (['google', 'facebook', 'apple'] as const).filter((p) => linked?.[p]);
  const providerName = { google: 'Google', facebook: 'Facebook', apple: 'Apple' } as const;
  const handleUnlink = (provider: 'google' | 'facebook' | 'apple') =>
    unlinkSocial(provider).unwrap().then(
      () => message.success(t('account.linkedRemoved', { name: providerName[provider] })),
      () => message.error(t('common.error')),
    );

  const handleDeleteAccount = async () => {
    try {
      await deleteAccount().unwrap();
      dispatch(clearCart());
      dispatch(logoutAction());
      message.success(t('account.deleteAccountDone'));
      navigate('/');
    } catch {
      message.error(t('common.error'));
    }
  };
  const [form] = Form.useForm();

  const handleUpdateProfile = async (values: {
    first_name: string;
    last_name: string;
    email: string;
    phone: string;
    address: string;
    city: string;
    postcode: string;
  }) => {
    try {
      await updateProfile(values);
      message.success(t('account.profileUpdated'));
    } catch (_error) {
      message.error(t('account.profileUpdateFailed'));
    }
  };

  const handleChangePassword = async (values: { currentPassword: string; newPassword: string; confirmPassword: string }) => {
    try {
      await changePassword({
        currentPassword: values.currentPassword,
        password: values.newPassword,
        passwordConfirmation: values.confirmPassword,
      });
      message.success(t('account.passwordUpdated'));
    } catch (_error) {
      message.error(t('account.passwordUpdateFailed'));
    }
  };

  return (
    <div className="nl-account-page" style={{ maxWidth: 1000, margin: '0 auto' }}>
      <PageHeading eyebrow={t('newLook.profile')} title={t('account.myAccount')} description={t('account.manageSettings')} />
      <section className="nl-account-banner"><div className="nl-account-avatar">{(user?.firstName?.[0] || user?.name?.[0] || 'T').toUpperCase()}{user?.lastName?.[0]?.toUpperCase()}</div><div><span className="nl-eyebrow">{currentRole === 'stylist' ? t('newLook.professionalAccount') : 'MY TESSA'}</span><h2>{user?.name}</h2><p>{user?.email}</p></div></section>

      <Row gutter={[24, 24]} style={{ marginTop: 24 }}>
        <Col xs={24} md={8}>
          <Card className="nl-account-menu">
            <div style={{ textAlign: 'center' }}>
              <Avatar size={80} icon={<UserOutlined />} style={{ marginBottom: 16 }} />
              <Title level={4} style={{ margin: 0 }}>{user?.name || t('account.guestUser')}</Title>
              <Text type="secondary">{currentRole.charAt(0).toUpperCase() + currentRole.slice(1)} Account</Text>
            </div>

            <Divider />

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <Link to="/account/orders">
                <Button icon={<ShoppingOutlined />} block>
                  {t('auth.myOrders')}
                </Button>
              </Link>
              <Link to="/saved"><Button icon={<Heart size={16} />} block>{t('saved.title')}</Button></Link>
              {quizOn && <Link to="/quiz"><Button icon={<Droplets size={16} />} block>{t('newLook.myHair')}</Button></Link>}
              <Link to="/contact"><Button icon={<Headphones size={16} />} block>{t('newLook.support')}</Button></Link>
              <Button icon={<LogOut size={16} />} block onClick={() => void logout().then(() => navigate('/'))}>{t('auth.logout')}</Button>
              <Popconfirm
                title={t('auth.logoutOthers')}
                description={t('auth.logoutOthersHint')}
                onConfirm={() => logoutOthers().unwrap().then(() => message.success(t('auth.logoutOthersDone')), () => message.error(t('common.error')))}
              >
                <Button type="text" size="small" block loading={signingOutOthers}>{t('auth.logoutOthers')}</Button>
              </Popconfirm>
              {(currentRole === 'user' || currentRole === 'guest') && (
                <Link to="/stylist/request">
                  <Button icon={<ScissorOutlined />} block>
                    {t('account.becomeStylist')}
                  </Button>
                </Link>
              )}
              {currentRole === 'stylist' && (
                <Link to="/stylist/quick-order">
                  <Button icon={<ThunderboltOutlined />} block type="primary">
                    {t('account.quickOrder')}
                  </Button>
                </Link>
              )}
            </div>
            <AppInfoLinks />
          </Card>
        </Col>

        <Col xs={24} md={16}>
          <Card title={t('account.profileInfo')}>
            <Form
              form={form}
              layout="vertical"
              initialValues={{
                first_name: user?.firstName || '',
                last_name: user?.lastName || '',
                email: user?.email || '',
                phone: user?.phone || '',
                address: user?.address || '',
                city: user?.city || '',
                postcode: user?.postcode || '',
              }}
              onFinish={handleUpdateProfile}
            >
              <Form.Item name="first_name" label={t('auth.firstName')} rules={[{ required: true }]}>
                <Input prefix={<UserOutlined />} placeholder={t('auth.firstName')} />
              </Form.Item>

              <Form.Item name="last_name" label={t('auth.lastName')} rules={[{ required: true }]}>
                <Input prefix={<UserOutlined />} placeholder={t('auth.lastName')} />
              </Form.Item>

              <Form.Item
                name="email"
                label={t('auth.email')}
                rules={[{ required: true }, { type: 'email' }]}
              >
                <Input prefix={<MailOutlined />} placeholder="your@email.com" />
              </Form.Item>

              <Form.Item name="phone" label={t('auth.phone')} rules={[{ required: true, message: t('auth.enterPhone') }]}>
                <Input prefix={<PhoneOutlined />} placeholder="070 123 456" />
              </Form.Item>

              <Form.Item name="address" label={t('checkout.address')} rules={[{ required: true, message: t('account.enterAddress') }]}>
                <Input prefix={<HomeOutlined />} placeholder={t('auth.streetPlaceholder')} />
              </Form.Item>

              <Form.Item name="city" label={t('checkout.municipality')} rules={[{ required: true, message: t('account.enterMunicipality') }]}>
                <Select
                  showSearch
                  options={MACEDONIA_CITY_OPTIONS}
                  placeholder={t('account.selectMunicipality')}
                  optionFilterProp="label"
                  suffixIcon={<PushpinOutlined />}
                  onChange={(city) => {
                    const postcode = getPostcodeForCity(city);
                    if (postcode) {
                      form.setFieldValue('postcode', postcode);
                    }
                  }}
                />
              </Form.Item>

              <Form.Item name="postcode" label={t('checkout.zip')} rules={[{ required: true, message: t('account.enterPostcode') }]}>
                <Select
                  showSearch
                  options={MACEDONIA_POSTCODE_OPTIONS}
                  placeholder={t('account.selectPostcode')}
                  optionFilterProp="label"
                  onChange={(postcode) => {
                    const city = getCityForPostcode(postcode);
                    if (city) {
                      form.setFieldValue('city', city);
                    }
                  }}
                />
              </Form.Item>

              <Button type="primary" htmlType="submit" loading={isLoading}>
                {t('account.saveChanges')}
              </Button>
            </Form>
          </Card>

          <Card title={t('account.changePassword')} style={{ marginTop: 24 }}>
            <Form layout="vertical" onFinish={handleChangePassword}>
              <Form.Item 
                name="currentPassword" 
                label={t('account.currentPassword')}
                rules={[{ required: true, message: t('account.enterCurrentPassword') }]}
              >
                <Input.Password placeholder={t('account.currentPassword')} />
              </Form.Item>
              <Form.Item 
                name="newPassword" 
                label={t('account.newPassword')}
                rules={[
                  { required: true, message: t('account.enterNewPassword') },
                  { min: 8, message: t('auth.passwordMin') },
                ]}
              >
                <Input.Password placeholder={t('account.newPassword')} />
              </Form.Item>
              <Form.Item 
                name="confirmPassword" 
                label={t('account.confirmNewPassword')}
                dependencies={['newPassword']}
                rules={[
                  { required: true, message: t('account.confirmNewPasswordMsg') },
                  ({ getFieldValue }) => ({
                    validator(_, value) {
                      if (!value || getFieldValue('newPassword') === value) {
                        return Promise.resolve();
                      }
                      return Promise.reject(new Error(t('auth.passwordsNoMatch')));
                    },
                  }),
                ]}
              >
                <Input.Password placeholder={t('account.confirmNewPassword')} />
              </Form.Item>
              <Button type="primary" htmlType="submit" loading={isLoading}>{t('account.updatePassword')}</Button>
            </Form>
          </Card>

          {pushEnabled() && (
            <Card title={t('account.notifications')} style={{ marginTop: 24 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 16, justifyContent: 'space-between' }}>
                <p style={{ margin: 0 }}>{t('account.notificationsHint')}</p>
                <Switch checked={pushOn} loading={pushBusy} onChange={(on) => void handlePushSwitch(on)} aria-label={t('account.notifications')} />
              </div>
            </Card>
          )}

          {linkedProviders.length > 0 && (
            <Card title={t('account.linkedTitle')} style={{ marginTop: 24 }}>
              <p style={{ marginTop: 0 }}>{t('account.linkedHint')}</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {linkedProviders.map((provider) => (
                  <div key={provider} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                    <span>{providerName[provider]}</span>
                    <Popconfirm
                      title={t('account.linkedConfirmTitle', { name: providerName[provider] })}
                      description={t('account.linkedConfirmText', { name: providerName[provider] })}
                      okText={t('account.linkedDisconnect')}
                      cancelText={t('common.cancel', 'Cancel')}
                      onConfirm={() => handleUnlink(provider)}
                    >
                      <Button loading={unlinking}>{t('account.linkedDisconnect')}</Button>
                    </Popconfirm>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {currentRole !== 'admin' && (
            <Card title={t('account.deleteAccount')} style={{ marginTop: 24 }}>
              <p style={{ marginTop: 0 }}>{t('account.deleteAccountHint')}</p>
              <Popconfirm
                title={t('account.deleteAccountConfirmTitle')}
                description={t('account.deleteAccountConfirmText')}
                okText={t('account.deleteAccountConfirm')}
                cancelText={t('common.cancel', 'Cancel')}
                okButtonProps={{ danger: true }}
                onConfirm={handleDeleteAccount}
              >
                <Button danger loading={deletingAccount}>{t('account.deleteAccount')}</Button>
              </Popconfirm>
            </Card>
          )}
        </Col>
      </Row>
    </div>
  );
}
