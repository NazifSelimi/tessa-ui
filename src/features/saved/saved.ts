/**
 * Saved products (the heart). Kept on this device, so it works without an
 * account; the list is newest first and is shared by all open tabs.
 */
import { useSyncExternalStore } from 'react';
import type { Product } from '@/types';

/** A heart on a colour line's card saves the line (its shade count and swatches), not only the shade standing for it. */
export interface SavedItem { id: string; shadeCount?: number; shadePreview?: string[] }

const KEY = 'tessa_saved';
const listeners = new Set<() => void>();

function parse(raw: string | null): SavedItem[] {
  try {
    const value: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(value) ? value.filter((item): item is SavedItem => typeof item?.id === 'string') : [];
  } catch {
    return [];
  }
}
function read(): SavedItem[] {
  try { return parse(window.localStorage.getItem(KEY)); } catch { return []; }
}

let items: SavedItem[] = typeof window === 'undefined' ? [] : read();

function set(next: SavedItem[]) {
  items = next;
  try { window.localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* Storage blocked: keep it until the page closes. */ }
  listeners.forEach((listener) => listener());
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== KEY && event.key !== null) return;
    items = read();
    listeners.forEach((listener) => listener());
  });
}

export function toggleSaved(product: Pick<Product, 'id' | 'shadeCount' | 'shadePreview'>) {
  const id = String(product.id);
  if (items.some((item) => item.id === id)) { set(items.filter((item) => item.id !== id)); return; }
  const line = (product.shadeCount ?? 0) > 1 ? { shadeCount: product.shadeCount, shadePreview: product.shadePreview } : {};
  set([{ id, ...line }, ...items]);
}

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const useSaved = () => useSyncExternalStore(subscribe, () => items, () => items);
