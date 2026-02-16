/**
 * HR Holidays Page (placeholder)
 */

import { Card, NotAvailableBanner } from '../../components/common';

export function HRHolidaysPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Holidays</h1>
        <p className="text-gray-500">Manage organizational holiday calendars.</p>
      </div>

      <NotAvailableBanner
        title="Holiday management is not available yet"
        description="Holiday configuration endpoints are not fully available in the current backend."
      />

      <Card title="Planned Controls">
        <div className="space-y-2 text-sm text-gray-600">
          <p>- Add and edit holiday dates by legal entity</p>
          <p>- Import regional calendars</p>
          <p>- Impact analysis for attendance and leave calculations</p>
        </div>
      </Card>
    </div>
  );
}
