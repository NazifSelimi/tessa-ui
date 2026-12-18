import { useMemo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, Card, DatePicker, Input, Select, Space, Tag, Tooltip, Typography } from 'antd';
import { ClearOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import AdminTable from '@/components/admin/AdminTable';
import { fetchAllPages } from '@/components/admin/fetchAllPages';
import { useGetActivityQuery, useLazyGetActivityQuery, type ActivityFilters, type ActivityRow } from '@/features/admin/activityApi';
import { useUrlState } from '@/shared/hooks/useUrlState';
import { formatDateTime } from '@/shared/utils/formatDate';
import { formatPrice } from '@/shared/utils/formatPrice';

const { Text, Paragraph } = Typography;

/** What each recorded action is called here, and its tag colour. */
const ACTIONS: Record<string, { label: string; color?: string }> = {
  login: { label: 'Signed in', color: 'blue' },
  login_failed: { label: 'Sign-in failed', color: 'red' },
  register: { label: 'Created account', color: 'green' },
  register_failed: { label: 'Sign-up failed', color: 'red' },
  logout: { label: 'Signed out' },
  logout_others: { label: 'Signed out other devices' },
  account_deleted: { label: 'Deleted account', color: 'red' },
  profile_updated: { label: 'Changed profile' },
  password_changed: { label: 'Changed password' },
  password_reset_requested: { label: 'Asked for password reset' },
  password_reset: { label: 'Reset password' },
  social_link_started: { label: 'Started linking Google/Facebook' },
  social_linked: { label: 'Linked Google/Facebook', color: 'blue' },
  social_unlinked: { label: 'Unlinked Google/Facebook/Apple' },
  product_viewed: { label: 'Viewed product', color: 'cyan' },
  searched: { label: 'Searched', color: 'cyan' },
  cart_viewed: { label: 'Cart', color: 'gold' },
  coupon_checked: { label: 'Tried a code', color: 'gold' },
  order_placed: { label: 'Placed order', color: 'green' },
  checkout_failed: { label: 'Order refused', color: 'red' },
  order_cancelled: { label: 'Cancelled order', color: 'orange' },
  hair_quiz_completed: { label: 'Did the hair quiz', color: 'purple' },
  stylist_requested: { label: 'Applied as business', color: 'purple' },
  invite_opened: { label: 'Opened invite link', color: 'purple' },
  invite_activated: { label: 'Activated salon account', color: 'green' },
  invite_activation_failed: { label: 'Salon activation failed', color: 'red' },
  admin_change: { label: 'Admin change', color: 'magenta' },
};

const actionLabel = (action: string) => ACTIONS[action]?.label ?? action.replace(/_/g, ' ');

const WHO_OPTIONS = [
  { value: 'all', label: 'Everyone' },
  { value: 'signed_in', label: 'Signed in' },
  { value: 'guests', label: 'Guests' },
  { value: 'customers', label: 'Customers' },
  { value: 'stylists', label: 'Salons / stylists' },
  { value: 'admins', label: 'Admins' },
];

function detail(row: ActivityRow): ReactNode {
  const meta = row.meta ?? {};
  const subject = row.subject;
  switch (row.action) {
    case 'product_viewed':
      return subject ? <Link to={`/product/${subject.id}`} target="_blank">{subject.label ?? `Product #${subject.id}`}</Link> : null;
    case 'searched':
      return <>“{meta.q}”{typeof meta.results === 'number' ? <Text type="secondary"> · {meta.results} results</Text> : null}</>;
    case 'cart_viewed':
      return (
        <span>
          {(meta.items ?? []).map((item: { productId: number; quantity: number; name: string | null }, i: number) => (
            <span key={item.productId}>{i > 0 ? ', ' : ''}{item.quantity}× {item.name ?? `#${item.productId}`}</span>
          ))}
          {meta.bundles?.length ? <Text type="secondary"> · {meta.bundles.length} offer(s)</Text> : null}
          {meta.coupon ? <Text type="secondary"> · code {meta.coupon}</Text> : null}
        </span>
      );
    case 'order_placed':
    case 'order_cancelled':
      return subject?.id ? (
        <span>
          <Link to={`/admin/orders?search=${subject.id}`}>Order #{subject.id}</Link>
          {meta.total != null ? <Text type="secondary"> · {formatPrice(Number(meta.total))}</Text> : null}
          {meta.items ? <Text type="secondary"> · {meta.items} item(s)</Text> : null}
          {meta.guest ? <Text type="secondary"> · as guest</Text> : null}
        </span>
      ) : null;
    case 'login_failed':
    case 'register_failed':
      return meta.login ? <Text type="secondary">as {meta.login}</Text> : null;
    case 'checkout_failed':
    case 'invite_activation_failed':
      return <Text type="secondary">answer {meta.status}</Text>;
    case 'coupon_checked':
      return meta.code ? <Text code>{meta.code}</Text> : null;
    case 'profile_updated':
      return meta.fields?.length ? <Text type="secondary">{meta.fields.join(', ').replace(/_/g, ' ')}</Text> : null;
    case 'invite_opened':
    case 'invite_activated':
      return subject?.label ?? meta.salon ?? null;
    case 'login':
    case 'register':
    case 'social_linked':
    case 'social_link_started':
    case 'social_unlinked':
      return meta.provider ? <Text type="secondary">with {meta.provider}</Text> : null;
    case 'admin_change': {
      const ids = meta.ids ? Object.values(meta.ids).join(', ') : '';
      return <Text type="secondary"><Text code>{meta.method}</Text> {meta.route}{ids ? ` (${ids})` : ''}</Text>;
    }
    default:
      return null;
  }
}

function plainDetail(row: ActivityRow): string {
  const meta = row.meta ?? {};
  if (row.action === 'cart_viewed') {
    return (meta.items ?? []).map((i: { quantity: number; name: string | null; productId: number }) => `${i.quantity}x ${i.name ?? i.productId}`).join(', ');
  }
  if (row.subject) return row.subject.label ?? `${row.subject.type} #${row.subject.id}`;
  if (row.action === 'searched') return String(meta.q ?? '');
  if (row.action === 'admin_change') return `${meta.method} ${meta.route}`;
  return meta.login ?? meta.provider ?? '';
}

/**
 * Admin -> Activity: what shoppers, salons and admins did, newest first.
 * Pick a person to see their whole story, including what that browser did
 * as a guest before signing in.
 */
export default function AdminActivityPage() {
  const [userId, setUserId] = useUrlState('user', 0);
  const [visitor, setVisitor] = useUrlState('visitor', '');
  const [who, setWho] = useUrlState('who', 'all');
  const [actions, setActions] = useUrlState('action', '');
  const [search, setSearch] = useUrlState('q', '');
  const [from, setFrom] = useUrlState('from', '');
  const [to, setTo] = useUrlState('to', '');
  const [page, setPage] = useUrlState('page', 1);

  const filters: ActivityFilters = {
    user_id: userId || undefined,
    visitor_id: visitor || undefined,
    who: who !== 'all' ? who : undefined,
    action: actions || undefined,
    q: search || undefined,
    from: from || undefined,
    to: to || undefined,
  };
  const { data, isFetching, refetch, error } = useGetActivityQuery({ ...filters, page });
  const [loadPage] = useLazyGetActivityQuery();

  const rows = data?.data ?? [];
  const selectedActions = actions ? actions.split(',') : [];
  const focusName = userId ? rows.find((r) => r.user?.id === userId)?.user?.name : null;

  const actionOptions = useMemo(() => {
    const counts = data?.meta.actions ?? {};
    return Object.keys({ ...ACTIONS, ...counts })
      .filter((key) => counts[key] || selectedActions.includes(key))
      .sort((a, b) => (counts[b] ?? 0) - (counts[a] ?? 0))
      .map((key) => ({ value: key, label: `${actionLabel(key)} (${counts[key] ?? 0})` }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.meta.actions, actions]);

  const reset = () => {
    setUserId(0); setVisitor(''); setWho('all'); setActions(''); setSearch(''); setFrom(''); setTo(''); setPage(1);
  };
  const filtered = Boolean(userId || visitor || who !== 'all' || actions || search || from || to);

  const fetchAll = () => fetchAllPages(async (pageNo) => {
    const result = await loadPage({ ...filters, page: pageNo, per_page: 200 }).unwrap();
    return { rows: result.data, total: result.meta.total };
  }, 200, 50);

  const columns = [
    {
      title: 'When',
      key: 'at',
      width: 150,
      render: (_: unknown, row: ActivityRow) => (
        <Tooltip title={formatDateTime(row.at)}>
          <span>{dayjs(row.at).format('D MMM HH:mm')}</span>
        </Tooltip>
      ),
    },
    {
      title: 'Who',
      key: 'who',
      width: 220,
      render: (_: unknown, row: ActivityRow) => row.user ? (
        <Space direction="vertical" size={0}>
          <a onClick={() => { setUserId(row.user!.id); setVisitor(''); setPage(1); }}>{row.user.name || row.user.email || `#${row.user.id}`}</a>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {row.user.type !== 'customer' && <Tag style={{ marginRight: 4 }}>{row.user.type === 'admin' ? 'admin' : 'salon'}</Tag>}
            {row.user.email ?? row.user.phone}
          </Text>
        </Space>
      ) : (
        <Space direction="vertical" size={0}>
          <Text type="secondary">Guest</Text>
          {row.visitorId && (
            <a style={{ fontSize: 12 }} onClick={() => { setVisitor(row.visitorId!); setUserId(0); setPage(1); }}>
              browser {row.visitorId.slice(0, 8)}
            </a>
          )}
        </Space>
      ),
    },
    {
      title: 'What',
      key: 'what', // 'action' would be read as a buttons column and left out of CSV
      render: (_: unknown, row: ActivityRow) => (
        <Space size={6} wrap>
          <Tag color={ACTIONS[row.action]?.color}>{actionLabel(row.action)}</Tag>
          {detail(row)}
        </Space>
      ),
    },
    {
      title: 'Device',
      key: 'device',
      width: 170,
      render: (_: unknown, row: ActivityRow) => (
        <Space direction="vertical" size={0}>
          <span>{row.device ?? '—'}</span>
          <Text type="secondary" style={{ fontSize: 12 }}>{row.ip}</Text>
        </Space>
      ),
    },
  ];

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Paragraph type="secondary" style={{ margin: 0 }}>
        Sign-ins, product views, searches, carts, orders, salon invitations and admin changes. Click a name to see everything
        that person did, including what they did as a guest on the same browser before signing in. Kept for 180 days.
      </Paragraph>

      {(userId || visitor) ? (
        <Alert
          type="info"
          showIcon
          message={userId
            ? <>Showing everything by <b>{focusName ?? `account #${userId}`}</b> (and their guest visits on the same browser)</>
            : <>Showing one guest browser ({visitor.slice(0, 8)})</>}
          action={<Button size="small" onClick={() => { setUserId(0); setVisitor(''); setPage(1); }}>Show everyone</Button>}
        />
      ) : null}

      <Card size="small">
        <Space wrap>
          <Input.Search
            allowClear
            placeholder="Name, email, phone, search word, IP"
            defaultValue={search}
            onSearch={(value) => { setSearch(value.trim()); setPage(1); }}
            style={{ width: 280 }}
          />
          <Select value={who} options={WHO_OPTIONS} onChange={(value) => { setWho(value); setPage(1); }} style={{ width: 170 }} />
          <Select
            mode="multiple"
            allowClear
            placeholder="Any action"
            value={selectedActions}
            options={actionOptions}
            onChange={(value: string[]) => { setActions(value.join(',')); setPage(1); }}
            style={{ minWidth: 240, maxWidth: 480 }}
            maxTagCount="responsive"
          />
          <DatePicker.RangePicker
            value={[from ? dayjs(from) : null, to ? dayjs(to) : null]}
            onChange={(range) => {
              setFrom(range?.[0] ? range[0].format('YYYY-MM-DD') : '');
              setTo(range?.[1] ? range[1].format('YYYY-MM-DD') : '');
              setPage(1);
            }}
            allowEmpty={[true, true]}
          />
          {filtered && <Button icon={<ClearOutlined />} onClick={reset}>Clear filters</Button>}
        </Space>
      </Card>

      {error ? <Alert type="error" message="Could not load the activity log." /> : null}

      <Card size="small">
        <AdminTable<ActivityRow>
          tableId="activity-log"
          exportName="activity"
          itemName="events"
          selectable={false}
          onRefresh={refetch}
          fetchAll={fetchAll}
          contacts={(row) => ({ email: row.user?.email ?? undefined, phone: row.user?.phone ?? undefined })}
          exportValues={{
            at: (row) => formatDateTime(row.at),
            who: (row) => row.user ? `${row.user.name} ${row.user.email ?? row.user.phone ?? ''}`.trim() : `Guest ${row.visitorId?.slice(0, 8) ?? ''}`.trim(),
            what: (row) => `${actionLabel(row.action)} ${plainDetail(row)}`.trim(),
            device: (row) => `${row.device ?? ''} ${row.ip ?? ''}`.trim(),
          }}
          rowKey="id"
          size="small"
          loading={isFetching}
          columns={columns}
          dataSource={rows}
          scroll={{ x: 820 }}
          locale={{ emptyText: filtered ? 'Nothing matches these filters' : 'No activity recorded yet' }}
          pagination={{ current: page, total: data?.meta.total ?? 0, pageSize: data?.meta.perPage ?? 50, onChange: setPage, showSizeChanger: false }}
        />
      </Card>
    </Space>
  );
}
