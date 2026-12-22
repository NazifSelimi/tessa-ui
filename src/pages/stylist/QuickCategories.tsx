/** Quick order: a tile per product category, and the panel that slides up when a tile is tapped. */
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Drawer, Grid } from 'antd';
import { ArrowUpRight, Search, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useCart } from '@/hooks/useCart';
import { formatPrice } from '@/shared/utils/formatPrice';
import { categoryLabel } from '@/shared/utils/storefrontCatalog';
import type { Category, Product } from '@/types';

export function CategoryTiles({ groups, onOpen }: { groups: { category: Category; products: Product[] }[]; onOpen: (id: string) => void }) {
  const { t } = useTranslation();
  return <div className="nl-category-tiles">{groups.map(({ category, products }) => {
    const image = (products.find((product) => product.image && (product.quantity ?? 0) > 0) ?? products[0]).image;
    return <button key={category.id} type="button" className="nl-category-tile" onClick={() => onOpen(String(category.id))}>
      <span className="nl-category-tile__photo">{image && <img src={image} alt="" loading="lazy" />}</span>
      <strong>{categoryLabel(category.name)}</strong>
      <small>{t('newLook.productCount', { count: products.length })}</small>
    </button>;
  })}</div>;
}

/** Slides up on phones and in from the right on wide screens. The page underneath stays where it was. */
export function QuickPanel({ open, title, search, onSearch, searchLabel, onClose, children }: {
  open: boolean; title: string; search: string; onSearch: (value: string) => void; searchLabel: string; onClose: () => void; children: ReactNode;
}) {
  const { t } = useTranslation();
  const wide = Grid.useBreakpoint().md;
  const { itemCount, subtotal } = useCart();
  return <Drawer open={open} onClose={onClose} placement={wide ? 'right' : 'bottom'} size={wide ? 600 : '90dvh'} closable={false} title={null} destroyOnHidden rootClassName="nl-quick-panel" aria-label={title}>
    <div className="tessa-design nl-quick-panel__inner">
      <header className="nl-quick-panel__head">
        <div><h2>{title}</h2><button type="button" className="nl-icon-button" onClick={onClose} aria-label={t('newLook.closePanel')}><X size={21} /></button></div>
        <div className="nl-search"><Search size={19} /><input value={search} onChange={(event) => onSearch(event.target.value)} placeholder={searchLabel} aria-label={searchLabel} />{search && <button type="button" aria-label={t('home.clearFilters')} onClick={() => onSearch('')}><X size={17} /></button>}</div>
      </header>
      <div className="nl-quick-panel__body">{children}</div>
      <footer className="nl-quick-panel__foot"><div><strong>{formatPrice(subtotal)}</strong><small>{t('newLook.unitCount', { count: itemCount })}</small></div><Link to="/cart" className="nl-button">{t('newLook.reviewCart')}<ArrowUpRight size={16} /></Link></footer>
    </div>
  </Drawer>;
}
