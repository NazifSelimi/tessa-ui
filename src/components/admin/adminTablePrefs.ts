/**
 * Per-table view settings for admin tables (hidden columns, row density, page
 * size), kept in localStorage so each admin page opens the way it was left.
 */

import { useCallback, useMemo, useSyncExternalStore } from 'react';

export type AdminTableDensity = 'small' | 'middle';

export interface AdminTablePrefs {
  hidden?: string[];
  size?: AdminTableDensity;
  pageSize?: number;
}

const PREFIX = 'tessa.adminTable.';
const listeners = new Set<() => void>();

function storageKey(tableId: string) {
  return `${PREFIX}${tableId}`;
}

function readRaw(tableId: string): string {
  try {
    return localStorage.getItem(storageKey(tableId)) ?? '';
  } catch {
    return '';
  }
}

function parse(raw: string): AdminTablePrefs {
  if (!raw) return {};
  try {
    const value = JSON.parse(raw) as AdminTablePrefs;
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

/** Merge a change into the saved settings; `null` forgets them all (reset view). */
export function writeAdminTablePrefs(tableId: string, patch: Partial<AdminTablePrefs> | null) {
  try {
    if (patch === null) {
      localStorage.removeItem(storageKey(tableId));
    } else {
      const next = { ...parse(readRaw(tableId)), ...patch };
      localStorage.setItem(storageKey(tableId), JSON.stringify(next));
    }
  } catch {
    // Private mode or full storage: the view still works, it is just not remembered.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key?.startsWith(PREFIX)) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function useAdminTablePrefs(tableId: string) {
  const raw = useSyncExternalStore(subscribe, () => readRaw(tableId), () => '');
  const prefs = useMemo(() => parse(raw), [raw]);
  const update = useCallback((patch: Partial<AdminTablePrefs> | null) => writeAdminTablePrefs(tableId, patch), [tableId]);
  return [prefs, update] as const;
}

/**
 * Page size for tables paged on the server: the page keeps its own `perPage`
 * state, this remembers it per table (and "Reset view" puts it back).
 */
export function usePersistedPageSize(tableId: string, fallback: number) {
  const [prefs, update] = useAdminTablePrefs(tableId);
  const pageSize = prefs.pageSize ?? fallback;
  const setPageSize = useCallback((size: number) => update({ pageSize: size }), [update]);
  return [pageSize, setPageSize] as const;
}
