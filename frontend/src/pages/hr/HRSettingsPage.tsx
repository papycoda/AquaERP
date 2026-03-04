/**
 * HR Settings Page (placeholder)
 */

import { Card, NotAvailableBanner } from '../../components/common';

export function HRSettingsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold sm:text-2xl">HR Settings</h1>
        <p className="text-gray-500">Configure HR console behavior and defaults.</p>
      </div>

      <NotAvailableBanner
        title="HR settings are not available yet"
        description="Settings endpoints are not fully available in the current backend."
      />

      <Card title="Planned Controls">
        <div className="space-y-2 text-sm text-gray-600">
          <p>- Default review windows and notifications</p>
          <p>- Data visibility by role and org structure</p>
          <p>- Exception handling defaults</p>
        </div>
      </Card>
    </div>
  );
}
