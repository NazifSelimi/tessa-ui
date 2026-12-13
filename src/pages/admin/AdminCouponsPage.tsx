'use client';

import { useState } from 'react';
import { useUrlState } from '@/shared/hooks/useUrlState';
import { Typography, Tag, Input, Space, Card, Button, Modal, Form, InputNumber, Select, DatePicker, Popconfirm, App } from 'antd';
import AdminTable, { type BulkAction } from '@/components/admin/AdminTable';
import { usePersistedPageSize } from '@/components/admin/adminTablePrefs';
import { fetchAllPages } from '@/components/admin/fetchAllPages';
import { PlusOutlined, SearchOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons';
import { 
  adminApi,
  useGetAllCouponsQuery,
  useCreateCouponMutation,
  useUpdateCouponMutation,
  useDeleteCouponMutation,
} from '@/features/admin/api';
import { useDebounce } from '@/hooks/useDebounce';
import { extractErrorMessage } from '@/shared/utils/error';
import { notifyError } from '@/shared/utils/notify';
import { formatPrice } from '@/shared/utils/formatPrice';
import dayjs from 'dayjs';
import { formatDate } from '@/shared/utils/formatDate';

const { Title, Text } = Typography;

interface Coupon {
  id: string;
  code: string;
  type: 'percentage' | 'fixed';
  value: number;
  quantity: number;
  expirationDate?: string;
  isValid?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

const statusColors: Record<string, string> = {
  valid: 'green',
  expired: 'red',
};

export default function AdminCouponsPage() {
  const { message } = App.useApp();
  const [search, setSearch] = useUrlState('search', '');
  const [statusFilter, setStatusFilter] = useUrlState<'all' | 'active' | 'expired'>('status', 'all', ['all', 'active', 'expired']);
  const [page, setPage] = useUrlState('page', 1);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);
  const [form] = Form.useForm();
  const [perPage, setPerPage] = usePersistedPageSize('coupons', 20);

  const debouncedSearch = useDebounce(search, 300);

  // Only search if 2+ characters
  const searchQuery = debouncedSearch && debouncedSearch.length >= 2 ? debouncedSearch : undefined;

  const [loadCoupons] = adminApi.endpoints.getAllCoupons.useLazyQuery();
  const fetchAllCoupons = () => fetchAllPages(async (pageNo, size) => {
    const result = await loadCoupons({ page: pageNo, per_page: size, search: searchQuery, status: statusFilter === 'all' ? undefined : statusFilter }).unwrap();
    return { rows: result.data, total: result.meta?.total };
  }, 100);
  const { data, isLoading, isFetching, refetch } = useGetAllCouponsQuery({
    page,
    per_page: perPage,
    search: searchQuery,
    status: statusFilter === 'all' ? undefined : statusFilter,
  });

  const [createCoupon, { isLoading: isCreating }] = useCreateCouponMutation();
  const [updateCoupon, { isLoading: isUpdating }] = useUpdateCouponMutation();
  const [deleteCoupon] = useDeleteCouponMutation();

  const handleCreate = async () => {
    try {
      const values = await form.validateFields();
      const payload = {
        code: values.code.toUpperCase(),
        type: values.type,
        value: values.value,
        quantity: values.quantity,
        expiration_date: values.expirationDate ? values.expirationDate.format('YYYY-MM-DD') : undefined,
      };

      if (editingCoupon) {
        await updateCoupon({ id: editingCoupon.id, data: payload }).unwrap();
        message.success('Coupon updated successfully');
      } else {
        await createCoupon(payload).unwrap();
        message.success('Coupon created successfully');
      }
      
      setModalOpen(false);
      setEditingCoupon(null);
      form.resetFields();
    } catch (error: unknown) {
      notifyError(extractErrorMessage(error));
    }
  };

  const handleEdit = (coupon: Coupon) => {
    setEditingCoupon(coupon);
    form.setFieldsValue({
      code: coupon.code,
      type: coupon.type,
      value: coupon.value,
      quantity: coupon.quantity,
      expirationDate: coupon.expirationDate ? dayjs(coupon.expirationDate) : null,
    });
    setModalOpen(true);
  };

  const handleDelete = async (couponId: string) => {
    try {
      await deleteCoupon(couponId).unwrap();
      message.success('Coupon deleted');
    } catch (error: unknown) {
      notifyError(extractErrorMessage(error));
    }
  };

  const bulkActions: BulkAction<Coupon>[] = [
    {
      key: 'delete', label: 'Delete', icon: <DeleteOutlined />, danger: true,
      confirm: 'Delete {n} coupons? This cannot be undone.',
      run: (coupon) => deleteCoupon(String(coupon.id)).unwrap(),
    },
  ];

  const getStatus = (coupon: Coupon): 'valid' | 'expired' => {
    return coupon.isValid ? 'valid' : 'expired';
  };

  const columns = [
    {
      title: 'Code',
      dataIndex: 'code',
      key: 'code',
      render: (code: string) => <Text strong copyable>{code}</Text>,
    },
    {
      title: 'Discount',
      key: 'discount',
      render: (_: unknown, record: Coupon) => (
        <Text>
          {record.type === 'percentage' ? `${record.value}%` : formatPrice(record.value)} off
        </Text>
      ),
    },
    {
      title: 'Remaining',
      dataIndex: 'quantity',
      key: 'quantity',
      render: (qty: number) => <Text>{qty}</Text>,
    },
    {
      title: 'Expires',
      dataIndex: 'expirationDate',
      key: 'expirationDate',
      render: (date: string) => date ? formatDate(date) : 'No expiry',
    },
    {
      title: 'Status',
      key: 'status',
      render: (_: unknown, record: Coupon) => {
        const status = getStatus(record);
        return <Tag color={statusColors[status]}>{status.toUpperCase()}</Tag>;
      },
    },
    {
      title: 'Actions',
      key: 'actions',
      render: (_: unknown, record: Coupon) => (
        <Space onClick={(e) => e.stopPropagation()}>
          <Button 
            type="text" 
            icon={<EditOutlined />} 
            onClick={() => handleEdit(record)}
          />
          <Popconfirm
            title="Delete coupon?"
            onConfirm={() => handleDelete(record.id)}
            okText="Delete"
            cancelText="Cancel"
            okButtonProps={{ danger: true }}
          >
            <Button type="text" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <Title level={2} style={{ margin: 0 }}>Coupons</Title>
          <Text type="secondary">{data?.meta?.total || 0} coupons</Text>
        </div>
        <Space wrap>
          <Input
            placeholder="Search codes..."
            prefix={<SearchOutlined />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: 180 }}
            allowClear
          />
          <Select
            value={statusFilter}
            onChange={setStatusFilter}
            style={{ width: 120 }}
          >
            <Select.Option value="all">All Status</Select.Option>
            <Select.Option value="active">Active</Select.Option>
            <Select.Option value="expired">Expired</Select.Option>
          </Select>
          <Button 
            type="primary" 
            icon={<PlusOutlined />}
            onClick={() => {
              setEditingCoupon(null);
              form.resetFields();
              setModalOpen(true);
            }}
          >
            Create Coupon
          </Button>
        </Space>
      </div>

      <Card>
        <AdminTable<Coupon>
          tableId="coupons"
          itemName="coupons"
          onRefresh={refetch}
          fetchAll={fetchAllCoupons}
          bulkActions={bulkActions}
          exportValues={{
            discount: (coupon) => (coupon.type === 'percentage' ? `${coupon.value}%` : coupon.value),
            status: (coupon) => getStatus(coupon),
          }}
          dataSource={data?.data || []}
          columns={columns}
          rowKey="id"
          loading={isLoading || isFetching}
          onRow={(record) => ({
            onClick: () => handleEdit(record),
            style: { cursor: 'pointer' },
          })}
          pagination={{
            current: page,
            pageSize: perPage,
            total: data?.meta?.total || 0,
            onChange: (next, size) => {
              if (size !== perPage) { setPerPage(size); setPage(1); } else setPage(next);
            },
            showSizeChanger: true,
            pageSizeOptions: [20, 50, 100],
            showTotal: (total) => `Total ${total} coupons`,
          }}
        />
      </Card>

      <Modal
        title={editingCoupon ? 'Edit Coupon' : 'Create Coupon'}
        open={modalOpen}
        onOk={handleCreate}
        onCancel={() => {
          setModalOpen(false);
          setEditingCoupon(null);
          form.resetFields();
        }}
        confirmLoading={isCreating || isUpdating}
        width={500}
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="code"
            label="Coupon Code"
            rules={[
              { required: true, message: 'Code is required' },
              { pattern: /^[A-Z0-9-]+$/i, message: 'Only letters, numbers and hyphens allowed' },
            ]}
          >
            <Input placeholder="e.g., SUMMER20" style={{ textTransform: 'uppercase' }} />
          </Form.Item>
          
          <Space size="middle" style={{ display: 'flex' }}>
            <Form.Item name="type" label="Type" rules={[{ required: true }]} style={{ flex: 1 }}>
              <Select placeholder="Select type">
                <Select.Option value="percentage">Percentage (%)</Select.Option>
                <Select.Option value="fixed">Fixed Amount (MKD)</Select.Option>
              </Select>
            </Form.Item>
            
            <Form.Item name="value" label="Value" rules={[{ required: true }]} style={{ flex: 1 }}>
              <InputNumber min={1} style={{ width: '100%' }} placeholder="10" />
            </Form.Item>
          </Space>
          
          <Form.Item
            name="quantity"
            label="Total Quantity"
            rules={[{ required: true, message: 'Quantity is required' }]}
          >
            <InputNumber min={0} style={{ width: '100%' }} placeholder="100" />
          </Form.Item>
          
          <Form.Item
            name="expirationDate"
            label="Expiration Date"
            rules={[{ required: true, message: 'Expiration date is required' }]}
          >
            <DatePicker
              style={{ width: '100%' }}
              disabledDate={(current) => current && current.isBefore(dayjs(), 'day')}
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
