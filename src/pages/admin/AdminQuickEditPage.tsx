/**
 * Quick edit (/admin/quick-edit): every product in one list, like Quick order.
 * Price, salon price and stock save as soon as you leave the box or press Enter;
 * "На сајт" hides or shows the product; the price list (Ценовник) sits under each
 * price so its value can be taken with one click. "Врати" undoes the last change.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, App, Button, Select, Spin, Switch, Upload } from 'antd';
import { Check, Minus, Plus, RotateCcw, Search, Upload as UploadIcon, X } from 'lucide-react';
import { useAppSelector } from '@/app/hooks';
import { selectToken } from '@/features/auth/slice';
import {
  loadQuickEdit, saveProduct, undoProduct, updateListRow, uploadPriceList,
  type QuickEditChange, type QuickEditData, type QuickEditProduct, type PriceListRow,
} from '@/features/quickedit/api';
import './AdminQuickEditPage.css';

type Filter = 'all' | 'diff' | 'nolist' | 'out' | 'hidden' | 'edited' | 'unmatched';
const PAGE = 60;

const money = (v: number | null | undefined) => (v == null ? '—' : Math.round(v).toLocaleString('mk-MK'));
const differs = (site: number | null, list: number | null | undefined) => list != null && (site == null || Math.round(site * 100) !== Math.round(list * 100));
const listDiffers = (p: QuickEditProduct) => !!p.list && (differs(p.price, p.list.retail) || differs(p.stylistPrice, p.list.salon));
const editedToday = (p: QuickEditProduct) => !!p.lastEditAt && new Date(p.lastEditAt).toDateString() === new Date().toDateString();
const words = (s: string) => s.toLowerCase().split(/\s+/).filter(Boolean);

export default function AdminQuickEditPage() {
  const token = useAppSelector(selectToken);
  const { message } = App.useApp();
  const [data, setData] = useState<QuickEditData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const viewKey = `${filter}|${search}`;
  const [paging, setPaging] = useState({ shown: PAGE, viewKey });
  const shown = paging.viewKey === viewKey ? paging.shown : PAGE;
  const showMore = () => setPaging({ shown: shown + PAGE, viewKey });
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await loadQuickEdit(token));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [token]);
  useEffect(() => { void load(); }, [load]);

  const replace = (product: QuickEditProduct) => setData((d) => d && { ...d, products: d.products.map((p) => (p.id === product.id ? product : p)) });

  const counts = useMemo(() => {
    const ps = data?.products ?? [];
    return {
      all: ps.length,
      diff: ps.filter(listDiffers).length,
      nolist: ps.filter((p) => !p.list).length,
      out: ps.filter((p) => p.stock <= 0).length,
      hidden: ps.filter((p) => !p.visible).length,
      edited: ps.filter(editedToday).length,
      unmatched: data?.unmatched.length ?? 0,
    };
  }, [data]);

  const terms = words(search);
  const matches = (...texts: (string | null | undefined)[]) => {
    const hay = texts.filter(Boolean).join(' ').toLowerCase();
    return terms.every((t) => hay.includes(t));
  };

  const products = useMemo(() => (data?.products ?? []).filter((p) => {
    const keep = filter === 'all' || (filter === 'diff' && listDiffers(p)) || (filter === 'nolist' && !p.list)
      || (filter === 'out' && p.stock <= 0) || (filter === 'hidden' && !p.visible) || (filter === 'edited' && editedToday(p));
    return keep && matches(p.name, p.brand, p.code, p.list?.name, p.list?.code, String(p.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [data, filter, search]);

  const unmatched = useMemo(() => (data?.unmatched ?? []).filter((r) => matches(r.name, r.code)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, search]);

  const productOptions = useMemo(() => (data?.products ?? []).map((p) => ({
    value: p.id,
    label: `${p.name}${p.brand ? ` · ${p.brand}` : ''}${p.code ? ` · ${p.code}` : ''}`,
  })), [data]);

  const upload = async (file: File) => {
    setUploading(true);
    try {
      const { rows } = await uploadPriceList(token, file);
      message.success(`Ценовникот е вчитан: ${rows} реда`);
      await load();
    } catch (e) {
      message.error((e as Error).message);
    } finally {
      setUploading(false);
    }
    return false;
  };

  const pair = async (row: PriceListRow, change: { product_id?: number | null; status?: PriceListRow['status'] }) => {
    try {
      await updateListRow(token, row.id, change);
      message.success(change.product_id ? 'Поврзано' : 'Зачувано');
      await load();
    } catch (e) {
      message.error((e as Error).message);
    }
  };

  const filters: [Filter, string][] = [
    ['all', 'Сите'], ['diff', 'Разлика со ценовник'], ['out', 'Без залиха'], ['hidden', 'Скриени'],
    ['nolist', 'Ги нема во ценовник'], ['unmatched', 'Од ценовник, ги нема на сајт'], ['edited', 'Променети денес'],
  ];

  return (
    <div className="qe-page">
      <div className="qe-head">
        <div>
          <h1>Брзо уредување</h1>
          <p>Промени цена, салонска цена и залиха. Се зачувува веднаш кога ќе излезеш од полето или ќе притиснеш Enter.</p>
        </div>
        <div className="qe-list-info">
          {data?.list.rows ? <span>Ценовник: <b>{data.list.source}</b> · {data.list.rows} реда{data.list.importedAt ? ` · ${new Date(data.list.importedAt).toLocaleDateString('mk-MK')}` : ''}</span> : <span>Нема вчитан ценовник</span>}
          <Upload accept=".xlsx,.xls,.csv,.ods" showUploadList={false} beforeUpload={(file) => upload(file)}>
            <Button icon={<UploadIcon size={15} />} loading={uploading}>Вчитај ценовник</Button>
          </Upload>
          <small>Excel или CSV. Од Numbers: Датотека → Извези во → Excel.</small>
        </div>
      </div>

      <div className="qe-toolbar">
        <div className="qe-search"><Search size={18} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Барај по име, бренд или шифра…" aria-label="Барај" />{search && <button aria-label="Исчисти" onClick={() => setSearch('')}><X size={16} /></button>}</div>
        <div className="qe-pills">
          {filters.map(([key, label]) => (
            <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>{label} <span>{counts[key]}</span></button>
          ))}
        </div>
      </div>

      {error && <Alert type="error" showIcon message={error} action={<Button size="small" onClick={() => void load()}>Пак</Button>} />}
      {!data && !error && <div className="qe-loading"><Spin /></div>}

      {data && filter !== 'unmatched' && (
        <div className="qe-list">
          <div className="qe-list-head"><span>Производ</span><span>Малопродажна</span><span>Салон</span><span>Залиха</span><span>На сајт</span><span /></div>
          {products.slice(0, shown).map((p) => <ProductRow key={p.id} product={p} token={token} onSaved={replace} />)}
          {!products.length && <div className="qe-empty">Нема производи тука.</div>}
          {products.length > shown && <button className="qe-more" onClick={showMore}>Покажи уште ({products.length - shown})</button>}
        </div>
      )}

      {data && filter === 'unmatched' && (
        <div className="qe-list">
          <p className="qe-note">Овие шифри од ценовникот ги нема на ниту еден производ. Ако производот постои под друга шифра, поврзи го – тогаш цените од ценовникот ќе се покажат кај него.</p>
          {unmatched.slice(0, shown).map((r) => (
            <div className="qe-unmatched" key={r.id}>
              <div className="qe-name"><strong>{r.name}</strong><small>шифра {r.code ?? '—'}</small><span className="qe-tag qe-tag-blue">⊘ Не е на сајт</span></div>
              <div className="qe-unmatched-prices"><span>Малопродажна <b>{money(r.retail)}</b></span><span>Салон <b>{money(r.salon)}</b></span></div>
              <Select showSearch allowClear placeholder="Поврзи со производ…" options={productOptions} optionFilterProp="label" className="qe-pair" onChange={(id) => id && void pair(r, { product_id: id })} />
            </div>
          ))}
          {!unmatched.length && <div className="qe-empty">Сите шифри од ценовникот се на сајтот.</div>}
          {unmatched.length > shown && <button className="qe-more" onClick={showMore}>Покажи уште ({unmatched.length - shown})</button>}
        </div>
      )}
    </div>
  );
}

function ProductRow({ product: p, token, onSaved }: { product: QuickEditProduct; token: string | null; onSaved: (p: QuickEditProduct) => void }) {
  const { message } = App.useApp();
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  // The typed stock belongs to the stock it was typed over; a new value from the server replaces it.
  const [stockDraft, setStockDraft] = useState({ base: p.stock, value: String(p.stock) });
  const stock = stockDraft.base === p.stock ? stockDraft.value : String(p.stock);
  const setStock = (value: string) => setStockDraft({ base: p.stock, value });
  const stockTimer = useRef<number | undefined>(undefined);

  const save = async (change: QuickEditChange) => {
    setState('saving');
    try {
      onSaved(await saveProduct(token, p.id, change));
      setState('saved');
      window.setTimeout(() => setState((s) => (s === 'saved' ? 'idle' : s)), 2000);
    } catch (e) {
      setState('idle');
      message.error((e as Error).message);
    }
  };

  const undo = async () => {
    setState('saving');
    try {
      onSaved(await undoProduct(token, p.id));
      message.success('Вратено');
    } catch (e) {
      message.error((e as Error).message);
    } finally {
      setState('idle');
    }
  };

  const saveStock = (value: string) => {
    const n = Math.max(0, Math.floor(Number(value)));
    if (value === '' || !Number.isFinite(n)) { setStock(String(p.stock)); return; }
    if (n !== p.stock) void save({ quantity: n });
  };
  const stepStock = (delta: number) => {
    const n = Math.max(0, (Number(stock) || 0) + delta);
    setStock(String(n));
    window.clearTimeout(stockTimer.current);
    stockTimer.current = window.setTimeout(() => saveStock(String(n)), 700);
  };

  const takeList = () => {
    if (!p.list) return;
    const change: QuickEditChange = {};
    if (p.list.retail != null) change.price = p.list.retail;
    if (p.list.salon != null) change.stylist_price = p.list.salon;
    void save(change);
  };

  return (
    <article className={`qe-row ${!p.visible ? 'is-hidden' : ''} ${state === 'saved' ? 'is-saved' : ''}`}>
      <div className="qe-product">
        <img src={p.thumbnail || '/placeholder.svg'} alt="" loading="lazy" onError={(e) => { if (!e.currentTarget.src.endsWith('/placeholder.svg')) e.currentTarget.src = '/placeholder.svg'; }} />
        <div className="qe-name">
          <strong>{p.name}</strong>
          <small>{[p.brand, p.code && `шифра ${p.code}`].filter(Boolean).join(' · ')}</small>
          {p.list && p.list.name && <small className="qe-listname">Ценовник: {p.list.name}</small>}
          <div>
            {!p.visible && <span className="qe-tag">Скриен</span>}
            {p.visible && p.audience !== 'Everyone' && <span className="qe-tag qe-tag-grey">{p.audience === 'Stylists only' ? 'Само салони' : p.audience}</span>}
            {!p.list && <span className="qe-tag qe-tag-grey">Не е во ценовник</span>}
          </div>
        </div>
      </div>
      <PriceField key={`r${p.price}`} label="Малопродажна" value={p.price} list={p.list?.retail} onSave={(v) => save({ price: v })} />
      <PriceField key={`s${p.stylistPrice}`} label="Салон" value={p.stylistPrice} list={p.list?.salon} onSave={(v) => save({ stylist_price: v })} />
      <div className="qe-field">
        <label>Залиха</label>
        <div className={`qe-stock ${Number(stock) <= 0 ? 'is-out' : ''}`}>
          <button aria-label="Една помалку" onClick={() => stepStock(-1)}><Minus size={14} /></button>
          <input type="number" inputMode="numeric" min={0} value={stock} onChange={(e) => setStock(e.target.value)} onBlur={(e) => saveStock(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} aria-label={`Залиха: ${p.name}`} />
          <button aria-label="Една повеќе" onClick={() => stepStock(1)}><Plus size={14} /></button>
        </div>
      </div>
      <div className="qe-field qe-visible">
        <label>На сајт</label>
        <Switch checked={p.visible} onChange={(v) => void save({ visible: v })} aria-label={`На сајт: ${p.name}`} />
      </div>
      <div className="qe-actions">
        {listDiffers(p) && <button className="qe-take" onClick={takeList}>Земи од ценовник</button>}
        {p.lastEditAt && <button className="qe-undo" onClick={() => void undo()}><RotateCcw size={13} /> Врати</button>}
        <span className="qe-state" aria-live="polite">{state === 'saving' ? <Spin size="small" /> : state === 'saved' ? <><Check size={14} /> Зачувано</> : null}</span>
      </div>
    </article>
  );
}

function PriceField({ label, value, list, onSave }: { label: string; value: number | null; list: number | null | undefined; onSave: (v: number | null) => void }) {
  const [draft, setDraft] = useState(value == null ? '' : String(Math.round(value * 100) / 100));

  const commit = () => {
    const next = draft.trim() === '' ? null : Number(draft.replace(',', '.'));
    if (next != null && (!Number.isFinite(next) || next < 0)) { setDraft(value == null ? '' : String(value)); return; }
    if (next === value || (next != null && value != null && Math.round(next * 100) === Math.round(value * 100))) return;
    onSave(next);
  };

  const off = differs(value, list);
  return (
    <div className="qe-field">
      <label>{label}</label>
      <input className={`qe-price ${off ? 'is-off' : ''}`} type="text" inputMode="decimal" value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setDraft(value == null ? '' : String(value)); }} aria-label={label} />
      {list != null && (off
        ? <button className="qe-hint" title="Земи ја цената од ценовникот" onClick={() => onSave(list)}>ценовник {money(list)}</button>
        : <span className="qe-hint is-same">= ценовник</span>)}
    </div>
  );
}
