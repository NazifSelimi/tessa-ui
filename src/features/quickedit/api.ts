/**
 * Admin -> Quick edit (/admin/quick-edit): every product with price, salon price,
 * stock and "on the site", next to the uploaded price list. Each change saves at once
 * and the last change of a product can be undone.
 */

export interface PriceListRow {
  id: number;
  code: string | null;
  name: string;
  retail: number | null;
  salon: number | null;
  status: 'not_on_site' | 'ignored' | null;
  productId: number | null;
}

export interface QuickEditProduct {
  id: number;
  name: string;
  brand: string | null;
  code: string | null;
  price: number | null;
  stylistPrice: number | null;
  stock: number;
  visible: boolean;
  audience: string;
  thumbnail: string | null;
  list: PriceListRow | null;
  lastEditAt: string | null;
}

export interface QuickEditData {
  products: QuickEditProduct[];
  unmatched: PriceListRow[];
  list: { source: string | null; importedAt: string | null; rows: number };
}

export type QuickEditChange = Partial<{ price: number | null; stylist_price: number | null; quantity: number; visible: boolean }>;

const base = () => `${import.meta.env.VITE_API_URL}/v1/admin/quick-edit`;

async function call<T>(token: string | null, path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${base()}${path}`, {
    ...init,
    headers: { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(init.headers ?? {}) },
  });
  let json: { data?: T; message?: string; errors?: Record<string, string[]> } = {};
  try { json = await response.json(); } catch { /* not JSON */ }
  if (!response.ok) {
    const first = json.errors ? Object.values(json.errors)[0]?.[0] : undefined;
    throw new Error(first || json.message || 'Не успеа. Обиди се повторно.');
  }
  return json.data as T;
}

const send = (method: string, body: unknown): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export const loadQuickEdit = (token: string | null) => call<QuickEditData>(token, '');
export const saveProduct = (token: string | null, id: number, change: QuickEditChange) => call<QuickEditProduct>(token, `/products/${id}`, send('PATCH', change));
export const undoProduct = (token: string | null, id: number) => call<QuickEditProduct>(token, `/products/${id}/undo`, send('POST', {}));
export const updateListRow = (token: string | null, id: number, change: { product_id?: number | null; status?: PriceListRow['status'] }) => call<PriceListRow>(token, `/price-list/${id}`, send('PATCH', change));

export function uploadPriceList(token: string | null, file: File) {
  const form = new FormData();
  form.append('file', file);
  return call<{ rows: number }>(token, '/price-list', { method: 'POST', body: form });
}
