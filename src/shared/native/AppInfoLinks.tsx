import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { isNativeApp } from './platform';

/**
 * Contact and legal pages for the iPhone / Android app, which has no website footer.
 * Shown on the Profile tab (sign-in page and My account). Renders nothing in a browser.
 */
const LINKS = [
  { to: '/contact', key: 'footer.contactUs' },
  { to: '/privacy', key: 'footer.privacyPolicy' },
  { to: '/terms', key: 'footer.termsOfService' },
  { to: '/returns', key: 'footer.returns' },
  { to: '/delivery', key: 'footer.delivery' },
];

export default function AppInfoLinks() {
  const { t } = useTranslation();
  if (!isNativeApp()) return null;
  return (
    <nav
      aria-label={t('footer.contactUs')}
      style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '6px 16px', margin: '20px 0 8px', fontSize: 14 }}
    >
      {LINKS.map(({ to, key }) => (
        <Link key={to} to={to} style={{ color: '#7f3d4e' }}>{t(key)}</Link>
      ))}
    </nav>
  );
}
