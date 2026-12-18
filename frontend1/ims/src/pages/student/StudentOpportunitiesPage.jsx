import DashboardLayout from '../../components/DashboardLayout';
import OpportunitiesSection from '../../components/dashboards/OpportunitiesSection';

export default function StudentOpportunitiesPage() {
  return (
    <DashboardLayout title="Opportunities" subtitle="Opportunities shared with you and your applications">
      <OpportunitiesSection />
    </DashboardLayout>
  );
}
