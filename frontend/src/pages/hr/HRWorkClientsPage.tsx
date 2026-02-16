/**
 * HR Work Clients Page (placeholder)
 */

import { Card, NotAvailableBanner } from '../../components/common';

export function HRWorkClientsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Work Clients</h1>
        <p className="text-gray-500">View and manage client records used in assignments.</p>
      </div>

      <NotAvailableBanner
        title="Client management is not available yet"
        description="Client CRUD endpoints are not fully available in the current backend."
      />

      <Card title="Planned Controls">
        <div className="space-y-2 text-sm text-gray-600">
          <p>- Create and edit client records</p>
          <p>- Archive inactive clients</p>
          <p>- Validate client usage across projects and assignments</p>
        </div>
      </Card>
    </div>
  );
}
