/**
 * Manager or Admin Route guard.
 */

import { Navigate } from 'react-router-dom';

import { isAuthenticated, isManagerOrAdmin } from '../utils/auth';

interface ManagerOrAdminRouteProps {
  children: React.ReactNode;
}

export function ManagerOrAdminRoute({ children }: ManagerOrAdminRouteProps) {
  const auth = isAuthenticated();
  const canAccess = isManagerOrAdmin();

  if (!auth) {
    return <Navigate to="/login" replace />;
  }

  if (!canAccess) {
    return <Navigate to="/app/dashboard" replace />;
  }

  return <>{children}</>;
}
