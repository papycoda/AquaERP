/**
 * HR Weekly Report Page
 *
 * Auto-populated report sections:
 * - Headcount summary
 * - Attendance breakdown
 * - Leave summary
 * - Upcoming birthdays
 * - New hires this week
 * - Exits this week
 * - Flight bookings (editable)
 */

import { useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Card, Button, Skeleton } from '../../components/common';
import { FlightsCard } from '../../components/hr';
import { useHrPeople, useHrLeaveRequests } from '../../hooks';
import { getWeekFromParam, getWeekParam, toApiDate, formatDate } from '../../utils/format';
import { useToast } from '../../components/common/Toast';

export function HRWeeklyReportPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // Get week from URL param or default to current week
  const weekParam = searchParams.get('week');
  const { start: weekStart, end: weekEnd } = getWeekFromParam(weekParam);
  const weekStartStr = toApiDate(weekStart);

  // Fetch data
  const people = useHrPeople();
  const leaveRequests = useHrLeaveRequests();

  // Loading state
  const isLoading = people.isLoading || leaveRequests.isLoading;

  // Computed data
  const reportData = useMemo(() => {
    if (!people.data || !leaveRequests.data) {
      return null;
    }

    const peopleList = people.data.available ? people.data.data : [];
    const leaveList = leaveRequests.data.available ? leaveRequests.data.data : [];

    // Active employees (headcount)
    const activeEmployees = peopleList.filter(p => p.is_active);

    // New hires this week (created within week range)
    const newHires = activeEmployees.filter(p => {
      if (!p.created_at) return false;
      const createdDate = new Date(p.created_at);
      return createdDate >= weekStart && createdDate <= weekEnd;
    });

    // Exits this week
    const exits = peopleList.filter(p => {
      if (!p.exit_date) return false;
      const exitDate = new Date(p.exit_date);
      return exitDate >= weekStart && exitDate <= weekEnd;
    });

    // Upcoming birthdays (next 7 days)
    const today = new Date();
    const nextWeek = new Date(today);
    nextWeek.setDate(nextWeek.getDate() + 7);

    const upcomingBirthdays = activeEmployees.filter(p => {
      if (!p.user?.birth_date) return false;
      const birthDate = new Date(p.user.birth_date);
      const thisYearBirthday = new Date(today.getFullYear(), birthDate.getMonth(), birthDate.getDate());
      return thisYearBirthday >= today && thisYearBirthday <= nextWeek;
    });

    // Leave summary for this week
    const weekLeaveRequests = leaveList.filter(lr => {
      if (!lr.start_date) return false;
      const startDate = new Date(lr.start_date);
      return startDate >= weekStart && startDate <= weekEnd;
    });

    const leaveSummary = {
      annual: weekLeaveRequests.filter(lr => lr.leave_type_name?.toLowerCase().includes('annual')).length,
      sick: weekLeaveRequests.filter(lr => lr.leave_type_name?.toLowerCase().includes('sick')).length,
      pending: leaveList.filter(lr => lr.status === 'PENDING').length
    };

    // Attendance breakdown
    const attendanceBreakdown = {
      onsite: activeEmployees.length,
      hybrid: 0 // Would need to check assignment policies
    };

    return {
      headcount: activeEmployees.length,
      newHires,
      exits,
      upcomingBirthdays,
      leaveSummary,
      attendanceBreakdown,
      employees: activeEmployees
    };
  }, [people.data, leaveRequests.data, weekStart, weekEnd]);

  // Navigation functions
  const goToPrevWeek = () => {
    const prevWeek = new Date(weekStart);
    prevWeek.setDate(prevWeek.getDate() - 7);
    navigate(`?week=${getWeekParam(prevWeek)}`);
  };

  const goToNextWeek = () => {
    const nextWeek = new Date(weekStart);
    nextWeek.setDate(nextWeek.getDate() + 7);
    navigate(`?week=${getWeekParam(nextWeek)}`);
  };

  const goToThisWeek = () => {
    navigate('/app/hr/weekly-report');
  };

  // Export functions
  const handlePrint = () => {
    window.print();
  };

  const handleCopyToClipboard = () => {
    if (!reportData) return;

    const text = `# Weekly HR Report - ${formatDate(weekStart)} - ${formatDate(weekEnd)}

## Headcount
- Total: ${reportData.headcount}
- New Hires: ${reportData.newHires.length}
- Exits: ${reportData.exits.length}

## Attendance
- On-site: ${reportData.attendanceBreakdown.onsite}
- Hybrid: ${reportData.attendanceBreakdown.hybrid}

## Leave Summary
- Annual: ${reportData.leaveSummary.annual}
- Sick: ${reportData.leaveSummary.sick}
- Pending: ${reportData.leaveSummary.pending}

## Upcoming Birthdays
${reportData.upcomingBirthdays.map(b => `- ${b.user?.full_name || b.id} (${formatDate(b.user?.birth_date!)})`).join('\n')}

## New Hires
${reportData.newHires.map(h => `- ${h.user?.full_name || h.id} - Started ${formatDate(h.created_at!)}`).join('\n')}

## Exits
${reportData.exits.map(e => `- ${e.user?.full_name || e.id} - ${e.exit_reason || 'N/A'} - Property Retrieved: ${e.property_retrieved ? 'Yes' : 'No'}`).join('\n')}
`;

    navigator.clipboard.writeText(text).then(() => {
      toast.success('Report copied to clipboard');
    }).catch(() => {
      toast.error('Failed to copy report');
    });
  };

  const handleEmail = () => {
    if (!reportData) return;

    const subject = encodeURIComponent(`Weekly HR Report - ${formatDate(weekStart)} - ${formatDate(weekEnd)}`);
    const body = encodeURIComponent(`Please find attached the weekly HR report for ${formatDate(weekStart)} - ${formatDate(weekEnd)}.

Headcount: ${reportData.headcount}
New Hires: ${reportData.newHires.length}
Exits: ${reportData.exits.length}`);

    window.open(`mailto:?subject=${subject}&body=${body}`, '_blank');
  };

  if (isLoading) {
    return (
      <div className="space-y-6 p-6">
        <h1 className="text-2xl font-bold">Weekly HR Report</h1>
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (!reportData) {
    return (
      <div className="p-6">
        <p className="text-gray-500">Unable to load report data.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6 print:p-0">
      {/* Header */}
      <div className="flex items-center justify-between print:hidden">
        <div>
          <h1 className="text-2xl font-bold">Weekly HR Report</h1>
          <p className="text-gray-500">
            {formatDate(weekStart)} - {formatDate(weekEnd)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={goToPrevWeek}>←</Button>
          <Button variant="ghost" size="sm" onClick={goToThisWeek}>This Week</Button>
          <Button variant="ghost" size="sm" onClick={goToNextWeek}>→</Button>
          <div className="ml-4 relative">
            <Button size="sm">Generate ▼</Button>
            <div className="absolute right-0 mt-1 w-48 bg-white border rounded-lg shadow-lg py-1 z-10">
              <button onClick={handlePrint} className="block w-full text-left px-4 py-2 hover:bg-gray-50">
                Print / Save as PDF
              </button>
              <button onClick={handleEmail} className="block w-full text-left px-4 py-2 hover:bg-gray-50">
                Open in Email Client
              </button>
              <button onClick={handleCopyToClipboard} className="block w-full text-left px-4 py-2 hover:bg-gray-50">
                Copy to Clipboard
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Report sections */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card title={`Headcount (${reportData.headcount})`}>
          <p className="text-sm text-gray-600">New hires: <span className="font-semibold">{reportData.newHires.length}</span></p>
          <p className="text-sm text-gray-600">Exits: <span className="font-semibold">{reportData.exits.length}</span></p>
        </Card>

        <Card title="Attendance">
          <p className="text-sm text-gray-600">On-site: <span className="font-semibold">{reportData.attendanceBreakdown.onsite}</span></p>
          <p className="text-sm text-gray-600">Hybrid: <span className="font-semibold">{reportData.attendanceBreakdown.hybrid}</span></p>
        </Card>

        <Card title="Leave">
          <p className="text-sm text-gray-600">Annual: <span className="font-semibold">{reportData.leaveSummary.annual}</span></p>
          <p className="text-sm text-gray-600">Sick: <span className="font-semibold">{reportData.leaveSummary.sick}</span></p>
          <p className="text-sm text-gray-600">Pending: <span className="font-semibold">{reportData.leaveSummary.pending}</span></p>
        </Card>
      </div>

      {/* Flights Card */}
      <FlightsCard weekStart={weekStartStr} employees={reportData.employees} />

      {/* Birthdays */}
      {reportData.upcomingBirthdays.length > 0 && (
        <Card title="Upcoming Birthdays">
          <div className="flex flex-wrap gap-2">
            {reportData.upcomingBirthdays.map(b => (
              <span key={b.id} className="px-3 py-1 bg-purple-50 text-purple-700 rounded-full text-sm">
                {b.user?.full_name || b.id} ({formatDate(b.user?.birth_date!)})
              </span>
            ))}
          </div>
        </Card>
      )}

      {/* New Hires */}
      {reportData.newHires.length > 0 && (
        <Card title={`New Hires This Week (${reportData.newHires.length})`}>
          <div className="space-y-2">
            {reportData.newHires.map(h => (
              <div key={h.id} className="flex justify-between items-center py-2 border-b border-gray-100 last:border-0">
                <div>
                  <p className="font-medium">{h.user?.full_name || h.id}</p>
                  <p className="text-sm text-gray-500">{h.user?.email || ''}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm">Started: {formatDate(h.created_at!)}</p>
                  <p className="text-sm text-gray-500">
                    Onboarding: {h.onboarding_status || 'Pending'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Exits */}
      {reportData.exits.length > 0 && (
        <Card title={`Exits This Week (${reportData.exits.length})`}>
          <div className="space-y-2">
            {reportData.exits.map(e => (
              <div key={e.id} className="flex justify-between items-center py-2 border-b border-gray-100 last:border-0">
                <div>
                  <p className="font-medium">{e.user?.full_name || e.id}</p>
                  <p className="text-sm text-gray-500">{e.exit_reason || 'N/A'}</p>
                </div>
                <div className="text-right text-sm">
                  <p>{formatDate(e.exit_date!)}</p>
                  <p className="text-gray-500">
                    Property: {e.property_retrieved ? 'Retrieved' : 'Pending'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
