/**
 * What to tell a shopper when products could not be loaded: only a failed
 * connection is about their internet; a busy or broken server is about us.
 */
export function loadErrorKey(error: unknown): string {
  const status = (error as { status?: unknown } | null | undefined)?.status;
  if (status === 429) return 'shop.loadErrorBusy';
  if (status === 'FETCH_ERROR' || status === 'TIMEOUT_ERROR') return 'shop.loadErrorDescription';
  return 'shop.loadErrorServer';
}
