/**
 * Main App Component with Routes
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Suspense, lazy } from 'react';

// Components
import { AppShell, ToastContainer } from './components/common';
import { ProtectedRoute, ManagerRoute } from './routes';

// Pages
import { LoginPage } from './pages/LoginPage';
import {
  DashboardPage,
  ClockPage,
  WorklogPage,
  TimesheetPage,
  LeavePage
} from './pages/employee';
import {
  ManagerDashboardPage,
  ManagerTimesheetsPage,
  ManagerExceptionsPage,
  ManagerLeavePage,
  ManagerTeamPage
} from './pages/manager';

// Lazy load non-critical pages
const ManagerTimesheetsPageLazy = lazy(() => import('./pages/manager').then(m => ({ default: m.ManagerTimesheetsPage })));
const ManagerExceptionsPageLazy = lazy(() => import('./pages/manager').then(m => ({ default: m.ManagerExceptionsPage })));
const ManagerLeavePageLazy = lazy(() => import('./pages/manager').then(m => ({ default: m.ManagerLeavePage })));
const ManagerTeamPageLazy = lazy(() => import('./pages/manager').then(m => ({ default: m.ManagerTeamPage })));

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
                <Route path="worklog" element={<WorklogPage />} />
                <Route path="timesheet" element={<TimesheetPage />} />
                <Route path="leave" element={<LeavePage />} />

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
