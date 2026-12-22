/**
 * Features: switch every optional tool of the shop on or off. Off means
 * hidden in the admin and the shop, and blocked on the server. On the website
 * an admin also connects an AI assistant (MCP) here.
 */
import { Suspense, useMemo, useState } from 'react';
import { App, Card, Col, Row, Space, Switch, Tag, Typography } from 'antd';
import {
  useGetAdminFeaturesQuery, useUpdateFeaturesMutation,
  type AdminFeature, type FeatureKey,
} from '@/features/admin/platformApi';
import { lazyWithReload } from '@/shared/utils/chunkReload';

const { Title, Text, Paragraph } = Typography;

const AREAS: { area: AdminFeature['area']; title: string; hint: string }[] = [
  { area: 'shop', title: 'In the shop', hint: 'Customers and business accounts notice these.' },
  { area: 'admin', title: 'In the admin', hint: 'Only admins see these.' },
];

function FeatureRow({ feature, saving, onToggle }: { feature: AdminFeature; saving: boolean; onToggle: (on: boolean) => void }) {
  return (
    <div className="admin-feature-row">
      <div>
        <Space size={8} wrap>
          <Text strong>{feature.label}</Text>
          {!feature.enabled && <Tag>Off</Tag>}
        </Space>
        <Paragraph type="secondary" style={{ margin: '2px 0 0', fontSize: 13 }}>{feature.description}</Paragraph>
      </div>
      <Switch checked={feature.enabled} loading={saving} onChange={onToggle} aria-label={`${feature.label}: ${feature.enabled ? 'on' : 'off'}`} />
    </div>
  );
}

// Left out of the phone app when it is built; the website keeps it.
const inAppBuild = import.meta.env.MODE === 'mobile' || import.meta.env.MODE === 'mobile-staging' || import.meta.env.MODE === 'mobile-live';
const AiAssistantCard = inAppBuild ? null : lazyWithReload(() => import('./AiAssistantCard'));

export default function AdminFeaturesPage() {
  const { message } = App.useApp();
  const { data, isLoading } = useGetAdminFeaturesQuery();
  const [updateFeatures] = useUpdateFeaturesMutation();
  const [saving, setSaving] = useState<FeatureKey | null>(null);
  const features = useMemo(
    () => (data?.features ?? []).filter((feature) => AiAssistantCard || feature.key !== 'mcp'),
    [data],
  );

  const toggle = async (feature: AdminFeature, on: boolean) => {
    setSaving(feature.key);
    try {
      await updateFeatures({ features: { [feature.key]: on } }).unwrap();
      message.success(`${feature.label} ${on ? 'switched on' : 'switched off'}`);
    } catch {
      message.error('Could not save');
    } finally {
      setSaving(null);
    }
  };

  const aiOn = features.some((feature) => feature.key === 'mcp' && feature.enabled);

  return (
    <div className="admin-features">
      <Title level={2} style={{ marginBottom: 4 }}>Features</Title>
      <Paragraph type="secondary">
        Keep only what the shop uses. A switched-off feature disappears from the admin and the shop and its server routes stop;
        switch it on again any time — nothing is deleted. Orders, products, customers, coupons and settings are always on.
      </Paragraph>
      <Row gutter={[24, 24]}>
        <Col xs={24} xl={AiAssistantCard ? 13 : 24}>
          {AREAS.map(({ area, title, hint }) => {
            const items = features.filter((feature) => feature.area === area);
            return items.length > 0 && (
              <Card
                key={area}
                loading={isLoading}
                style={{ marginBottom: 24 }}
                title={<Space>{title}<Text type="secondary" style={{ fontWeight: 400, fontSize: 13 }}>{hint}</Text></Space>}
              >
                {items.map((feature) => (
                  <FeatureRow key={feature.key} feature={feature} saving={saving === feature.key} onToggle={(on) => toggle(feature, on)} />
                ))}
              </Card>
            );
          })}
        </Col>
        {AiAssistantCard && (
          <Col xs={24} xl={11}>
            <Suspense fallback={<Card loading />}><AiAssistantCard enabled={aiOn} /></Suspense>
          </Col>
        )}
      </Row>
    </div>
  );
}
