/**
 * AdminTable: antd Table with the tools every admin list shares.
 *
 * - Row checkboxes, select all on the page, and "select all N results" across
 *   pages (via `fetchAll` when the list is paged on the server).
 * - A selection bar ("N selected · Clear" + the page's bulk actions), shown
 *   only while rows are selected. Esc clears the selection.
 * - One "Features" button top-right: show/hide columns and row density
 *   (remembered per table), CSV export of the selected or all filtered rows,
 *   copy phones/emails, refresh, reset view.
 * - Remembered page size and a sticky header.
 *
 * Bulk actions either loop an existing per-row request (`run`, with progress)
 * or hand the rows to the page (`onClick`) when it has its own bulk endpoint.
 */

import { useCallback, useEffect, useMemo, useState, type Key, type ReactNode } from 'react';
import { App, Button, Checkbox, Divider, Dropdown, Popconfirm, Popover, Segmented, Space, Table, Tooltip, Typography } from 'antd';
import type { TableColumnType, TablePaginationConfig, TableProps } from 'antd';
import { AppstoreOutlined, CopyOutlined, DownloadOutlined, DownOutlined, ReloadOutlined, UndoOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { buildCsv, downloadCsv, findContact, readPath, uniqueNonEmpty, type Contact, type CsvColumn } from './adminTableCsv';
import { useAdminTablePrefs } from './adminTablePrefs';

const { Text } = Typography;

export interface BulkChoice {
  value: string;
  label: ReactNode;
  danger?: boolean;
}

export interface BulkAction<T> {
  key: string;
  label: string;
  icon?: ReactNode;
  danger?: boolean;
  /** Ask first (Popconfirm). `{n}` becomes the number of rows it will touch. */
  confirm?: string;
  /** A dropdown of values (e.g. order status); `run` gets the picked value. */
  choices?: BulkChoice[];
  /** Rows this action does not apply to are skipped (and counted). */
  applies?: (row: T, choice?: string) => boolean;
  /** Loop: called once per selected row, one after the other, with progress. */
  run?: (row: T, choice?: string) => Promise<unknown>;
  /** Or let the page handle all rows at once (its own bulk endpoint or modal). */
  onClick?: (rows: T[], helpers: { clear: () => void }, choice?: string) => void | Promise<unknown>;
  hidden?: boolean;
}

export interface AdminTableProps<T> extends Omit<TableProps<T>, 'rowSelection'> {
  /** Unique per table: the key its saved view settings live under. */
  tableId: string;
  /** File name start for CSV exports (date is added). Defaults to tableId. */
  exportName?: string;
  bulkActions?: BulkAction<T>[];
  /** Refresh button in Features; also called after a bulk action. */
  onRefresh?: () => unknown;
  /** Every row that matches the current filters (lists paged on the server). */
  fetchAll?: () => Promise<T[]>;
  /** CSV value per column key, for columns whose cell is not a plain field. */
  exportValues?: Record<string, (row: T) => unknown>;
  /** Phone/email of a row; by default found from fields named phone/email. */
  contacts?: (row: T) => Contact;
  /** Turn off row checkboxes (read-only lists). */
  selectable?: boolean;
  /** Which rows can be ticked. */
  canSelect?: (row: T) => boolean;
  /** Text on the left of the toolbar row when nothing is selected. */
  toolbarLeft?: ReactNode;
  /** Noun for counts, e.g. "orders". */
  itemName?: string;
}

type Col<T> = TableColumnType<T> & { children?: unknown };

function columnId<T>(column: Col<T>, index: number): string {
  if (column.key !== undefined && column.key !== null) return String(column.key);
  const dataIndex = column.dataIndex as Key | readonly Key[] | undefined;
  if (Array.isArray(dataIndex)) return dataIndex.join('.');
  if (dataIndex !== undefined && dataIndex !== null && dataIndex !== '') return String(dataIndex);
  return `#${index}`;
}

function columnTitle<T>(column: Col<T>, id: string): string | null {
  if (typeof column.title === 'string' && column.title.trim()) return column.title.trim();
  if (!id.startsWith('#') && id !== 'actions' && id !== 'action') return id;
  return null;
}

function isTyping(target: EventTarget | null) {
  const element = target as HTMLElement | null;
  return !!element && (element.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName));
}

function overlayOpen() {
  return !!document.querySelector('.ant-modal-wrap:not([style*="display: none"]) .ant-modal, .ant-drawer-open, .ant-image-preview-wrap');
}

export default function AdminTable<T extends object>(props: AdminTableProps<T>) {
  const {
    tableId, exportName, bulkActions, onRefresh, fetchAll, exportValues, contacts, selectable = true, canSelect,
    toolbarLeft, itemName = 'rows', columns: allColumns, pagination, size, sticky, rowKey = 'key', dataSource, ...tableProps
  } = props;
  const { message } = App.useApp();
  const [prefs, updatePrefs] = useAdminTablePrefs(tableId);
  const [selected, setSelected] = useState<Map<Key, T>>(() => new Map());
  const [busy, setBusy] = useState<string | null>(null);
  const [loadingAll, setLoadingAll] = useState(false);
  const [featuresOpen, setFeaturesOpen] = useState(false);

  const keyOf = useCallback((row: T, index?: number): Key => {
    if (typeof rowKey === 'function') return rowKey(row, index) as Key;
    return (row as Record<string, unknown>)[rowKey as string] as Key;
  }, [rowKey]);

  const rows = useMemo(() => (dataSource ?? []) as T[], [dataSource]);
  const hidden = useMemo(() => new Set(prefs.hidden ?? []), [prefs.hidden]);

  // Columns that can be listed (and hidden): flat columns with a name.
  const named = useMemo(() => ((allColumns ?? []) as Col<T>[]).map((column, index) => {
    const id = columnId(column, index);
    return { column, id, title: columnTitle(column, id) };
  }), [allColumns]);

  const visibleColumns = useMemo(
    () => named.filter(({ id, title }) => !(title && hidden.has(id))).map(({ column }) => column) as TableProps<T>['columns'],
    [named, hidden],
  );

  const clear = useCallback(() => setSelected(new Map()), []);

  // A different list (filters, tab) keeps the selection; Esc clears it.
  useEffect(() => {
    if (selected.size === 0) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || isTyping(event.target) || overlayOpen()) return;
      clear();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected.size, clear]);

  /* ---------- paging ---------- */

  const serverTotal = pagination && typeof pagination === 'object' ? pagination.total : undefined;
  const pagedOnServer = serverTotal !== undefined && serverTotal > rows.length;
  const total = serverTotal ?? rows.length;

  const tablePagination: TablePaginationConfig | false | undefined = useMemo(() => {
    if (pagination === false) return false;
    const config: TablePaginationConfig = { ...(pagination ?? {}) };
    // Client-side paging: the table owns the page size, so remember it here.
    if (config.pageSize === undefined) {
      const fallback = config.defaultPageSize ?? 10;
      config.pageSize = prefs.pageSize ?? fallback;
      config.showSizeChanger = config.showSizeChanger ?? true;
      const options = new Set([...(config.pageSizeOptions ?? [10, 20, 50, 100]).map(Number), config.pageSize]);
      config.pageSizeOptions = [...options].sort((a, b) => a - b);
      const onShowSizeChange = config.onShowSizeChange;
      config.onShowSizeChange = (current, next) => {
        updatePrefs({ pageSize: next });
        onShowSizeChange?.(current, next);
      };
    }
    return config;
  }, [pagination, prefs.pageSize, updatePrefs]);

  /* ---------- rows for select-all and export ---------- */

  const loadAll = useCallback(async (): Promise<T[]> => {
    if (fetchAll && pagedOnServer) return fetchAll();
    return rows;
  }, [fetchAll, pagedOnServer, rows]);

  const canSelectAcross = selectable && (pagedOnServer ? !!fetchAll : rows.length > 0) && selected.size > 0 && selected.size < total;

  const selectAllResults = async () => {
    setLoadingAll(true);
    try {
      const all = (await loadAll()).filter((row) => !canSelect || canSelect(row));
      setSelected(new Map(all.map((row, index) => [keyOf(row, index), row])));
    } catch {
      message.error('Could not load every result. Please try again.');
    } finally {
      setLoadingAll(false);
    }
  };

  /* ---------- CSV ---------- */

  const csvColumns: CsvColumn<T>[] = useMemo(() => named
    .filter(({ id, title }) => title && !hidden.has(id) && !/^actions?$/i.test(id) && !/^actions?$/i.test(title))
    .map(({ column, id, title }) => {
      const custom = exportValues?.[id];
      const dataIndex = column.dataIndex as Key | readonly Key[] | undefined;
      const hasDataIndex = dataIndex !== undefined && dataIndex !== null && dataIndex !== '';
      return {
        title: title as string,
        value: (row: T) => {
          if (custom) return custom(row);
          if (hasDataIndex) return readPath(row, dataIndex);
          return readPath(row, id);
        },
      };
    })
    // exportValues keys that are not a column become extra CSV columns (e.g. email, phone).
    .concat(Object.entries(exportValues ?? {})
      .filter(([id]) => !named.some((column) => column.id === id))
      .map(([id, value]) => ({ title: id, value }))), [named, hidden, exportValues]);

  const exportCsv = async (which: 'selected' | 'all') => {
    setBusy('export');
    try {
      const list = which === 'selected' ? [...selected.values()] : await loadAll();
      if (list.length === 0) {
        message.info('Nothing to export.');
        return;
      }
      downloadCsv(`${exportName ?? tableId}-${dayjs().format('YYYY-MM-DD')}.csv`, buildCsv(csvColumns, list));
      message.success(`Exported ${list.length} ${itemName} to CSV`);
    } catch {
      message.error('Export failed. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  /* ---------- contacts ---------- */

  const contactOf = useCallback((row: T) => (contacts ? contacts(row) : findContact(row)), [contacts]);
  const sample = rows.slice(0, 20).map(contactOf);
  const hasPhones = sample.some((contact) => contact.phone);
  const hasEmails = sample.some((contact) => contact.email);

  const copyContacts = async (field: 'phone' | 'email') => {
    const values = uniqueNonEmpty([...selected.values()].map((row) => contactOf(row)[field]));
    if (values.length === 0) {
      message.info(`The selected ${itemName} have no ${field === 'phone' ? 'phone numbers' : 'emails'}.`);
      return;
    }
    try {
      await navigator.clipboard.writeText(values.join('\n'));
      message.success(`Copied ${values.length} ${field === 'phone' ? 'phone numbers' : 'emails'}`);
    } catch {
      message.error('Could not copy. Please allow clipboard access.');
    }
  };

  /* ---------- bulk actions ---------- */

  const runAction = async (action: BulkAction<T>, choice?: string) => {
    const picked = [...selected.entries()];
    const usable = picked.filter(([, row]) => !action.applies || action.applies(row, choice));
    const skipped = picked.length - usable.length;
    if (usable.length === 0) {
      message.info(`None of the selected ${itemName} can take “${action.label}”.`);
      return;
    }
    if (action.onClick) {
      await action.onClick(usable.map(([, row]) => row), { clear }, choice);
      return;
    }
    if (!action.run) return;
    const progressKey = `bulk-${tableId}`;
    setBusy(action.key);
    const failed = new Map<Key, T>();
    let done = 0;
    for (let index = 0; index < usable.length; index += 1) {
      const [key, row] = usable[index];
      message.loading({ key: progressKey, content: `${action.label}: ${index + 1} / ${usable.length}…`, duration: 0 });
      try {
        await action.run(row, choice);
        done += 1;
      } catch {
        failed.set(key, row);
      }
    }
    const parts = [`${action.label}: ${done} done`];
    if (skipped) parts.push(`${skipped} skipped`);
    if (failed.size) parts.push(`${failed.size} failed (still selected)`);
    message.open({ key: progressKey, type: failed.size ? 'warning' : 'success', content: parts.join(', '), duration: 5 });
    setSelected(failed);
    setBusy(null);
    onRefresh?.();
  };

  const countFor = (action: BulkAction<T>, choice?: string) => [...selected.values()].filter((row) => !action.applies || action.applies(row, choice)).length;

  const renderAction = (action: BulkAction<T>) => {
    const loading = busy === action.key;
    const disabled = busy !== null && !loading;
    if (action.choices) {
      return (
        <Dropdown
          key={action.key}
          trigger={['click']}
          disabled={disabled}
          menu={{
            items: action.choices.map((choice) => ({ key: choice.value, label: choice.label, danger: choice.danger })),
            onClick: ({ key }) => { void runAction(action, String(key)); },
          }}
        >
          <Button size="small" icon={action.icon} danger={action.danger} loading={loading}>
            {action.label} <DownOutlined />
          </Button>
        </Dropdown>
      );
    }
    const button = (
      <Button size="small" icon={action.icon} danger={action.danger} loading={loading} disabled={disabled}
        onClick={action.confirm ? undefined : () => { void runAction(action); }}>
        {action.label}
      </Button>
    );
    if (!action.confirm) return <span key={action.key}>{button}</span>;
    return (
      <Popconfirm
        key={action.key}
        title={action.confirm.replace('{n}', String(countFor(action)))}
        okText={action.label}
        okButtonProps={{ danger: action.danger }}
        onConfirm={() => runAction(action)}
      >
        {button}
      </Popconfirm>
    );
  };

  /* ---------- features popover ---------- */

  const density = prefs.size ?? (size === 'small' ? 'small' : 'middle');
  const listable = named.filter(({ title }) => title);
  const hiddenCount = listable.filter(({ id }) => hidden.has(id)).length;

  const toggleColumn = (id: string, show: boolean) => {
    const next = new Set(hidden);
    if (show) next.delete(id); else next.add(id);
    // Never hide every column.
    if (listable.every(({ id: other }) => next.has(other))) return;
    updatePrefs({ hidden: [...next] });
  };

  const features = (
    <div style={{ width: 260, maxWidth: '80vw' }}>
      {listable.length > 0 && (
        <>
          <Text type="secondary" style={{ fontSize: 12 }}>Columns</Text>
          <div style={{ maxHeight: 220, overflowY: 'auto', margin: '4px 0 8px' }}>
            {listable.map(({ id, title }) => (
              <div key={id}>
                <Checkbox checked={!hidden.has(id)} onChange={(event) => toggleColumn(id, event.target.checked)}>{title}</Checkbox>
              </div>
            ))}
          </div>
        </>
      )}
      <Text type="secondary" style={{ fontSize: 12 }}>Rows</Text>
      <div style={{ margin: '4px 0 4px' }}>
        <Segmented<'small' | 'middle'>
          block
          size="small"
          value={density}
          onChange={(value) => updatePrefs({ size: value })}
          options={[{ value: 'small', label: 'Compact' }, { value: 'middle', label: 'Normal' }]}
        />
      </div>
      <Divider style={{ margin: '10px 0' }} />
      <Space orientation="vertical" size={2} style={{ width: '100%' }}>
        <Button block type="text" size="small" style={{ textAlign: 'left' }} icon={<DownloadOutlined />} disabled={selected.size === 0} loading={busy === 'export'}
          onClick={() => { void exportCsv('selected'); }}>
          Export selected{selected.size ? ` (${selected.size})` : ''} to CSV
        </Button>
        <Button block type="text" size="small" style={{ textAlign: 'left' }} icon={<DownloadOutlined />} loading={busy === 'export'}
          onClick={() => { void exportCsv('all'); }}>
          {pagedOnServer && !fetchAll ? 'Export this page to CSV' : `Export all ${total} to CSV`}
        </Button>
        {hasPhones && (
          <Button block type="text" size="small" style={{ textAlign: 'left' }} icon={<CopyOutlined />} disabled={selected.size === 0} onClick={() => { void copyContacts('phone'); }}>
            Copy phones of selected
          </Button>
        )}
        {hasEmails && (
          <Button block type="text" size="small" style={{ textAlign: 'left' }} icon={<CopyOutlined />} disabled={selected.size === 0} onClick={() => { void copyContacts('email'); }}>
            Copy emails of selected
          </Button>
        )}
        {onRefresh && (
          <Button block type="text" size="small" style={{ textAlign: 'left' }} icon={<ReloadOutlined />} onClick={() => { void onRefresh(); }}>
            Refresh
          </Button>
        )}
        <Button block type="text" size="small" style={{ textAlign: 'left' }} icon={<UndoOutlined />}
          onClick={() => { updatePrefs(null); clear(); setFeaturesOpen(false); }}>
          Reset view
        </Button>
      </Space>
    </div>
  );

  const actions = (bulkActions ?? []).filter((action) => !action.hidden);

  return (
    <div className="admin-table">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 8, minHeight: 32 }}>
        {selected.size > 0 ? (
          <div
            role="status"
            style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: '4px 10px', borderRadius: 8, background: 'var(--ant-color-primary-bg, #f4ecf0)', flex: '1 1 auto', minWidth: 0 }}
          >
            <Text strong>{selected.size} selected</Text>
            <Text type="secondary">·</Text>
            <Button type="link" size="small" style={{ padding: 0 }} onClick={clear}>Clear</Button>
            {canSelectAcross && (
              <Button type="link" size="small" style={{ padding: 0 }} loading={loadingAll} onClick={() => { void selectAllResults(); }}>
                Select all {total} {itemName}
              </Button>
            )}
            {actions.length > 0 && <Divider orientation="vertical" style={{ margin: '0 4px' }} />}
            <Space size={6} wrap>{actions.map(renderAction)}</Space>
          </div>
        ) : (
          <div style={{ flex: '1 1 auto', minWidth: 0 }}>{toolbarLeft}</div>
        )}
        <Popover content={features} trigger="click" placement="bottomRight" open={featuresOpen} onOpenChange={setFeaturesOpen} title="Table features">
          <Tooltip title={featuresOpen ? undefined : 'Columns, density, export, copy'}>
            <Button size="small" icon={<AppstoreOutlined />} aria-label="Table features">
              Features{hiddenCount ? ` · ${hiddenCount} hidden` : ''}
            </Button>
          </Tooltip>
        </Popover>
      </div>
      <Table<T>
        {...tableProps}
        rowKey={rowKey}
        dataSource={dataSource}
        columns={visibleColumns}
        size={density}
        pagination={tablePagination}
        sticky={sticky ?? { offsetHeader: 64 }}
        rowSelection={selectable ? {
          selectedRowKeys: [...selected.keys()],
          preserveSelectedRowKeys: true,
          columnWidth: 36,
          selections: [Table.SELECTION_INVERT, Table.SELECTION_NONE],
          getCheckboxProps: canSelect ? (row) => ({ disabled: !canSelect(row) }) : undefined,
          onCell: () => ({ onClick: (event) => event.stopPropagation() }),
          onChange: (keys, pickedRows) => {
            setSelected((current) => {
              const byKey = new Map<Key, T>();
              pickedRows.forEach((row, index) => { if (row) byKey.set(keyOf(row, index), row); });
              const next = new Map<Key, T>();
              keys.forEach((key) => {
                const row = byKey.get(key) ?? current.get(key);
                if (row) next.set(key, row);
              });
              return next;
            });
          },
        } : undefined}
      />
    </div>
  );
}
