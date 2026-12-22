import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Pagination } from 'antd';
import { ArrowUpRight, Check, Minus, Plus, Search, ShoppingBag, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useGetAllProductsQuery, useGetProductsQuery } from '@/features/products/api';
import { useCart } from '@/hooks/useCart';
import { useDebounce } from '@/hooks/useDebounce';
import { formatPrice } from '@/shared/utils/formatPrice';
import { CatalogState, PageHeading } from '@/components/storefront/DesignPrimitives';
import Seo from '@/shared/components/Seo';
import { categoryLabel, isInternalCategoryName, storefrontBrandName } from '@/shared/utils/storefrontCatalog';
import QuickColours, { ColourLineTiles } from './QuickColours';
import { CategoryTiles, QuickPanel } from './QuickCategories';
import type { Category, Product } from '@/types';

const COLOUR_CATEGORY = 'Hair Color';
const isLine = (product: Product) => (product.shadeCount ?? 0) > 1;
const categoryOf = (product: Product) => (typeof product.category === 'object' ? product.category : null);
const lineKey = (product: Product) => String(product.shadeFamily?.id ?? product.id);

export default function StylistQuickOrderPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { addItem, items, itemCount, subtotal } = useCart();
  const [search, setSearch] = useState('');
  const searchInput = useRef<HTMLInputElement>(null);
  const debouncedSearch = useDebounce(search.trim(), 300);
  const filterKey = debouncedSearch;
  const [pagination, setPagination] = useState({ page: 1, filterKey });
  const page = pagination.filterKey === filterKey ? pagination.page : 1;
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [added, setAdded] = useState<{ id: string; name: string; quantity: number } | null>(null);
  // The whole catalogue is loaded once, so tiles have photos and counts and every panel opens at once.
  const { data: catalogue, isLoading, error: catalogueError, refetch: refetchCatalogue } = useGetAllProductsQuery();
  const all = useMemo(() => catalogue ?? [], [catalogue]);
  const inColour = (product: Product) => categoryOf(product)?.name === COLOUR_CATEGORY;
  // Hair colours: each line comes as one product (shadeCount), the few colours outside a line as themselves.
  const lines = all.filter((product) => isLine(product) && inColour(product)).sort((a, b) => (b.shadeCount ?? 0) - (a.shadeCount ?? 0));
  const categories = useMemo(() => {
    const groups = new Map<string, { category: Category; products: Product[] }>();
    for (const product of all) {
      const category = categoryOf(product);
      if (!category || category.name === COLOUR_CATEGORY || isInternalCategoryName(category.name)) continue;
      const group = groups.get(String(category.id)) ?? { category, products: [] as Product[] };
      group.products.push(product);
      groups.set(String(category.id), group);
    }
    return [...groups.values()].sort((a, b) => b.products.length - a.products.length);
  }, [all]);
  // A search asks the server, because it also finds single shades. currentData prevents stale products from being added after it changes.
  const { currentData: data, isFetching, error, refetch } = useGetProductsQuery(
    { page, perPage: 25, search: debouncedSearch, sort: 'name_asc' },
    { skip: !debouncedSearch },
  );

  // The open panel lives in the address (?category= or ?line=), so the phone's back gesture closes it.
  const openCategory = categories.find((group) => String(group.category.id) === params.get('category'));
  const categoryProducts = openCategory?.products ?? [];
  const openLine = all.find((product) => isLine(product) && lineKey(product) === params.get('line'));
  const panelKey = openLine ? `line-${lineKey(openLine)}` : openCategory ? `category-${openCategory.category.id}` : '';
  const [panel, setPanel] = useState({ key: '', search: '', brand: '' });
  const filters = panel.key === panelKey ? panel : { key: panelKey, search: '', brand: '' };
  const openPanel = (next: Record<string, string>) => setParams(next, { state: { panel: true } });
  const closePanel = () => { if ((location.state as { panel?: boolean } | null)?.panel) navigate(-1); else setParams({}, { replace: true }); };
  const showLine = (product: Product) => openPanel({ ...(openCategory ? { category: String(openCategory.category.id) } : {}), line: lineKey(product) });

  const matches = (product: Product) => `${product.name} ${storefrontBrandName(product)}`.toLowerCase().includes(filters.search.trim().toLowerCase());
  const brands = [...new Set(categoryProducts.map(storefrontBrandName).filter(Boolean))].sort();
  const shown = categoryProducts.filter((product) => matches(product) && (!filters.brand || storefrontBrandName(product) === filters.brand));
  // Toners and correctors of the brand, below its shades.
  const extras = openLine && inColour(openLine) ? all.filter((product) => inColour(product) && !isLine(product) && storefrontBrandName(product) === storefrontBrandName(openLine) && matches(product)) : [];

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
        // A line with shades (e.g. colour masks): one row that opens the shade picker.
        if (isLine(product)) return <article className="nl-quick-row" key={product.id}>
          <Link className="nl-quick-product" to={`/product/${product.id}`}><img src={product.image || '/placeholder.svg'} alt="" /><div><strong>{product.shadeFamily?.name ?? product.name}</strong><small>{t('product.shadeCount', { count: product.shadeCount })}</small><b className="nl-quick-mobile-price">{formatPrice(product.stylistPrice ?? product.price)}</b></div></Link>
          <b className="nl-quick-price">{formatPrice(product.stylistPrice ?? product.price)}</b><span className="nl-quick-stock" />
          <div className="nl-quick-row-controls"><button type="button" className="nl-quick-add nl-quick-choose" onClick={() => showLine(product)}>{t('product.chooseShade')}</button></div>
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
    <PageHeading eyebrow={t('nav.quickOrder')} title={t('nav.quickOrder')} description={t('newLook.quickPick')} />
    <div className="nl-quick-toolbar"><div className="nl-search"><Search size={20} /><input ref={searchInput} value={search} onChange={e => setSearch(e.target.value)} placeholder={t('newLook.searchPlaceholder')} aria-label={t('newLook.search')} />{search && <button aria-label={t('home.clearFilters')} onClick={() => setSearch('')}><X size={17} /></button>}</div></div>
    <div className="nl-quick-layout"><div className="nl-quick-main">
    {!debouncedSearch ? !catalogue ? <CatalogState loading={isLoading} error={catalogueError} retry={() => void refetchCatalogue()} /> : <>
      {lines.length > 0 && <section className="nl-quick-lines"><h2 className="nl-quick-section">{t('newLook.hairColours')}</h2><ColourLineTiles lines={lines} onSelect={showLine} /></section>}
      <section><h2 className="nl-quick-section">{t('newLook.products')}</h2><CategoryTiles groups={categories} onOpen={(id) => openPanel({ category: id })} /></section>
    </> :
    <div className="nl-quick-list nl-card">
      <div className="nl-quick-list-head"><span>{t('newLook.products')}</span><span>{t('product.price')}</span><span>{t('newLook.stock')}</span><span>{t('newLook.quantityLabel')}</span></div>
      {error ? <CatalogState error={error} retry={() => void refetch()} /> : !data ? <CatalogState loading={isFetching} /> : !data.data.length ? <CatalogState /> : data.data.map(renderRow)}
      {data && data.meta.last_page > 1 && <div className="nl-pagination"><Pagination current={page} total={data.meta.total} pageSize={data.meta.per_page} showSizeChanger={false} onChange={page => setPagination({ page, filterKey })} /></div>}
    </div>}
    </div><aside className="nl-quick-summary-card nl-card"><span className="nl-eyebrow">{t('newLook.currentOrder')}</span><h2>{t('newLook.thisOrder')}</h2><strong className="nl-quick-subtotal">{formatPrice(subtotal)}</strong><p>{`${t('newLook.unitCount', { count: itemCount })} · ${t('newLook.productCount', { count: items.length })}`}</p><div className="nl-summary-line"><span>{t('cart.subtotal')}</span><b>{formatPrice(subtotal)}</b></div><small>{t('newLook.checkoutCalculation')}</small><Link to="/cart" className="nl-button"><ShoppingBag size={17} />{t('newLook.reviewCart')}<ArrowUpRight size={17} /></Link></aside></div>
    <QuickPanel open={Boolean(panelKey)} onClose={closePanel} title={openLine ? openLine.shadeFamily?.name ?? openLine.name : openCategory ? categoryLabel(openCategory.category.name) : ''}
      search={filters.search} onSearch={(value) => setPanel({ ...filters, search: value })} searchLabel={t(openLine ? 'product.searchShades' : 'newLook.search')}>
      {openLine ? <>
        <QuickColours key={panelKey} line={openLine} search={filters.search} />
        {extras.length > 0 && <><h2 className="nl-quick-section nl-quick-extras">{t('newLook.moreFromLine')}</h2><div className="nl-quick-list nl-card">{extras.map(renderRow)}</div></>}
      </> : openCategory && <>
        {brands.length > 1 && <div className="nl-filter-pills"><button type="button" aria-pressed={!filters.brand} onClick={() => setPanel({ ...filters, brand: '' })}>{t('newLook.all')}</button>{brands.map((brand) => <button key={brand} type="button" aria-pressed={filters.brand === brand} onClick={() => setPanel({ ...filters, brand })}>{brand}</button>)}</div>}
        {!shown.length ? <CatalogState /> : <div className="nl-quick-list nl-card">{shown.map(renderRow)}</div>}
      </>}
    </QuickPanel>
    <p className="nl-add-feedback" role="status" aria-live="polite">{added ? t('newLook.addedQuantity', { count: added.quantity, name: added.name }) : ''}</p>
    <div className="nl-quick-mobile-summary"><div><strong>{formatPrice(subtotal)}</strong><small>{`${t('newLook.unitCount', { count: itemCount })} · ${t('newLook.productCount', { count: items.length })}`}</small></div><Link to="/cart" className="nl-button">{t('newLook.reviewCart')}<ArrowUpRight size={16} /></Link></div>
  </div>;
}
