/**
 * Load every page of a server-paged admin list (for "select all N results"
 * and "export all"). `fetchPage` asks for one page with the current filters.
 */
export async function fetchAllPages<T>(
  fetchPage: (page: number, perPage: number) => Promise<{ rows: T[]; total?: number }>,
  perPage = 100,
  maxPages = 100,
): Promise<T[]> {
  const all: T[] = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const { rows, total } = await fetchPage(page, perPage);
    all.push(...rows);
    if (rows.length < perPage || (total !== undefined && all.length >= total)) break;
  }
  return all;
}
