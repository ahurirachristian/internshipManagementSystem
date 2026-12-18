import DashboardLayout from '../../components/DashboardLayout';
import SettingsSection from '../../components/dashboards/SettingsSection';

export default function StudentSettingsPage() {
  return (
    <DashboardLayout title="Settings" subtitle="Manage your account preferences">
      <SettingsSection />
    </DashboardLayout>
  );
}
