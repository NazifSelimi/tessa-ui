/**
 * Register Page Component
 * Handles new user registration with validation
 *
 * API Integration complete for registration.
 */

import { extractErrorMessage } from '@/shared/utils/error';
import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Form,
  Input,
  Button,
  Typography,
  Divider,
  message,
  Card,
  Space,
  Checkbox,
  Select,
} from 'antd';
import {
  UserOutlined,
  MailOutlined,
  LockOutlined,
  PhoneOutlined,
  HomeOutlined,
  PushpinOutlined,
  GoogleOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { withCurrentLocalePrefix } from '@/i18n/routing';
import { useAuth } from '@/hooks/useAuth';
import Logo from '@/components/Logo';
import { startSocialAuth, type SocialProvider } from '@/features/auth/social';
import AppleSignInButton from '@/features/auth/AppleSignInButton';
import {
  MACEDONIA_CITY_OPTIONS,
  MACEDONIA_POSTCODE_OPTIONS,
  getCityForPostcode,
  getPostcodeForCity,
  filterLocationOption,
} from '@/shared/data/macedoniaLocations';

const { Text, Title } = Typography;
const { Option } = Select;

interface RegisterFormValues {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  postcode: string;
  password: string;
  confirmPassword: string;
  accountType: 'customer' | 'stylist';
  agreeToTerms: boolean;
}

const RegisterPage: React.FC = () => {
  const { t } = useTranslation();
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const { register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  // Where a client goes after signing up, e.g. back to checkout to use a stylist's code.
  const requested = new URLSearchParams(location.search).get('continue') || '/';
  const clientTarget = requested.startsWith('/') && !requested.startsWith('//') ? requested : '/';
  // Start on 'Stylist' when the visitor came from the salon path: ?as=stylist, a /stylist page to
  // return to, or 'For my salon' picked in the welcome screens.
  const startAsStylist = new URLSearchParams(location.search).get('as') === 'stylist'
    || clientTarget.startsWith('/stylist')
    || (() => { try { return window.localStorage.getItem('tessa.welcome.audience') === 'salon'; } catch { return false; } })();

  const handleSubmit = async (values: RegisterFormValues) => {
    if (!values.agreeToTerms) {
      message.error(t('auth.pleaseAgreeTerms'));
      return;
    }

    setLoading(true);
    try {
      await register({
        email: values.email,
        password: values.password,
        first_name: values.firstName,
        last_name: values.lastName,
        phone: values.phone,
        address: values.address,
        city: values.city,
        postcode: values.postcode,
      });
      message.success(t('auth.accountCreated'));
      navigate(values.accountType === 'stylist' ? '/stylist/request' : clientTarget);
    } catch (error: unknown) {
      // Show the server's reason (e.g. email or phone already used) under the field it belongs to.
      const fieldErrors = (error as { data?: { errors?: Record<string, string[]> } })?.data?.errors;
      const fieldName: Record<string, keyof RegisterFormValues> = { first_name: 'firstName', last_name: 'lastName' };
      if (fieldErrors) {
        const fields = Object.entries(fieldErrors)
          .map(([key, errors]) => ({ name: fieldName[key] ?? (key as keyof RegisterFormValues), errors }));
        if (fields.length) {
          form.setFields(fields);
          form.scrollToField(fields[0].name);
        }
      }
      message.error(extractErrorMessage(error) || t('auth.registrationFailed'));
    } finally {
      setLoading(false);
    }
  };

  const watchedAccountType = Form.useWatch('accountType', form) as RegisterFormValues['accountType'] | undefined;

  const handleSocialRegister = (provider: SocialProvider) => {
    const accountType = form.getFieldValue('accountType') as RegisterFormValues['accountType'] | undefined;
    const target = accountType === 'stylist' ? '/stylist/request' : clientTarget;

    startSocialAuth(provider, {
      intent: 'register',
      redirect: withCurrentLocalePrefix(target, window.location.pathname),
      accountType,
    });
  };

  return (
    <div className="auth-page">
      <Card
        style={{
          width: '100%',
          maxWidth: 480,
          boxShadow: '0 8px 24px rgba(0,0,0,0.08)',
          borderRadius: 12,
        }}
        styles={{ body: { padding: 32 } }}
      >
        {/* Logo & Header */}
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <Link to="/" style={{ display: 'inline-block' }}>
            <Logo variant="dark" height={36} />
          </Link>
          <Title level={1} type="secondary" style={{ marginTop: 8, marginBottom: 0, fontSize: 14, fontWeight: 400, lineHeight: 1.5715 }}>
            {t('auth.createYourAccount')}
          </Title>
        </div>

        {/* Registration Form */}
        <Form
          form={form}
          layout="vertical"
          onFinish={handleSubmit}
          requiredMark={false}
          initialValues={{ accountType: startAsStylist ? 'stylist' : 'customer' }}
        >
          {/* Name Fields */}
          <div className="register-form__row">
            <Form.Item
              name="firstName"
              label={t('auth.firstName')}
              rules={[{ required: true, message: t('common.required') }]}
            >
              <Input
                prefix={<UserOutlined style={{ color: '#bfbfbf' }} />}
                placeholder="John"
                size="large"
                autoComplete="given-name"
              />
            </Form.Item>

            <Form.Item
              name="lastName"
              label={t('auth.lastName')}
              rules={[{ required: true, message: t('common.required') }]}
            >
              <Input
                prefix={<UserOutlined style={{ color: '#bfbfbf' }} />}
                placeholder="Doe"
                size="large"
                autoComplete="family-name"
              />
            </Form.Item>
          </div>

          <Form.Item
            name="email"
            label={t('auth.email')}
            rules={[
              { required: true, message: t('auth.enterEmail') },
              { type: 'email', message: t('auth.invalidEmail') },
            ]}
          >
            <Input
              prefix={<MailOutlined style={{ color: '#bfbfbf' }} />}
              placeholder="you@example.com"
              size="large"
              autoComplete="email"
            />
          </Form.Item>

          <Form.Item
            name="phone"
            label={t('auth.phone')}
            rules={[{ required: true, message: t('auth.enterPhone') }]}
          >
            <Input
              prefix={<PhoneOutlined style={{ color: '#bfbfbf' }} />}
              placeholder="+389 7X XXX XXX"
              size="large"
              autoComplete="tel"
            />
          </Form.Item>

          <Form.Item
            name="address"
            label={t('checkout.address')}
            rules={[{ required: true, message: t('account.enterAddress') }]}
          >
            <Input
              prefix={<HomeOutlined style={{ color: '#bfbfbf' }} />}
              placeholder={t('auth.streetPlaceholder')}
              size="large"
              autoComplete="street-address"
            />
          </Form.Item>

          <div className="register-form__row">
            <Form.Item
              name="city"
              label={t('checkout.municipality')}
              rules={[{ required: true, message: t('account.enterMunicipality') }]}
            >
              <Select
                size="large"
                showSearch
                options={MACEDONIA_CITY_OPTIONS}
                placeholder={t('account.selectMunicipality')}
                filterOption={filterLocationOption}
                suffixIcon={<PushpinOutlined />}
                onChange={(city) => {
                  const postcode = getPostcodeForCity(city);
                  if (postcode) {
                    form.setFieldValue('postcode', postcode);
                  }
                }}
              />
            </Form.Item>

            <Form.Item
              name="postcode"
              label={t('checkout.zip')}
              rules={[{ required: true, message: t('account.enterPostcode') }]}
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
                    form.setFieldValue('city', city);
                  }
                }}
              />
            </Form.Item>
          </div>

          <Form.Item
            name="accountType"
            label={t('auth.accountType')}
            rules={[{ required: true, message: t('auth.selectAccountType') }]}
          >
            <Select size="large">
              <Option value="customer">{t('auth.customer')}</Option>
              <Option value="stylist">{t('auth.stylistProfessional')}</Option>
            </Select>
          </Form.Item>

          <Form.Item
            name="password"
            label={t('auth.password')}
            rules={[
              { required: true, message: t('auth.enterPassword') },
              { min: 8, message: t('auth.passwordMin') },
              {
                pattern: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/,
                message: t('auth.passwordRequirements'),
              },
            ]}
            hasFeedback
          >
            <Input.Password
              prefix={<LockOutlined style={{ color: '#bfbfbf' }} />}
              placeholder={t('auth.createPassword')}
              size="large"
              autoComplete="new-password"
            />
          </Form.Item>

          <Form.Item
            name="confirmPassword"
            label={t('auth.confirmPassword')}
            dependencies={['password']}
            rules={[
              { required: true, message: t('auth.confirmYourPassword') },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue('password') === value) {
                    return Promise.resolve();
                  }
                  return Promise.reject(new Error(t('auth.passwordsNoMatch')));
                },
              }),
            ]}
            hasFeedback
          >
            <Input.Password
              prefix={<LockOutlined style={{ color: '#bfbfbf' }} />}
              placeholder={t('auth.confirmYourPassword')}
              size="large"
              autoComplete="new-password"
            />
          </Form.Item>

          <Form.Item
            name="agreeToTerms"
            valuePropName="checked"
            rules={[
              {
                validator: (_, value) =>
                  value ? Promise.resolve() : Promise.reject(new Error(t('auth.mustAgreeTerms'))),
              },
            ]}
          >
            <Checkbox>
              {t('auth.agreeToTerms')}{' '}
              <Link to="/terms" target="_blank">{t('auth.termsOfService')}</Link>
              {' '}{t('auth.and')}{' '}
              <Link to="/privacy" target="_blank">{t('auth.privacyPolicy')}</Link>
            </Checkbox>
          </Form.Item>

          <Form.Item style={{ marginBottom: 16 }}>
            <Button
              type="primary"
              htmlType="submit"
              size="large"
              loading={loading}
              block
            >
              {t('auth.createAccount')}
            </Button>
          </Form.Item>
        </Form>

        {/* OAuth Divider */}
        <Divider plain>
          <Text type="secondary" style={{ fontSize: 12 }}>{t('auth.orSignUpWith')}</Text>
        </Divider>

        {/* OAuth Buttons */}
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          <AppleSignInButton
            redirect={watchedAccountType === 'stylist' ? '/stylist/request' : clientTarget}
            accountType={watchedAccountType === 'stylist' ? 'stylist' : 'customer'}
          />
          <Button
            size="large"
            block
            icon={<GoogleOutlined />}
            onClick={() => handleSocialRegister('google')}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            {t('auth.continueWithGoogle')}
          </Button>
          {/* Facebook sign-in returns once a Facebook app is set up (the API already supports it). */}
        </Space>

        {/* Login Link */}
        <div style={{ textAlign: 'center', marginTop: 24 }}>
          <Text type="secondary">
            {t('auth.haveAccount')}{' '}
            <Link to={clientTarget === '/' ? '/login' : `/login?continue=${encodeURIComponent(clientTarget)}`} style={{ fontWeight: 500 }}>
              {t('auth.signIn')}
            </Link>
          </Text>
        </div>
      </Card>
    </div>
  );
};

export default RegisterPage;
