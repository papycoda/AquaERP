/**
 * Manager Team Page - Team Status Overview
 */

import { Card } from '../../components/common';

export function ManagerTeamPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Team Status</h1>
        <p className="text-gray-500">Real-time overview of your direct reports</p>
      </div>

      <Card title="Team Status">
        <div className="py-8 text-center text-gray-500">
          <p>Team status view requires a dedicated backend endpoint.</p>
          <p className="mt-2 text-sm">This page will show each direct report's current clock status when that endpoint is available.</p>
        </div>
      </Card>
    </div>
  );
}
