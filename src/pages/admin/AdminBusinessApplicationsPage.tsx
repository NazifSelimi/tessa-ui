import { Tabs, Typography } from 'antd';
import { QrcodeOutlined, ScissorOutlined } from '@ant-design/icons';
import { useUrlState } from '@/shared/hooks/useUrlState';
import { useFeature } from '@/shared/hooks/useFeature';
import AdminStylistRequestsPage from './AdminStylistRequestsPage';
import AdminStylistInvitationsPage from './AdminStylistInvitationsPage';

/**
 * Business applications: salons that applied themselves, and salons we invited
 * (imported list, one-time links on Viber/WhatsApp). Both become business accounts.
 */
export default function AdminBusinessApplicationsPage() {
  const invitationsOn = useFeature('stylist_invitations');
  const [tab, setTab] = useUrlState('tab', 'applications');
  const active = invitationsOn && tab === 'invitations' ? 'invitations' : 'applications';

  return (
    <div>
      <Typography.Title level={2} style={{ marginTop: 0 }}>Business applications</Typography.Title>
      <Tabs
        activeKey={active}
        onChange={(key) => setTab(key)}
        destroyOnHidden
        items={[
          { key: 'applications', label: <span><ScissorOutlined /> Applications</span>, children: <AdminStylistRequestsPage embedded /> },
          ...(invitationsOn
            ? [{ key: 'invitations', label: <span><QrcodeOutlined /> Invitations</span>, children: <AdminStylistInvitationsPage embedded /> }]
            : []),
        ]}
      />
    </div>
  );
}
