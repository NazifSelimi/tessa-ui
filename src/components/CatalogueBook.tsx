/**
 * A colour line's brand catalogue as a book: turn pages with the arrows,
 * a swipe or the arrow keys; every shade Tessa sells is clickable and can be
 * added to the cart from a small card. Opens on the page with the shade
 * being viewed, which is highlighted.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { App, Button, Popover, Spin } from 'antd';
import { LeftOutlined, RightOutlined, ShoppingCartOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import PriceDisplay from '@/components/PriceDisplay';
import { useCart } from '@/hooks/useCart';
import { useGetProductByIdQuery } from '@/features/products/api';
import type { ShadeCatalogue } from '@/types';

type Spot = ShadeCatalogue['pages'][number]['spots'][number];

/** Zoom steps: 1 = the whole page fits; higher steps make the page that many times wider. */
const ZOOM_LEVELS = [1, 1.5, 2, 3] as const;
const PHONE_ZOOM = 1.5;

interface CatalogueBookProps {
  catalogue: ShadeCatalogue;
  currentId: string | number;
  /** Inside an offer picker: a shade goes into the picker (not the cart) and there is no "view product" link. */
  onPick?: (productId: string) => void;
}

function SpotCard({ spot, onDone, onPick }: { spot: Spot; onDone: () => void; onPick?: (productId: string) => void }) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const { addItem } = useCart();
  const { data: product, isFetching } = useGetProductByIdQuery(spot.productId!, { skip: !spot.productId });
  const inStock = product ? (product.inStock ?? (product.quantity ?? 0) > 0) : Boolean(spot.inStock);

  return (
    <div className="catalogue-spot-card">
      <strong className="catalogue-spot-card__code">{spot.code}</strong>
      {spot.name && <span className="catalogue-spot-card__name">{spot.name}</span>}
      {isFetching && !product ? <Spin size="small" /> : product && <PriceDisplay product={product} />}
      <div className="catalogue-spot-card__actions">
        <Button
          type="primary"
          size="small"
          icon={<ShoppingCartOutlined />}
          disabled={!product || !inStock}
          onClick={() => {
            if (!product) return;
            if (onPick) {
              onPick(String(product.id));
              onDone();
              return;
            }
            addItem(product, 1);
            message.success(`${product.name} ${t('product.addedToCart')}`);
            onDone();
          }}
        >
          {!inStock ? t('product.outOfStock') : onPick ? t('bundles.addShade') : t('product.addToCart')}
        </Button>
        {!onPick && <Link to={`/product/${spot.productId}`} onClick={onDone}>{t('product.catalogue.viewProduct')}</Link>}
      </div>
    </div>
  );
}

export default function CatalogueBook({ catalogue, currentId, onPick }: CatalogueBookProps) {
  const { t } = useTranslation();
  const pages = catalogue.pages;
  const currentPage = useMemo(
    () => Math.max(0, pages.findIndex((page) => page.spots.some((spot) => spot.productId === String(currentId)))),
    [pages, currentId],
  );
  const [index, setIndex] = useState(currentPage);
  const [direction, setDirection] = useState<'next' | 'prev'>('next');
  // Phones open at 1.5x: a whole catalogue page is too small to judge a colour on a phone screen.
  const [zoomStep, setZoomStep] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia?.('(max-width: 640px)').matches === true
      ? ZOOM_LEVELS.indexOf(PHONE_ZOOM)
      : 0,
  );
  const zoom = ZOOM_LEVELS[zoomStep];
  const zoomed = zoom > 1;
  const stageRef = useRef<HTMLDivElement>(null);
  const [openSpot, setOpenSpot] = useState<string | null>(null);
  const touchStart = useRef<number | null>(null);

  // Arriving on another shade: open the book at that shade's page.
  useEffect(() => { setIndex(currentPage); setOpenSpot(null); }, [currentPage]);

  // Zoomed in: centre the shade being viewed (or the page's top-left) in the visible area.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || zoom <= 1) return;
    const pageEl = stage.querySelector<HTMLElement>('.catalogue-book__page');
    const spot = stage.querySelector<HTMLElement>('.catalogue-spot--current');
    if (!pageEl || !spot) {
      stage.scrollTo({ left: 0, top: 0 });
      return;
    }
    stage.scrollTo({
      left: pageEl.offsetLeft + spot.offsetLeft + spot.offsetWidth / 2 - stage.clientWidth / 2,
      top: pageEl.offsetTop + spot.offsetTop + spot.offsetHeight / 2 - stage.clientHeight / 2,
    });
  }, [index, zoom]);

  const turn = (to: number) => {
    if (to < 0 || to >= pages.length || to === index) return;
    setDirection(to > index ? 'next' : 'prev');
    setIndex(to);
    setOpenSpot(null);
  };

  const page = pages[index];
  if (!page) return null;

  return (
    <section className="catalogue-book" aria-label={catalogue.title}>
      <div className="catalogue-book__header">
        <h3 className="catalogue-book__title">{catalogue.title}</h3>
        {pages.some((p) => p.spots.some((spot) => spot.productId)) && (
          <span className="catalogue-book__hint">{t(zoomed ? 'product.catalogue.dragHint' : 'product.catalogue.hint')}</span>
        )}
      </div>

      <div
        ref={stageRef}
        className={`catalogue-book__stage${zoomed ? ' catalogue-book__stage--zoomed' : ''}`}
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight') turn(index + 1);
          if (event.key === 'ArrowLeft') turn(index - 1);
        }}
        onTouchStart={(event) => { touchStart.current = event.touches[0].clientX; }}
        onTouchEnd={(event) => {
          if (zoomed || touchStart.current === null) return;
          const dx = event.changedTouches[0].clientX - touchStart.current;
          if (Math.abs(dx) > 50) turn(dx < 0 ? index + 1 : index - 1);
          touchStart.current = null;
        }}
      >
        <div
          key={index}
          className={`catalogue-book__page catalogue-book__page--${direction}`}
          // At 1x as wide as fits both the stage width and its height; each zoom step multiplies that width.
          // The page keeps its shape, so the spots (placed in %) stay on their swatches at every level.
          style={{
            aspectRatio: `${page.width} / ${page.height}`,
            width: `calc(${zoom} * min(100%, calc(var(--catalogue-page-h) * ${page.width / page.height})))`,
          }}
        >
          <img src={page.image} alt={`${catalogue.title} – ${index + 1}`} draggable={false} loading="lazy" />
          {page.spots.filter((spot) => spot.productId).map((spot) => {
            const key = `${spot.code}-${spot.x}-${spot.y}`;
            const current = spot.productId === String(currentId);
            return (
              <Popover
                key={key}
                trigger="click"
                open={openSpot === key}
                onOpenChange={(open) => setOpenSpot(open ? key : null)}
                content={<SpotCard spot={spot} onDone={() => setOpenSpot(null)} onPick={onPick} />}
                destroyOnHidden
              >
                <button
                  type="button"
                  className={`catalogue-spot${current ? ' catalogue-spot--current' : ''}${spot.inStock === false ? ' catalogue-spot--out' : ''}`}
                  style={{ left: `${spot.x * 100}%`, top: `${spot.y * 100}%`, width: `${spot.w * 100}%`, height: `${spot.h * 100}%` }}
                  aria-label={[spot.code, spot.name].filter(Boolean).join(' – ')}
                  title={[spot.code, spot.name].filter(Boolean).join(' – ')}
                />
              </Popover>
            );
          })}
        </div>
      </div>

      <div className="catalogue-book__controls">
        <Button shape="circle" icon={<LeftOutlined />} disabled={index === 0} onClick={() => turn(index - 1)} aria-label={t('product.catalogue.previous')} />
        <div className="catalogue-book__pages" role="tablist">
          {pages.map((_, i) => (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={i === index}
              className={`catalogue-book__dot${i === index ? ' catalogue-book__dot--active' : ''}`}
              onClick={() => turn(i)}
              aria-label={t('product.catalogue.page', { page: i + 1, count: pages.length })}
            />
          ))}
        </div>
        <span className="catalogue-book__count">{index + 1} / {pages.length}</span>
        <Button shape="circle" icon={<RightOutlined />} disabled={index === pages.length - 1} onClick={() => turn(index + 1)} aria-label={t('product.catalogue.next')} />
        <div className="catalogue-book__zoom" role="group" aria-label={t('product.catalogue.zoomLevel')}>
          {zoomStep > 0 && (
            <Button
              shape="circle"
              onClick={() => setZoomStep((step) => Math.max(0, step - 1))}
              aria-label={t('product.catalogue.zoomOut')}
              title={t('product.catalogue.zoomOut')}
            >
              −
            </Button>
          )}
          <span className="catalogue-book__zoom-level" aria-live="polite">{Math.round(zoom * 100)}%</span>
          {zoomStep < ZOOM_LEVELS.length - 1 && (
            <Button
              shape="circle"
              onClick={() => setZoomStep((step) => Math.min(ZOOM_LEVELS.length - 1, step + 1))}
              aria-label={t('product.catalogue.zoomIn')}
              title={t('product.catalogue.zoomIn')}
            >
              +
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
