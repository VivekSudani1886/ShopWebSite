import { getOwnerDashboardMetrics } from '@/lib/dashboardMetrics';
import OwnerDashboardClient from '@/components/owner/OwnerDashboardClient';

export default async function AdminDashboard() {
  const metrics = await getOwnerDashboardMetrics();
  return <OwnerDashboardClient metrics={metrics} />;
}
