/**
 * What the shop did with a search: showed results for a corrected word, or
 * found only products that salons can buy.
 */

import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/hooks/useAuth';
import { categoryLabel } from '@/shared/utils/storefrontCatalog';
import type { SearchInfo } from '@/types';

/** "Nothing found for “bpja”. Showing results for “boja”." */
export function CorrectedNote({ typed, search }: { typed: string; search?: SearchInfo }) {
  const { t } = useTranslation();
  if (!search?.correctedTo || search.salonOnly) return null;
  // i18n escapes nothing here: React already prints both words as plain text.
  return <p className="nl-search-note" role="status">{t('shop.searchCorrected', { typed, corrected: search.correctedTo, interpolation: { escapeValue: false } })}</p>;
}

/** Categories the typed word means, in the shopper's language: "мас" offers "Маска". */
export function SearchCategories({ search, onPick }: { search?: SearchInfo; onPick?: () => void }) {
  if (!search?.categories.length) return null;
  return <div className="nl-suggest__categories">
    {search.categories.map((category) => <Link key={category.id} to={`/shop?category=${category.id}`} onClick={onPick}><Search size={14} />{categoryLabel(category.name)}</Link>)}
  </div>;
}

export function SalonOnlyNote() {
  const { t } = useTranslation();
  const { isAuthenticated } = useAuth();
  return <div className="nl-search-salon" role="status">
    <p>{t('shop.searchSalonOnly')}</p>
    <div>
      {!isAuthenticated && <Link className="nl-button nl-button-dark" to="/login">{t('shop.searchSalonSignIn')}</Link>}
      <Link className="nl-button nl-button-secondary" to="/for-professionals">{t('nav.forProfessionals')}</Link>
    </div>
  </div>;
}
