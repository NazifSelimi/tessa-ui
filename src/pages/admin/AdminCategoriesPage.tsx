import { App, Card, Switch, Typography } from 'antd';
import { BgColorsOutlined } from '@ant-design/icons';
import AdminTable, { type BulkAction } from '@/components/admin/AdminTable';
import { useTranslation } from 'react-i18next';
import { useGetCategoriesQuery } from '@/features/products/api';
import { useUpdateCategoryMutation } from '@/features/admin/api';
import { extractErrorMessage } from '@/shared/utils/error';
import type { Category } from '@/types';

const { Title, Paragraph } = Typography;

/**
 * Admin → Categories: tick which categories are hair colour (owner rule Q11).
 * "Restock colours" in Quick order shows products of the ticked categories;
 * while none is ticked, the shop guesses from the category names.
 */
export default function AdminCategoriesPage() {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const { data: categories = [], isLoading, refetch } = useGetCategoriesQuery();
  const [updateCategory, { isLoading: saving }] = useUpdateCategoryMutation();

  const setHairColour = async (category: Category, value: boolean) => {
    const data = new FormData();
    data.append('name', category.name);
    data.append('is_hair_colour', value ? '1' : '0');
    try {
      await updateCategory({ id: category.id, data }).unwrap();
      message.success(t('adminCategories.saved'));
    } catch (error) {
      message.error(extractErrorMessage(error));
    }
  };

  const saveHairColour = (category: Category, value: boolean) => {
    const data = new FormData();
    data.append('name', category.name);
    data.append('is_hair_colour', value ? '1' : '0');
    return updateCategory({ id: category.id, data }).unwrap();
  };

  const bulkActions: BulkAction<Category>[] = [
    {
      key: 'hairColour', label: t('adminCategories.isHairColour'), icon: <BgColorsOutlined />,
      choices: [{ value: 'yes', label: 'On' }, { value: 'no', label: 'Off' }],
      applies: (category, choice) => Boolean(category.isHairColour) !== (choice === 'yes'),
      run: (category, choice) => saveHairColour(category, choice === 'yes'),
    },
  ];

  return (
    <div>
      <Title level={3}>{t('adminCategories.title')}</Title>
      <Paragraph type="secondary">{t('adminCategories.intro')}</Paragraph>
      <Card size="small">
        <AdminTable<Category>
          tableId="categories"
          itemName="categories"
          onRefresh={refetch}
          bulkActions={bulkActions}
          exportValues={{ isHairColour: (category) => Boolean(category.isHairColour) }}
          rowKey="id"
          loading={isLoading}
          dataSource={categories}
          pagination={false}
          columns={[
            { title: t('adminCategories.name'), dataIndex: 'name' },
            {
              title: t('adminCategories.isHairColour'),
              key: 'isHairColour',
              width: 160,
              render: (_: unknown, category: Category) => (
                <Switch
                  checked={Boolean(category.isHairColour)}
                  loading={saving}
                  onChange={(value) => void setHairColour(category, value)}
                  aria-label={`${t('adminCategories.isHairColour')}: ${category.name}`}
                />
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
}
