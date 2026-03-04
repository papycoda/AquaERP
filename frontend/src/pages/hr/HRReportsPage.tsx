/**
 * HR Reports Page (placeholder)
 */

import { Card, NotAvailableBanner } from '../../components/common';

export function HRReportsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold sm:text-2xl">HR Reports</h1>
        <p className="text-gray-500">View workforce, attendance, and leave insights.</p>
      </div>

      <NotAvailableBanner
        title="Reporting endpoints are not available yet"
        description="Report generation APIs are not fully available in the current backend."
      />

      <Card title="Planned Reports">
        <div className="space-y-2 text-sm text-gray-600">
          <p>- Attendance compliance by team and period</p>
          <p>- Leave utilization and forecast trends</p>
          <p>- Exception severity and resolution throughput</p>
        </div>
      </Card>
    </div>
  );
}
