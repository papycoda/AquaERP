/**
 * Manager Route - Role Guard for MANAGER and ADMIN only
 */

import { Navigate } from 'react-router-dom';
import { isAuthenticated, isManager, isAdmin } from '../utils/auth';

interface ManagerRouteProps {
  children: React.ReactNode;
}

export function ManagerRoute({ children }: ManagerRouteProps) {
  const auth = isAuthenticated();
  const canAccess = isManager() || isAdmin();

  if (!auth) {
    return <Navigate to="/login" replace />;
  }

  if (!canAccess) {
    return <Navigate to="/app/dashboard" replace />;
  }

  return <>{children}</>;
}
