/**
 * Manager Dashboard Page
 */

import { Link } from 'react-router-dom';
import { useExceptions, useManagerLeaveRequests, useSubmittedTimesheets } from '../../hooks';
import { Card, Skeleton, Badge } from '../../components/common';

export function ManagerDashboardPage() {
  const { data: exceptions, isLoading: exceptionsLoading } = useExceptions('OPEN');
  const { data: submittedTimesheets } = useSubmittedTimesheets();
  const { data: leaveRequests } = useManagerLeaveRequests();

  const pendingTimesheets = submittedTimesheets?.length || 0;
  const pendingLeave = (leaveRequests || []).filter((requestItem) => requestItem.status === 'PENDING').length;
  const openExceptions = exceptions?.length || 0;

  const user = JSON.parse(localStorage.getItem('user') || '{}');

  return (
    <div className="space-y-6">
      {/* Welcome Header */}
      <div>
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
          Welcome back, {user?.first_name || 'Manager'}!
        </h1>
        <p className="text-slate-500">Here's what's happening with your team today</p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4">
        <Link to="/app/manager/timesheets">
          <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-soft hover:shadow-md transition-shadow">
            <div className="w-10 h-10 rounded-lg bg-aqua-50 flex items-center justify-center mb-3">
              <svg className="w-5 h-5 text-aqua-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
            <p className="text-2xl font-bold text-slate-900">{pendingTimesheets}</p>
            <p className="text-sm text-slate-500">Pending Timesheets</p>
          </div>
        </Link>
        <Link to="/app/manager/leave">
          <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-soft hover:shadow-md transition-shadow">
            <div className="w-10 h-10 rounded-lg bg-yellow-50 flex items-center justify-center mb-3">
              <svg className="w-5 h-5 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </div>
            <p className="text-2xl font-bold text-slate-900">{pendingLeave}</p>
            <p className="text-sm text-slate-500">Pending Leave</p>
          </div>
        </Link>
        <Link to="/app/manager/exceptions">
          <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-soft hover:shadow-md transition-shadow">
            <div className="w-10 h-10 rounded-lg bg-coral-50 flex items-center justify-center mb-3">
              <svg className="w-5 h-5 text-coral-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <p className="text-2xl font-bold text-slate-900">{openExceptions}</p>
            <p className="text-sm text-slate-500">Open Exceptions</p>
          </div>
        </Link>
        <Link to="/app/manager/team">
          <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-soft hover:shadow-md transition-shadow">
            <div className="w-10 h-10 rounded-lg bg-green-50 flex items-center justify-center mb-3">
              <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
            </div>
            <p className="text-2xl font-bold text-slate-900">View</p>
            <p className="text-sm text-slate-500">Team Status</p>
          </div>
        </Link>
      </div>

      {/* Quick Actions & Recent Exceptions */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card title="Quick Actions">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Link to="/app/manager/timesheets">
              <button className="w-full p-4 rounded-xl bg-aqua-50 hover:bg-aqua-100 transition-colors text-left">
                <svg className="w-6 h-6 text-aqua-600 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                </svg>
                <p className="text-sm font-medium text-aqua-700">Review Timesheets</p>
              </button>
            </Link>
            <Link to="/app/manager/leave">
              <button className="w-full p-4 rounded-xl bg-yellow-50 hover:bg-yellow-100 transition-colors text-left">
                <svg className="w-6 h-6 text-yellow-600 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                <p className="text-sm font-medium text-yellow-700">Review Leave</p>
              </button>
            </Link>
            <Link to="/app/manager/exceptions">
              <button className="w-full p-4 rounded-xl bg-coral-50 hover:bg-coral-100 transition-colors text-left">
                <svg className="w-6 h-6 text-coral-500 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <p className="text-sm font-medium text-coral-700">Handle Exceptions</p>
              </button>
            </Link>
            <Link to="/app/manager/team">
              <button className="w-full p-4 rounded-xl bg-green-50 hover:bg-green-100 transition-colors text-left">
                <svg className="w-6 h-6 text-green-600 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
                <p className="text-sm font-medium text-green-700">View Team</p>
              </button>
            </Link>
          </div>
        </Card>

        <Card title="Recent Exceptions">
          {exceptionsLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : exceptions && exceptions.length > 0 ? (
            <div className="space-y-3">
              {exceptions.slice(0, 5).map((exceptionItem) => (
                <div key={exceptionItem.id} className="flex flex-col gap-2 rounded-lg bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-medium text-slate-900 text-sm">{exceptionItem.employee_name || 'Employee'}</p>
                    <p className="text-xs text-slate-500">{exceptionItem.code}</p>
                  </div>
                  <Badge variant={exceptionItem.severity === 'HIGH' ? 'red' : exceptionItem.severity === 'MEDIUM' ? 'orange' : 'yellow'}>
                    {exceptionItem.severity}
                  </Badge>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center">
              <svg className="w-12 h-12 text-slate-300 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <p className="text-slate-500">No recent exceptions</p>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
