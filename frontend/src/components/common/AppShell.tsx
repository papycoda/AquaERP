/**
 * AppShell - Main layout component with sidebar, header and navigation
 */

import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { getUser, setUser } from '../../utils/auth';
import { useCurrentUser, useLogout } from '../../hooks';
import { useOfflineQueue } from '../../hooks/useOfflineQueue';
import { NotificationBell } from './NotificationBell';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  requiresRole?: 'MANAGER' | 'ADMIN';
  requiresITStaffOrAdmin?: boolean;
  hideForRoles?: Array<'MANAGER' | 'ADMIN'>;
}

// SVG Icons
const Icons = {
  dashboard: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
    </svg>
  ),
  clock: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  ),
  timesheet: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
    </svg>
  ),
  leave: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
    </svg>
  ),
  manager: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
    </svg>
  ),
  performance: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3v18h18M7 14l3-3 3 2 5-6" />
    </svg>
  ),
  hr: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
    </svg>
  ),
  logout: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
    </svg>
  ),
  search: (
    <svg className="w-5 h-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
    </svg>
  ),
  bell: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
    </svg>
  ),
  back: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
    </svg>
  ),
  users: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
    </svg>
  )
};

const employeeNav: NavItem[] = [
  { to: '/app/dashboard', label: 'Dashboard', icon: Icons.dashboard },
  { to: '/app/clock', label: 'Clock', icon: Icons.clock },
  { to: '/app/timesheet', label: 'Timesheet', icon: Icons.timesheet },
  { to: '/app/leave', label: 'Leave', icon: Icons.leave },
  { to: '/app/performance', label: 'My Reviews', icon: Icons.performance }
];

const managerNav: NavItem[] = [
  { to: '/app/manager', label: 'Manager', icon: Icons.manager, requiresRole: 'MANAGER' },
  { to: '/app/manager/performance', label: 'Team Performance', icon: Icons.performance, requiresRole: 'MANAGER' },
  { to: '/app/hr/work/clients', label: 'Work Setup', icon: Icons.hr, requiresRole: 'MANAGER' }
];

const hrNav: NavItem[] = [
  { to: '/app/hr', label: 'HR Admin', icon: Icons.hr, requiresRole: 'ADMIN' },
  { to: '/app/hr/performance', label: 'Review Periods', icon: Icons.performance, requiresRole: 'ADMIN' },
  { to: '/app/hr/weekly-report', label: 'Weekly Report', icon: Icons.timesheet, requiresRole: 'ADMIN' },
  { to: '/app/hr/approvals', label: 'User Approvals', icon: Icons.users, requiresITStaffOrAdmin: true }
];

export function AppShell() {
  const navigate = useNavigate();
  const location = useLocation();
  const logout = useLogout();
  const currentUser = useCurrentUser();
  const user = currentUser.data || getUser();
  const { failedCount, failedEvents, discardFailedEvent } = useOfflineQueue();
  const role = user?.employee_profile?.role;
  const itStaff = user?.employee_profile?.is_it_staff === true;

  useEffect(() => {
    if (currentUser.data) {
      setUser(currentUser.data);
    }
  }, [currentUser.data]);

  const visibleNav = [...employeeNav, ...managerNav, ...hrNav].filter((item) => {
    if (item.hideForRoles?.includes(role as 'MANAGER' | 'ADMIN')) {
      return false;
    }
    if (item.requiresITStaffOrAdmin) {
      return itStaff || role === 'ADMIN';
    }
    if (!item.requiresRole) return true;
    return role === item.requiresRole;
  });
  const canGoBack = typeof window !== 'undefined' && window.history.length > 1;

  const handleLogout = async () => {
    await logout.mutateAsync();
    navigate('/login');
  };

  const handleBack = () => {
    if (!canGoBack) return;
    navigate(-1);
  };

  // Get active route label for mobile header
  const getActiveLabel = () => {
    const activeItem = [...visibleNav]
      .sort((left, right) => right.to.length - left.to.length)
      .find(item => location.pathname.startsWith(item.to));
    return activeItem?.label || 'AquaERP';
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Sidebar - Desktop */}
      <aside className="hidden md:flex fixed left-0 top-0 bottom-0 w-[260px] flex-col bg-gradient-to-b from-slate-900 to-slate-950">
        {/* Logo */}
        <div className="h-16 flex items-center px-6 border-b border-white/10">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-aqua-500 flex items-center justify-center">
              <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </div>
            <h1 className="text-xl font-bold text-white">AquaERP</h1>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 py-4 space-y-1 px-3">
          {visibleNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/app/dashboard' || item.to === '/app/manager' || item.to === '/app/hr'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-all ${
                  isActive
                    ? 'bg-aqua-600 text-white shadow-lg shadow-aqua-600/20'
                    : 'text-slate-400 hover:text-white hover:bg-white/5'
                }`
              }
            >
              {item.icon}
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* User Section */}
        <div className="p-4 border-t border-white/10">
          <div className="flex items-center gap-3 mb-4 p-2 rounded-lg bg-white/5">
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-aqua-400 to-aqua-600 flex items-center justify-center text-white text-sm font-semibold">
              {user?.first_name?.[0] || 'U'}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-white truncate">
                {user?.first_name} {user?.last_name}
              </p>
              <p className="text-xs text-slate-400">
                {role === 'MANAGER' ? 'Manager' : role === 'ADMIN' ? 'HR Admin' : itStaff ? 'IT Staff' : 'Employee'}
              </p>
            </div>
          </div>

          <button
            onClick={handleLogout}
            disabled={logout.isPending}
            className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-slate-400 hover:text-white hover:bg-white/5 rounded-lg transition-all disabled:opacity-50"
          >
            {Icons.logout}
            {logout.isPending ? 'Logging out...' : 'Sign Out'}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:ml-[260px]">
        {/* TopBar - Desktop */}
        <header className="hidden md:flex h-16 bg-white border-b border-slate-200 items-center px-6 sticky top-0 z-40">
          <div className="flex items-center justify-between w-full">
            <div className="flex items-center gap-3 flex-1 max-w-md">
              <button
                type="button"
                onClick={handleBack}
                disabled={!canGoBack}
                className="p-2 text-slate-500 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                aria-label="Go back"
              >
                {Icons.back}
              </button>
              <div className="relative flex-1">
                <div className="absolute left-3 top-1/2 -translate-y-1/2">
                  {Icons.search}
                </div>
                <input
                  type="text"
                  placeholder="Search..."
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-100 border-none rounded-lg text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-aqua-500/50 focus:bg-slate-50 transition-colors"
                />
              </div>
            </div>
            <div className="flex items-center gap-4">
              <NotificationBell onViewAll={() => navigate('/app/notifications')} />
              <div className="flex items-center gap-3 pl-4 border-l border-slate-200">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-aqua-400 to-aqua-600 flex items-center justify-center text-white text-xs font-semibold">
                  {user?.first_name?.[0] || 'U'}
                </div>
                <div className="hidden lg:block">
                  <p className="text-sm font-medium text-slate-900">{user?.first_name} {user?.last_name}</p>
                  <p className="text-xs text-slate-500">{role === 'MANAGER' ? 'Manager' : role === 'ADMIN' ? 'HR Admin' : itStaff ? 'IT Staff' : 'Employee'}</p>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* TopBar - Mobile */}
        <header className="md:hidden sticky top-0 z-50 bg-white border-b border-slate-200 px-4 py-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleBack}
                disabled={!canGoBack}
                className="p-1.5 text-slate-500 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                aria-label="Go back"
              >
                {Icons.back}
              </button>
              <div className="w-7 h-7 rounded-lg bg-aqua-500 flex items-center justify-center">
                <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
              </div>
              <h1 className="text-lg font-semibold text-slate-900">{getActiveLabel()}</h1>
            </div>
            <button
              onClick={handleLogout}
              className="p-2 text-slate-500 hover:text-coral-500 rounded-lg hover:bg-coral-50 transition-colors"
            >
              {Icons.logout}
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="p-4 pb-24 md:p-6 md:pb-6">
          {failedCount > 0 && (
            <div className="mb-4 rounded-xl border border-coral-200 bg-coral-50 p-4">
              <p className="text-sm font-medium text-coral-700">
                Failed attendance sync events: {failedCount}
              </p>
              <div className="mt-2 space-y-2">
                {failedEvents.slice(0, 3).map((event) => (
                  <div key={event.id} className="flex items-center justify-between rounded-lg border border-coral-100 bg-white px-3 py-2">
                    <div className="text-xs text-slate-700">
                      <p className="font-medium">{event.payload.type} | retries: {event.retryCount}</p>
                      {event.lastError && <p className="text-coral-600">{event.lastError}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() => discardFailedEvent(event.id)}
                      className="rounded-lg bg-coral-100 px-2 py-1 text-xs font-medium text-coral-700 hover:bg-coral-200 transition-colors"
                    >
                      Discard
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
          <Outlet />
        </main>
      </div>

      {/* Bottom Navigation - Mobile */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 safe-area-inset-bottom">
        <div className="flex justify-around py-2">
          {visibleNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/app/dashboard' || item.to === '/app/manager' || item.to === '/app/hr'}
              className={({ isActive }) =>
                `flex flex-col items-center gap-1 px-3 py-2 rounded-lg transition-colors ${
                  isActive ? 'text-aqua-600 bg-aqua-50' : 'text-slate-500'
                }`
              }
            >
              <span className="text-lg">{item.icon}</span>
              <span className="text-[10px] font-medium">{item.label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
