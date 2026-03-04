/**
 * HR Work Projects Page (placeholder)
 */

import { Card, NotAvailableBanner } from '../../components/common';

export function HRWorkProjectsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold sm:text-2xl">Work Projects</h1>
        <p className="text-gray-500">Maintain project definitions used for staffing and assignments.</p>
      </div>

      <NotAvailableBanner
        title="Project management is not available yet"
        description="Project creation and update endpoints are not fully available in the current backend."
      />

      <Card title="Planned Controls">
        <div className="space-y-2 text-sm text-gray-600">
          <p>- Create and edit project metadata</p>
          <p>- Attach clients and policies to projects</p>
          <p>- Control project lifecycle and active status</p>
        </div>
      </Card>
    </div>
  );
}
