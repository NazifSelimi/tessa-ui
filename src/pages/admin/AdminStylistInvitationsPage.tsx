import { useEffect, useState } from 'react';
import { Button, Card, Col, Form, Input, Popconfirm, Row, Select, Space, Tag, Typography, message } from 'antd';
import { StopOutlined } from '@ant-design/icons';
import AdminTable, { type BulkAction } from '@/components/admin/AdminTable';
import { usePersistedPageSize } from '@/components/admin/adminTablePrefs';
import { fetchAllPages } from '@/components/admin/fetchAllPages';
import { CopyOutlined, MessageOutlined, QrcodeOutlined, ScissorOutlined, WhatsAppOutlined } from '@ant-design/icons';
import { whatsappUrl } from '@/shared/utils/messaging';
import { QRCodeSVG } from 'qrcode.react';
import { useAuth } from '@/hooks/useAuth';
import { formatDate } from '@/shared/utils/formatDate';
import { useGetBundlesQuery } from '@/features/products/api';
import { offersEndLabel } from '@/components/BundleDealRail';

const API_BASE_URL = import.meta.env.VITE_API_URL as string;
const { Title, Paragraph, Text } = Typography;

interface InviteFormValues {
  source_reference?: string;
  display_name: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  postal_code?: string;
  business_name?: string;
  business_address?: string;
  business_city?: string;
  business_phone?: string;
}

interface CreatedInvitation {
  id: string;
  activation_url: string;
  expires_at: string;
}

interface InvitationRow {
  id: string;
  display_name: string;
  email: string | null;
  phone: string | null;
  city: string | null;
  business_name: string | null;
  business_city: string | null;
  status: InvitationStatus;
  expires_at: string;
  activated_at?: string | null;
  /** What the salon did after activating; null until activated. */
  activity?: InvitationActivity | null;
}

type InvitationStatus = 'pending' | 'activated' | 'expired' | 'revoked';

interface InvitationActivity {
  user_id: number;
  google: boolean;
  account_deleted: boolean;
  /** Orders that were not cancelled. */
  orders: number;
  orders_total: number;
  last_order_at: string | null;
  cart_items: number;
  last_seen_at: string | null;
}

const STATUS_LABELS: Record<InvitationStatus, string> = {
  activated: 'Activated',
  pending: 'Waiting',
  expired: 'Expired',
  revoked: 'Revoked',
};

const formatDenars = (value: number) => `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value)} ден`;

interface InvitationMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
  /** Every city with its number of invitations; '(none)' = no city. */
  cities?: Array<{ name: string; count: number }>;
  status_counts?: Record<InvitationStatus, number>;
}


/** Macedonian numbers as Viber wants them: 070 123 456 -> +38970123456. */
const viberNumber = (phone: string | null): string | null => {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('0')) digits = `389${digits.slice(1)}`;
  else if (digits.length === 8 && digits.startsWith('7')) digits = `389${digits}`;
  return digits.length >= 10 ? `+${digits}` : null;
};

/**
 * The personal Viber message with the stylist's own activation link.
 * The offers line follows the live offers: their end date, or no date when none has one, or no line without offers.
 */
const viberInviteText = (name: string, url: string, offers: { count: number; until: string | null }) => {
  const offersLine = offers.count === 0 ? '' : offers.until
    ? `\n\n🎁 Сега имаме попусти, сетови и подароци за салони: сетовите со попуст важат до ${offers.until}. Искористете ги!`
    : '\n\n🎁 Сега имаме попусти, сетови и подароци за салони. Искористете ги!';
  const first = name.trim().split(/\s+/)[0] ?? '';
  return `Здраво${first ? ` ${first}` : ''}! Ова е Теса 💇‍♀️
Ви подготвивме салонски профил на tessa.mk со податоците што веќе ги имаме. Ве молиме проверете дали се точни: ако нешто е погрешно или променето, едноставно поправете го во формуларот. Потоа поставете лозинка. Линкот важи 30 дена:
${url}

💡 На крајот кликнете „Поврзи со Google“: потоа се најавувате многу брзо, со еден клик и без лозинка. Ви препорачуваме!

Со профилот гледате салонски цени и актуелни салонски понуди и нарачувате директно.${offersLine}`;
};

/** `embedded`: shown inside the Business applications tabs, which carry the page title. */
export default function AdminStylistInvitationsPage({ embedded = false }: { embedded?: boolean } = {}) {
  const { token } = useAuth();
  const { data: liveOffers = [] } = useGetBundlesQuery();
  const offers = { count: liveOffers.length, until: offersEndLabel(liveOffers, 'mk') };
  const [form] = Form.useForm<InviteFormValues>();
  const [created, setCreated] = useState<CreatedInvitation | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [invitations, setInvitations] = useState<InvitationRow[]>([]);
  const [loadingInvitations, setLoadingInvitations] = useState(true);
  const [invitationMeta, setInvitationMeta] = useState<InvitationMeta>({ current_page: 1, per_page: 25, total: 0, last_page: 1 });
  const [search, setSearch] = useState('');
  /** City filter; undefined = all cities. */
  const [city, setCity] = useState<string | undefined>(undefined);
  /** Status filter; undefined = every status. */
  const [status, setStatus] = useState<InvitationStatus | undefined>(undefined);
  const [perPage, setPerPage] = usePersistedPageSize('stylist-invitations', 25);

  /** One page of the list with the given filters (also used to select or export every result). */
  const fetchInvitationsPage = async (page: number, size: number, cityFilter: string | undefined, statusFilter: InvitationStatus | undefined) => {
    const response = await fetch(`${API_BASE_URL}/v1/admin/stylist-invitations?page=${page}&per_page=${size}${search.trim() ? `&search=${encodeURIComponent(search.trim())}` : ''}${cityFilter ? `&city=${encodeURIComponent(cityFilter)}` : ''}${statusFilter ? `&status=${statusFilter}` : ''}`, {
      headers: { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.message || 'Could not load invitations.');
    return payload as { data?: InvitationRow[]; meta: InvitationMeta };
  };

  const fetchAllInvitations = () => fetchAllPages(async (page, size) => {
    const payload = await fetchInvitationsPage(page, size, city, status);
    return { rows: payload.data ?? [], total: payload.meta?.total };
  }, 100);

  const loadInvitations = async (page = invitationMeta.current_page, cityFilter: string | undefined = city, statusFilter: InvitationStatus | undefined = status, size = perPage) => {
    setLoadingInvitations(true);
    try {
      const payload = await fetchInvitationsPage(page, size, cityFilter, statusFilter);
      setInvitations(payload.data ?? []);
      setInvitationMeta(payload.meta);
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Could not load invitations.');
    } finally {
      setLoadingInvitations(false);
    }
  };

  useEffect(() => {
    void loadInvitations();
  }, [token]);

  const createInvitation = async (values: InviteFormValues) => {
    setSubmitting(true);
    try {
      const response = await fetch(`${API_BASE_URL}/v1/admin/stylist-invitations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(values),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || 'Could not create the invitation.');

      setCreated(payload.data as CreatedInvitation);
      void loadInvitations();
      message.success('One-time activation link created.');
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Could not create the invitation.');
    } finally {
      setSubmitting(false);
    }
  };

  const copyActivationUrl = async () => {
    if (!created) return;
    await navigator.clipboard.writeText(created.activation_url);
    message.success('Activation link copied.');
  };

  const reissueInvitation = async (id: string) => {
    try {
      const response = await fetch(`${API_BASE_URL}/v1/admin/stylist-invitations/${id}/reissue`, {
        method: 'POST',
        headers: { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || 'Could not regenerate the activation link.');
      setCreated(payload.data as CreatedInvitation);
      void loadInvitations();
      message.success('New activation QR created.');
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Could not regenerate the activation link.');
    }
  };

  /** New link -> personal message copied -> the stylist's Viber chat opens; paste and send. */
  const sendOnViber = async (record: InvitationRow) => {
    try {
      const response = await fetch(`${API_BASE_URL}/v1/admin/stylist-invitations/${record.id}/reissue`, {
        method: 'POST',
        headers: { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || 'Could not make a new link.');
      const data = payload.data as CreatedInvitation;
      setCreated(data);
      await navigator.clipboard.writeText(viberInviteText(record.display_name, data.activation_url, offers));
      void loadInvitations();
      const number = viberNumber(record.phone);
      if (number) {
        window.location.href = `viber://chat?number=${encodeURIComponent(number)}`;
        message.success('Message copied. Viber is opening: paste it (Cmd+V) and send.');
      } else {
        message.warning('Message copied, but this phone number does not look valid for Viber.');
      }
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Could not make a new link.');
    }
  };

  /**
   * New link -> WhatsApp opens with the personal message already typed; just press send.
   * The tab opens on the click itself (browsers block pop-ups opened after a wait), then gets its address.
   */
  const sendOnWhatsApp = async (record: InvitationRow) => {
    const number = viberNumber(record.phone);
    if (!number) {
      message.warning('This phone number does not look valid for WhatsApp.');
      return;
    }
    const tab = window.open('', '_blank');
    try {
      const response = await fetch(`${API_BASE_URL}/v1/admin/stylist-invitations/${record.id}/reissue`, {
        method: 'POST',
        headers: { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || 'Could not make a new link.');
      const data = payload.data as CreatedInvitation;
      setCreated(data);
      const text = viberInviteText(record.display_name, data.activation_url, offers);
      try { await navigator.clipboard.writeText(text); } catch { /* the message is in WhatsApp anyway */ }
      void loadInvitations();
      const url = whatsappUrl(number.replace(/^\+/, ''), text);
      if (tab) tab.location.href = url; else window.location.href = url;
      message.success('WhatsApp is opening with the message ready: press send. (It is also copied.)');
    } catch (error) {
      tab?.close();
      message.error(error instanceof Error ? error.message : 'Could not make a new link.');
    }
  };

  const revokeOne = async (id: string) => {
    const response = await fetch(`${API_BASE_URL}/v1/admin/stylist-invitations/${id}/revoke`, {
      method: 'POST',
      headers: { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.message || 'Could not revoke the invitation.');
  };

  const invitationBulkActions: BulkAction<InvitationRow>[] = [
    {
      key: 'revoke', label: 'Revoke', icon: <StopOutlined />, danger: true,
      confirm: 'Revoke {n} activation links? Activated accounts are skipped.',
      applies: (record) => record.status !== 'activated' && record.status !== 'revoked',
      run: (record) => revokeOne(record.id),
    },
  ];

  const revokeInvitation = async (id: string) => {
    try {
      await revokeOne(id);
      void loadInvitations();
      message.success('Invitation revoked.');
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Could not revoke the invitation.');
    }
  };

  return (
    <div style={{ maxWidth: 1080, margin: '0 auto' }}>
      {!embedded && <Title level={2}><ScissorOutlined /> Stylist invitations</Title>}
      <Paragraph type="secondary">Create a one-time account setup link. Enter only the contact and business details you have; the stylist will be asked for the rest during activation.</Paragraph>
      <Row gutter={[24, 24]}>
        <Col xs={24} lg={14}>
          <Card title="Invitation details">
            <Form form={form} layout="vertical" onFinish={createInvitation} requiredMark={false}>
              <Row gutter={16}>
                <Col xs={24} md={12}><Form.Item name="display_name" label="Display name" rules={[{ required: true, message: 'Enter the stylist or salon name.' }]}><Input placeholder="Example: Studio Elena" /></Form.Item></Col>
                <Col xs={24} md={12}><Form.Item name="source_reference" label="Source reference"><Input placeholder="Optional legacy client code" /></Form.Item></Col>
              </Row>
              <Row gutter={16}>
                <Col xs={24} md={12}><Form.Item name="email" label="Email"><Input type="email" /></Form.Item></Col>
                <Col xs={24} md={12}><Form.Item name="phone" label="Phone"><Input /></Form.Item></Col>
              </Row>
              <Form.Item name="address" label="Address"><Input /></Form.Item>
              <Row gutter={16}>
                <Col xs={24} md={12}><Form.Item name="city" label="City"><Input placeholder="Skopje" /></Form.Item></Col>
                <Col xs={24} md={12}><Form.Item name="postal_code" label="Postal code"><Input /></Form.Item></Col>
              </Row>
              <Form.Item name="business_name" label="Salon or business name"><Input /></Form.Item>
              <Form.Item name="business_address" label="Salon or business address"><Input /></Form.Item>
              <Row gutter={16}>
                <Col xs={24} md={12}><Form.Item name="business_city" label="Salon or business city"><Input placeholder="Skopje" /></Form.Item></Col>
                <Col xs={24} md={12}><Form.Item name="business_phone" label="Salon or business phone"><Input /></Form.Item></Col>
              </Row>
              <Button type="primary" htmlType="submit" loading={submitting}>Create activation QR</Button>
            </Form>
          </Card>
        </Col>
        <Col xs={24} lg={10}>
          <Card title={<Space><QrcodeOutlined /> Activation QR</Space>}>
            {!created && <Text type="secondary">Create an invitation to generate its QR code here.</Text>}
            {created && (
              <Space direction="vertical" size="middle" style={{ width: '100%', alignItems: 'center' }}>
                <QRCodeSVG value={created.activation_url} size={230} level="M" includeMargin />
                <Text type="secondary" style={{ textAlign: 'center' }}>Expires {formatDate(created.expires_at)} and can be used once.</Text>
                <Button icon={<CopyOutlined />} onClick={copyActivationUrl}>Copy activation link</Button>
              </Space>
            )}
          </Card>
        </Col>
      </Row>
      <Card
        title={`Imported invitations (${invitationMeta.total})${status ? ` · ${STATUS_LABELS[status]}` : ''}${city ? ` · ${city === '(none)' ? 'No city' : city}` : ''}`}
        style={{ marginTop: 24 }}
        extra={(
          <Space>
            <Select
              allowClear
              placeholder="All statuses"
              value={status}
              onChange={(value?: InvitationStatus) => { setStatus(value); void loadInvitations(1, city, value); }}
              options={(Object.keys(STATUS_LABELS) as InvitationStatus[]).map((key) => ({
                value: key,
                label: `${STATUS_LABELS[key]}${invitationMeta.status_counts ? ` (${invitationMeta.status_counts[key]})` : ''}`,
              }))}
              style={{ width: 160 }}
              aria-label="Filter by status"
            />
            <Select
              allowClear
              showSearch
              placeholder="All cities"
              value={city}
              onChange={(value?: string) => { setCity(value); void loadInvitations(1, value); }}
              options={(invitationMeta.cities ?? []).map((option) => ({ value: option.name, label: `${option.name === '(none)' ? 'No city' : option.name} (${option.count})` }))}
              optionFilterProp="label"
              style={{ width: 200 }}
              aria-label="Filter by city"
            />
            <Input.Search allowClear placeholder="Name, salon, phone, email" value={search} onChange={(event) => setSearch(event.target.value)} onSearch={() => void loadInvitations(1)} style={{ width: 240 }} />
            <Button onClick={() => void loadInvitations()}>Refresh</Button>
          </Space>
        )}
      >
        <AdminTable<InvitationRow>
          tableId="stylist-invitations"
          itemName="invitations"
          onRefresh={() => loadInvitations()}
          fetchAll={fetchAllInvitations}
          bulkActions={invitationBulkActions}
          exportValues={{
            contact: (record) => [record.email, record.phone].filter(Boolean).join(' / '),
            city: (record) => record.business_city || record.city,
            activity: (record) => record.activity
              ? `${record.activity.orders} orders, ${record.activity.orders_total} MKD${record.activity.google ? ', Google' : ''}${record.activity.cart_items ? `, ${record.activity.cart_items} in cart` : ''}, last seen ${record.activity.last_seen_at ?? 'never'}`
              : '',
            email: (record) => record.email,
            phone: (record) => record.phone,
            activated_at: (record) => record.activated_at,
          }}
          loading={loadingInvitations}
          dataSource={invitations}
          rowKey="id"
          pagination={{
            current: invitationMeta.current_page,
            pageSize: perPage,
            total: invitationMeta.total,
            showSizeChanger: true,
            pageSizeOptions: [25, 50, 100],
            onChange: (page, size) => {
              if (size !== perPage) { setPerPage(size); void loadInvitations(1, city, status, size); } else void loadInvitations(page);
            },
          }}
          scroll={{ x: 850 }}
          columns={[
            { title: 'Name', dataIndex: 'display_name', key: 'display_name', width: 190 },
            { title: 'Contact', key: 'contact', width: 220, render: (_: unknown, record: InvitationRow) => <>{record.email || 'No email'}<br />{record.phone || 'No phone'}</> },
            { title: 'City', key: 'city', width: 150, render: (_: unknown, record: InvitationRow) => record.business_city || record.city || 'Not provided' },
            { title: 'Salon', dataIndex: 'business_name', key: 'business_name', width: 190, render: (value: string | null) => value || 'Not provided' },
            { title: 'Status', dataIndex: 'status', key: 'status', width: 110, render: (status: InvitationRow['status']) => <Tag color={status === 'activated' ? 'green' : status === 'pending' ? 'blue' : 'red'}>{status}</Tag> },
            ...(status === 'activated' ? [] : [{ title: 'Expires', dataIndex: 'expires_at', key: 'expires_at', width: 130, render: (value: string) => formatDate(value) }]),
            {
              title: 'Activity',
              key: 'activity',
              width: 260,
              render: (_: unknown, record: InvitationRow) => {
                const activity = record.activity;
                if (!activity) return <Typography.Text type="secondary">—</Typography.Text>;
                return (
                  <Space orientation="vertical" size={2}>
                    <Space size={4} wrap>
                      {record.activated_at && <Typography.Text type="secondary">Joined {formatDate(record.activated_at)}</Typography.Text>}
                      {activity.google && <Tag color="blue">Google</Tag>}
                      {activity.account_deleted && <Tag color="red">Account deleted</Tag>}
                    </Space>
                    {activity.orders > 0
                      ? <Typography.Text strong>{activity.orders} {activity.orders === 1 ? 'order' : 'orders'} · {formatDenars(activity.orders_total)}{activity.last_order_at ? ` · last ${formatDate(activity.last_order_at)}` : ''}</Typography.Text>
                      : <Typography.Text type="warning">No orders yet</Typography.Text>}
                    {activity.cart_items > 0 && <Typography.Text>{activity.cart_items} in cart</Typography.Text>}
                    <Typography.Text type="secondary">Last seen {activity.last_seen_at ? formatDate(activity.last_seen_at) : 'never'}</Typography.Text>
                  </Space>
                );
              },
            },
            { title: 'Actions', key: 'actions', width: 350, render: (_: unknown, record: InvitationRow) => record.status === 'activated' ? 'Account active' : <Space size="small"><Button size="small" type="primary" icon={<MessageOutlined />} onClick={() => void sendOnViber(record)}>Viber</Button><Button size="small" icon={<WhatsAppOutlined />} style={{ background: '#1fa855', borderColor: '#1fa855', color: '#fff' }} onClick={() => void sendOnWhatsApp(record)}>WhatsApp</Button><Button size="small" onClick={() => void reissueInvitation(record.id)}>New QR</Button><Popconfirm title="Revoke this activation link?" onConfirm={() => void revokeInvitation(record.id)} okText="Revoke" okButtonProps={{ danger: true }}><Button size="small" danger>Revoke</Button></Popconfirm></Space> },
          ]}
        />
      </Card>
    </div>
  );
}
