/**
 * Manager Team Page - Team Status Overview
 */

import { Card, Skeleton } from '../../components/common';

interface TeamMember {
  id: string;
  name: string;
  status: 'clocked_in' | 'clocked_out' | 'on_break';
  lastEvent: string;
  lastEventTime: string;
  location?: string;
  hasFlags: boolean;
}

// This is a placeholder - in production, you'd fetch this from a team status API
const mockTeamData: TeamMember[] = [];

export function ManagerTeamPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Team Status</h1>
        <p className="text-gray-500">Real-time overview of your direct reports</p>
      </div>

      <Card title="Team Status">
        <div className="text-center py-8 text-gray-500">
          <p>Team status view requires a dedicated backend endpoint.</p>
          <p className="text-sm mt-2">This would show real-time clock status, last event, location, and flags for each direct report.</p>
        </div>
      </Card>

      {/* Example of what this would look like with real data: */}
      {/* mockTeamData.map(member => (
        <Card key={member.id}>
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-semibold">{member.name}</h3>
              <p className="text-sm text-gray-500">{member.lastEvent} at {member.lastEventTime}</p>
            </div>
            <div className="flex items-center gap-3">
              {member.hasFlags && <Badge variant="red">Flagged</Badge>}
              <Badge variant={member.status === 'clocked_in' ? 'green' : member.status === 'on_break' ? 'yellow' : 'gray'}>
                {member.status.replace('_', ' ').toUpperCase()}
              </Badge>
            </div>
          </div>
        </Card>
      )) */}
    </div>
  );
}
