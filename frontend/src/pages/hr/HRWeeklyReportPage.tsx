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

import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Card, Button, Skeleton } from '../../components/common';
import { FlightsCard } from '../../components/hr';
import { useHrPeople, useHrLeaveRequests, useWeeklyFlights } from '../../hooks';
import { getWeekFromParam, getWeekParam, toApiDate, formatDate } from '../../utils/format';
import { useToast } from '../../components/common/Toast';

export function HRWeeklyReportPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [isGenerateOpen, setIsGenerateOpen] = useState(false);
  const generateMenuRef = useRef<HTMLDivElement | null>(null);

  // Get week from URL param or default to current week
  const weekParam = searchParams.get('week');
  const { start: weekStart, end: weekEnd } = getWeekFromParam(weekParam);
  const weekStartStr = toApiDate(weekStart);
  const ngnFormatter = new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 2
  });

  // Fetch data
  const people = useHrPeople();
  const leaveRequests = useHrLeaveRequests();
  const weeklyFlights = useWeeklyFlights(weekStartStr);

  // Loading state
  const isLoading = people.isLoading || leaveRequests.isLoading || weeklyFlights.isLoading;

  const flights =
    weeklyFlights.data?.available &&
    weeklyFlights.data.data &&
    Array.isArray(weeklyFlights.data.data.flights)
      ? weeklyFlights.data.data.flights
      : [];
  const flightsAvailable = weeklyFlights.data?.available !== false;
  const flightsTotalCost = flights.reduce((sum, flight) => sum + Number(flight.cost || 0), 0);
  const formatBirthDate = (birthDate?: string | null) => (birthDate ? formatDate(birthDate) : 'N/A');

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
    setIsGenerateOpen(false);
    window.print();
  };

  const handleCopyToClipboard = () => {
    if (!reportData) return;
    setIsGenerateOpen(false);
    const flightsSection = flightsAvailable
      ? `## Flights
- Total Bookings: ${flights.length}
- Total Cost: ${ngnFormatter.format(flightsTotalCost)}
${flights.length > 0
    ? flights
      .map((f) => `- ${f.employee_name || f.employee_id}: ${f.destination} (${ngnFormatter.format(Number(f.cost || 0))})`)
      .join('\n')
    : '- No flights booked this week.'}`
      : `## Flights
- Endpoint unavailable`;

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
${reportData.upcomingBirthdays.map(b => `- ${b.user?.full_name || b.id} (${formatBirthDate(b.user?.birth_date)})`).join('\n')}

## New Hires
${reportData.newHires.map(h => `- ${h.user?.full_name || h.id} - Started ${formatDate(h.created_at!)}`).join('\n')}

## Exits
${reportData.exits.map(e => `- ${e.user?.full_name || e.id} - ${e.exit_reason || 'N/A'} - Property Retrieved: ${e.property_retrieved ? 'Yes' : 'No'}`).join('\n')}

${flightsSection}
`;

    navigator.clipboard.writeText(text).then(() => {
      toast.success('Report copied to clipboard');
    }).catch(() => {
      toast.error('Failed to copy report');
    });
  };

  const handleEmail = () => {
    if (!reportData) return;
    setIsGenerateOpen(false);
    const flightsSummary = flightsAvailable
      ? `Flights Bookings: ${flights.length}
Flights Total Cost: ${ngnFormatter.format(flightsTotalCost)}`
      : 'Flights: endpoint unavailable';

    const subject = encodeURIComponent(`Weekly HR Report - ${formatDate(weekStart)} - ${formatDate(weekEnd)}`);
    const body = encodeURIComponent(`Please find attached the weekly HR report for ${formatDate(weekStart)} - ${formatDate(weekEnd)}.

Headcount: ${reportData.headcount}
New Hires: ${reportData.newHires.length}
Exits: ${reportData.exits.length}
${flightsSummary}`);

    window.open(`mailto:?subject=${subject}&body=${body}`, '_blank');
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (!generateMenuRef.current) return;
      if (!generateMenuRef.current.contains(event.target as Node)) {
        setIsGenerateOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsGenerateOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  if (isLoading) {
    return (
      <div className="space-y-6 p-4 sm:p-6">
        <h1 className="text-xl font-bold sm:text-2xl">Weekly HR Report</h1>
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (!reportData) {
    return (
      <div className="p-4 sm:p-6">
        <p className="text-gray-500">Unable to load report data.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4 sm:p-6 print:p-0">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">Weekly HR Report</h1>
          <p className="text-gray-500">
            {formatDate(weekStart)} - {formatDate(weekEnd)}
          </p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:flex-nowrap">
          <Button variant="ghost" size="sm" onClick={goToPrevWeek}>{'<'}</Button>
          <Button variant="ghost" size="sm" onClick={goToThisWeek}>This Week</Button>
          <Button variant="ghost" size="sm" onClick={goToNextWeek}>{'>'}</Button>
          <div className="relative ml-0 w-full sm:ml-2 sm:w-auto" ref={generateMenuRef}>
            <Button
              size="sm"
              className="w-full sm:w-auto"
              onClick={() => setIsGenerateOpen((prev) => !prev)}
            >
              <span className="inline-flex items-center gap-1">
                <span>Generate</span>
                <svg
                  className={`h-4 w-4 transition-transform ${isGenerateOpen ? 'rotate-180' : ''}`}
                  viewBox="0 0 20 20"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M5 7.5L10 12.5L15 7.5"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
            </Button>
            {isGenerateOpen ? (
              <div className="absolute left-0 right-0 z-10 mt-1 w-full min-w-[14rem] rounded-lg border bg-white py-1 shadow-lg sm:left-auto sm:right-0 sm:w-56">
                <button onClick={handlePrint} className="block w-full px-4 py-2 text-left hover:bg-gray-50">
                  Print / Save as PDF
                </button>
                <button onClick={handleEmail} className="block w-full px-4 py-2 text-left hover:bg-gray-50">
                  Open in Email Client
                </button>
                <button onClick={handleCopyToClipboard} className="block w-full px-4 py-2 text-left hover:bg-gray-50">
                  Copy to Clipboard
                </button>
              </div>
            ) : null}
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

      {/* Flights Report Summary */}
      <Card
        title={`Flights This Week (${flights.length})`}
        subtitle={
          flightsAvailable
            ? `Total Cost: ${ngnFormatter.format(flightsTotalCost)}`
            : 'Flights endpoint unavailable'
        }
      >
        {flightsAvailable ? (
          flights.length > 0 ? (
            <div className="space-y-2">
              {flights.map((flight) => (
                <div
                  key={flight.id || `${flight.employee_id}-${flight.destination}`}
                  className="flex flex-col gap-2 rounded-lg border border-gray-100 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="font-medium text-gray-900">
                      {flight.employee_name || flight.employee_id}
                    </p>
                    <p className="text-sm text-gray-500">{flight.destination}</p>
                  </div>
                  <p className="font-semibold text-gray-900">
                    {ngnFormatter.format(Number(flight.cost || 0))}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-gray-500">No flights booked for this week.</p>
          )
        ) : (
          <p className="text-sm text-gray-500">Flights endpoint is unavailable.</p>
        )}
      </Card>

      {/* Birthdays */}
      {reportData.upcomingBirthdays.length > 0 && (
        <Card title="Upcoming Birthdays">
          <div className="flex flex-wrap gap-2">
            {reportData.upcomingBirthdays.map(b => (
              <span key={b.id} className="px-3 py-1 bg-purple-50 text-purple-700 rounded-full text-sm">
                {b.user?.full_name || b.id} ({formatBirthDate(b.user?.birth_date)})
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
              <div key={h.id} className="flex flex-col gap-2 border-b border-gray-100 py-2 last:border-0 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium">{h.user?.full_name || h.id}</p>
                  <p className="text-sm text-gray-500">{h.user?.email || ''}</p>
                </div>
                <div className="text-left sm:text-right">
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
              <div key={e.id} className="flex flex-col gap-2 border-b border-gray-100 py-2 last:border-0 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium">{e.user?.full_name || e.id}</p>
                  <p className="text-sm text-gray-500">{e.exit_reason || 'N/A'}</p>
                </div>
                <div className="text-left text-sm sm:text-right">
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

