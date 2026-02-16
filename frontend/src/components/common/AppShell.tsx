/**
 * AppShell - Main layout component with sidebar, header and navigation
 */

import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { getUser } from '../../utils/auth';
import { useLogout } from '../../hooks';
import { useOfflineQueue } from '../../hooks/useOfflineQueue';

interface NavItem {
  to: string;
  label: string;
  icon: string;
  requiresRole?: 'MANAGER' | 'ADMIN';
}

const employeeNav: NavItem[] = [
  { to: '/app/dashboard', label: 'Dashboard', icon: '' },
  { to: '/app/clock', label: 'Clock', icon: '' },
  { to: '/app/worklog', label: 'Work Log', icon: '' },
  { to: '/app/timesheet', label: 'Timesheet', icon: '' },
  { to: '/app/leave', label: 'Leave', icon: '' }
];

const managerNav: NavItem[] = [
  { to: '/app/manager', label: 'Manager', icon: '', requiresRole: 'MANAGER' }
];

const hrNav: NavItem[] = [
  { to: '/app/hr', label: 'HR', icon: '', requiresRole: 'ADMIN' }
];

export function AppShell() {
  const navigate = useNavigate();
  const location = useLocation();
  const logout = useLogout();
  const user = getUser();
  const { queuedCount, failedCount, failedEvents, discardFailedEvent } = useOfflineQueue();
  const role = user?.employee_profile?.role;

  const visibleNav = [...employeeNav, ...managerNav, ...hrNav].filter((item) => {
    if (!item.requiresRole) return true;
    return role === item.requiresRole;
  });

  const handleLogout = async () => {
    await logout.mutateAsync();
    navigate('/login');
  };

  // Get active route label for mobile header
  const getActiveLabel = () => {
    const activeItem = visibleNav.find(item => location.pathname.startsWith(item.to));
    return activeItem?.label || 'AquaERP';
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Sidebar - Desktop */}
      <aside className="hidden md:flex fixed left-0 top-0 bottom-0 w-[260px] flex-col bg-slate-900">
        {/* Logo */}
        <div className="h-16 flex items-center px-6 border-b border-white/10">
          <h1 className="text-xl font-bold text-white">AquaERP</h1>
        </div>

        {/* Navigation */}
        <nav className="flex-1 py-4 space-y-1">
          {visibleNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/app/dashboard' || item.to === '/app/manager' || item.to === '/app/hr'}
              className={({ isActive }) =>
                `flex items-center px-4 py-3 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-white/5 text-white border-l-4 border-aqua-600'
                    : 'text-slate-400 hover:text-white hover:bg-white/5 border-l-4 border-transparent'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* User Section */}
        <div className="p-4 border-t border-white/10">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-aqua-600 flex items-center justify-center text-white text-sm font-medium">
                {user?.first_name?.[0] || 'U'}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-white truncate">
                  {user?.first_name} {user?.last_name}
                </p>
                <p className="text-xs text-slate-400">
                  {role === 'MANAGER' ? 'Manager' : role === 'ADMIN' ? 'HR Admin' : 'Employee'}
                </p>
              </div>
            </div>
          </div>

          {/* Offline Queue Indicator */}
          {queuedCount > 0 && (
            <div className="mb-2 px-3 py-1.5 bg-yellow-500/20 text-yellow-300 rounded-lg text-xs font-medium">
              Queued: {queuedCount}
            </div>
          )}

          <button
            onClick={handleLogout}
            disabled={logout.isPending}
            className="w-full px-3 py-2 text-sm text-slate-400 hover:text-white hover:bg-white/5 rounded-lg transition-colors disabled:opacity-50 text-left"
          >
            {logout.isPending ? 'Logging out...' : 'Sign Out'}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:ml-[260px]">
        {/* TopBar - Desktop */}
        <header className="hidden md:flex h-16 bg-white border-b border-slate-200 items-center px-6 sticky top-0 z-40">
          <div className="flex items-center justify-between w-full">
            <div className="flex-1 max-w-md">
              <div className="relative">
                <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <input
                  type="text"
                  placeholder="Search..."
                  className="w-full pl-10 pr-4 py-2 bg-slate-50 border-none rounded-lg text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-aqua-500/50"
                />
              </div>
            </div>
            <div className="flex items-center gap-4">
              <span className="px-3 py-1 bg-aqua-100 text-aqua-700 rounded-full text-xs font-semibold">
                {role === 'MANAGER' ? 'Manager' : role === 'ADMIN' ? 'HR Admin' : 'Employee'}
              </span>
            </div>
          </div>
        </header>

        {/* TopBar - Mobile */}
        <header className="md:hidden sticky top-0 z-50 bg-white border-b border-slate-200 px-4 py-3">
          <div className="flex items-center justify-between">
            <h1 className="text-lg font-semibold text-slate-900">{getActiveLabel()}</h1>
            <button
              onClick={handleLogout}
              className="text-sm text-slate-600 hover:text-coral-500"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="p-4 md:p-6 pb-20 md:pb-6">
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
                  isActive ? 'text-aqua-600' : 'text-slate-500'
                }`
              }
            >
              <span className="text-xs font-semibold">{item.label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
