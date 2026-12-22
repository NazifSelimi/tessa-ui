/**
 * Quick order, hair colours: pick a brand's colour line, then tap round
 * swatches (grouped by tone) or the shades in the brand's PDF colour chart.
 * Every tap puts one tube in the cart; the bar at the bottom sets the exact
 * number for the shade tapped last.
 */
import { useMemo, useState } from 'react';
import { Segmented } from 'antd';
import { BgColorsOutlined, FilePdfOutlined } from '@ant-design/icons';
import { Minus, Plus, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import CatalogueBook from '@/components/CatalogueBook';
import { CatalogState } from '@/components/storefront/DesignPrimitives';
import { useCart } from '@/hooks/useCart';
import { useGetProductByIdQuery } from '@/features/products/api';
import { formatPrice } from '@/shared/utils/formatPrice';
import { groupShades, type ShadeGroupKey } from '@/shared/utils/shadeGroups';
import { CART_MAX_QUANTITY } from '@/shared/utils/stockLimit';
import type { Product, ProductShade } from '@/types';

/** Generated swatches have a round-dot texture next to the ribbon image ({id}.jpg -> {id}-dot.jpg). */
const dotUrl = (swatch: string) => swatch.replace(/(\/swatches\/silk[\w-]*\/\d+)\.jpg$/, '$1-dot.jpg');
const shadeLabel = (shade: ProductShade) => shade.shadeCode || shade.shadeName || shade.name;
const brandLabel = (line: Product) => ((typeof line.brand === 'object' ? line.brand?.name : line.brand) || line.shadeFamily?.name || line.name).replace(/^Rr\b/, 'RR');

function Swatch({ url }: { url: string | null | undefined }) {
  return url ? <img src={dotUrl(url)} alt="" loading="lazy" onError={(event) => { if (event.currentTarget.src !== url) event.currentTarget.src = url; }} /> : null;
}

/** Fanola, RR Line, Oro Therapy, No Yellow: one tile per colour line. */
export function ColourLineTiles({ lines, selectedId, onSelect }: { lines: Product[]; selectedId?: string; onSelect: (line: Product) => void }) {
  const { t } = useTranslation();
  return <div className="nl-colour-lines">
    {lines.map((line) => <button key={line.id} type="button" className="nl-colour-line" aria-pressed={selectedId === undefined ? undefined : String(line.id) === selectedId} onClick={() => onSelect(line)}>
      <span className="nl-colour-line__dots" aria-hidden="true">{(line.shadePreview ?? []).slice(0, 4).map((url) => <i key={url}><Swatch url={url} /></i>)}</span>
      <strong>{brandLabel(line)}</strong>
      <small>{t('product.shadeCount', { count: line.shadeCount ?? 0 })}</small>
    </button>)}
  </div>;
}

export default function QuickColours({ line, search }: { line: Product; search: string }) {
  const { t } = useTranslation();
  const { addItem, updateQuantity, items } = useCart();
  const { currentData: detail, isFetching, error, refetch } = useGetProductByIdQuery(String(line.id));
  const [view, setView] = useState<'swatches' | 'pdf'>('swatches');
  const [tone, setTone] = useState<ShadeGroupKey | null>(null);
  const [lastId, setLastId] = useState<string | null>(null);

  const shades = useMemo(() => detail?.shades ?? [], [detail]);
  const term = search.trim().toLowerCase();
  const allGroups = groupShades(shades);
  const found = groupShades(shades.filter((shade) => !term || `${shade.shadeCode ?? ''} ${shade.shadeName ?? ''} ${shade.name}`.toLowerCase().includes(term)));
  // A search looks through every tone.
  const groups = tone && !term ? found.filter((group) => group.key === tone) : found;
  const catalogue = detail?.shadeFamily?.catalogue ?? null;
  const showPdf = view === 'pdf' && Boolean(catalogue);
  const last = shades.find((shade) => String(shade.id) === lastId) ?? null;
  const inCart = (id: string) => items.find((item) => String(item.productId) === String(id))?.quantity ?? 0;

  const add = (shade: ProductShade) => {
    if (!detail || !shade.inStock) return;
    setLastId(String(shade.id));
    if (inCart(shade.id) >= CART_MAX_QUANTITY) return;
    // Every shade of a line has the line's price. No quantity: the line's stock is not this shade's stock; checkout checks it.
    addItem({ ...detail, id: shade.id, name: shade.name, image: shade.swatch ?? detail.image, quantity: undefined, inStock: true, shades: undefined, shadeFamily: undefined, shadeCode: shade.shadeCode, shadeName: shade.shadeName } as Product, 1);
  };
  const setAmount = (shade: ProductShade, value: number) => {
    const amount = Math.min(CART_MAX_QUANTITY, Math.max(0, Math.floor(Number.isFinite(value) ? value : 0)));
    if (inCart(shade.id) === 0) { if (amount > 0) add(shade); return; }
    updateQuantity(shade.id, amount);
  };

  if (error) return <CatalogState error={error} retry={() => void refetch()} />;
  if (!detail) return <CatalogState loading={isFetching} />;

  return <div className="nl-quick-colours">
    <div className="nl-quick-colours__head">
      <div><h2>{detail.shadeFamily?.name ?? brandLabel(line)}</h2><p>{t('newLook.priceEach', { price: formatPrice(detail.stylistPrice ?? detail.price) })}</p></div>
      {catalogue && <Segmented value={view} onChange={(value) => setView(value as 'swatches' | 'pdf')} options={[
        { value: 'swatches', icon: <BgColorsOutlined />, label: t('product.catalogue.swatchesView') },
        { value: 'pdf', icon: <FilePdfOutlined />, label: t('product.catalogue.pdfView') },
      ]} />}
    </div>

    {showPdf && catalogue ? <CatalogueBook catalogue={catalogue} currentId="" /> : <>
      {allGroups.length > 2 && !term && <div className="nl-filter-pills nl-quick-colours__tones">
        <button type="button" aria-pressed={tone === null} onClick={() => setTone(null)}>{t('newLook.all')}</button>
        {allGroups.map((group) => <button key={group.key} type="button" aria-pressed={tone === group.key} onClick={() => setTone(group.key)}>{t(`product.shadeGroups.${group.key}`)}</button>)}
      </div>}
      {groups.length === 0 ? <CatalogState /> : groups.map((group) => <section key={group.key} className="nl-quick-colours__group">
        <h3>{t(`product.shadeGroups.${group.key}`)} <span>{group.shades.length}</span></h3>
        <div className="nl-quick-colours__grid">{group.shades.map((shade) => {
          const amount = inCart(shade.id);
          const title = [shade.shadeCode, shade.shadeName].filter(Boolean).join(' – ') || shade.name;
          return <button key={shade.id} type="button" disabled={!shade.inStock} title={title} onClick={() => add(shade)}
            className={`nl-quick-shade${amount ? ' is-picked' : ''}${String(shade.id) === lastId ? ' is-last' : ''}`}
            aria-label={`${t('bundles.addShade')} ${title}${shade.inStock ? '' : ` · ${t('product.outOfStock')}`}`}>
            <span className="nl-quick-shade__dot"><Swatch url={shade.swatch} />{amount > 0 && <b>{amount}</b>}</span>
            <strong>{shadeLabel(shade)}</strong>
            {shade.shadeCode && shade.shadeName && <small>{shade.shadeName}</small>}
          </button>;
        })}</div>
      </section>)}
      {last && <div className="nl-quick-picked" role="group" aria-label={last.name}>
        <span className="nl-quick-picked__dot"><Swatch url={last.swatch} /></span>
        <div className="nl-quick-picked__name"><strong>{shadeLabel(last)}</strong>{last.shadeCode && <small>{last.shadeName}</small>}</div>
        <div className="nl-quantity">
          <button type="button" disabled={inCart(last.id) === 0} aria-label={t('newLook.decrease', { name: last.name })} onClick={() => setAmount(last, inCart(last.id) - 1)}><Minus size={16} /></button>
          <input type="number" inputMode="numeric" min={0} max={CART_MAX_QUANTITY} value={inCart(last.id)} aria-label={t('newLook.quantity', { name: last.name })} onFocus={(event) => event.target.select()} onChange={(event) => setAmount(last, Number(event.target.value))} />
          <button type="button" aria-label={t('newLook.increase', { name: last.name })} onClick={() => setAmount(last, inCart(last.id) + 1)}><Plus size={16} /></button>
        </div>
        <button type="button" className="nl-quick-picked__close" aria-label={t('newLook.closePanel')} onClick={() => setLastId(null)}><X size={17} /></button>
      </div>}
    </>}
  </div>;
}
