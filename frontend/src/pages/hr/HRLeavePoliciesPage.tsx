/**
 * HR Leave Policies Page (placeholder)
 */

import { Card, NotAvailableBanner } from '../../components/common';

export function HRLeavePoliciesPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold sm:text-2xl">Leave Policies</h1>
        <p className="text-gray-500">Configure leave policy rules and defaults.</p>
      </div>

      <NotAvailableBanner
        title="Leave policy management is not available yet"
        description="This screen is ready, but leave policy endpoints are not available in the current backend."
      />

      <Card title="Planned Controls">
        <div className="space-y-2 text-sm text-gray-600">
          <p>- Policy calendar and carry-over settings</p>
          <p>- Leave type assignment by entity or department</p>
          <p>- Approval matrix and escalation rules</p>
        </div>
      </Card>
    </div>
  );
}
