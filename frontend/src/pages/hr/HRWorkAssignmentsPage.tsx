/**
 * HR Work Assignments Page (placeholder)
 */

import { Card, NotAvailableBanner } from '../../components/common';

export function HRWorkAssignmentsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Work Assignments</h1>
        <p className="text-gray-500">Assign employees to projects, entities, and site policies.</p>
      </div>

      <NotAvailableBanner
        title="Assignment management is not available yet"
        description="Assignment creation and update endpoints are not fully available in the current backend."
      />

      <Card title="Planned Controls">
        <div className="space-y-2 text-sm text-gray-600">
          <p>- Create assignments with dates and geofence policies</p>
          <p>- Reassign employees and end assignments safely</p>
          <p>- Validate overlap and policy conflicts before save</p>
        </div>
      </Card>
    </div>
  );
}
