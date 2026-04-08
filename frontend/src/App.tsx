/**
 * Main App Component with Routes
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Suspense, lazy } from 'react';

// Components
import { AppShell, ToastContainer } from './components/common';
import { ProtectedRoute, ManagerRoute, ManagerOrAdminRoute, HRRoute, ITStaffRoute } from './routes';

// Pages
import { LoginPage } from './pages/LoginPage';
import { SetPasswordPage } from './pages/SetPasswordPage';
import {
  DashboardPage,
  ClockPage,
  TimesheetPage,
  LeavePage,
  NotificationsPage
} from './pages/employee';
import { ManagerDashboardPage } from './pages/manager';
import { HRDashboardPage } from './pages/hr';

// Lazy load non-critical pages
const ManagerTimesheetsPageLazy = lazy(() => import('./pages/manager').then(m => ({ default: m.ManagerTimesheetsPage })));
const ManagerExceptionsPageLazy = lazy(() => import('./pages/manager').then(m => ({ default: m.ManagerExceptionsPage })));
const ManagerLeavePageLazy = lazy(() => import('./pages/manager').then(m => ({ default: m.ManagerLeavePage })));
const ManagerTeamPageLazy = lazy(() => import('./pages/manager').then(m => ({ default: m.ManagerTeamPage })));

const HRPeoplePageLazy = lazy(() => import('./pages/hr').then(m => ({ default: m.HRPeoplePage })));
const HRLeaveRequestsPageLazy = lazy(() => import('./pages/hr').then(m => ({ default: m.HRLeaveRequestsPage })));
const HRLeaveBalancesPageLazy = lazy(() => import('./pages/hr').then(m => ({ default: m.HRLeaveBalancesPage })));
const HRLeavePoliciesPageLazy = lazy(() => import('./pages/hr').then(m => ({ default: m.HRLeavePoliciesPage })));
const HRWorkClientsPageLazy = lazy(() => import('./pages/hr').then(m => ({ default: m.HRWorkClientsPage })));
const HRWorkProjectsPageLazy = lazy(() => import('./pages/hr').then(m => ({ default: m.HRWorkProjectsPage })));
const HRWorkAssignmentsPageLazy = lazy(() => import('./pages/hr').then(m => ({ default: m.HRWorkAssignmentsPage })));
const HRHolidaysPageLazy = lazy(() => import('./pages/hr').then(m => ({ default: m.HRHolidaysPage })));
const HRSettingsPageLazy = lazy(() => import('./pages/hr').then(m => ({ default: m.HRSettingsPage })));
const HRReportsPageLazy = lazy(() => import('./pages/hr').then(m => ({ default: m.HRReportsPage })));
const HRWeeklyReportPageLazy = lazy(() => import('./pages/hr').then(m => ({ default: m.HRWeeklyReportPage })));
const HRUserApprovalsPageLazy = lazy(() => import('./pages/hr').then(m => ({ default: m.HRUserApprovalsPage })));
const EmployeePerformanceListPageLazy = lazy(() => import('./pages/performance').then(m => ({ default: m.EmployeePerformanceListPage })));
const EmployeeAppraisalDetailPageLazy = lazy(() => import('./pages/performance').then(m => ({ default: m.EmployeeAppraisalDetailPage })));
const ManagerPerformanceListPageLazy = lazy(() => import('./pages/performance').then(m => ({ default: m.ManagerPerformanceListPage })));
const ManagerAppraisalDetailPageLazy = lazy(() => import('./pages/performance').then(m => ({ default: m.ManagerAppraisalDetailPage })));
const HRPerformanceDashboardPageLazy = lazy(() => import('./pages/performance').then(m => ({ default: m.HRPerformanceDashboardPage })));
const HRAppraisalDetailPageLazy = lazy(() => import('./pages/performance').then(m => ({ default: m.HRAppraisalDetailPage })));
const PerformanceCycleListPageLazy = lazy(() => import('./pages/performance').then(m => ({ default: m.PerformanceCycleListPage })));
const PerformanceCycleDetailPageLazy = lazy(() => import('./pages/performance').then(m => ({ default: m.PerformanceCycleDetailPage })));
const PerformanceTemplateListPageLazy = lazy(() => import('./pages/performance').then(m => ({ default: m.PerformanceTemplateListPage })));
const PerformanceTemplateDetailPageLazy = lazy(() => import('./pages/performance').then(m => ({ default: m.PerformanceTemplateDetailPage })));
const PerformanceTemplateBuilderPageLazy = lazy(() => import('./pages/performance').then(m => ({ default: m.PerformanceTemplateBuilderPage })));

// Create Query Client
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 minutes
      retry: 1
    },
    mutations: {
      retry: 0
    }
  }
});

// Loading fallback
function PageLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <div className="w-8 h-8 border-4 border-primary-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
        <p className="text-gray-500">Loading...</p>
      </div>
    </div>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <div className="min-h-screen">
          <Suspense fallback={<PageLoader />}>
            <Routes>
              {/* Public Routes */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/set-password" element={<SetPasswordPage />} />

              {/* Protected App Routes */}
              <Route
                path="/app"
                element={
                  <ProtectedRoute>
                    <AppShell />
                  </ProtectedRoute>
                }
              >
                {/* Employee Routes */}
                <Route path="dashboard" element={<DashboardPage />} />
                <Route path="clock" element={<ClockPage />} />
                <Route path="timesheet" element={<TimesheetPage />} />
                <Route path="leave" element={<LeavePage />} />
                <Route path="notifications" element={<NotificationsPage />} />
                <Route
                  path="performance"
                  element={
                    <Suspense fallback={<PageLoader />}>
                      <EmployeePerformanceListPageLazy />
                    </Suspense>
                  }
                />
                <Route
                  path="performance/:id"
                  element={
                    <Suspense fallback={<PageLoader />}>
                      <EmployeeAppraisalDetailPageLazy />
                    </Suspense>
                  }
                />

                {/* Manager Routes */}
                <Route
                  path="manager"
                  element={
                    <ManagerRoute>
                      <ManagerDashboardPage />
                    </ManagerRoute>
                  }
                />
                <Route
                  path="manager/timesheets"
                  element={
                    <ManagerRoute>
                      <Suspense fallback={<PageLoader />}>
                        <ManagerTimesheetsPageLazy />
                      </Suspense>
                    </ManagerRoute>
                  }
                />
                <Route
                  path="manager/exceptions"
                  element={
                    <ManagerRoute>
                      <Suspense fallback={<PageLoader />}>
                        <ManagerExceptionsPageLazy />
                      </Suspense>
                    </ManagerRoute>
                  }
                />
                <Route
                  path="manager/leave"
                  element={
                    <ManagerRoute>
                      <Suspense fallback={<PageLoader />}>
                        <ManagerLeavePageLazy />
                      </Suspense>
                    </ManagerRoute>
                  }
                />
                <Route
                  path="manager/team"
                  element={
                    <ManagerRoute>
                      <Suspense fallback={<PageLoader />}>
                        <ManagerTeamPageLazy />
                      </Suspense>
                    </ManagerRoute>
                  }
                />
                <Route
                  path="manager/performance"
                  element={
                    <ManagerRoute>
                      <Suspense fallback={<PageLoader />}>
                        <ManagerPerformanceListPageLazy />
                      </Suspense>
                    </ManagerRoute>
                  }
                />
                <Route
                  path="manager/performance/:id"
                  element={
                    <ManagerRoute>
                      <Suspense fallback={<PageLoader />}>
                        <ManagerAppraisalDetailPageLazy />
                      </Suspense>
                    </ManagerRoute>
                  }
                />

                {/* HR Routes */}
                <Route
                  path="hr"
                  element={
                    <HRRoute>
                      <HRDashboardPage />
                    </HRRoute>
                  }
                />
                <Route
                  path="hr/people"
                  element={
                    <HRRoute>
                      <Suspense fallback={<PageLoader />}>
                        <HRPeoplePageLazy />
                      </Suspense>
                    </HRRoute>
                  }
                />
                <Route
                  path="hr/leave/requests"
                  element={
                    <HRRoute>
                      <Suspense fallback={<PageLoader />}>
                        <HRLeaveRequestsPageLazy />
                      </Suspense>
                    </HRRoute>
                  }
                />
                <Route
                  path="hr/leave/balances"
                  element={
                    <HRRoute>
                      <Suspense fallback={<PageLoader />}>
                        <HRLeaveBalancesPageLazy />
                      </Suspense>
                    </HRRoute>
                  }
                />
                <Route
                  path="hr/leave/policies"
                  element={
                    <HRRoute>
                      <Suspense fallback={<PageLoader />}>
                        <HRLeavePoliciesPageLazy />
                      </Suspense>
                    </HRRoute>
                  }
                />
                <Route
                  path="hr/work/clients"
                  element={
                    <ManagerOrAdminRoute>
                      <Suspense fallback={<PageLoader />}>
                        <HRWorkClientsPageLazy />
                      </Suspense>
                    </ManagerOrAdminRoute>
                  }
                />
                <Route
                  path="hr/work/projects"
                  element={
                    <HRRoute>
                      <Suspense fallback={<PageLoader />}>
                        <HRWorkProjectsPageLazy />
                      </Suspense>
                    </HRRoute>
                  }
                />
                <Route
                  path="hr/work/assignments"
                  element={
                    <HRRoute>
                      <Suspense fallback={<PageLoader />}>
                        <HRWorkAssignmentsPageLazy />
                      </Suspense>
                    </HRRoute>
                  }
                />
                <Route
                  path="hr/holidays"
                  element={
                    <HRRoute>
                      <Suspense fallback={<PageLoader />}>
                        <HRHolidaysPageLazy />
                      </Suspense>
                    </HRRoute>
                  }
                />
                <Route
                  path="hr/settings"
                  element={
                    <HRRoute>
                      <Suspense fallback={<PageLoader />}>
                        <HRSettingsPageLazy />
                      </Suspense>
                    </HRRoute>
                  }
                />
                <Route
                  path="hr/reports"
                  element={
                    <HRRoute>
                      <Suspense fallback={<PageLoader />}>
                        <HRReportsPageLazy />
                      </Suspense>
                    </HRRoute>
                  }
                />
                <Route
                  path="hr/weekly-report"
                  element={
                    <HRRoute>
                      <Suspense fallback={<PageLoader />}>
                        <HRWeeklyReportPageLazy />
                      </Suspense>
                    </HRRoute>
                  }
                />
                <Route
                  path="hr/approvals"
                  element={
                    <ITStaffRoute>
                      <Suspense fallback={<PageLoader />}>
                        <HRUserApprovalsPageLazy />
                      </Suspense>
                    </ITStaffRoute>
                  }
                />
                <Route
                  path="hr/performance"
                  element={
                    <HRRoute>
                      <Suspense fallback={<PageLoader />}>
                        <HRPerformanceDashboardPageLazy />
                      </Suspense>
                    </HRRoute>
                  }
                />
                <Route
                  path="hr/performance/cycles"
                  element={
                    <HRRoute>
                      <Suspense fallback={<PageLoader />}>
                        <PerformanceCycleListPageLazy />
                      </Suspense>
                    </HRRoute>
                  }
                />
                <Route
                  path="hr/performance/cycles/:id"
                  element={
                    <HRRoute>
                      <Suspense fallback={<PageLoader />}>
                        <PerformanceCycleDetailPageLazy />
                      </Suspense>
                    </HRRoute>
                  }
                />
                <Route
                  path="hr/performance/templates"
                  element={
                    <HRRoute>
                      <Suspense fallback={<PageLoader />}>
                        <PerformanceTemplateListPageLazy />
                      </Suspense>
                    </HRRoute>
                  }
                />
                <Route
                  path="hr/performance/templates/new"
                  element={
                    <HRRoute>
                      <Suspense fallback={<PageLoader />}>
                        <PerformanceTemplateBuilderPageLazy />
                      </Suspense>
                    </HRRoute>
                  }
                />
                <Route
                  path="hr/performance/templates/:id"
                  element={
                    <HRRoute>
                      <Suspense fallback={<PageLoader />}>
                        <PerformanceTemplateDetailPageLazy />
                      </Suspense>
                    </HRRoute>
                  }
                />
                <Route
                  path="hr/performance/appraisals/:id"
                  element={
                    <HRRoute>
                      <Suspense fallback={<PageLoader />}>
                        <HRAppraisalDetailPageLazy />
                      </Suspense>
                    </HRRoute>
                  }
                />
              </Route>

              {/* Redirects */}
              <Route path="/" element={<Navigate to="/app/dashboard" replace />} />
              <Route path="*" element={<Navigate to="/app/dashboard" replace />} />
            </Routes>
          </Suspense>

          {/* Toast Container */}
          <ToastContainer />
        </div>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
