import LanguageSwitcher from './LanguageSwitcher';

/** Top bar for one-job screens (complete profile, new password): just the language. */
export default function AuthPageHeader() {
  return (
    <header className="auth-page-header">
      <span />
      <LanguageSwitcher />
    </header>
  );
}
