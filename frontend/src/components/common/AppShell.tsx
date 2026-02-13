/**
 * AppShell - Main layout component with top bar and bottom navigation
 */

import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { getUser, isManager } from '../../utils/auth';
import { useLogout } from '../../hooks';
import { useOfflineQueue } from '../../hooks/useOfflineQueue';

interface NavItem {
  to: string;
  label: string;
  icon: string;
  requiresManager?: boolean;
}

const employeeNav: NavItem[] = [
  { to: '/app/dashboard', label: 'Dashboard', icon: '🏠' },
  { to: '/app/clock', label: 'Clock', icon: '⏰' },
  { to: '/app/worklog', label: 'Work Log', icon: '📝' },
  { to: '/app/timesheet', label: 'Timesheet', icon: '📊' },
  { to: '/app/leave', label: 'Leave', icon: '🏖' }
];

const managerNav: NavItem[] = [
  { to: '/app/manager', label: 'Manager', icon: '👔', requiresManager: true }
];

export function AppShell() {
  const navigate = useNavigate();
  const logout = useLogout();
  const user = getUser();
  const { queuedCount, failedCount, failedEvents, discardFailedEvent } = useOfflineQueue();
  const isMgr = isManager();

  const handleLogout = async () => {
    await logout.mutateAsync();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-gray-50 pb-20 md:pb-0 md:pt-16">
      {/* Top Bar - Mobile Header */}
      <header className="sticky top-0 z-50 bg-white border-b border-gray-200 px-4 py-3 md:hidden">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-semibold text-gray-900">AquaERP</h1>
            {user && (
              <p className="text-sm text-gray-500">
                {user.employee_profile?.role === 'MANAGER' ? 'Manager' : 'Employee'}
              </p>
            )}
          </div>
          <button
            onClick={handleLogout}
            className="text-sm text-gray-600 hover:text-red-600"
          >
            Logout
          </button>
        </div>
      </header>

      {/* Top Bar - Desktop Header */}
      <header className="hidden md:flex fixed top-0 left-0 right-0 z-50 bg-white border-b border-gray-200 px-6 py-3">
        <div className="flex items-center justify-between w-full max-w-7xl mx-auto">
          <div className="flex items-center gap-6">
            <h1 className="text-xl font-bold text-primary-600">AquaERP</h1>
            <nav className="flex gap-4">
              {[...employeeNav, ...managerNav].filter(item => !item.requiresManager || isMgr).map(item => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-primary-50 text-primary-700'
                        : 'text-gray-600 hover:bg-gray-100'
                    }`
                  }
                >
                  <span className="hidden md:inline">{item.label}</span>
                </NavLink>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-4">
            {queuedCount > 0 && (
              <div className="px-3 py-1 bg-yellow-100 text-yellow-800 rounded-full text-sm font-medium">
                Queued: {queuedCount}
              </div>
            )}
            <span className="text-sm text-gray-600">
              {user?.first_name} {user?.last_name}
            </span>
            <span className="px-2 py-1 bg-gray-100 text-gray-700 rounded text-xs font-medium">
              {user?.employee_profile?.role}
            </span>
            <button
              onClick={handleLogout}
              disabled={logout.isPending}
              className="px-4 py-2 text-sm text-gray-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-50"
            >
              {logout.isPending ? 'Logging out...' : 'Logout'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-6 md:px-6">
        {failedCount > 0 && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4">
            <p className="text-sm font-medium text-red-800">
              Failed attendance sync events: {failedCount}
            </p>
            <div className="mt-2 space-y-2">
              {failedEvents.slice(0, 3).map((event) => (
                <div key={event.id} className="flex items-center justify-between rounded border border-red-100 bg-white px-3 py-2">
                  <div className="text-xs text-gray-700">
                    <p className="font-medium">{event.payload.type} | retries: {event.retryCount}</p>
                    {event.lastError && <p className="text-red-700">{event.lastError}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => discardFailedEvent(event.id)}
                    className="rounded bg-red-100 px-2 py-1 text-xs font-medium text-red-800 hover:bg-red-200"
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

      {/* Bottom Navigation - Mobile */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 safe-area-inset-bottom">
        <div className="flex justify-around py-2">
          {[...employeeNav, ...(isMgr ? managerNav : [])].map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex flex-col items-center gap-1 px-3 py-2 rounded-lg transition-colors ${
                  isActive ? 'text-primary-600' : 'text-gray-500'
                }`
              }
            >
              <span className="text-xl">{item.icon}</span>
              <span className="text-xs font-medium">{item.label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
