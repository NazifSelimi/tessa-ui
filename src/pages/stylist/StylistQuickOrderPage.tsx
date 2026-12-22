import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Pagination } from 'antd';
import { ArrowUpRight, Check, Minus, Plus, Search, ShoppingBag, X, Zap } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useGetCategoriesQuery, useGetProductsQuery } from '@/features/products/api';
import { useCart } from '@/hooks/useCart';
import { useDebounce } from '@/hooks/useDebounce';
import { formatPrice } from '@/shared/utils/formatPrice';
import { CatalogState, PageHeading } from '@/components/storefront/DesignPrimitives';
import Seo from '@/shared/components/Seo';
import { storefrontBrandName } from '@/shared/utils/storefrontCatalog';
import QuickColours, { ColourLineTiles } from './QuickColours';
import type { Product } from '@/types';

const COLOUR_CATEGORY = 'Hair Color';

export default function StylistQuickOrderPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const isColorRestock = params.get('restock') === 'colors';
  const { addItem, items, itemCount, subtotal } = useCart();
  const [search, setSearch] = useState('');
  const searchInput = useRef<HTMLInputElement>(null);
  const debouncedSearch = useDebounce(search.trim(), 300);
  const filterKey = JSON.stringify([debouncedSearch, isColorRestock]);
  const [pagination, setPagination] = useState({ page: 1, filterKey });
  const page = pagination.filterKey === filterKey ? pagination.page : 1;
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [added, setAdded] = useState<{ id: string; name: string; quantity: number } | null>(null);
  // A declarative subscription survives StrictMode without aborting its own first request.
  // currentData prevents stale products from being added after the search/filter changes.
  const { data: categories, isLoading: categoriesLoading } = useGetCategoriesQuery();
  const colourCategory = categories?.find((category) => category.name === COLOUR_CATEGORY);
  // Hair colours: each line comes as one product (shadeCount), the few colours outside a line as themselves.
  const colours = useGetProductsQuery({ category: String(colourCategory?.id), perPage: 100, sort: 'name_asc' }, { skip: !colourCategory });
  const lines = (colours.data?.data ?? []).filter((product) => (product.shadeCount ?? 0) > 1).sort((a, b) => (b.shadeCount ?? 0) - (a.shadeCount ?? 0));
  const line = lines.find((item) => item.shadeFamily?.id === params.get('line')) ?? lines[0];
  const brandOf = (product: Product) => (typeof product.brand === 'object' ? product.brand?.id : product.brand);
  const matches = (product: Product) => product.name.toLowerCase().includes(search.trim().toLowerCase());
  const extras = (colours.data?.data ?? []).filter((product) => line && !((product.shadeCount ?? 0) > 1) && brandOf(product) === brandOf(line) && matches(product));
  // "All" lists everything except hair colours, which have their own picker; a search still finds single shades.
  const otherCategories = colourCategory && !debouncedSearch ? categories?.filter((category) => category.id !== colourCategory.id).map((category) => category.id).join(',') : undefined;
  const { currentData: data, isFetching, error, refetch } = useGetProductsQuery(
    { page, perPage: 25, search: debouncedSearch || undefined, category_ids: otherCategories || undefined, sort: 'name_asc' },
    { skip: isColorRestock || categoriesLoading },
  );
  const openLine = (item: Product) => { setSearch(''); setParams({ restock: 'colors', ...(item.shadeFamily ? { line: item.shadeFamily.id } : {}) }); };

  useEffect(() => {
    if (!added) return;
    const timer = window.setTimeout(() => setAdded(null), 1800);
    return () => window.clearTimeout(timer);
  }, [added]);

  const stockOf = (product: Product) => product.quantity ?? 0;
  const remaining = (product: Product) => Math.max(0, stockOf(product) - (items.find(item => String(item.productId) === String(product.id))?.quantity || 0));
  const quantityFor = (product: Product) => Math.max(1, Math.min(quantities[product.id] || 1, remaining(product) || 1));
  const setQuantity = (product: Product, value: number) => setQuantities(previous => ({ ...previous, [product.id]: Math.max(1, Math.min(Math.floor(Number.isFinite(value) ? value : 1), remaining(product) || 1)) }));
  const addProduct = (product: Product) => {
    if (remaining(product) <= 0) return;
    const quantity = quantityFor(product);
    addItem({ ...product, inStock: stockOf(product) > 0 }, quantity);
    setAdded({ id: String(product.id), name: product.name, quantity });
    setQuantities(previous => ({ ...previous, [product.id]: 1 }));
  };

  const renderRow = (product: Product) => {
        // Any other line with shades (e.g. colour masks): one row, the shade is picked on its page.
        if ((product.shadeCount ?? 0) > 1) return <article className="nl-quick-row" key={product.id}>
          <Link className="nl-quick-product" to={`/product/${product.id}`}><img src={product.image || '/placeholder.svg'} alt="" /><div><strong>{product.shadeFamily?.name ?? product.name}</strong><small>{t('product.shadeCount', { count: product.shadeCount })}</small><b className="nl-quick-mobile-price">{formatPrice(product.stylistPrice ?? product.price)}</b></div></Link>
          <b className="nl-quick-price">{formatPrice(product.stylistPrice ?? product.price)}</b><span className="nl-quick-stock" />
          <div className="nl-quick-row-controls"><Link className="nl-quick-add nl-quick-choose" to={`/product/${product.id}`}>{t('product.chooseShade')}</Link></div>
        </article>;
        const available = remaining(product);
        const quantity = quantityFor(product);
        return <article className={`nl-quick-row ${added?.id === String(product.id) ? 'nl-quick-row-added' : ''}`} key={product.id}>
          <Link className="nl-quick-product" to={`/product/${product.id}`}><img src={product.swatch || product.image || '/placeholder.svg'} alt="" onError={e => { if (!e.currentTarget.src.endsWith('/placeholder.svg')) e.currentTarget.src = '/placeholder.svg'; }} /><div><strong>{product.name}</strong><small>{storefrontBrandName(product) || t('newLook.professionalPrice')}</small><b className="nl-quick-mobile-price">{formatPrice(product.stylistPrice ?? product.price)}</b></div></Link>
          <b className="nl-quick-price">{formatPrice(product.stylistPrice ?? product.price)}</b>
          <span className={`nl-quick-stock ${stockOf(product) <= 0 ? 'is-out' : ''}`}><i />{stockOf(product) > 0 ? t('newLook.inStock') : t('product.outOfStock')}</span>
          <div className="nl-quick-row-controls"><div className="nl-quantity">
            <button disabled={quantity <= 1 || available <= 0} aria-label={t('newLook.decrease', { name: product.name })} onClick={() => setQuantity(product, quantity - 1)}><Minus size={15} /></button>
            <input type="number" inputMode="numeric" min={1} max={available || 1} value={quantity} disabled={available <= 0} aria-label={t('newLook.quantity', { name: product.name })} onChange={e => setQuantity(product, Number(e.target.value))} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addProduct(product); } }} />
            <button disabled={quantity >= available} aria-label={t('newLook.increase', { name: product.name })} onClick={() => setQuantity(product, quantity + 1)}><Plus size={15} /></button>
          </div><button className="nl-quick-add" disabled={available <= 0} aria-label={`${t('product.addToCart')}: ${product.name}`} onClick={() => addProduct(product)}>{added?.id === String(product.id) ? <Check size={16} /> : <Plus size={16} />}{added?.id === String(product.id) ? t('newLook.added') : t('newLook.add')}</button></div>
        </article>;
  };

  return <div className="nl-quick-page">
    <Seo title={t('nav.quickOrder')} description={t('newLook.quickInstructions')} noIndex />
    <PageHeading eyebrow={t('nav.quickOrder')} title={isColorRestock ? t('stylistWorkspace.quickColorRestockTitle') : t('nav.quickOrder')} description={t(isColorRestock ? 'newLook.tapShade' : 'newLook.quickInstructions')} />
    <div className="nl-quick-toolbar"><div className="nl-search"><Search size={20} /><input ref={searchInput} value={search} onChange={e => setSearch(e.target.value)} placeholder={t(isColorRestock ? 'product.searchShades' : 'newLook.searchPlaceholder')} aria-label={t('newLook.search')} />{search && <button aria-label={t('home.clearFilters')} onClick={() => setSearch('')}><X size={17} /></button>}</div><div className="nl-filter-pills"><button aria-pressed={!isColorRestock} onClick={() => setParams({})}>{t('newLook.all')}</button><button aria-pressed={isColorRestock} onClick={() => setParams({ restock: 'colors' })}>{t('newLook.colors')}</button></div></div>
    <div className="nl-quick-layout"><div className="nl-quick-main">
    {isColorRestock ? <>
      {colours.error ? <CatalogState error={colours.error} retry={() => void colours.refetch()} /> : !line ? <CatalogState loading={categoriesLoading || colours.isLoading} /> : <>
        <ColourLineTiles lines={lines} selectedId={String(line.id)} onSelect={openLine} />
        <div className="nl-card nl-quick-colours-card"><QuickColours key={line.id} line={line} search={search} /></div>
        {extras.length > 0 && <><h2 className="nl-quick-section">{t('newLook.moreFromLine')}</h2><div className="nl-quick-list nl-card">{extras.map(renderRow)}</div></>}
      </>}
    </> : <>
    {!debouncedSearch && lines.length > 0 && <section className="nl-quick-lines"><h2 className="nl-quick-section">{t('newLook.hairColours')}</h2><ColourLineTiles lines={lines} onSelect={openLine} /></section>}
    <div className="nl-quick-list nl-card">
      <div className="nl-quick-list-head"><span>{t('newLook.products')}</span><span>{t('product.price')}</span><span>{t('newLook.stock')}</span><span>{t('newLook.quantityLabel')}</span></div>
      {error ? <CatalogState error={error} retry={() => void refetch()} /> : !data ? <CatalogState loading={isFetching} /> : !data.data.length ? <CatalogState /> : data.data.map(renderRow)}
      {data && data.meta.last_page > 1 && <div className="nl-pagination"><Pagination current={page} total={data.meta.total} pageSize={data.meta.per_page} showSizeChanger={false} onChange={page => setPagination({ page, filterKey })} /></div>}
    </div></>}
    </div><aside className="nl-quick-summary-card nl-card"><span className="nl-eyebrow">{t('newLook.currentOrder')}</span><h2>{t('newLook.thisOrder')}</h2><strong className="nl-quick-subtotal">{formatPrice(subtotal)}</strong><p>{`${t('newLook.unitCount', { count: itemCount })} · ${t('newLook.productCount', { count: items.length })}`}</p><div className="nl-summary-line"><span>{t('cart.subtotal')}</span><b>{formatPrice(subtotal)}</b></div><small>{t('newLook.checkoutCalculation')}</small><Link to="/cart" className="nl-button"><ShoppingBag size={17} />{t('newLook.reviewCart')}<ArrowUpRight size={17} /></Link><Link to="/stylist/quick-order?restock=colors" className="nl-summary-colors"><Zap size={16} />{t('stylistWorkspace.quickColorRestockAction')}</Link></aside></div>
    <p className="nl-add-feedback" role="status" aria-live="polite">{added ? t('newLook.addedQuantity', { count: added.quantity, name: added.name }) : ''}</p>
    <div className="nl-quick-mobile-summary"><div><strong>{formatPrice(subtotal)}</strong><small>{`${t('newLook.unitCount', { count: itemCount })} · ${t('newLook.productCount', { count: items.length })}`}</small></div><Link to="/cart" className="nl-button">{t('newLook.reviewCart')}<ArrowUpRight size={16} /></Link></div>
  </div>;
}
